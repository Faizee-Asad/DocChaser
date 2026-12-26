import crypto from "node:crypto";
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
  "M6 integration: manual deletion & retention auto-purge rules",
  () => {
    const runTag = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const password = "TestPassword#2026!";

    let serviceDb: BackendClient;
    let adminAuth: ReturnType<typeof createServerAdmin>;
    const createdUserIds: string[] = [];
    const createdFirmIds: string[] = [];

    let ownerId = "";
    let staffId = "";
    let ownerDb: BackendClient;
    let firmId = "";
    let clientId = "";

    async function createUserAndClient(email: string, name: string) {
      const created = await adminAuth.createUser({
        email,
        password,
        name,
        data: { emailVerified: true },
      });
      createdUserIds.push(created.data.user!.id);
      const authClient = createClient(backendUrl!, publishableKey!, {
        auth: { sessionStore: "memory", crossTabSync: false },
      });
      const signIn = await authClient.auth.signIn.email({ email, password });
      const token = signIn.data.session!.access_token;
      return {
        userId: created.data.user!.id,
        db: createClient(backendUrl!, publishableKey!, {
          webTokenProvider: () => token,
        }),
      };
    }

    async function makeRequestWithFile(opts: {
      title: string;
      status: "completed" | "partial";
      completedDaysAgo?: number;
      expiresDaysAgo?: number;
      softDeleted?: boolean;
    }) {
      const { tokenHash } = generateSecretToken(32);
      const expiresAt = new Date(
        Date.now() + (opts.expiresDaysAgo !== undefined ? -opts.expiresDaysAgo : 30) * 86_400_000
      ).toISOString();
      const created = await serviceDb.rpc("create_request_with_items", {
        p_firm_id: firmId,
        p_client_id: clientId,
        p_actor_user_id: ownerId,
        p_title: opts.title,
        p_due_date: null,
        p_token_hash: tokenHash,
        p_expires_at: expiresAt,
        p_items: [{ label_en: "Doc", label_hi: "दस्तावेज़", required: true }],
      });
      const requestId = (created.data as Array<{ request_id: string }>)[0]!.request_id;
      const item = await serviceDb
        .from("request_items")
        .select("id")
        .eq("request_id", requestId)
        .single();
      const itemId = item.data!.id as string;

      const fileId = crypto.randomUUID();
      await serviceDb.from("files").insert({
        id: fileId,
        request_item_id: itemId,
        firm_id: firmId,
        s3_key: `firms/${firmId}/requests/${requestId}/items/${itemId}/${fileId}.pdf`,
        original_name: "doc.pdf",
        mime: "application/pdf",
        size: 1024,
        uploaded_by_role: "client",
        deleted_at: opts.softDeleted ? new Date().toISOString() : null,
      });

      if (opts.status === "completed") {
        const completedAt = new Date(
          Date.now() - (opts.completedDaysAgo ?? 0) * 86_400_000
        ).toISOString();
        await serviceDb
          .from("requests")
          .update({ status: "completed", completed_at: completedAt })
          .eq("id", requestId);
      } else {
        await serviceDb
          .from("requests")
          .update({ status: "partial" })
          .eq("id", requestId);
      }

      return { requestId, itemId, fileId };
    }

    beforeAll(async () => {
      serviceDb = createClient(backendUrl!, {
        awsCredentialsProvider: defaultChainCredentialsProvider("M6 integration"),
      });
      adminAuth = createServerAdmin({
        baseUrl: `${backendUrl!.replace(/\/+$/, "")}/auth`,
      });

      const owner = await createUserAndClient(`m6-owner-${runTag}@example.test`, "M6 Owner");
      ownerId = owner.userId;
      ownerDb = owner.db;
      const staff = await createUserAndClient(`m6-staff-${runTag}@example.test`, "M6 Staff");
      staffId = staff.userId;

      const boot = await serviceDb.rpc("bootstrap_firm_for_user", {
        p_user_id: ownerId,
        p_firm_name: `M6 Firm ${runTag}`,
        p_display_name: "M6 Owner",
      });
      firmId = (boot.data as Array<{ firm_id: string }>)[0]!.firm_id;
      createdFirmIds.push(firmId);

      await serviceDb.rpc("update_firm_settings", {
        p_firm_id: firmId,
        p_actor_user_id: ownerId,
        p_name: `M6 Firm ${runTag}`,
        p_retention_days: 30,
      });

      const invHash = generateSecretToken(32).tokenHash;
      await serviceDb.from("staff_invites").insert({
        firm_id: firmId,
        email: `m6-staff-${runTag}@example.test`,
        role: "staff",
        token_hash: invHash,
        invited_by: ownerId,
        expires_at: new Date(Date.now() + 86_400_000).toISOString(),
      });
      await serviceDb.rpc("accept_staff_invite", {
        p_token_hash: invHash,
        p_user_id: staffId,
        p_user_email: `m6-staff-${runTag}@example.test`,
        p_display_name: "M6 Staff",
      });

      const c = await serviceDb
        .from("clients")
        .insert({ firm_id: firmId, name: "Retention Client", phone: "+919000000601" })
        .select("id")
        .single();
      clientId = c.data!.id as string;
    }, 60_000);

    afterAll(async () => {
      for (const id of createdFirmIds) {
        await serviceDb.from("requests").delete().eq("firm_id", id);
        await serviceDb.from("firms").delete().eq("id", id);
      }
      for (const uid of createdUserIds) {
        await adminAuth.deleteUser({ userId: uid });
      }
    });

    it("blocks authenticated users from invoking deletion and purge RPCs directly", async () => {
      expect(
        (await ownerDb.rpc("list_files_due_for_purge", { p_batch_limit: 10 })).error
      ).not.toBeNull();
      expect(
        (await ownerDb.rpc("mark_files_purged", { p_file_ids: [] })).error
      ).not.toBeNull();
    });

    it("handles manual single-file delete and owner-only request file purge", async () => {
      const r1 = await makeRequestWithFile({ title: "Manual Single", status: "completed", completedDaysAgo: 1 });
      const del = await serviceDb.rpc("mark_file_deleted_and_purged", {
        p_firm_id: firmId,
        p_request_id: r1.requestId,
        p_file_id: r1.fileId,
        p_actor_user_id: staffId,
      });
      expect(del.error).toBeNull();
      expect((del.data as Array<{ item_status: string; request_status: string }>)[0]).toEqual({
        item_id: r1.itemId,
        item_status: "pending",
        request_status: "pending",
      });

      const r2 = await makeRequestWithFile({ title: "Owner Purge", status: "completed", completedDaysAgo: 1 });
      // Staff cannot bulk-purge all files on a request
      const staffPurge = await serviceDb.rpc("mark_request_files_purged_by_owner", {
        p_firm_id: firmId,
        p_request_id: r2.requestId,
        p_actor_user_id: staffId,
        p_purged_count: 1,
      });
      expect(staffPurge.error).not.toBeNull();

      // Owner CAN bulk-purge: revokes link, marks purged, keeps request row intact
      const ownerPurge = await serviceDb.rpc("mark_request_files_purged_by_owner", {
        p_firm_id: firmId,
        p_request_id: r2.requestId,
        p_actor_user_id: ownerId,
        p_purged_count: 1,
      });
      expect(ownerPurge.error).toBeNull();
      expect(ownerPurge.data).toBe(1);

      const keptReq = await serviceDb
        .from("requests")
        .select("id, revoked_at")
        .eq("id", r2.requestId)
        .single();
      expect(keptReq.data?.id).toBe(r2.requestId);
      expect(keptReq.data?.revoked_at).not.toBeNull();
    });

    it("selects only files due for retention purge (completed & expired-incomplete) and skips active ones", async () => {
      const dueCompleted = await makeRequestWithFile({
        title: "Due Completed",
        status: "completed",
        completedDaysAgo: 31,
      });
      const dueRejectedSoftDeleted = await makeRequestWithFile({
        title: "Due Rejected Soft Deleted",
        status: "completed",
        completedDaysAgo: 31,
        softDeleted: true,
      });
      const dueIncompleteExpired = await makeRequestWithFile({
        title: "Due Expired Incomplete",
        status: "partial",
        expiresDaysAgo: 31,
      });
      const keepRecent = await makeRequestWithFile({
        title: "Keep Recent Completed",
        status: "completed",
        completedDaysAgo: 10,
      });

      const dueRes = await serviceDb.rpc("list_files_due_for_purge", {
        p_batch_limit: 500,
      });
      expect(dueRes.error).toBeNull();
      const dueIds = ((dueRes.data ?? []) as Array<{ file_id: string }>).map(
        (r) => r.file_id
      );

      expect(dueIds).toContain(dueCompleted.fileId);
      expect(dueIds).toContain(dueRejectedSoftDeleted.fileId);
      expect(dueIds).toContain(dueIncompleteExpired.fileId);
      expect(dueIds).not.toContain(keepRecent.fileId);

      const markRes = await serviceDb.rpc("mark_files_purged", {
        p_file_ids: [
          dueCompleted.fileId,
          dueRejectedSoftDeleted.fileId,
          dueIncompleteExpired.fileId,
        ],
        p_actor: "system:auto-delete",
      });
      expect(markRes.error).toBeNull();
      expect(markRes.data).toBe(3);

      // Audit log records auto_purged
      const auditRes = await serviceDb
        .from("audit_log")
        .select("actor, action")
        .eq("firm_id", firmId)
        .eq("action", "files.auto_purged")
        .limit(1)
        .single();
      expect(auditRes.data?.actor).toBe("system:auto-delete");
    });
  }
);
