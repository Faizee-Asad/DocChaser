import { NextResponse } from "next/server";
import { jsonError } from "@/lib/auth/server";
import { createServiceClient } from "@/lib/db/server";
import { checkRateLimit } from "@/lib/security/rate-limit";
import {
  hashSecretToken,
  isValidTokenFormat,
  maskEmail,
} from "@/lib/security/tokens";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ token: string }> }
) {
  const limit = await checkRateLimit(request, {
    scope: "invite_lookup",
    limit: 20,
    windowSeconds: 60,
  });
  if (!limit.allowed) {
    return jsonError(429, "RATE_LIMITED", "Too many requests. Try again soon.");
  }

  const { token } = await context.params;
  if (!isValidTokenFormat(token)) {
    return jsonError(404, "INVITE_INVALID", "This invite link is invalid or expired.");
  }

  const tokenHash = hashSecretToken(token);
  const adminDb = createServiceClient();
  const { data: invite } = await adminDb
    .from("staff_invites")
    .select("firm_id, email, role, expires_at, accepted_at, revoked_at")
    .eq("token_hash", tokenHash)
    .maybeSingle();

  if (
    !invite ||
    invite.accepted_at ||
    invite.revoked_at ||
    new Date(invite.expires_at).getTime() <= Date.now()
  ) {
    return jsonError(404, "INVITE_INVALID", "This invite link is invalid or expired.");
  }

  const { data: firm } = await adminDb
    .from("firms")
    .select("name")
    .eq("id", invite.firm_id)
    .maybeSingle();

  if (!firm) {
    return jsonError(404, "INVITE_INVALID", "This invite link is invalid or expired.");
  }

  return NextResponse.json(
    {
      firmName: firm.name,
      role: invite.role,
      maskedEmail: maskEmail(invite.email),
      expiresAt: invite.expires_at,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
