/**
 * DocChaser — Fake Demo Seed Script (Local / Non-Production Only)
 *
 * Usage (PowerShell):
 *   $env:ALLOW_DEMO_SEED = "true"
 *   $env:AMPLIFY_BACKEND_URL = "http://localhost:3001"
 *   $env:AMPLIFY_BACKEND_PUBLISHABLE_KEY = "hpk_v1.local"
 *   npm run seed:demo
 *
 * Safety guards:
 *   - Refuses to run when NODE_ENV === "production".
 *   - Refuses to run unless ALLOW_DEMO_SEED === "true".
 *   - Refuses non-loopback backend URLs unless ALLOW_DEMO_SEED_REMOTE === "true".
 *
 * All seeded people, phones, and firms are strictly fictional demo data.
 */

import { createClient } from "@aws-amplifygen3/backend-client-js";
import {
  createServerAdmin,
  defaultChainCredentialsProvider,
} from "@aws-amplifygen3/auth-js/server";
import crypto from "node:crypto";

if (process.env.NODE_ENV === "production") {
  console.error("Refusing to seed demo data when NODE_ENV=production.");
  process.exit(1);
}

if (process.env.ALLOW_DEMO_SEED !== "true") {
  console.error("Refusing to seed demo data. Set ALLOW_DEMO_SEED=true explicitly.");
  process.exit(1);
}

const backendUrl = (process.env.AMPLIFY_BACKEND_URL || "http://localhost:3001").replace(
  /\/+$/,
  ""
);

const parsedUrl = new URL(backendUrl);
const isLoopback =
  parsedUrl.hostname === "localhost" ||
  parsedUrl.hostname === "127.0.0.1" ||
  parsedUrl.hostname === "::1";

if (!isLoopback && process.env.ALLOW_DEMO_SEED_REMOTE !== "true") {
  console.error(
    `Refusing to seed non-loopback backend (${parsedUrl.hostname}). Set ALLOW_DEMO_SEED_REMOTE=true only for a disposable demo environment.`
  );
  process.exit(1);
}

const DEMO_OWNER = {
  email: "owner.demo@docchaser.test",
  password: "DemoOwner#2026!",
  name: "CA Rajesh Mehta (Demo)",
};

const DEMO_STAFF = {
  email: "staff.demo@docchaser.test",
  password: "DemoStaff#2026!",
  name: "Priya Nair (Demo)",
};

const DEMO_FIRM_NAME = "Mehta & Associates (Demo)";

const DEMO_CLIENTS = [
  {
    name: "Aarav Kulkarni (Demo)",
    phone: "+919000000101",
    notes: "Fictional salaried ITR client",
  },
  {
    name: "Bhavna Traders Pvt Ltd (Demo)",
    phone: "+919000000102",
    notes: "Fictional monthly GST client",
  },
  {
    name: "Chetan Desai (Demo)",
    phone: "+919000000103",
    notes: "Fictional quarterly GST client",
  },
  {
    name: "Deepa Joshi (Demo)",
    phone: "+919000000104",
    notes: "Fictional salaried ITR client (prefers Hindi link)",
  },
  {
    name: "Kiran Patel Consultancy (Demo)",
    phone: "+919000000105",
    notes: "Fictional GST + ITR client",
  },
];

async function ensureUser(adminAuth, spec) {
  const existing = await adminAuth.listUsers({
    search: { field: "email", value: spec.email, operator: "starts_with" },
    limit: 10,
  });
  const match = (existing.data?.users ?? []).find(
    (u) => (u.email || "").toLowerCase() === spec.email.toLowerCase()
  );
  if (match) {
    return match.id;
  }

  const created = await adminAuth.createUser({
    email: spec.email,
    password: spec.password,
    name: spec.name,
    data: { emailVerified: true },
  });
  if (created.error || !created.data.user) {
    throw new Error(`Could not create ${spec.email}: ${created.error?.message}`);
  }
  return created.data.user.id;
}

async function main() {
  const adminAuth = createServerAdmin({ baseUrl: `${backendUrl}/auth` });
  const serviceDb = createClient(backendUrl, {
    awsCredentialsProvider: defaultChainCredentialsProvider("seed-demo"),
  });

  const ownerId = await ensureUser(adminAuth, DEMO_OWNER);
  const staffId = await ensureUser(adminAuth, DEMO_STAFF);

  // Check if owner already belongs to a firm
  let firmId = null;
  const existingMembership = await serviceDb
    .from("memberships")
    .select("firm_id")
    .eq("user_id", ownerId)
    .maybeSingle();

  if (existingMembership.data?.firm_id) {
    firmId = existingMembership.data.firm_id;
  } else {
    const boot = await serviceDb.rpc("bootstrap_firm_for_user", {
      p_user_id: ownerId,
      p_firm_name: DEMO_FIRM_NAME,
      p_display_name: DEMO_OWNER.name,
    });
    if (boot.error || !boot.data?.[0]?.firm_id) {
      throw new Error(`bootstrap_firm_for_user failed: ${boot.error?.message}`);
    }
    firmId = boot.data[0].firm_id;
  }

  // Ensure default templates exist (idempotent)
  await serviceDb.rpc("seed_default_templates_for_firm", {
    p_firm_id: firmId,
    p_actor_user_id: ownerId,
  });

  // Add staff member if not yet in firm
  const staffMembership = await serviceDb
    .from("memberships")
    .select("firm_id")
    .eq("user_id", staffId)
    .maybeSingle();

  if (!staffMembership.data?.firm_id) {
    const tokenHash = crypto
      .createHash("sha256")
      .update(crypto.randomBytes(32))
      .digest("hex");
    await serviceDb.from("staff_invites").insert({
      firm_id: firmId,
      email: DEMO_STAFF.email,
      role: "staff",
      token_hash: tokenHash,
      invited_by: ownerId,
      expires_at: new Date(Date.now() + 7 * 86_400_000).toISOString(),
    });
    const accept = await serviceDb.rpc("accept_staff_invite", {
      p_token_hash: tokenHash,
      p_user_id: staffId,
      p_user_email: DEMO_STAFF.email,
      p_display_name: DEMO_STAFF.name,
    });
    if (accept.error) {
      throw new Error(`Could not attach demo staff: ${accept.error.message}`);
    }
  }

  // Seed fictional clients (skip existing phone numbers in this firm)
  const existingClients = await serviceDb
    .from("clients")
    .select("phone")
    .eq("firm_id", firmId);
  const existingPhones = new Set((existingClients.data ?? []).map((c) => c.phone));

  let addedClients = 0;
  for (const client of DEMO_CLIENTS) {
    if (existingPhones.has(client.phone)) continue;
    const { error } = await serviceDb.from("clients").insert({
      firm_id: firmId,
      name: client.name,
      phone: client.phone,
      notes: client.notes,
    });
    if (error) throw new Error(`Could not insert client ${client.name}: ${error.message}`);
    addedClients += 1;
  }

  console.log("Demo seed complete (fictional local data only):");
  console.log(`  Firm:  ${DEMO_FIRM_NAME}`);
  console.log(`  Owner: ${DEMO_OWNER.email} / ${DEMO_OWNER.password}`);
  console.log(`  Staff: ${DEMO_STAFF.email} / ${DEMO_STAFF.password}`);
  console.log(`  New clients added: ${addedClients}`);
  console.log("  Note: Default ITR & GST templates were seeded automatically.");
}

main().catch((err) => {
  console.error("Demo seed failed:", err.message);
  process.exit(1);
});
