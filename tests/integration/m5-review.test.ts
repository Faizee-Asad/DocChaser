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

describe.skipIf(!shouldRun)("M5 integration: item review & completed_at transitions", () => {
  const runTag = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const password = "TestPassword#2026!";

  let serviceDb: BackendClient;
  let adminAuth: ReturnType<typeof createServerAdmin>;
  const createdUserIds: string[] = [];
  const createdFirmIds: string[] = [];

  let ownerAId = "";
  let ownerADb: BackendClient;
  let firmAId = "";
  let ownerBId = "";
  let firmBId = "";
  let requestAId = "";
  let itemA1Id = "";
  let itemA2Id = "";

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

  beforeAll(async () => {
    serviceDb = createClient(backendUrl!, {
      awsCredentialsProvider: defaultChainCredentialsProvider("M5 integration"),
    });
    adminAuth = createServerAdmin({
      baseUrl: `${backendUrl!.replace(/\/+$/, "")}/auth`,
    });

    const a = await createUserAndClient(`m5-a-${runTag}@example.test`, "M5 A");
    ownerAId = a.userId;
    ownerADb = a.db;
    const b = await createUserAndClient(`m5-b-${runTag}@example.test`, "M5 B");
    ownerBId = b.userId;

    const bootA = await serviceDb.rpc("bootstrap_firm_for_user", {
      p_user_id: ownerAId,
      p_firm_name: `M5 Firm A ${runTag}`,
      p_display_name: "Owner A",
    });
    firmAId = (bootA.data as Array<{ firm_id: string }>)[0]!.firm_id;
    createdFirmIds.push(firmAId);

    const bootB = await serviceDb.rpc("bootstrap_firm_for_user", {
      p_user_id: ownerBId,
      p_firm_name: `M5 Firm B ${runTag}`,
      p_display_name: "Owner B",
    });
    firmBId = (bootB.data as Array<{ firm_id: string }>)[0]!.firm_id;
    createdFirmIds.push(firmBId);

    const cA = await serviceDb
      .from("clients")
      .insert({ firm_id: firmAId, name: "Client A", phone: "+919000000701" })
      .select("id")
      .single();

    const reqRes = await serviceDb.rpc("create_request_with_items", {
      p_firm_id: firmAId,
      p_client_id: cA.data!.id,
      p_actor_user_id: ownerAId,
      p_title: "GST Return",
      p_due_date: "2026-12-20",
      p_token_hash: generateSecretToken(32).tokenHash,
      p_expires_at: new Date(Date.now() + 30 * 86_400_000).toISOString(),
      p_items: [
        { label_en: "Sales", label_hi: "बिक्री", required: true },
        { label_en: "Purchase", label_hi: "खरीद", required: true },
      ],
    });
    requestAId = (reqRes.data as Array<{ request_id: string }>)[0]!.request_id;
    const items = await serviceDb
      .from("request_items")
      .select("id")
      .eq("request_id", requestAId)
      .order("sort_order", { ascending: true });
    itemA1Id = items.data![0]!.id as string;
    itemA2Id = items.data![1]!.id as string;
  }, 60_000);

  afterAll(async () => {
    for (const firmId of createdFirmIds) {
      await serviceDb.from("requests").delete().eq("firm_id", firmId);
      await serviceDb.from("firms").delete().eq("id", firmId);
    }
    for (const userId of createdUserIds) {
      await adminAuth.deleteUser({ userId });
    }
  });

  it("blocks direct RPC call and cross-firm item review", async () => {
    const direct = await ownerADb.rpc("review_request_item", {
      p_firm_id: firmAId,
      p_request_id: requestAId,
      p_item_id: itemA1Id,
      p_actor_user_id: ownerAId,
      p_decision: "approved",
      p_reject_reason: null,
    });
    expect(direct.error).not.toBeNull();

    const cross = await serviceDb.rpc("review_request_item", {
      p_firm_id: firmBId,
      p_request_id: requestAId,
      p_item_id: itemA1Id,
      p_actor_user_id: ownerBId,
      p_decision: "approved",
      p_reject_reason: null,
    });
    expect(cross.error).not.toBeNull();
  });

  it("completes on approving all required items and reverts to partial on rejection", async () => {
    // Reject without reason must fail
    const noReason = await serviceDb.rpc("review_request_item", {
      p_firm_id: firmAId,
      p_request_id: requestAId,
      p_item_id: itemA1Id,
      p_actor_user_id: ownerAId,
      p_decision: "rejected",
      p_reject_reason: "no",
    });
    expect(noReason.error).not.toBeNull();

    // Approve both -> completed & completed_at populated
    const a1 = await serviceDb.rpc("review_request_item", {
      p_firm_id: firmAId,
      p_request_id: requestAId,
      p_item_id: itemA1Id,
      p_actor_user_id: ownerAId,
      p_decision: "approved",
      p_reject_reason: null,
    });
    expect((a1.data as Array<{ request_status: string }>)[0]!.request_status).toBe(
      "partial"
    );

    const a2 = await serviceDb.rpc("review_request_item", {
      p_firm_id: firmAId,
      p_request_id: requestAId,
      p_item_id: itemA2Id,
      p_actor_user_id: ownerAId,
      p_decision: "approved",
      p_reject_reason: null,
    });
    const completedRow = (
      a2.data as Array<{ request_status: string; completed_at: string | null }>
    )[0]!;
    expect(completedRow.request_status).toBe("completed");
    expect(completedRow.completed_at).not.toBeNull();

    // Reject item 1 -> back to partial, completed_at cleared!
    const rej = await serviceDb.rpc("review_request_item", {
      p_firm_id: firmAId,
      p_request_id: requestAId,
      p_item_id: itemA1Id,
      p_actor_user_id: ownerAId,
      p_decision: "rejected",
      p_reject_reason: "Missing GSTIN header on page 2",
    });
    const rejectedRow = (
      rej.data as Array<{
        request_status: string;
        completed_at: string | null;
        reject_reason: string;
      }>
    )[0]!;
    expect(rejectedRow.request_status).toBe("partial");
    expect(rejectedRow.completed_at).toBeNull();
    expect(rejectedRow.reject_reason).toBe("Missing GSTIN header on page 2");

    // Staff upload clears rejection and returns to submitted
    const pId = crypto.randomUUID();
    const fId = crypto.randomUUID();
    await serviceDb.from("pending_uploads").insert({
      id: pId,
      firm_id: firmAId,
      request_id: requestAId,
      request_item_id: itemA1Id,
      s3_temp_key: `pending/${pId}.pdf`,
      original_name: "sales-fixed.pdf",
      declared_mime: "application/pdf",
      declared_size: 1200,
      uploaded_by_role: "staff",
      expires_at: new Date(Date.now() + 300_000).toISOString(),
    });
    const staffUp = await serviceDb.rpc("finalize_verified_upload", {
      p_pending_upload_id: pId,
      p_file_id: fId,
      p_s3_key: `firms/${firmAId}/requests/${requestAId}/items/${itemA1Id}/${fId}.pdf`,
      p_verified_mime: "application/pdf",
      p_verified_size: 1200,
      p_actor: ownerAId,
    });
    expect(
      (staffUp.data as Array<{ request_status: string }>)[0]!.request_status
    ).toBe("submitted");
  });
});
