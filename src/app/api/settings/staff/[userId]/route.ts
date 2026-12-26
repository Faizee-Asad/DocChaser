import { NextResponse } from "next/server";
import {
  getFirmContext,
  getServerAdmin,
  jsonError,
  verifySameOrigin,
} from "@/lib/auth/server";
import { createServiceClient } from "@/lib/db/server";
import { log } from "@/lib/security/logger";
import { userIdParamSchema } from "@/lib/validation/auth";

export const dynamic = "force-dynamic";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ userId: string }> }
) {
  if (!verifySameOrigin(request)) {
    return jsonError(403, "INVALID_ORIGIN", "Cross-origin request rejected.");
  }

  const authResult = await getFirmContext(request);
  if (authResult.status !== "ok") {
    return jsonError(401, "UNAUTHORIZED", "Firm membership required.");
  }

  if (authResult.context.role !== "owner") {
    return jsonError(403, "FORBIDDEN", "Only the firm owner can remove staff.");
  }

  const { userId } = await context.params;
  const parsedUserId = userIdParamSchema.safeParse(userId);
  if (!parsedUserId.success) {
    return jsonError(400, "INVALID_USER_ID", "Invalid staff member identifier.");
  }

  const adminDb = createServiceClient();
  const { data: removed, error } = await adminDb.rpc("remove_staff_member", {
    p_firm_id: authResult.context.firmId,
    p_target_user_id: parsedUserId.data,
    p_actor_user_id: authResult.context.userId,
  });

  if (error) {
    if (error.message.includes("CANNOT_REMOVE_SELF")) {
      return jsonError(400, "CANNOT_REMOVE_SELF", "You cannot remove yourself.");
    }
    if (error.message.includes("CANNOT_REMOVE_OWNER")) {
      return jsonError(403, "CANNOT_REMOVE_OWNER", "Owners cannot be removed.");
    }
    log.error("remove_staff_failed", {
      firmId: authResult.context.firmId,
      code: error.code,
    });
    return jsonError(500, "REMOVE_FAILED", "Could not remove staff member.");
  }

  if (!removed) {
    return jsonError(404, "NOT_FOUND", "Staff member not found in your firm.");
  }

  // Decision #4: revoke sessions immediately, do NOT ban the user account.
  const adminAuth = getServerAdmin();
  const revokeRes = await adminAuth.revokeUserSessions({
    userId: parsedUserId.data,
  });
  if (revokeRes.error) {
    log.warn("staff_session_revoke_failed", {
      firmId: authResult.context.firmId,
      status: revokeRes.error.status,
    });
  }

  log.info("staff_removed", { firmId: authResult.context.firmId });

  return NextResponse.json(
    { ok: true },
    { headers: { "Cache-Control": "no-store" } }
  );
}
