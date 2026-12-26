import crypto from "node:crypto";
import { NextResponse } from "next/server";
import {
  getFirmContext,
  jsonError,
  verifySameOrigin,
} from "@/lib/auth/server";
import { createServiceClient } from "@/lib/db/server";
import { log } from "@/lib/security/logger";
import type { AllowedMimeType } from "@/lib/storage/file-validation";
import {
  buildFinalObjectKey,
  deleteS3Object,
  verifyAndPromoteUpload,
} from "@/lib/storage/s3";
import { uuidParamSchema } from "@/lib/validation/auth";
import { confirmUploadSchema } from "@/lib/validation/m4";

export const dynamic = "force-dynamic";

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

  const parsed = confirmUploadSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, "VALIDATION_ERROR", "Invalid upload confirmation.");
  }

  const adminDb = createServiceClient();
  const { data: pending } = await adminDb
    .from("pending_uploads")
    .select(
      "id, firm_id, request_id, request_item_id, s3_temp_key, original_name, declared_mime, expires_at, confirmed_at"
    )
    .eq("id", parsed.data.pendingUploadId)
    .eq("request_id", id)
    .eq("request_item_id", itemId)
    .eq("firm_id", auth.context.firmId)
    .maybeSingle();

  if (
    !pending ||
    pending.confirmed_at ||
    new Date(pending.expires_at as string).getTime() <= Date.now()
  ) {
    return jsonError(404, "UPLOAD_NOT_FOUND", "Upload session expired.");
  }

  const fileId = crypto.randomUUID();
  const expectedMime = pending.declared_mime as AllowedMimeType;
  const finalKey = buildFinalObjectKey({
    firmId: auth.context.firmId,
    requestId: id,
    requestItemId: itemId,
    fileId,
    mime: expectedMime,
  });

  const verification = await verifyAndPromoteUpload({
    tempKey: pending.s3_temp_key as string,
    finalKey,
    expectedMime,
  });

  if (!verification.ok) {
    return jsonError(
      400,
      verification.reason,
      verification.reason === "SIZE_INVALID"
        ? "File must be between 1 byte and 10 MB."
        : "File content did not match PDF, JPG, or PNG."
    );
  }

  const { data, error } = await adminDb.rpc("finalize_verified_upload", {
    p_pending_upload_id: pending.id,
    p_file_id: fileId,
    p_s3_key: finalKey,
    p_verified_mime: verification.verifiedMime,
    p_verified_size: verification.size,
    p_actor: auth.context.userId,
  });

  if (error) {
    await deleteS3Object(finalKey).catch(() => {});
    log.error("staff_finalize_upload_failed", {
      firmId: auth.context.firmId,
      code: error.code,
    });
    return jsonError(500, "CONFIRM_FAILED", "Could not save uploaded file.");
  }

  const finalized = Array.isArray(data) ? data[0] : data;
  return NextResponse.json(
    {
      ok: true,
      file: {
        id: fileId,
        originalName: pending.original_name as string,
        mime: verification.verifiedMime,
        size: verification.size,
        uploadedByRole: "staff",
        uploadedAt: new Date().toISOString(),
      },
      itemStatus: finalized?.item_status,
      requestStatus: finalized?.request_status,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
