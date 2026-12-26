import { NextResponse } from "next/server";
import {
  getVerifiedUser,
  jsonError,
  verifySameOrigin,
} from "@/lib/auth/server";
import { createServiceClient } from "@/lib/db/server";
import { log } from "@/lib/security/logger";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { hashSecretToken, isValidTokenFormat } from "@/lib/security/tokens";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ token: string }> }
) {
  if (!verifySameOrigin(request)) {
    return jsonError(403, "INVALID_ORIGIN", "Cross-origin request rejected.");
  }

  const limit = await checkRateLimit(request, {
    scope: "invite_accept",
    limit: 10,
    windowSeconds: 60,
  });
  if (!limit.allowed) {
    return jsonError(429, "RATE_LIMITED", "Too many requests. Try again soon.");
  }

  const user = await getVerifiedUser(request);
  if (!user) {
    return jsonError(401, "UNAUTHORIZED", "Sign in or create an account first.");
  }

  const { token } = await context.params;
  if (!isValidTokenFormat(token)) {
    return jsonError(404, "INVITE_INVALID", "This invite link is invalid or expired.");
  }

  const tokenHash = hashSecretToken(token);
  const adminDb = createServiceClient();
  const { data, error } = await adminDb.rpc("accept_staff_invite", {
    p_token_hash: tokenHash,
    p_user_id: user.id,
    p_user_email: user.email,
    p_display_name: user.name,
  });

  if (error) {
    if (error.message.includes("INVITE_EMAIL_MISMATCH")) {
      return jsonError(
        403,
        "INVITE_EMAIL_MISMATCH",
        "Sign in with the email address that received this invite."
      );
    }
    if (error.message.includes("USER_ALREADY_IN_FIRM") || error.code === "23505") {
      return jsonError(
        409,
        "USER_ALREADY_IN_FIRM",
        "This account already belongs to a firm."
      );
    }
    if (error.message.includes("INVITE_INVALID") || error.code === "P0002") {
      return jsonError(
        404,
        "INVITE_INVALID",
        "This invite link is invalid or expired."
      );
    }
    log.error("accept_invite_failed", { code: error.code });
    return jsonError(500, "ACCEPT_FAILED", "Could not accept invite.");
  }

  const joined = Array.isArray(data) ? data[0] : data;
  log.info("staff_invite_accepted", { firmId: joined?.firm_id });

  return NextResponse.json(
    {
      firmId: joined?.firm_id,
      firmName: joined?.firm_name,
      role: joined?.role,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
