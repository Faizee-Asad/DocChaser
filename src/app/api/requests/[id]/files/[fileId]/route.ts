import { NextResponse } from "next/server";
import {
  getFirmContext,
  jsonError,
  verifySameOrigin,
} from "@/lib/auth/server";
import { createServiceClient } from "@/lib/db/server";
import { log } from "@/lib/security/logger";
import type { AllowedMimeType } from "@/lib/storage/file-validation";
import { createPresignedDownloadUrl, deleteS3Object } from "@/lib/storage/s3";
import { uuidParamSchema } from "@/lib/validation/auth";

export const dynamic = "force-dynamic";

/**
 * Returns a 5-minute presigned S3 GET URL for a logged-in firm user (PRD F12 / §10).
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string; fileId: string }> }
) {
  const auth = await getFirmContext(request);
  if (auth.status !== "ok") {
    return jsonError(401, "UNAUTHORIZED", "Firm membership required.");
  }

  const { id, fileId } = await context.params;
  if (
    !uuidParamSchema.safeParse(id).success ||
    !uuidParamSchema.safeParse(fileId).success
  ) {
    return jsonError(400, "INVALID_ID", "Invalid request or file identifier.");
  }

  const mode =
    new URL(request.url).searchParams.get("mode") === "preview"
      ? "inline"
      : "attachment";

  const adminDb = createServiceClient();
  const { data: fileRow } = await adminDb
    .from("files")
    .select("id, request_item_id, s3_key, original_name, mime, deleted_at")
    .eq("id", fileId)
    .eq("firm_id", auth.context.firmId)
    .is("deleted_at", null)
    .maybeSingle();

  if (!fileRow) {
    return jsonError(404, "NOT_FOUND", "File not found.");
  }

  // Verify the file actually belongs to the requested request_id within this firm.
  const { data: itemRow } = await adminDb
    .from("request_items")
    .select("id")
    .eq("id", fileRow.request_item_id)
    .eq("request_id", id)
    .eq("firm_id", auth.context.firmId)
    .maybeSingle();

  if (!itemRow) {
    return jsonError(404, "NOT_FOUND", "File not found in this request.");
  }

  try {
    const url = await createPresignedDownloadUrl({
      key: fileRow.s3_key as string,
      originalName: fileRow.original_name as string,
      mime: fileRow.mime as AllowedMimeType,
      disposition: mode,
    });

    await adminDb.from("audit_log").insert({
      firm_id: auth.context.firmId,
      actor: auth.context.userId,
      action: mode === "inline" ? "file.previewed" : "file.downloaded",
      target_id: fileRow.id as string,
      metadata: {},
    });

    return NextResponse.json(
      { url, expiresInSeconds: 300 },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    log.error("presign_download_failed", {
      firmId: auth.context.firmId,
      name: err instanceof Error ? err.name : "Unknown",
    });
    return jsonError(500, "DOWNLOAD_FAILED", "Could not generate download link.");
  }
}

/**
 * Manually deletes a single file from S3 and marks it deleted/purged in Postgres (PRD F13).
 */
export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string; fileId: string }> }
) {
  if (!verifySameOrigin(request)) {
    return jsonError(403, "INVALID_ORIGIN", "Cross-origin request rejected.");
  }

  const auth = await getFirmContext(request);
  if (auth.status !== "ok") {
    return jsonError(401, "UNAUTHORIZED", "Firm membership required.");
  }

  const { id, fileId } = await context.params;
  if (
    !uuidParamSchema.safeParse(id).success ||
    !uuidParamSchema.safeParse(fileId).success
  ) {
    return jsonError(400, "INVALID_ID", "Invalid request or file identifier.");
  }

  const adminDb = createServiceClient();
  const { data: fileRow } = await adminDb
    .from("files")
    .select("id, request_item_id, s3_key, purged_at")
    .eq("id", fileId)
    .eq("firm_id", auth.context.firmId)
    .maybeSingle();

  if (!fileRow) {
    return jsonError(404, "NOT_FOUND", "File not found.");
  }

  const { data: itemRow } = await adminDb
    .from("request_items")
    .select("id")
    .eq("id", fileRow.request_item_id)
    .eq("request_id", id)
    .eq("firm_id", auth.context.firmId)
    .maybeSingle();

  if (!itemRow) {
    return jsonError(404, "NOT_FOUND", "File not found in this request.");
  }

  if (!fileRow.purged_at) {
    try {
      await deleteS3Object(fileRow.s3_key as string);
    } catch (err) {
      log.error("manual_s3_delete_failed", {
        firmId: auth.context.firmId,
        name: err instanceof Error ? err.name : "Unknown",
      });
      return jsonError(502, "STORAGE_DELETE_FAILED", "Could not delete file from storage.");
    }
  }

  const { data, error } = await adminDb.rpc("mark_file_deleted_and_purged", {
    p_firm_id: auth.context.firmId,
    p_request_id: id,
    p_file_id: fileId,
    p_actor_user_id: auth.context.userId,
  });

  if (error) {
    log.error("mark_file_deleted_failed", {
      firmId: auth.context.firmId,
      code: error.code,
    });
    return jsonError(500, "DELETE_FAILED", "Could not update file record.");
  }

  const updated = Array.isArray(data) ? data[0] : data;
  return NextResponse.json(
    {
      ok: true,
      itemId: updated?.item_id,
      itemStatus: updated?.item_status,
      requestStatus: updated?.request_status,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
