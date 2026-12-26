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
  "M4 integration: requests, files, direct Data API tampering & soft-delete",
  () => {
    const runTag = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const password = "TestPassword#2026!";

    let serviceDb: BackendClient;
    let anonDb: BackendClient;
    let adminAuth: ReturnType<typeof createServerAdmin>;

    const createdUserIds: string[] = [];
    const createdFirmIds: string[] = [];

    let ownerAId = "";
    let ownerADb: BackendClient;
    let firmAId = "";
    let clientAId = "";

    let ownerBId = "";
    let ownerBDb: BackendClient;
    let firmBId = "";
    let clientBId = "";

    let requestAId = "";
    let itemA1Id = "";
    let itemA2Id = "";
    let tokenAHash = "";

    async function createUserAndClient(email: string, name: string) {
      const created = await adminAuth.createUser({
        email,
        password,
        name,
        data: { emailVerified: true },
      });
      if (created.error || !created.data.user) {
        throw new Error(`createUser failed: ${created.error?.message}`);
      }
      createdUserIds.push(created.data.user.id);

      const authClient = createClient(backendUrl!, publishableKey!, {
        auth: { sessionStore: "memory", crossTabSync: false },
      });
      const signIn = await authClient.auth.signIn.email({ email, password });
      if (signIn.error || !signIn.data.session?.access_token) {
        throw new Error(`signIn failed: ${signIn.error?.message}`);
      }
      const token = signIn.data.session.access_token;
      return {
        userId: created.data.user.id,
        db: createClient(backendUrl!, publishableKey!, {
          webTokenProvider: () => token,
        }),
      };
    }

    beforeAll(async () => {
      serviceDb = createClient(backendUrl!, {
        awsCredentialsProvider: defaultChainCredentialsProvider("M4 integration"),
      });
      anonDb = createClient(backendUrl!, publishableKey!);
      adminAuth = createServerAdmin({
        baseUrl: `${backendUrl!.replace(/\/+$/, "")}/auth`,
      });

      const a = await createUserAndClient(`m4-a-${runTag}@example.test`, "M4 A");
      ownerAId = a.userId;
      ownerADb = a.db;
      const b = await createUserAndClient(`m4-b-${runTag}@example.test`, "M4 B");
      ownerBId = b.userId;
      ownerBDb = b.db;

      const bootA = await serviceDb.rpc("bootstrap_firm_for_user", {
        p_user_id: ownerAId,
        p_firm_name: `M4 Firm A ${runTag}`,
        p_display_name: "Owner A",
      });
      firmAId = (bootA.data as Array<{ firm_id: string }>)[0]!.firm_id;
      createdFirmIds.push(firmAId);

      const bootB = await serviceDb.rpc("bootstrap_firm_for_user", {
        p_user_id: ownerBId,
        p_firm_name: `M4 Firm B ${runTag}`,
        p_display_name: "Owner B",
      });
      firmBId = (bootB.data as Array<{ firm_id: string }>)[0]!.firm_id;
      createdFirmIds.push(firmBId);

      const cA = await serviceDb
        .from("clients")
        .insert({ firm_id: firmAId, name: "Client A", phone: "+919000000801" })
        .select("id")
        .single();
      clientAId = cA.data!.id as string;

      const cB = await serviceDb
        .from("clients")
        .insert({ firm_id: firmBId, name: "Client B", phone: "+919000000802" })
        .select("id")
        .single();
      clientBId = cB.data!.id as string;

      const { tokenHash } = generateSecretToken(32);
      tokenAHash = tokenHash;
      const createdReq = await serviceDb.rpc("create_request_with_items", {
        p_firm_id: firmAId,
        p_client_id: clientAId,
        p_actor_user_id: ownerAId,
        p_title: "ITR FY 2025-26",
        p_due_date: "2026-12-31",
        p_token_hash: tokenAHash,
        p_expires_at: new Date(Date.now() + 30 * 86_400_000).toISOString(),
        p_items: [
          { label_en: "Form 16", label_hi: "फॉर्म 16", required: true },
          { label_en: "PAN Card", label_hi: "पैन कार्ड", required: true },
          { label_en: "Masked Aadhaar", label_hi: "मास्क्ड आधार", required: false },
        ],
      });
      expect(createdReq.error).toBeNull();
      requestAId = (createdReq.data as Array<{ request_id: string }>)[0]!.request_id;

      const items = await serviceDb
        .from("request_items")
        .select("id, label_en")
        .eq("request_id", requestAId)
        .order("sort_order", { ascending: true });
      itemA1Id = items.data![0]!.id as string;
      itemA2Id = items.data![1]!.id as string;
    }, 60_000);

    afterAll(async () => {
      // Remove requests before firms because client_id FK is ON DELETE RESTRICT.
      for (const firmId of createdFirmIds) {
        await serviceDb.from("requests").delete().eq("firm_id", firmId);
        await serviceDb.from("firms").delete().eq("id", firmId);
      }
      for (const userId of createdUserIds) {
        await adminAuth.deleteUser({ userId });
      }
    });

    it("blocks anon and hides token_hash, s3_key, and pending_uploads from authenticated users", async () => {
      for (const table of ["requests", "request_items", "files", "pending_uploads"]) {
        expect((await anonDb.from(table).select("*").limit(1)).error).not.toBeNull();
      }

      // Column-level SELECT blocks token_hash on requests and s3_key on files!
      expect(
        (await ownerADb.from("requests").select("token_hash").eq("id", requestAId)).error
      ).not.toBeNull();
      expect(
        (await ownerADb.from("files").select("s3_key")).error
      ).not.toBeNull();
      expect(
        (await ownerADb.from("pending_uploads").select("*")).error
      ).not.toBeNull();

      // Safe columns ARE readable strictly within Firm A, invisible to Firm B
      const aSafe = await ownerADb
        .from("requests")
        .select("id, status, title")
        .eq("id", requestAId);
      expect(aSafe.error).toBeNull();
      expect(aSafe.data).toHaveLength(1);

      const bSeesA = await ownerBDb
        .from("requests")
        .select("id")
        .eq("id", requestAId);
      expect(bSeesA.error).toBeNull();
      expect(bSeesA.data).toEqual([]);
    });

    it("blocks logged-in users from setting request status, inserting files rows, or calling RPCs", async () => {
      // Cannot set request status to completed by hand via Data API
      expect(
        (
          await ownerADb
            .from("requests")
            .update({ status: "completed" })
            .eq("id", requestAId)
        ).error
      ).not.toBeNull();

      // Cannot insert files rows directly via Data API
      expect(
        (
          await ownerADb.from("files").insert({
            request_item_id: itemA1Id,
            firm_id: firmAId,
            s3_key: `forged/${runTag}.pdf`,
            original_name: "forged.pdf",
            mime: "application/pdf",
            size: 100,
          })
        ).error
      ).not.toBeNull();

      // Cannot update request_items status directly
      expect(
        (
          await ownerADb
            .from("request_items")
            .update({ status: "approved" })
            .eq("id", itemA1Id)
        ).error
      ).not.toBeNull();

      // Cannot call service_role RPCs directly
      expect(
        (
          await ownerADb.rpc("recompute_request_status", {
            p_request_id: requestAId,
            p_firm_id: firmAId,
          })
        ).error
      ).not.toBeNull();
      expect(
        (
          await ownerADb.rpc("revoke_request_token", {
            p_request_id: requestAId,
            p_firm_id: firmAId,
            p_actor_user_id: ownerAId,
          })
        ).error
      ).not.toBeNull();

      // Composite FK blocks even service_role from creating Firm A request for Firm B client
      const crossClientReq = await serviceDb.rpc("create_request_with_items", {
        p_firm_id: firmAId,
        p_client_id: clientBId,
        p_actor_user_id: ownerAId,
        p_title: "Cross Firm Client",
        p_due_date: null,
        p_token_hash: generateSecretToken(32).tokenHash,
        p_expires_at: new Date(Date.now() + 86_400_000).toISOString(),
        p_items: [{ label_en: "X", label_hi: "X", required: true }],
      });
      expect(crossClientReq.error).not.toBeNull();
    });

    it("transitions request status accurately and soft-deletes rejected files on re-upload", async () => {
      // Upload required item 1 -> status becomes partial
      const p1 = crypto.randomUUID();
      const f1 = crypto.randomUUID();
      await serviceDb.from("pending_uploads").insert({
        id: p1,
        firm_id: firmAId,
        request_id: requestAId,
        request_item_id: itemA1Id,
        s3_temp_key: `pending/${p1}.pdf`,
        original_name: "form16.pdf",
        declared_mime: "application/pdf",
        declared_size: 2048,
        uploaded_by_role: "client",
        expires_at: new Date(Date.now() + 300_000).toISOString(),
      });
      const r1 = await serviceDb.rpc("finalize_verified_upload", {
        p_pending_upload_id: p1,
        p_file_id: f1,
        p_s3_key: `firms/${firmAId}/requests/${requestAId}/items/${itemA1Id}/${f1}.pdf`,
        p_verified_mime: "application/pdf",
        p_verified_size: 2048,
        p_actor: "client",
      });
      expect(r1.error).toBeNull();
      expect((r1.data as Array<{ request_status: string }>)[0]!.request_status).toBe(
        "partial"
      );

      // Upload required item 2 -> all required uploaded -> status becomes submitted
      const p2 = crypto.randomUUID();
      const f2 = crypto.randomUUID();
      await serviceDb.from("pending_uploads").insert({
        id: p2,
        firm_id: firmAId,
        request_id: requestAId,
        request_item_id: itemA2Id,
        s3_temp_key: `pending/${p2}.jpg`,
        original_name: "pan.jpg",
        declared_mime: "image/jpeg",
        declared_size: 4096,
        uploaded_by_role: "client",
        expires_at: new Date(Date.now() + 300_000).toISOString(),
      });
      const r2 = await serviceDb.rpc("finalize_verified_upload", {
        p_pending_upload_id: p2,
        p_file_id: f2,
        p_s3_key: `firms/${firmAId}/requests/${requestAId}/items/${itemA2Id}/${f2}.jpg`,
        p_verified_mime: "image/jpeg",
        p_verified_size: 4096,
        p_actor: "client",
      });
      expect((r2.data as Array<{ request_status: string }>)[0]!.request_status).toBe(
        "submitted"
      );

      // Simulate item 1 rejected -> request returns to partial
      await serviceDb
        .from("request_items")
        .update({ status: "rejected", reject_reason: "Blurry scan" })
        .eq("id", itemA1Id);
      const afterReject = await serviceDb.rpc("recompute_request_status", {
        p_request_id: requestAId,
        p_firm_id: firmAId,
      });
      expect(afterReject.data).toBe("partial");

      // Re-upload item 1 -> old file f1 is soft-deleted (deleted_at set, purged_at null)
      const p3 = crypto.randomUUID();
      const f3 = crypto.randomUUID();
      await serviceDb.from("pending_uploads").insert({
        id: p3,
        firm_id: firmAId,
        request_id: requestAId,
        request_item_id: itemA1Id,
        s3_temp_key: `pending/${p3}.pdf`,
        original_name: "form16-clear.pdf",
        declared_mime: "application/pdf",
        declared_size: 3000,
        uploaded_by_role: "client",
        expires_at: new Date(Date.now() + 300_000).toISOString(),
      });
      const r3 = await serviceDb.rpc("finalize_verified_upload", {
        p_pending_upload_id: p3,
        p_file_id: f3,
        p_s3_key: `firms/${firmAId}/requests/${requestAId}/items/${itemA1Id}/${f3}.pdf`,
        p_verified_mime: "application/pdf",
        p_verified_size: 3000,
        p_actor: "client",
      });
      expect((r3.data as Array<{ request_status: string }>)[0]!.request_status).toBe(
        "submitted"
      );

      const oldFile = await serviceDb
        .from("files")
        .select("deleted_at, purged_at")
        .eq("id", f1)
        .single();
      expect(oldFile.data?.deleted_at).not.toBeNull();
      expect(oldFile.data?.purged_at).toBeNull();
    });

    it("rotates and revokes secret link tokens cleanly", async () => {
      const nextHash = generateSecretToken(32).tokenHash;
      const newExpiry = new Date(Date.now() + 30 * 86_400_000).toISOString();
      const rot = await serviceDb.rpc("rotate_request_token", {
        p_request_id: requestAId,
        p_firm_id: firmAId,
        p_actor_user_id: ownerAId,
        p_new_token_hash: nextHash,
        p_new_expires_at: newExpiry,
        p_is_reminder: true,
      });
      expect(rot.error).toBeNull();

      const oldLookup = await serviceDb
        .from("requests")
        .select("id")
        .eq("token_hash", tokenAHash)
        .maybeSingle();
      expect(oldLookup.data).toBeNull();

      const rev = await serviceDb.rpc("revoke_request_token", {
        p_request_id: requestAId,
        p_firm_id: firmAId,
        p_actor_user_id: ownerAId,
      });
      expect(rev.data).toBe(true);
    });
  }
);
