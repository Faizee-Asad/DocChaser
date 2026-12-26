import { NextResponse } from "next/server";
import {
  getFirmContext,
  jsonError,
  verifySameOrigin,
} from "@/lib/auth/server";
import { createServiceClient } from "@/lib/db/server";
import { log } from "@/lib/security/logger";
import { uuidParamSchema } from "@/lib/validation/auth";

export const dynamic = "force-dynamic";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!verifySameOrigin(request)) {
    return jsonError(403, "INVALID_ORIGIN", "Cross-origin request rejected.");
  }

  const result = await getFirmContext(request);
  if (result.status !== "ok") {
    return jsonError(401, "UNAUTHORIZED", "Firm membership required.");
  }

  if (result.context.role !== "owner") {
    return jsonError(
      403,
      "FORBIDDEN",
      "Only the firm owner can revoke staff invites."
    );
  }

  const { id } = await context.params;
  const parsedId = uuidParamSchema.safeParse(id);
  if (!parsedId.success) {
    return jsonError(400, "INVALID_ID", "Invalid invite identifier.");
  }

  const adminDb = createServiceClient();
  const { data: revoked, error } = await adminDb
    .from("staff_invites")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", parsedId.data)
    .eq("firm_id", result.context.firmId)
    .is("accepted_at", null)
    .is("revoked_at", null)
    .select("id")
    .maybeSingle();

  if (error) {
    log.error("revoke_staff_invite_failed", {
      firmId: result.context.firmId,
      code: error.code,
    });
    return jsonError(500, "REVOKE_FAILED", "Could not revoke invite.");
  }

  if (!revoked) {
    return jsonError(404, "NOT_FOUND", "Active invite not found.");
  }

  await adminDb.from("audit_log").insert({
    firm_id: result.context.firmId,
    actor: result.context.userId,
    action: "staff.invite_revoked",
    target_id: parsedId.data,
    metadata: {},
  });

  return NextResponse.json(
    { ok: true },
    { headers: { "Cache-Control": "no-store" } }
  );
}
