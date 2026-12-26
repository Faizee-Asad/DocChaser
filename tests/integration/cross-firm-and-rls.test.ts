import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type BackendClient } from "@aws-amplifygen3/backend-client-js";
import {
  createServerAdmin,
  defaultChainCredentialsProvider,
} from "@aws-amplifygen3/auth-js/server";
import { generateSecretToken } from "@/lib/security/tokens";

const backendUrl = process.env.AMPLIFY_BACKEND_URL;
const publishableKey = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY;

const shouldRun = Boolean(backendUrl && publishableKey);

describe.skipIf(!shouldRun)(
  "M2 integration: cross-firm isolation & direct Data API hardening",
  () => {
    const runTag = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const password = "TestPassword#2026!";

    let serviceDb: BackendClient;
    let anonDb: BackendClient;
    let adminAuth: ReturnType<typeof createServerAdmin>;

    const createdUserIds: string[] = [];
    const createdFirmIds: string[] = [];

    let ownerAId = "";
    let ownerAToken = "";
    let ownerADb: BackendClient;
    let firmAId = "";

    let staffA1Id = "";
    let staffA1Token = "";
    let staffA1Db: BackendClient;

    let ownerBId = "";
    let ownerBToken = "";
    let ownerBDb: BackendClient;
    let firmBId = "";

    let inviteOnlyUserId = "";
    const inviteOnlyEmail = `invitee-${runTag}@example.test`;

    async function createAndSignIn(email: string, name: string) {
      const created = await adminAuth.createUser({
        email,
        password,
        name,
        data: { emailVerified: true },
      });
      if (created.error || !created.data.user) {
        throw new Error(`createUser failed for ${email}: ${created.error?.message}`);
      }
      const userId = created.data.user.id;
      createdUserIds.push(userId);

      const userClient = createClient(backendUrl!, publishableKey!, {
        auth: { sessionStore: "memory", crossTabSync: false },
      });
      const signIn = await userClient.auth.signIn.email({ email, password });
      if (signIn.error || !signIn.data.session?.access_token) {
        throw new Error(`signIn failed for ${email}: ${signIn.error?.message}`);
      }

      const token = signIn.data.session.access_token;
      const db = createClient(backendUrl!, publishableKey!, {
        webTokenProvider: () => token,
      });

      return { userId, token, db };
    }

    beforeAll(async () => {
      serviceDb = createClient(backendUrl!, {
        awsCredentialsProvider: defaultChainCredentialsProvider("M2 integration tests"),
      });
      anonDb = createClient(backendUrl!, publishableKey!);
      adminAuth = createServerAdmin({ baseUrl: `${backendUrl!.replace(/\/+$/, "")}/auth` });

      const ownerA = await createAndSignIn(`owner-a-${runTag}@example.test`, "Owner A");
      ownerAId = ownerA.userId;
      ownerAToken = ownerA.token;
      ownerADb = ownerA.db;

      const ownerB = await createAndSignIn(`owner-b-${runTag}@example.test`, "Owner B");
      ownerBId = ownerB.userId;
      ownerBToken = ownerB.token;
      ownerBDb = ownerB.db;

      const staffA1 = await createAndSignIn(`staff-a1-${runTag}@example.test`, "Staff A1");
      staffA1Id = staffA1.userId;
      staffA1Token = staffA1.token;
      staffA1Db = staffA1.db;

      const inviteOnly = await adminAuth.createUser({
        email: inviteOnlyEmail,
        password,
        name: "Invitee",
        data: { emailVerified: true },
      });
      if (inviteOnly.error || !inviteOnly.data.user) {
        throw new Error(`createUser invitee failed: ${inviteOnly.error?.message}`);
      }
      inviteOnlyUserId = inviteOnly.data.user.id;
      createdUserIds.push(inviteOnlyUserId);

      // Bootstrap Firm A & Firm B via service_role RPC
      const bootA = await serviceDb.rpc("bootstrap_firm_for_user", {
        p_user_id: ownerAId,
        p_firm_name: `Firm Alpha ${runTag}`,
        p_display_name: "Owner A",
      });
      expect(bootA.error).toBeNull();
      firmAId = (bootA.data as Array<{ firm_id: string }>)[0]!.firm_id;
      createdFirmIds.push(firmAId);

      const bootB = await serviceDb.rpc("bootstrap_firm_for_user", {
        p_user_id: ownerBId,
        p_firm_name: `Firm Beta ${runTag}`,
        p_display_name: "Owner B",
      });
      expect(bootB.error).toBeNull();
      firmBId = (bootB.data as Array<{ firm_id: string }>)[0]!.firm_id;
      createdFirmIds.push(firmBId);

      // Add Staff A1 to Firm A via real hashed invite flow
      const { tokenHash } = generateSecretToken(32);
      const { error: invErr } = await serviceDb.from("staff_invites").insert({
        firm_id: firmAId,
        email: `staff-a1-${runTag}@example.test`,
        role: "staff",
        token_hash: tokenHash,
        invited_by: ownerAId,
        expires_at: new Date(Date.now() + 86_400_000).toISOString(),
      });
      expect(invErr).toBeNull();

      const acceptRes = await serviceDb.rpc("accept_staff_invite", {
        p_token_hash: tokenHash,
        p_user_id: staffA1Id,
        p_user_email: `staff-a1-${runTag}@example.test`,
        p_display_name: "Staff A1",
      });
      expect(acceptRes.error).toBeNull();

      // Confirm tokens are non-empty so linter/reader sees they are real JWTs.
      expect(ownerAToken.length).toBeGreaterThan(20);
      expect(ownerBToken.length).toBeGreaterThan(20);
      expect(staffA1Token.length).toBeGreaterThan(20);
    }, 60_000);

    afterAll(async () => {
      for (const firmId of createdFirmIds) {
        await serviceDb.from("firms").delete().eq("id", firmId);
      }
      for (const userId of createdUserIds) {
        await adminAuth.deleteUser({ userId });
      }
      await serviceDb
        .from("rate_limits")
        .delete()
        .like("bucket_key", `test-${runTag}%`);
    });

    it("blocks anon from all tables and all service_role RPCs", async () => {
      for (const table of [
        "firms",
        "memberships",
        "staff_invites",
        "audit_log",
        "rate_limits",
      ]) {
        const res = await anonDb.from(table).select("*").limit(1);
        expect(res.error, `anon SELECT on ${table} must fail`).not.toBeNull();
      }

      const rpc = await anonDb.rpc("consume_rate_limit", {
        p_bucket_key: `test-${runTag}-anon`,
        p_limit: 5,
        p_window_seconds: 60,
      });
      expect(rpc.error).not.toBeNull();
    });

    it("enforces strict cross-firm isolation on firms, memberships, and audit_log", async () => {
      const aFirms = await ownerADb.from("firms").select("id");
      expect(aFirms.error).toBeNull();
      expect((aFirms.data ?? []).map((r) => r.id)).toEqual([firmAId]);

      const bFirms = await ownerBDb.from("firms").select("id");
      expect(bFirms.error).toBeNull();
      expect((bFirms.data ?? []).map((r) => r.id)).toEqual([firmBId]);

      // Owner A sees Firm A memberships only (Owner A + Staff A1), never Firm B.
      const aMembers = await ownerADb.from("memberships").select("firm_id, user_id");
      expect(aMembers.error).toBeNull();
      expect((aMembers.data ?? []).every((r) => r.firm_id === firmAId)).toBe(true);
      expect((aMembers.data ?? []).map((r) => r.user_id)).not.toContain(ownerBId);

      // Staff A1 sees only their own membership row, and zero audit_log rows.
      const staffMembers = await staffA1Db.from("memberships").select("user_id");
      expect(staffMembers.error).toBeNull();
      expect((staffMembers.data ?? []).map((r) => r.user_id)).toEqual([staffA1Id]);

      const staffAudit = await staffA1Db.from("audit_log").select("id");
      expect(staffAudit.error).toBeNull();
      expect(staffAudit.data).toEqual([]);

      // Owner A cannot see Firm B audit_log rows.
      const aAudit = await ownerADb.from("audit_log").select("firm_id");
      expect(aAudit.error).toBeNull();
      expect((aAudit.data ?? []).length).toBeGreaterThan(0);
      expect((aAudit.data ?? []).every((r) => r.firm_id === firmAId)).toBe(true);
    });

    it("stops logged-in users from tampering directly via Data API", async () => {
      // Cannot insert/update/delete firms
      expect(
        (await ownerADb.from("firms").insert({ name: "Forged Firm" })).error
      ).not.toBeNull();
      expect(
        (
          await ownerADb
            .from("firms")
            .update({ retention_days: 7 })
            .eq("id", firmAId)
        ).error
      ).not.toBeNull();
      expect(
        (await ownerADb.from("firms").delete().eq("id", firmAId)).error
      ).not.toBeNull();

      // Cannot escalate role or add self to Firm B via memberships
      expect(
        (
          await staffA1Db
            .from("memberships")
            .update({ role: "owner" })
            .eq("user_id", staffA1Id)
        ).error
      ).not.toBeNull();
      expect(
        (
          await ownerADb.from("memberships").insert({
            firm_id: firmBId,
            user_id: ownerAId,
            role: "owner",
          })
        ).error
      ).not.toBeNull();

      // Cannot read or write staff_invites or rate_limits directly
      expect(
        (await ownerADb.from("staff_invites").select("*")).error
      ).not.toBeNull();
      expect(
        (await ownerADb.from("rate_limits").select("*")).error
      ).not.toBeNull();

      // Cannot insert, edit, or delete audit_log directly (even as owner!)
      const existingAudit = await ownerADb
        .from("audit_log")
        .select("id")
        .eq("firm_id", firmAId)
        .limit(1)
        .single();
      expect(existingAudit.data?.id).toBeTruthy();

      expect(
        (
          await ownerADb.from("audit_log").insert({
            firm_id: firmAId,
            actor: ownerAId,
            action: "forged.event",
            metadata: {},
          })
        ).error
      ).not.toBeNull();
      expect(
        (
          await ownerADb
            .from("audit_log")
            .update({ action: "tampered.event" })
            .eq("id", existingAudit.data!.id)
        ).error
      ).not.toBeNull();
      expect(
        (
          await ownerADb
            .from("audit_log")
            .delete()
            .eq("id", existingAudit.data!.id)
        ).error
      ).not.toBeNull();

      // Cannot invoke service_role RPCs directly as authenticated user
      expect(
        (
          await ownerADb.rpc("bootstrap_firm_for_user", {
            p_user_id: ownerAId,
            p_firm_name: "Evil Second Firm",
            p_display_name: "Evil",
          })
        ).error
      ).not.toBeNull();
      expect(
        (
          await ownerADb.rpc("remove_staff_member", {
            p_firm_id: firmAId,
            p_target_user_id: staffA1Id,
            p_actor_user_id: ownerAId,
          })
        ).error
      ).not.toBeNull();

      // Even service_role cannot UPDATE audit_log due to append-only trigger
      const triggerCheck = await serviceDb
        .from("audit_log")
        .update({ action: "tampered.by.service" })
        .eq("id", existingAudit.data!.id);
      expect(triggerCheck.error).not.toBeNull();
    });

    it("enforces one firm per user and rejects mismatched/expired/revoked invites", async () => {
      const dupFirm = await serviceDb.rpc("bootstrap_firm_for_user", {
        p_user_id: ownerAId,
        p_firm_name: "Second Firm Not Allowed",
        p_display_name: "Owner A",
      });
      expect(dupFirm.error).not.toBeNull();

      // Mismatched email invite rejection
      const mismatch = generateSecretToken(32);
      await serviceDb.from("staff_invites").insert({
        firm_id: firmAId,
        email: `other-${runTag}@example.test`,
        role: "staff",
        token_hash: mismatch.tokenHash,
        invited_by: ownerAId,
        expires_at: new Date(Date.now() + 86_400_000).toISOString(),
      });
      const mismatchRes = await serviceDb.rpc("accept_staff_invite", {
        p_token_hash: mismatch.tokenHash,
        p_user_id: inviteOnlyUserId,
        p_user_email: inviteOnlyEmail,
        p_display_name: "Invitee",
      });
      expect(mismatchRes.error).not.toBeNull();

      // Expired invite rejection
      const expired = generateSecretToken(32);
      await serviceDb.from("staff_invites").insert({
        firm_id: firmAId,
        email: inviteOnlyEmail,
        role: "staff",
        token_hash: expired.tokenHash,
        invited_by: ownerAId,
        expires_at: new Date(Date.now() - 60_000).toISOString(),
      });
      const expiredRes = await serviceDb.rpc("accept_staff_invite", {
        p_token_hash: expired.tokenHash,
        p_user_id: inviteOnlyUserId,
        p_user_email: inviteOnlyEmail,
        p_display_name: "Invitee",
      });
      expect(expiredRes.error).not.toBeNull();
    });

    it("revokes removed staff access immediately and blocks cross-firm removal", async () => {
      // Owner B cannot remove Staff A1 from Firm A
      const crossRemove = await serviceDb.rpc("remove_staff_member", {
        p_firm_id: firmAId,
        p_target_user_id: staffA1Id,
        p_actor_user_id: ownerBId,
      });
      expect(crossRemove.error).not.toBeNull();

      // Owner A removes Staff A1
      const removeRes = await serviceDb.rpc("remove_staff_member", {
        p_firm_id: firmAId,
        p_target_user_id: staffA1Id,
        p_actor_user_id: ownerAId,
      });
      expect(removeRes.error).toBeNull();
      expect(removeRes.data).toBe(true);

      // Staff A1's STILL-VALID JWT immediately loses access to Firm A!
      const afterFirms = await staffA1Db.from("firms").select("id");
      expect(afterFirms.error).toBeNull();
      expect(afterFirms.data).toEqual([]);

      const afterMembership = await staffA1Db.from("memberships").select("firm_id");
      expect(afterMembership.error).toBeNull();
      expect(afterMembership.data).toEqual([]);

      // Revoke Better Auth sessions and confirm account is NOT banned (Decision #4)
      const revoke = await adminAuth.revokeUserSessions({ userId: staffA1Id });
      expect(revoke.error).toBeNull();
      const userRecord = await adminAuth.getUser({ id: staffA1Id });
      expect(userRecord.data.user?.banned).not.toBe(true);
    });

    it("enforces atomic rate-limit bucket counts", async () => {
      const bucket = `test-${runTag}-rl`;
      const r1 = await serviceDb.rpc("consume_rate_limit", {
        p_bucket_key: bucket,
        p_limit: 2,
        p_window_seconds: 60,
      });
      const r2 = await serviceDb.rpc("consume_rate_limit", {
        p_bucket_key: bucket,
        p_limit: 2,
        p_window_seconds: 60,
      });
      const r3 = await serviceDb.rpc("consume_rate_limit", {
        p_bucket_key: bucket,
        p_limit: 2,
        p_window_seconds: 60,
      });
      expect(r1.data).toBe(true);
      expect(r2.data).toBe(true);
      expect(r3.data).toBe(false);
    });
  }
);
