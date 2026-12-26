import { NextResponse } from "next/server";
import { getAppOrigin, INVITE_EXPIRY_DAYS } from "@/lib/auth/config";
import {
  getFirmContext,
  jsonError,
  verifySameOrigin,
} from "@/lib/auth/server";
import { createServiceClient } from "@/lib/db/server";
import { log } from "@/lib/security/logger";
import { generateSecretToken } from "@/lib/security/tokens";
import { createInviteSchema } from "@/lib/validation/auth";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) {
    return jsonError(403, "INVALID_ORIGIN", "Cross-origin request rejected.");
  }

  const result = await getFirmContext(request);
  if (result.status !== "ok") {
    return jsonError(401, "UNAUTHORIZED", "Firm membership required.");
  }

  if (result.context.role !== "owner") {
    return jsonError(403, "FORBIDDEN", "Only the firm owner can invite staff.");
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "INVALID_JSON", "Request body must be valid JSON.");
  }

  const parsed = createInviteSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      400,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Invalid email address."
    );
  }

  const adminDb = createServiceClient();
  const normalizedEmail = parsed.data.email;

  // Revoke any older active invite for the same email within this firm so only the latest link works.
  await adminDb
    .from("staff_invites")
    .update({ revoked_at: new Date().toISOString() })
    .eq("firm_id", result.context.firmId)
    .eq("email", normalizedEmail)
    .is("accepted_at", null)
    .is("revoked_at", null);

  const { token, tokenHash } = generateSecretToken(32);
  const expiresAt = new Date(
    Date.now() + INVITE_EXPIRY_DAYS * 24 * 60 * 60 * 1000
  ).toISOString();

  const { data: invite, error } = await adminDb
    .from("staff_invites")
    .insert({
      firm_id: result.context.firmId,
      email: normalizedEmail,
      role: "staff",
      token_hash: tokenHash,
      invited_by: result.context.userId,
      expires_at: expiresAt,
    })
    .select("id, email, role, expires_at, created_at")
    .single();

  if (error || !invite) {
    log.error("create_staff_invite_failed", {
      firmId: result.context.firmId,
      code: error?.code,
    });
    return jsonError(500, "INVITE_FAILED", "Could not create invite link.");
  }

  await adminDb.from("audit_log").insert({
    firm_id: result.context.firmId,
    actor: result.context.userId,
    action: "staff.invited",
    target_id: invite.id,
    metadata: { role: "staff" },
  });

  const inviteUrl = `${getAppOrigin(request)}/invite/${token}`;
  log.info("staff_invite_created", {
    firmId: result.context.firmId,
    inviteId: invite.id,
  });

  return NextResponse.json(
    {
      invite: {
        id: invite.id,
        email: invite.email,
        role: invite.role,
        expiresAt: invite.expires_at,
        createdAt: invite.created_at,
      },
      // Returned once over HTTPS/response body; plaintext token is never stored or logged.
      inviteUrl,
    },
    { status: 201, headers: { "Cache-Control": "no-store" } }
  );
}
