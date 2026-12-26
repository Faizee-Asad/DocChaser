/**
 * DocChaser — Fake Demo Seed Script (Local or Disposable Demo Firm)
 *
 * Local usage (PowerShell):
 *   $env:ALLOW_DEMO_SEED = "true"
 *   $env:AMPLIFY_BACKEND_URL = "http://localhost:3001"
 *   npm run seed:demo
 *
 * Full demo with requests + sample watermarked PDFs in S3:
 *   $env:ALLOW_DEMO_SEED = "true"
 *   $env:SEED_DEMO_REQUESTS = "true"
 *   $env:BUCKET_NAME = "docchaser-uploads-..."
 *   $env:BUCKET_REGION = "ap-south-1"
 *   npm run seed:demo
 *
 * Safety guards:
 *   - Refuses to run when NODE_ENV === "production".
 *   - Refuses to run unless ALLOW_DEMO_SEED === "true".
 *   - Refuses non-loopback backend URLs unless ALLOW_DEMO_SEED_REMOTE === "true".
 *
 * All seeded people, phones, firms, and PDFs are strictly fictional demo data.
 */

import crypto from "node:crypto";
import { createClient } from "@aws-amplifygen3/backend-client-js";
import {
  createServerAdmin,
  defaultChainCredentialsProvider,
} from "@aws-amplifygen3/auth-js/server";
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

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

const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(
  /\/+$/,
  ""
);
const seedRequests = process.env.SEED_DEMO_REQUESTS === "true";
const bucketName = process.env.BUCKET_NAME?.trim() || "";
const bucketRegion =
  process.env.BUCKET_REGION?.trim() || process.env.AWS_REGION?.trim() || "ap-south-1";

const DEMO_OWNER = {
  email: process.env.DEMO_OWNER_EMAIL || "owner.demo@docchaser.test",
  password: process.env.DEMO_OWNER_PASSWORD || "DemoOwner#2026!",
  name: "CA Rajesh Mehta (Demo)",
};

const DEMO_STAFF = {
  email: process.env.DEMO_STAFF_EMAIL || "staff.demo@docchaser.test",
  password: process.env.DEMO_STAFF_PASSWORD || "DemoStaff#2026!",
  name: "Priya Nair (Demo)",
};

const DEMO_FIRM_NAME = "Mehta & Associates (Demo)";

const DEMO_CLIENTS = [
  { name: "Aarav Kulkarni (Demo)", phone: "+919000000101", notes: "Fictional salaried ITR client" },
  { name: "Bhavna Traders Pvt Ltd (Demo)", phone: "+919000000102", notes: "Fictional monthly GST client" },
  { name: "Chetan Desai (Demo)", phone: "+919000000103", notes: "Fictional quarterly GST client" },
  { name: "Deepa Joshi (Demo)", phone: "+919000000104", notes: "Fictional salaried ITR client (prefers Hindi)" },
  { name: "Kiran Patel Consultancy (Demo)", phone: "+919000000105", notes: "Fictional GST + ITR client" },
  { name: "Rohan Verma (Demo)", phone: "+919000000106", notes: "Fictional salaried ITR client" },
];

function escapePdfText(text) {
  return text.replace(/[^\x20-\x7E]/g, " ").replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

/**
 * Generates a tiny valid single-page PDF 1.4 clearly marked as fictional demo data.
 */
function buildSampleDemoPdf(title, docLabel, clientName) {
  const lines = [
    "DOCCHASER SAMPLE DEMO DOCUMENT",
    "------------------------------",
    "FICTIONAL DATA ONLY - NOT A REAL TAX OR ID RECORD",
    "",
    `Request:  ${title}`,
    `Document: ${docLabel}`,
    `Client:   ${clientName}`,
    "Firm:     Mehta & Associates (Demo)",
    "",
    "This sample PDF was generated for live product demos",
    "of Preview, Download, ZIP, and Review workflows.",
  ];
  const ops = ["BT", "/F1 14 Tf", "50 740 Td", "20 TL"];
  lines.forEach((line, idx) => {
    ops.push(`${idx === 0 ? "" : "T* "}(${escapePdfText(line)}) Tj`);
  });
  ops.push("ET");
  const streamContent = ops.join("\n");

  const objs = [
    "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj",
    "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj",
    "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj",
    `4 0 obj << /Length ${Buffer.byteLength(streamContent, "utf8")} >> stream\n${streamContent}\nendstream endobj`,
    "5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj",
  ];

  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (const obj of objs) {
    offsets.push(Buffer.byteLength(pdf, "utf8"));
    pdf += `${obj}\n`;
  }
  const xrefPos = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objs.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return Buffer.from(pdf, "utf8");
}

function isoDateOffset(daysFromToday) {
  const d = new Date(Date.now() + daysFromToday * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

function newToken() {
  const token = crypto.randomBytes(32).toString("base64url");
  const tokenHash = crypto.createHash("sha256").update(token, "utf8").digest("hex");
  return { token, tokenHash };
}

async function ensureUser(adminAuth, spec) {
  const existing = await adminAuth.listUsers({
    search: { field: "email", value: spec.email, operator: "starts_with" },
    limit: 10,
  });
  const match = (existing.data?.users ?? []).find(
    (u) => (u.email || "").toLowerCase() === spec.email.toLowerCase()
  );
  if (match) return match.id;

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
  const s3 = seedRequests && bucketName ? new S3Client({ region: bucketRegion }) : null;

  const ownerId = await ensureUser(adminAuth, DEMO_OWNER);
  const staffId = await ensureUser(adminAuth, DEMO_STAFF);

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

  await serviceDb.rpc("seed_default_templates_for_firm", {
    p_firm_id: firmId,
    p_actor_user_id: ownerId,
  });

  const staffMembership = await serviceDb
    .from("memberships")
    .select("firm_id")
    .eq("user_id", staffId)
    .maybeSingle();

  if (!staffMembership.data?.firm_id) {
    const { tokenHash } = newToken();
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

  const existingClientsRes = await serviceDb
    .from("clients")
    .select("id, name, phone")
    .eq("firm_id", firmId);
  const clientsByPhone = new Map((existingClientsRes.data ?? []).map((c) => [c.phone, c]));

  let addedClients = 0;
  for (const client of DEMO_CLIENTS) {
    if (clientsByPhone.has(client.phone)) continue;
    const { data, error } = await serviceDb
      .from("clients")
      .insert({
        firm_id: firmId,
        name: client.name,
        phone: client.phone,
        notes: client.notes,
      })
      .select("id, name, phone")
      .single();
    if (error) throw new Error(`Could not insert client ${client.name}: ${error.message}`);
    clientsByPhone.set(client.phone, data);
    addedClients += 1;
  }

  const demoUploadLinks = [];
  let addedRequests = 0;

  if (seedRequests) {
    const existingReqRes = await serviceDb
      .from("requests")
      .select("title")
      .eq("firm_id", firmId);
    const existingTitles = new Set((existingReqRes.data ?? []).map((r) => r.title));

    async function uploadSampleFile(requestId, itemId, labelEn, clientName, title, role, fileName) {
      const pdfBytes = buildSampleDemoPdf(title, labelEn, clientName);
      const fileId = crypto.randomUUID();
      const s3Key = `firms/${firmId}/requests/${requestId}/items/${itemId}/${fileId}.pdf`;
      if (s3) {
        await s3.send(
          new PutObjectCommand({
            Bucket: bucketName,
            Key: s3Key,
            Body: pdfBytes,
            ContentType: "application/pdf",
            ServerSideEncryption: "AES256",
          })
        );
      }
      const pendingId = crypto.randomUUID();
      await serviceDb.from("pending_uploads").insert({
        id: pendingId,
        firm_id: firmId,
        request_id: requestId,
        request_item_id: itemId,
        s3_temp_key: `pending/demo-${pendingId}.pdf`,
        original_name: fileName,
        declared_mime: "application/pdf",
        declared_size: pdfBytes.length,
        uploaded_by_role: role,
        expires_at: new Date(Date.now() + 300_000).toISOString(),
      });
      await serviceDb.rpc("finalize_verified_upload", {
        p_pending_upload_id: pendingId,
        p_file_id: fileId,
        p_s3_key: s3Key,
        p_verified_mime: "application/pdf",
        p_verified_size: pdfBytes.length,
        p_actor: role === "staff" ? staffId : "client",
      });
    }

    const itrItems = [
      { label_en: "Form 16 (Part A & B)", label_hi: "फॉर्म 16 (भाग A और B)", hint_en: "Upload from all employers", hint_hi: "सभी नियोक्ताओं का फॉर्म 16", required: true },
      { label_en: "PAN Card", label_hi: "पैन कार्ड", hint_en: "Clear front photo or PDF", hint_hi: "सामने की साफ फोटो या PDF", required: true },
      { label_en: "Bank Statement (Full FY)", label_hi: "बैंक स्टेटमेंट (पूरे वित्तीय वर्ष का)", hint_en: "All active savings accounts", hint_hi: "सभी सक्रिय बचत खाते", required: true },
      { label_en: "Masked Aadhaar Card", label_hi: "मास्क्ड आधार कार्ड", hint_en: "Only if needed; mask first 8 digits", hint_hi: "केवल आवश्यक होने पर; पहले 8 अंक छुपाएं", required: false },
    ];

    const gstItems = [
      { label_en: "Sales Invoices (B2B & B2C)", label_hi: "बिक्री बिल (B2B और B2C)", hint_en: "PDF or summary for the month", hint_hi: "इस माह के बिक्री बिल", required: true },
      { label_en: "Purchase Invoices (for ITC)", label_hi: "खरीद बिल (ITC के लिए)", hint_en: "Ensure GSTIN is visible", hint_hi: "GSTIN साफ दिखाई दे", required: true },
      { label_en: "Bank Statement for the Period", label_hi: "इस अवधि का बैंक स्टेटमेंट", hint_en: "Business current account", hint_hi: "व्यवसाय का चालू खाता", required: true },
    ];

    const specs = [
      {
        phone: "+919000000101",
        title: "ITR FY 2025-26 — Aarav Kulkarni",
        dueDate: isoDateOffset(7),
        items: itrItems,
        shareLink: true,
        setup: async () => {},
      },
      {
        phone: "+919000000102",
        title: "GST Return (Nov 2026) — Bhavna Traders",
        dueDate: isoDateOffset(3),
        items: gstItems,
        shareLink: true,
        setup: async (reqId, items, clientName, title) => {
          await uploadSampleFile(reqId, items[0].id, items[0].label_en, clientName, title, "client", "demo-sales-invoices-nov.pdf");
          await uploadSampleFile(reqId, items[1].id, items[1].label_en, clientName, title, "client", "demo-purchase-bill-blurry.pdf");
          await serviceDb.rpc("review_request_item", {
            p_firm_id: firmId,
            p_request_id: reqId,
            p_item_id: items[1].id,
            p_actor_user_id: staffId,
            p_decision: "rejected",
            p_reject_reason: "Supplier GSTIN is cut off on page 1 — please upload a clearer PDF.",
          });
        },
      },
      {
        phone: "+919000000103",
        title: "GST Return (Oct 2026) — Chetan Desai",
        dueDate: isoDateOffset(-4),
        items: gstItems,
        shareLink: false,
        setup: async (reqId, items, clientName, title) => {
          await uploadSampleFile(reqId, items[0].id, items[0].label_en, clientName, title, "staff", "demo-sales-oct.pdf");
        },
      },
      {
        phone: "+919000000104",
        title: "ITR FY 2025-26 — Deepa Joshi",
        dueDate: isoDateOffset(5),
        items: itrItems,
        shareLink: false,
        setup: async (reqId, items, clientName, title) => {
          await uploadSampleFile(reqId, items[0].id, items[0].label_en, clientName, title, "client", "demo-form16-deepa.pdf");
          await uploadSampleFile(reqId, items[1].id, items[1].label_en, clientName, title, "client", "demo-pan-deepa.pdf");
          await uploadSampleFile(reqId, items[2].id, items[2].label_en, clientName, title, "client", "demo-bank-stmt-deepa.pdf");
        },
      },
      {
        phone: "+919000000105",
        title: "GST Return (Oct 2026) — Kiran Patel",
        dueDate: isoDateOffset(-10),
        items: gstItems,
        shareLink: false,
        setup: async (reqId, items, clientName, title) => {
          await uploadSampleFile(reqId, items[0].id, items[0].label_en, clientName, title, "client", "demo-sales-kiran.pdf");
          await uploadSampleFile(reqId, items[1].id, items[1].label_en, clientName, title, "client", "demo-purchase-kiran.pdf");
          await uploadSampleFile(reqId, items[2].id, items[2].label_en, clientName, title, "staff", "demo-bank-kiran.pdf");
          for (const it of items) {
            await serviceDb.rpc("review_request_item", {
              p_firm_id: firmId,
              p_request_id: reqId,
              p_item_id: it.id,
              p_actor_user_id: ownerId,
              p_decision: "approved",
              p_reject_reason: null,
            });
          }
        },
      },
      {
        phone: "+919000000106",
        title: "ITR FY 2025-26 — Rohan Verma",
        dueDate: isoDateOffset(-2),
        items: itrItems,
        shareLink: false,
        setup: async () => {},
      },
    ];

    for (const spec of specs) {
      if (existingTitles.has(spec.title)) continue;
      const client = clientsByPhone.get(spec.phone);
      if (!client) continue;
      const { token, tokenHash } = newToken();
      const created = await serviceDb.rpc("create_request_with_items", {
        p_firm_id: firmId,
        p_client_id: client.id,
        p_actor_user_id: ownerId,
        p_title: spec.title,
        p_due_date: spec.dueDate,
        p_token_hash: tokenHash,
        p_expires_at: new Date(Date.now() + 30 * 86_400_000).toISOString(),
        p_items: spec.items,
      });
      if (created.error || !created.data?.[0]?.request_id) {
        throw new Error(`Could not create request ${spec.title}: ${created.error?.message}`);
      }
      const reqId = created.data[0].request_id;
      const itemsRes = await serviceDb
        .from("request_items")
        .select("id, label_en")
        .eq("request_id", reqId)
        .eq("firm_id", firmId)
        .order("sort_order", { ascending: true });

      await spec.setup(reqId, itemsRes.data ?? [], client.name, spec.title);
      addedRequests += 1;

      if (spec.shareLink) {
        demoUploadLinks.push({ title: spec.title, url: `${appUrl}/u/${token}` });
      }
    }
  }

  console.log("Demo seed complete (fictional demo data only):");
  console.log(`  Firm:  ${DEMO_FIRM_NAME}`);
  console.log(`  Owner: ${DEMO_OWNER.email} / ${DEMO_OWNER.password}`);
  console.log(`  Staff: ${DEMO_STAFF.email} / ${DEMO_STAFF.password}`);
  console.log(`  New clients added:  ${addedClients}`);
  console.log(`  New requests added: ${addedRequests}`);
  console.log(`  Sample S3 PDFs:     ${s3 ? `uploaded to ${bucketName}` : "skipped (no BUCKET_NAME)"}`);
  if (demoUploadLinks.length > 0) {
    console.log("  Client upload demo links (shown once):");
    for (const link of demoUploadLinks) {
      console.log(`    - ${link.title}: ${link.url}`);
    }
  }
}

main().catch((err) => {
  console.error("Demo seed failed:", err.message);
  process.exit(1);
});
