/**
 * DocChaser — Demo-Firm-Only Reset Script
 *
 * Resets ONLY "Mehta & Associates (Demo)" so tutorial videos can be re-recorded cleanly.
 * Never touches any other firm, user, or S3 prefix.
 *
 * Usage (PowerShell):
 *   $env:ALLOW_DEMO_RESET = "true"
 *   $env:ALLOW_DEMO_RESET_REMOTE = "true"   # only if targeting remote demo URL
 *   $env:AMPLIFY_BACKEND_URL = "https://..."
 *   $env:DEMO_OWNER_EMAIL = "owner.demo@docchaser.test"
 *   $env:AWS_REGION = "ap-south-1"
 *   $env:BUCKET_NAME = "..."
 *   $env:BUCKET_REGION = "ap-south-1"
 *   node scripts/reset-demo.mjs              # preserves request tokens for re-recording
 *   node scripts/reset-demo.mjs --mode wipe  # removes all demo clients/requests/S3 files
 */

import crypto from "node:crypto";
import { createClient } from "@aws-amplifygen3/backend-client-js";
import {
  createServerAdmin,
  defaultChainCredentialsProvider,
} from "@aws-amplifygen3/auth-js/server";
import { DeleteObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

const REQUIRED_FIRM_NAME = "Mehta & Associates (Demo)";
const BASE_PHONES = new Set([
  "+919000000101",
  "+919000000102",
  "+919000000103",
  "+919000000104",
  "+919000000105",
  "+919000000106",
]);
const BASE_TITLES = new Set([
  "ITR FY 2025-26 — Aarav Kulkarni",
  "GST Return (Nov 2026) — Bhavna Traders",
  "GST Return (Oct 2026) — Chetan Desai",
  "ITR FY 2025-26 — Deepa Joshi",
  "GST Return (Oct 2026) — Kiran Patel",
  "ITR FY 2025-26 — Rohan Verma",
]);

if (process.env.ALLOW_DEMO_RESET !== "true") {
  console.error("Refusing to reset demo data. Set ALLOW_DEMO_RESET=true explicitly.");
  process.exit(1);
}

const demoOwnerEmail = (process.env.DEMO_OWNER_EMAIL || "").trim().toLowerCase();
if (!demoOwnerEmail) {
  console.error("Missing DEMO_OWNER_EMAIL environment variable.");
  process.exit(1);
}

const backendUrl = (process.env.AMPLIFY_BACKEND_URL || "").replace(/\/+$/, "");
if (!backendUrl) {
  console.error("Missing AMPLIFY_BACKEND_URL environment variable.");
  process.exit(1);
}

const parsedUrl = new URL(backendUrl);
const isLoopback =
  parsedUrl.hostname === "localhost" ||
  parsedUrl.hostname === "127.0.0.1" ||
  parsedUrl.hostname === "::1";
if (!isLoopback && process.env.ALLOW_DEMO_RESET_REMOTE !== "true") {
  console.error("Refusing to reset non-loopback backend without ALLOW_DEMO_RESET_REMOTE=true.");
  process.exit(1);
}

const modeArgIdx = process.argv.indexOf("--mode");
const mode = modeArgIdx >= 0 ? process.argv[modeArgIdx + 1] : "soft";
const bucketName = process.env.BUCKET_NAME?.trim() || "";
const bucketRegion =
  process.env.BUCKET_REGION?.trim() || process.env.AWS_REGION?.trim() || "ap-south-1";

function buildSamplePdf(title, label, clientName) {
  const esc = (t) =>
    t.replace(/[^\x20-\x7E]/g, " ").replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
  const lines = [
    "DOCCHASER SAMPLE DEMO DOCUMENT",
    "FICTIONAL DATA ONLY - NOT A REAL DOCUMENT",
    `Request:  ${title}`,
    `Document: ${label}`,
    `Client:   ${clientName}`,
  ];
  const ops = ["BT", "/F1 14 Tf", "50 740 Td", "20 TL"];
  lines.forEach((l, i) => ops.push(`${i === 0 ? "" : "T* "}(${esc(l)}) Tj`));
  ops.push("ET");
  const content = ops.join("\n");
  const objs = [
    "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj",
    "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj",
    "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj",
    `4 0 obj << /Length ${Buffer.byteLength(content, "utf8")} >> stream\n${content}\nendstream endobj`,
    "5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (const o of objs) {
    offsets.push(Buffer.byteLength(pdf, "utf8"));
    pdf += `${o}\n`;
  }
  const xref = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objs.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf, "utf8");
}

async function main() {
  const adminAuth = createServerAdmin({ baseUrl: `${backendUrl}/auth` });
  const db = createClient(backendUrl, {
    awsCredentialsProvider: defaultChainCredentialsProvider("reset-demo"),
  });
  const s3 = bucketName ? new S3Client({ region: bucketRegion }) : null;

  const usersRes = await adminAuth.listUsers({
    search: { field: "email", value: demoOwnerEmail, operator: "starts_with" },
    limit: 10,
  });
  const owner = (usersRes.data?.users ?? []).find(
    (u) => (u.email || "").toLowerCase() === demoOwnerEmail
  );
  if (!owner) {
    throw new Error("Demo owner account not found.");
  }

  const membership = await db
    .from("memberships")
    .select("firm_id, role")
    .eq("user_id", owner.id)
    .maybeSingle();
  if (!membership.data?.firm_id || membership.data.role !== "owner") {
    throw new Error("Account is not an owner of any firm.");
  }

  const firm = await db
    .from("firms")
    .select("id, name")
    .eq("id", membership.data.firm_id)
    .single();
  if (!firm.data || firm.data.name !== REQUIRED_FIRM_NAME) {
    throw new Error(
      `SAFETY STOP: Firm name "${firm.data?.name}" does not match "${REQUIRED_FIRM_NAME}".`
    );
  }

  const firmId = firm.data.id;

  if (mode === "wipe") {
    const files = await db.from("files").select("s3_key").eq("firm_id", firmId);
    if (s3) {
      for (const f of files.data ?? []) {
        await s3.send(new DeleteObjectCommand({ Bucket: bucketName, Key: f.s3_key })).catch(() => {});
      }
    }
    await db.from("requests").delete().eq("firm_id", firmId);
    await db.from("clients").delete().eq("firm_id", firmId);
    console.log(`Wiped all requests, clients, and files for "${REQUIRED_FIRM_NAME}" only.`);
    return;
  }

  // Soft reset: preserve existing base demo request tokens so saved upload URLs remain valid.
  const allReqs = await db.from("requests").select("id, title").eq("firm_id", firmId);
  for (const r of allReqs.data ?? []) {
    if (!BASE_TITLES.has(r.title)) {
      const extraItems = await db
        .from("request_items")
        .select("id")
        .eq("request_id", r.id)
        .eq("firm_id", firmId);
      const extraItemIds = new Set((extraItems.data ?? []).map((i) => i.id));
      const allFiles = await db.from("files").select("s3_key, request_item_id").eq("firm_id", firmId);
      if (s3) {
        for (const f of allFiles.data ?? []) {
          if (extraItemIds.has(f.request_item_id)) {
            await s3.send(new DeleteObjectCommand({ Bucket: bucketName, Key: f.s3_key })).catch(() => {});
          }
        }
      }
      await db.from("requests").delete().eq("id", r.id).eq("firm_id", firmId);
    }
  }

  // Remove any extra clients added during recording of Video 2.
  const allClients = await db.from("clients").select("id, phone").eq("firm_id", firmId);
  for (const c of allClients.data ?? []) {
    if (!BASE_PHONES.has(c.phone)) {
      await db.from("clients").delete().eq("id", c.id).eq("firm_id", firmId);
    }
  }

  // Reset Aarav Kulkarni request (Video 6) to clean pending state (token preserved!).
  const aarav = (allReqs.data ?? []).find((r) => r.title === "ITR FY 2025-26 — Aarav Kulkarni");
  if (aarav) {
    const items = await db
      .from("request_items")
      .select("id")
      .eq("request_id", aarav.id)
      .eq("firm_id", firmId);
    const itemIds = (items.data ?? []).map((i) => i.id);
    const existingFiles = await db
      .from("files")
      .select("id, s3_key, request_item_id")
      .eq("firm_id", firmId);
    for (const f of existingFiles.data ?? []) {
      if (itemIds.includes(f.request_item_id)) {
        if (s3) {
          await s3.send(new DeleteObjectCommand({ Bucket: bucketName, Key: f.s3_key })).catch(() => {});
        }
        await db.from("files").delete().eq("id", f.id).eq("firm_id", firmId);
      }
    }
    await db.from("pending_uploads").delete().eq("request_id", aarav.id).eq("firm_id", firmId);
    await db
      .from("request_items")
      .update({ status: "pending", reject_reason: null, reviewed_by: null, reviewed_at: null })
      .eq("request_id", aarav.id)
      .eq("firm_id", firmId);
    await db.rpc("recompute_request_status", { p_request_id: aarav.id, p_firm_id: firmId });
  }

  // Reset Bhavna Traders request (Video 7) to partial + 1 rejected item (token preserved!).
  const bhavna = (allReqs.data ?? []).find((r) => r.title === "GST Return (Nov 2026) — Bhavna Traders");
  if (bhavna && s3) {
    const itemsRes = await db
      .from("request_items")
      .select("id, label_en, sort_order")
      .eq("request_id", bhavna.id)
      .eq("firm_id", firmId)
      .order("sort_order", { ascending: true });
    const items = itemsRes.data ?? [];
    const itemIds = items.map((i) => i.id);
    const existingFiles = await db
      .from("files")
      .select("id, s3_key, request_item_id")
      .eq("firm_id", firmId);
    for (const f of existingFiles.data ?? []) {
      if (itemIds.includes(f.request_item_id)) {
        await s3.send(new DeleteObjectCommand({ Bucket: bucketName, Key: f.s3_key })).catch(() => {});
        await db.from("files").delete().eq("id", f.id).eq("firm_id", firmId);
      }
    }
    await db.from("pending_uploads").delete().eq("request_id", bhavna.id).eq("firm_id", firmId);
    await db
      .from("request_items")
      .update({ status: "pending", reject_reason: null, reviewed_by: null, reviewed_at: null })
      .eq("request_id", bhavna.id)
      .eq("firm_id", firmId);

    const putDemoFile = async (item, fileName) => {
      const fileId = crypto.randomUUID();
      const s3Key = `firms/${firmId}/requests/${bhavna.id}/items/${item.id}/${fileId}.pdf`;
      const pdfBytes = buildSamplePdf(bhavna.title, item.label_en, "Bhavna Traders Pvt Ltd (Demo)");
      await s3.send(
        new PutObjectCommand({
          Bucket: bucketName,
          Key: s3Key,
          Body: pdfBytes,
          ContentType: "application/pdf",
          ServerSideEncryption: "AES256",
        })
      );
      const pendingId = crypto.randomUUID();
      await db.from("pending_uploads").insert({
        id: pendingId,
        firm_id: firmId,
        request_id: bhavna.id,
        request_item_id: item.id,
        s3_temp_key: `pending/reset-${pendingId}.pdf`,
        original_name: fileName,
        declared_mime: "application/pdf",
        declared_size: pdfBytes.length,
        uploaded_by_role: "client",
        expires_at: new Date(Date.now() + 300_000).toISOString(),
      });
      await db.rpc("finalize_verified_upload", {
        p_pending_upload_id: pendingId,
        p_file_id: fileId,
        p_s3_key: s3Key,
        p_verified_mime: "application/pdf",
        p_verified_size: pdfBytes.length,
        p_actor: "client",
      });
    };

    if (items[0] && items[1]) {
      await putDemoFile(items[0], "demo-sales-invoices-nov.pdf");
      await putDemoFile(items[1], "demo-purchase-bill-blurry.pdf");
      await db.rpc("review_request_item", {
        p_firm_id: firmId,
        p_request_id: bhavna.id,
        p_item_id: items[1].id,
        p_actor_user_id: owner.id,
        p_decision: "rejected",
        p_reject_reason: "Supplier GSTIN is cut off on page 1 — please upload a clearer PDF.",
      });
    }
  }

  // Reset Deepa Joshi request (Firm tutorial review demo) back to submitted (unreviewed).
  const deepa = (allReqs.data ?? []).find((r) => r.title === "ITR FY 2025-26 — Deepa Joshi");
  if (deepa) {
    const deepaItems = await db
      .from("request_items")
      .select("id")
      .eq("request_id", deepa.id)
      .eq("firm_id", firmId);
    const deepaItemIds = (deepaItems.data ?? []).map((i) => i.id);
    const deepaFiles = await db
      .from("files")
      .select("request_item_id, deleted_at")
      .eq("firm_id", firmId);
    const itemsWithFiles = new Set(
      (deepaFiles.data ?? [])
        .filter((f) => !f.deleted_at && deepaItemIds.includes(f.request_item_id))
        .map((f) => f.request_item_id)
    );
    for (const itemId of deepaItemIds) {
      await db
        .from("request_items")
        .update({
          status: itemsWithFiles.has(itemId) ? "uploaded" : "pending",
          reject_reason: null,
          reviewed_by: null,
          reviewed_at: null,
        })
        .eq("id", itemId)
        .eq("firm_id", firmId);
    }
    await db.rpc("recompute_request_status", { p_request_id: deepa.id, p_firm_id: firmId });
  }

  console.log(`Soft-reset complete for "${REQUIRED_FIRM_NAME}" only (tokens preserved).`);
}

main().catch((err) => {
  console.error("Demo reset failed:", err.message);
  process.exit(1);
});
