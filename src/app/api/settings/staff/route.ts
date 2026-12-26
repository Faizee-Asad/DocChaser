import { NextResponse } from "next/server";
import {
  getFirmContext,
  getServerAdmin,
  jsonError,
} from "@/lib/auth/server";
import { createServiceClient } from "@/lib/db/server";
import type {
  MembershipRow,
  StaffInviteDto,
  StaffMemberDto,
} from "@/lib/db/types";
import { log } from "@/lib/security/logger";

export const dynamic = "force-dynamic";

interface RawInviteRow {
  id: string;
  email: string;
  role: "staff";
  expires_at: string;
  created_at: string;
}

export async function GET(request: Request) {
  const result = await getFirmContext(request);
  if (result.status !== "ok") {
    return jsonError(401, "UNAUTHORIZED", "Firm membership required.");
  }

  if (result.context.role !== "owner") {
    return jsonError(403, "FORBIDDEN", "Only the firm owner can manage staff.");
  }

  const adminDb = createServiceClient();
  const [membersRes, invitesRes] = await Promise.all([
    adminDb
      .from("memberships")
      .select("firm_id, user_id, role, display_name, created_at")
      .eq("firm_id", result.context.firmId)
      .order("created_at", { ascending: true }),
    adminDb
      .from("staff_invites")
      .select("id, email, role, expires_at, created_at")
      .eq("firm_id", result.context.firmId)
      .is("accepted_at", null)
      .is("revoked_at", null)
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false }),
  ]);

  if (membersRes.error || invitesRes.error) {
    log.error("list_staff_failed", {
      firmId: result.context.firmId,
      membersCode: membersRes.error?.code,
      invitesCode: invitesRes.error?.code,
    });
    return jsonError(500, "FETCH_FAILED", "Could not load staff list.");
  }

  const adminAuth = getServerAdmin();
  const memberRows = (membersRes.data ?? []) as MembershipRow[];
  const members: StaffMemberDto[] = await Promise.all(
    memberRows.map(async (row) => {
      const { data } = await adminAuth.getUser({ id: row.user_id });
      return {
        userId: row.user_id,
        name: row.display_name || data.user?.name || "Team Member",
        email: data.user?.email ?? "",
        role: row.role,
        joinedAt: row.created_at,
      };
    })
  );

  const invites: StaffInviteDto[] = ((invitesRes.data ?? []) as RawInviteRow[]).map(
    (row) => ({
      id: row.id,
      email: row.email,
      role: row.role,
      expiresAt: row.expires_at,
      createdAt: row.created_at,
    })
  );

  return NextResponse.json(
    { members, invites },
    { headers: { "Cache-Control": "no-store" } }
  );
}
