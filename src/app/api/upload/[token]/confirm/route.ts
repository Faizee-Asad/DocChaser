import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { jsonError } from "@/lib/auth/server";
import { createServiceClient } from "@/lib/db/server";
import { findActiveRequestByToken } from "@/lib/domain/public-upload";
import { log } from "@/lib/security/logger";
import { checkRateLimit } from "@/lib/security/rate-limit";
import type { AllowedMimeType } from "@/lib/storage/file-validation";
import {
  buildFinalObjectKey,
  deleteS3Object,
  verifyAndPromoteUpload,
} from "@/lib/storage/s3";
import { confirmUploadSchema } from "@/lib/validation/m4";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ token: string }> }
) {
  const limit = await checkRateLimit(request, {
    scope: "public_upload_confirm",
    limit: 30,
    windowSeconds: 60,
  });
  if (!limit.allowed) {
    return jsonError(429, "RATE_LIMITED", "Too many requests. Please wait.");
  }

  const { token } = await context.params;
  const active = await findActiveRequestByToken(token);
  if (!active) {
    return jsonError(
      404,
      "LINK_INVALID",
      "This upload link is invalid, expired, or revoked."
    );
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
      "id, firm_id, request_id, request_item_id, s3_temp_key, declared_mime, expires_at, confirmed_at"
    )
    .eq("id", parsed.data.pendingUploadId)
    .eq("request_id", active.id)
    .eq("firm_id", active.firmId)
    .maybeSingle();

  if (
    !pending ||
    pending.confirmed_at ||
    new Date(pending.expires_at as string).getTime() <= Date.now()
  ) {
    return jsonError(
      404,
      "UPLOAD_NOT_FOUND",
      "Upload session expired. Please try uploading the file again."
    );
  }

  const fileId = crypto.randomUUID();
  const expectedMime = pending.declared_mime as AllowedMimeType;
  const finalKey = buildFinalObjectKey({
    firmId: active.firmId,
    requestId: active.id,
    requestItemId: pending.request_item_id as string,
    fileId,
    mime: expectedMime,
  });

  const verification = await verifyAndPromoteUpload({
    tempKey: pending.s3_temp_key as string,
    finalKey,
    expectedMime,
  });

  if (!verification.ok) {
    log.warn("upload_rejected_server_check", {
      firmId: active.firmId,
      reason: verification.reason,
    });
    return jsonError(
      400,
      verification.reason,
      verification.reason === "SIZE_INVALID"
        ? "File must be between 1 byte and 10 MB."
        : verification.reason === "MISSING"
          ? "Upload did not finish. Please retry."
          : "File content did not match an allowed PDF, JPG, or PNG file."
    );
  }

  const { data, error } = await adminDb.rpc("finalize_verified_upload", {
    p_pending_upload_id: pending.id,
    p_file_id: fileId,
    p_s3_key: finalKey,
    p_verified_mime: verification.verifiedMime,
    p_verified_size: verification.size,
    p_actor: "client",
  });

  if (error) {
    await deleteS3Object(finalKey).catch(() => {});
    log.error("finalize_upload_failed", {
      firmId: active.firmId,
      code: error.code,
    });
    return jsonError(500, "CONFIRM_FAILED", "Could not save uploaded file.");
  }

  const finalized = Array.isArray(data) ? data[0] : data;
  return NextResponse.json(
    {
      ok: true,
      itemStatus: finalized?.item_status,
      requestStatus: finalized?.request_status,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
