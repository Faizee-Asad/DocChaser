import { NextResponse } from "next/server";
import { jsonError } from "@/lib/auth/server";
import { getPublicUploadPayload } from "@/lib/domain/public-upload";
import { checkRateLimit } from "@/lib/security/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ token: string }> }
) {
  const limit = await checkRateLimit(request, {
    scope: "public_upload_get",
    limit: 60,
    windowSeconds: 60,
  });
  if (!limit.allowed) {
    return jsonError(429, "RATE_LIMITED", "Too many requests. Try again shortly.");
  }

  const { token } = await context.params;
  const payload = await getPublicUploadPayload(token);
  if (!payload) {
    return jsonError(
      404,
      "LINK_INVALID",
      "This upload link is invalid, expired, or revoked."
    );
  }

  return NextResponse.json(payload, {
    headers: { "Cache-Control": "no-store" },
  });
}
