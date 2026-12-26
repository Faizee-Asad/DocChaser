import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { jsonError } from "@/lib/auth/server";
import { createServiceClient } from "@/lib/db/server";
import { findActiveRequestByToken } from "@/lib/domain/public-upload";
import { log } from "@/lib/security/logger";
import { checkRateLimit } from "@/lib/security/rate-limit";
import {
  PRESIGNED_TTL_SECONDS,
  sanitizeOriginalFilename,
} from "@/lib/storage/file-validation";
import {
  buildPendingObjectKey,
  createPendingUploadPost,
} from "@/lib/storage/s3";
import { presignUploadSchema } from "@/lib/validation/m4";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ token: string }> }
) {
  const limit = await checkRateLimit(request, {
    scope: "public_upload_presign",
    limit: 30,
    windowSeconds: 60,
  });
  if (!limit.allowed) {
    return jsonError(429, "RATE_LIMITED", "Too many uploads. Please wait a minute.");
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

  const parsed = presignUploadSchema.safeParse(body);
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
    .eq("id", parsed.data.requestItemId)
    .eq("request_id", active.id)
    .eq("firm_id", active.firmId)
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
    firm_id: active.firmId,
    request_id: active.id,
    request_item_id: item.id,
    s3_temp_key: tempKey,
    original_name: safeName,
    declared_mime: parsed.data.contentType,
    declared_size: parsed.data.size,
    uploaded_by_role: "client",
    expires_at: expiresAt,
  });

  if (pendingErr) {
    log.error("pending_upload_insert_failed", {
      firmId: active.firmId,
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
    log.error("s3_presign_failed", {
      firmId: active.firmId,
      name: err instanceof Error ? err.name : "Unknown",
    });
    return jsonError(500, "PRESIGN_FAILED", "Could not prepare upload.");
  }
}
