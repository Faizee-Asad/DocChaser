import crypto from "node:crypto";
import { NextResponse } from "next/server";
import {
  getFirmContext,
  jsonError,
  verifySameOrigin,
} from "@/lib/auth/server";
import { createServiceClient } from "@/lib/db/server";
import { log } from "@/lib/security/logger";
import {
  PRESIGNED_TTL_SECONDS,
  sanitizeOriginalFilename,
} from "@/lib/storage/file-validation";
import {
  buildPendingObjectKey,
  createPendingUploadPost,
} from "@/lib/storage/s3";
import { uuidParamSchema } from "@/lib/validation/auth";
import { presignUploadSchema } from "@/lib/validation/m4";

export const dynamic = "force-dynamic";

/**
 * Authenticated staff upload on the client's behalf (PRD §13 risk mitigation).
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string; itemId: string }> }
) {
  if (!verifySameOrigin(request)) {
    return jsonError(403, "INVALID_ORIGIN", "Cross-origin request rejected.");
  }

  const auth = await getFirmContext(request);
  if (auth.status !== "ok") {
    return jsonError(401, "UNAUTHORIZED", "Firm membership required.");
  }

  const { id, itemId } = await context.params;
  if (
    !uuidParamSchema.safeParse(id).success ||
    !uuidParamSchema.safeParse(itemId).success
  ) {
    return jsonError(400, "INVALID_ID", "Invalid request or item identifier.");
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "INVALID_JSON", "Request body must be valid JSON.");
  }

  const parsed = presignUploadSchema.safeParse({
    ...(typeof body === "object" && body !== null ? body : {}),
    requestItemId: itemId,
  });
  if (!parsed.success) {
    return jsonError(
      400,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Invalid upload request."
    );
  }

  const adminDb = createServiceClient();
  const { data: item } = await adminDb
    .from("request_items")
    .select("id")
    .eq("id", itemId)
    .eq("request_id", id)
    .eq("firm_id", auth.context.firmId)
    .maybeSingle();

  if (!item) {
    return jsonError(404, "ITEM_NOT_FOUND", "Checklist item not found.");
  }

  const uploadId = crypto.randomUUID();
  const tempKey = buildPendingObjectKey(uploadId, parsed.data.contentType);
  const safeName = sanitizeOriginalFilename(parsed.data.fileName);
  const expiresAt = new Date(
    Date.now() + PRESIGNED_TTL_SECONDS * 1000
  ).toISOString();

  const { error: pendingErr } = await adminDb.from("pending_uploads").insert({
    id: uploadId,
    firm_id: auth.context.firmId,
    request_id: id,
    request_item_id: itemId,
    s3_temp_key: tempKey,
    original_name: safeName,
    declared_mime: parsed.data.contentType,
    declared_size: parsed.data.size,
    uploaded_by_role: "staff",
    expires_at: expiresAt,
  });

  if (pendingErr) {
    log.error("staff_pending_upload_insert_failed", {
      firmId: auth.context.firmId,
      code: pendingErr.code,
    });
    return jsonError(500, "PRESIGN_FAILED", "Could not prepare upload.");
  }

  try {
    const presigned = await createPendingUploadPost({
      key: tempKey,
      contentType: parsed.data.contentType,
    });
    return NextResponse.json(
      {
        pendingUploadId: uploadId,
        url: presigned.url,
        fields: presigned.fields,
        expiresInSeconds: presigned.expiresInSeconds,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    await adminDb.from("pending_uploads").delete().eq("id", uploadId);
    log.error("staff_s3_presign_failed", {
      firmId: auth.context.firmId,
      name: err instanceof Error ? err.name : "Unknown",
    });
    return jsonError(500, "PRESIGN_FAILED", "Could not prepare upload.");
  }
}
