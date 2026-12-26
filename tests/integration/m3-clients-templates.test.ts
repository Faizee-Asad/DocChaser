import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type BackendClient } from "@aws-amplifygen3/backend-client-js";
import {
  createServerAdmin,
  defaultChainCredentialsProvider,
} from "@aws-amplifygen3/auth-js/server";

const backendUrl = process.env.AMPLIFY_BACKEND_URL;
const publishableKey = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY;
const shouldRun = Boolean(backendUrl && publishableKey);

describe.skipIf(!shouldRun)(
  "M3 integration: clients, templates, defaults & direct Data API hardening",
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
    let ownerBId = "";
    let ownerBDb: BackendClient;
    let firmBId = "";

    let clientAId = "";
    let templateAId = "";
    let templateBId = "";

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
        awsCredentialsProvider: defaultChainCredentialsProvider("M3 integration"),
      });
      anonDb = createClient(backendUrl!, publishableKey!);
      adminAuth = createServerAdmin({
        baseUrl: `${backendUrl!.replace(/\/+$/, "")}/auth`,
      });

      const a = await createUserAndClient(`m3-a-${runTag}@example.test`, "M3 A");
      ownerAId = a.userId;
      ownerADb = a.db;
      const b = await createUserAndClient(`m3-b-${runTag}@example.test`, "M3 B");
      ownerBId = b.userId;
      ownerBDb = b.db;

      const bootA = await serviceDb.rpc("bootstrap_firm_for_user", {
        p_user_id: ownerAId,
        p_firm_name: `M3 Firm A ${runTag}`,
        p_display_name: "Owner A",
      });
      expect(bootA.error).toBeNull();
      firmAId = (bootA.data as Array<{ firm_id: string }>)[0]!.firm_id;
      createdFirmIds.push(firmAId);

      const bootB = await serviceDb.rpc("bootstrap_firm_for_user", {
        p_user_id: ownerBId,
        p_firm_name: `M3 Firm B ${runTag}`,
        p_display_name: "Owner B",
      });
      expect(bootB.error).toBeNull();
      firmBId = (bootB.data as Array<{ firm_id: string }>)[0]!.firm_id;
      createdFirmIds.push(firmBId);

      const clientRes = await serviceDb
        .from("clients")
        .insert({
          firm_id: firmAId,
          name: "Client Alpha",
          phone: "+919000000901",
          notes: "demo",
        })
        .select("id")
        .single();
      expect(clientRes.error).toBeNull();
      clientAId = clientRes.data!.id as string;
    }, 60_000);

    afterAll(async () => {
      for (const firmId of createdFirmIds) {
        await serviceDb.from("firms").delete().eq("id", firmId);
      }
      for (const userId of createdUserIds) {
        await adminAuth.deleteUser({ userId });
      }
    });

    it("automatically seeds ITR (8 items) and GST (6 items) defaults idempotently", async () => {
      const aTpls = await ownerADb
        .from("templates")
        .select("id, name")
        .order("name", { ascending: true });
      expect(aTpls.error).toBeNull();
      expect(aTpls.data).toHaveLength(2);

      const itr = aTpls.data!.find((t) => (t.name as string).startsWith("ITR"));
      const gst = aTpls.data!.find((t) => (t.name as string).startsWith("GST"));
      expect(itr).toBeTruthy();
      expect(gst).toBeTruthy();
      templateAId = itr!.id as string;

      const itrItems = await ownerADb
        .from("template_items")
        .select("id, label_en, required")
        .eq("template_id", templateAId);
      expect(itrItems.data).toHaveLength(8);

      const gstItems = await ownerADb
        .from("template_items")
        .select("id")
        .eq("template_id", gst!.id as string);
      expect(gstItems.data).toHaveLength(6);

      // Re-running seed RPC must be a no-op (0 templates added)
      const reseed = await serviceDb.rpc("seed_default_templates_for_firm", {
        p_firm_id: firmAId,
        p_actor_user_id: ownerAId,
      });
      expect(reseed.error).toBeNull();
      expect(reseed.data).toBe(0);

      const bTpls = await ownerBDb.from("templates").select("id");
      expect(bTpls.data).toHaveLength(2);
      templateBId = bTpls.data![0]!.id as string;
    });

    it("blocks anon and enforces cross-firm isolation on clients and templates", async () => {
      for (const table of ["clients", "templates", "template_items"]) {
        expect((await anonDb.from(table).select("*").limit(1)).error).not.toBeNull();
      }

      // Firm B cannot see Firm A's client or template items
      const bClients = await ownerBDb.from("clients").select("id");
      expect(bClients.error).toBeNull();
      expect((bClients.data ?? []).map((r) => r.id)).not.toContain(clientAId);

      const bSeesATpl = await ownerBDb
        .from("templates")
        .select("id")
        .eq("id", templateAId);
      expect(bSeesATpl.data).toEqual([]);

      const bSeesAItems = await ownerBDb
        .from("template_items")
        .select("id")
        .eq("template_id", templateAId);
      expect(bSeesAItems.data).toEqual([]);
    });

    it("stops direct Data API writes and cross-firm composite FK links", async () => {
      expect(
        (
          await ownerADb.from("clients").insert({
            firm_id: firmAId,
            name: "Direct Insert Blocked",
            phone: "+919000000999",
          })
        ).error
      ).not.toBeNull();
      expect(
        (
          await ownerADb
            .from("clients")
            .update({ name: "Hacked" })
            .eq("id", clientAId)
        ).error
      ).not.toBeNull();
      expect(
        (await ownerADb.from("clients").delete().eq("id", clientAId)).error
      ).not.toBeNull();
      expect(
        (
          await ownerADb
            .from("templates")
            .insert({ firm_id: firmAId, name: "Forged Template" })
        ).error
      ).not.toBeNull();
      expect(
        (
          await ownerADb
            .from("template_items")
            .delete()
            .eq("template_id", templateAId)
        ).error
      ).not.toBeNull();

      // Authenticated user cannot invoke service_role RPCs directly
      expect(
        (
          await ownerADb.rpc("replace_template_items", {
            p_template_id: templateAId,
            p_firm_id: firmAId,
            p_actor_user_id: ownerAId,
            p_name: "Direct RPC",
            p_items: [{ label_en: "X", label_hi: "X", required: true }],
          })
        ).error
      ).not.toBeNull();

      // Composite FK blocks even service_role from attaching Firm A item to Firm B template
      const crossFk = await serviceDb.from("template_items").insert({
        template_id: templateBId,
        firm_id: firmAId,
        label_en: "Cross Firm",
        label_hi: "क्रॉस फर्म",
        required: true,
        sort_order: 0,
      });
      expect(crossFk.error).not.toBeNull();
    });

    it("reorders items atomically and rejects cross-firm edits", async () => {
      const crossEdit = await serviceDb.rpc("replace_template_items", {
        p_template_id: templateAId,
        p_firm_id: firmBId,
        p_actor_user_id: ownerBId,
        p_name: "Hijack",
        p_items: [{ label_en: "Bad", label_hi: "खराब", required: true }],
      });
      expect(crossEdit.error).not.toBeNull();

      const validEdit = await serviceDb.rpc("replace_template_items", {
        p_template_id: templateAId,
        p_firm_id: firmAId,
        p_actor_user_id: ownerAId,
        p_name: "ITR — Custom Order",
        p_items: [
          { label_en: "PAN Card", label_hi: "पैन कार्ड", required: true },
          { label_en: "Form 16", label_hi: "फॉर्म 16", required: false },
        ],
      });
      expect(validEdit.error).toBeNull();

      const updatedItems = await ownerADb
        .from("template_items")
        .select("label_en, required, sort_order")
        .eq("template_id", templateAId)
        .order("sort_order", { ascending: true });
      expect(updatedItems.data).toEqual([
        { label_en: "PAN Card", required: true, sort_order: 0 },
        { label_en: "Form 16", required: false, sort_order: 1 },
      ]);
    });
  }
);
