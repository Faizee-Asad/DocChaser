import crypto from "node:crypto";
import { NextResponse } from "next/server";
import {
  getFirmContext,
  jsonError,
  verifySameOrigin,
} from "@/lib/auth/server";
import { log } from "@/lib/security/logger";
import {
  createPendingUploadPost,
  deleteS3Object,
  getStorageConfig,
  verifyAndPromoteUpload,
} from "@/lib/storage/s3";

export const dynamic = "force-dynamic";

/**
 * Temporary M4 permission proof endpoint (owner-only).
 * Proves that Amplify Gen 3's S3 integration session policy allows:
 *   1. Presigned POST upload into `pending/` (with Content-Type, size range & SSE-S3 conditions)
 *   2. HeadObject + Range GetObject magic-byte verification
 *   3. CopyObject into final key prefix
 *   4. DeleteObject cleanup of both objects
 *
 * Remove this route once M4 upload flow is verified live.
 */
export async function POST(request: Request) {
  if (!verifySameOrigin(request)) {
    return jsonError(403, "INVALID_ORIGIN", "Cross-origin request rejected.");
  }

  const auth = await getFirmContext(request);
  if (auth.status !== "ok") {
    return jsonError(401, "UNAUTHORIZED", "Sign in required.");
  }
  if (auth.context.role !== "owner") {
    return jsonError(403, "FORBIDDEN", "Owner access required.");
  }

  const probeId = crypto.randomUUID();
  const tempKey = `pending/_probe/${probeId}.pdf`;
  const finalKey = `firms/_probe/${probeId}.pdf`;

  try {
    const { bucketRegion } = getStorageConfig();
    const presigned = await createPendingUploadPost({
      key: tempKey,
      contentType: "application/pdf",
      maxBytes: 1024 * 1024,
    });

    const formData = new FormData();
    for (const [field, value] of Object.entries(presigned.fields)) {
      formData.append(field, value);
    }
    const pdfBytes = new Uint8Array(Buffer.from("%PDF-1.4\n%docchaser-probe\n", "utf8"));
    formData.append("file", new Blob([pdfBytes], { type: "application/pdf" }), "probe.pdf");

    const uploadRes = await fetch(presigned.url, {
      method: "POST",
      body: formData,
    });

    if (!uploadRes.ok) {
      const errText = (await uploadRes.text()).slice(0, 400);
      log.error("storage_probe_post_failed", { status: uploadRes.status });
      return NextResponse.json(
        {
          ok: false,
          step: "presigned_post",
          presignedPostStatus: uploadRes.status,
          errorCode: errText.match(/<Code>([^<]+)<\/Code>/)?.[1] ?? "POST_FAILED",
          bucketRegion,
        },
        { status: 502, headers: { "Cache-Control": "no-store" } }
      );
    }

    const promoted = await verifyAndPromoteUpload({
      tempKey,
      finalKey,
      expectedMime: "application/pdf",
    });

    if (!promoted.ok) {
      return NextResponse.json(
        {
          ok: false,
          step: "verify_and_promote",
          reason: promoted.reason,
          presignedPostStatus: uploadRes.status,
          bucketRegion,
        },
        { status: 502, headers: { "Cache-Control": "no-store" } }
      );
    }

    await deleteS3Object(finalKey);

    return NextResponse.json(
      {
        ok: true,
        bucketRegion,
        presignedPostStatus: uploadRes.status,
        verifiedMime: promoted.verifiedMime,
        verifiedBytes: promoted.size,
        copyOk: true,
        deleteOk: true,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    await deleteS3Object(tempKey).catch(() => {});
    await deleteS3Object(finalKey).catch(() => {});
    log.error("storage_probe_exception", {
      name: err instanceof Error ? err.name : "Unknown",
    });
    return jsonError(500, "PROBE_FAILED", "S3 integration probe failed.");
  }
}
