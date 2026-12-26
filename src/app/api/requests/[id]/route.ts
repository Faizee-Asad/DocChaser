import { NextResponse } from "next/server";
import {
  getFirmContext,
  jsonError,
  verifySameOrigin,
} from "@/lib/auth/server";
import { createServiceClient } from "@/lib/db/server";
import { isRequestOverdue, type RequestStatus } from "@/lib/domain/request-status";
import { log } from "@/lib/security/logger";
import { deleteS3Object } from "@/lib/storage/s3";
import { uuidParamSchema } from "@/lib/validation/auth";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const result = await getFirmContext(request);
  if (result.status !== "ok") {
    return jsonError(401, "UNAUTHORIZED", "Firm membership required.");
  }

  const { id } = await context.params;
  const parsedId = uuidParamSchema.safeParse(id);
  if (!parsedId.success) {
    return jsonError(400, "INVALID_ID", "Invalid request identifier.");
  }

  const adminDb = createServiceClient();
  const { data: reqRow } = await adminDb
    .from("requests")
    .select(
      "id, client_id, title, due_date, status, expires_at, revoked_at, last_reminded_at, completed_at, created_at, updated_at"
    )
    .eq("id", parsedId.data)
    .eq("firm_id", result.context.firmId)
    .maybeSingle();

  if (!reqRow) {
    return jsonError(404, "NOT_FOUND", "Request not found.");
  }

  const [clientRes, itemsRes, filesRes] = await Promise.all([
    adminDb
      .from("clients")
      .select("id, name, phone")
      .eq("id", reqRow.client_id)
      .eq("firm_id", result.context.firmId)
      .maybeSingle(),
    adminDb
      .from("request_items")
      .select(
        "id, label_en, label_hi, hint_en, hint_hi, required, sort_order, status, reject_reason, reviewed_at"
      )
      .eq("request_id", reqRow.id)
      .eq("firm_id", result.context.firmId)
      .order("sort_order", { ascending: true }),
    adminDb
      .from("files")
      .select(
        "id, request_item_id, original_name, mime, size, uploaded_by_role, uploaded_at, deleted_at"
      )
      .eq("firm_id", result.context.firmId)
      .is("deleted_at", null)
      .order("uploaded_at", { ascending: false }),
  ]);

  const itemIds = new Set((itemsRes.data ?? []).map((i) => i.id as string));
  const filesByItem = new Map<string, unknown[]>();
  for (const f of filesRes.data ?? []) {
    const itemId = f.request_item_id as string;
    if (!itemIds.has(itemId)) continue;
    const list = filesByItem.get(itemId) ?? [];
    list.push({
      id: f.id,
      originalName: f.original_name,
      mime: f.mime,
      size: Number(f.size),
      uploadedByRole: f.uploaded_by_role,
      uploadedAt: f.uploaded_at,
    });
    filesByItem.set(itemId, list);
  }

  const status = reqRow.status as RequestStatus;
  const dueDate = (reqRow.due_date as string | null) ?? null;

  return NextResponse.json(
    {
      request: {
        id: reqRow.id,
        title: reqRow.title,
        dueDate,
        status,
        overdue: isRequestOverdue(dueDate, status),
        expiresAt: reqRow.expires_at,
        revokedAt: reqRow.revoked_at,
        lastRemindedAt: reqRow.last_reminded_at,
        completedAt: reqRow.completed_at,
        createdAt: reqRow.created_at,
        client: clientRes.data
          ? {
              id: clientRes.data.id,
              name: clientRes.data.name,
              phone: clientRes.data.phone,
            }
          : null,
        items: (itemsRes.data ?? []).map((item) => ({
          id: item.id,
          labelEn: item.label_en,
          labelHi: item.label_hi,
          hintEn: item.hint_en,
          hintHi: item.hint_hi,
          required: item.required,
          sortOrder: item.sort_order,
          status: item.status,
          rejectReason: item.reject_reason,
          reviewedAt: item.reviewed_at,
          files: filesByItem.get(item.id as string) ?? [],
        })),
      },
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

/**
 * Owner-only manual purge of all S3 files belonging to a request (Decision #5).
 * Revokes the upload link and keeps request + audit_log metadata rows intact.
 */
export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!verifySameOrigin(request)) {
    return jsonError(403, "INVALID_ORIGIN", "Cross-origin request rejected.");
  }

  const result = await getFirmContext(request);
  if (result.status !== "ok") {
    return jsonError(401, "UNAUTHORIZED", "Firm membership required.");
  }
  if (result.context.role !== "owner") {
    return jsonError(
      403,
      "FORBIDDEN",
      "Only the firm owner can purge all files on a request."
    );
  }

  const { id } = await context.params;
  const parsedId = uuidParamSchema.safeParse(id);
  if (!parsedId.success) {
    return jsonError(400, "INVALID_ID", "Invalid request identifier.");
  }

  const adminDb = createServiceClient();
  const { data: items } = await adminDb
    .from("request_items")
    .select("id")
    .eq("request_id", parsedId.data)
    .eq("firm_id", result.context.firmId);

  const itemIds = new Set((items ?? []).map((i) => i.id as string));
  const { data: allFiles } = await adminDb
    .from("files")
    .select("id, request_item_id, s3_key, purged_at")
    .eq("firm_id", result.context.firmId)
    .is("purged_at", null);

  const toPurge = (allFiles ?? []).filter((f) =>
    itemIds.has(f.request_item_id as string)
  );

  let deletedCount = 0;
  for (const file of toPurge) {
    try {
      await deleteS3Object(file.s3_key as string);
      deletedCount += 1;
    } catch (err) {
      log.error("purge_request_s3_failed", {
        firmId: result.context.firmId,
        name: err instanceof Error ? err.name : "Unknown",
      });
      return jsonError(
        502,
        "STORAGE_DELETE_FAILED",
        "Could not delete one or more files from storage."
      );
    }
  }

  const { data: updated, error } = await adminDb.rpc(
    "mark_request_files_purged_by_owner",
    {
      p_firm_id: result.context.firmId,
      p_request_id: parsedId.data,
      p_actor_user_id: result.context.userId,
      p_purged_count: deletedCount,
    }
  );

  if (error) {
    log.error("purge_request_rpc_failed", {
      firmId: result.context.firmId,
      code: error.code,
    });
    return jsonError(500, "PURGE_FAILED", "Could not purge request files.");
  }

  return NextResponse.json(
    { ok: true, purgedCount: Number(updated ?? deletedCount) },
    { headers: { "Cache-Control": "no-store" } }
  );
}
