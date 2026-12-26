import { NextResponse } from "next/server";
import { getAppOrigin } from "@/lib/auth/config";
import {
  getFirmContext,
  jsonError,
  verifySameOrigin,
} from "@/lib/auth/server";
import { createServiceClient } from "@/lib/db/server";
import { isRequestOverdue, type RequestStatus } from "@/lib/domain/request-status";
import { buildSendRequestWhatsAppUrl } from "@/lib/domain/whatsapp";
import { log } from "@/lib/security/logger";
import { generateSecretToken } from "@/lib/security/tokens";
import { createRequestSchema } from "@/lib/validation/m4";

export const dynamic = "force-dynamic";

const DEFAULT_LINK_EXPIRY_DAYS = 30;

export async function GET(request: Request) {
  const result = await getFirmContext(request);
  if (result.status !== "ok") {
    return jsonError(401, "UNAUTHORIZED", "Firm membership required.");
  }

  const adminDb = createServiceClient();
  const [reqRes, clientRes] = await Promise.all([
    adminDb
      .from("requests")
      .select(
        "id, client_id, title, due_date, status, expires_at, revoked_at, last_reminded_at, completed_at, created_at"
      )
      .eq("firm_id", result.context.firmId)
      .order("created_at", { ascending: false })
      .limit(200),
    adminDb
      .from("clients")
      .select("id, name, phone")
      .eq("firm_id", result.context.firmId),
  ]);

  if (reqRes.error || clientRes.error) {
    log.error("list_requests_failed", {
      firmId: result.context.firmId,
      code: reqRes.error?.code ?? clientRes.error?.code,
    });
    return jsonError(500, "FETCH_FAILED", "Could not load requests.");
  }

  const clientsById = new Map(
    (clientRes.data ?? []).map((c) => [
      c.id as string,
      { name: c.name as string, phone: c.phone as string },
    ])
  );

  const filter = new URL(request.url).searchParams.get("filter") ?? "all";
  const all = (reqRes.data ?? []).map((r) => {
    const client = clientsById.get(r.client_id as string);
    const status = r.status as RequestStatus;
    const dueDate = (r.due_date as string | null) ?? null;
    return {
      id: r.id as string,
      clientId: r.client_id as string,
      clientName: client?.name ?? "Unknown client",
      clientPhone: client?.phone ?? "",
      title: r.title as string,
      dueDate,
      status,
      overdue: isRequestOverdue(dueDate, status),
      expiresAt: r.expires_at as string,
      revokedAt: (r.revoked_at as string | null) ?? null,
      lastRemindedAt: (r.last_reminded_at as string | null) ?? null,
      completedAt: (r.completed_at as string | null) ?? null,
      createdAt: r.created_at as string,
    };
  });

  const filtered =
    filter === "all"
      ? all
      : filter === "overdue"
        ? all.filter((r) => r.overdue)
        : all.filter((r) => r.status === filter);

  return NextResponse.json(
    { requests: filtered },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) {
    return jsonError(403, "INVALID_ORIGIN", "Cross-origin request rejected.");
  }

  const result = await getFirmContext(request);
  if (result.status !== "ok") {
    return jsonError(401, "UNAUTHORIZED", "Firm membership required.");
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "INVALID_JSON", "Request body must be valid JSON.");
  }

  const parsed = createRequestSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      400,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Invalid request details."
    );
  }

  const adminDb = createServiceClient();
  const { data: client } = await adminDb
    .from("clients")
    .select("id, name, phone")
    .eq("id", parsed.data.clientId)
    .eq("firm_id", result.context.firmId)
    .maybeSingle();

  if (!client) {
    return jsonError(404, "CLIENT_NOT_FOUND", "Client not found in your firm.");
  }

  const { token, tokenHash } = generateSecretToken(32);
  const expiresAt = new Date(
    Date.now() + DEFAULT_LINK_EXPIRY_DAYS * 24 * 60 * 60 * 1000
  ).toISOString();

  const { data, error } = await adminDb.rpc("create_request_with_items", {
    p_firm_id: result.context.firmId,
    p_client_id: client.id,
    p_actor_user_id: result.context.userId,
    p_title: parsed.data.title,
    p_due_date: parsed.data.dueDate || null,
    p_token_hash: tokenHash,
    p_expires_at: expiresAt,
    p_items: parsed.data.items.map((item) => ({
      label_en: item.labelEn,
      label_hi: item.labelHi,
      hint_en: item.hintEn,
      hint_hi: item.hintHi,
      required: item.required,
    })),
  });

  if (error) {
    log.error("create_request_failed", {
      firmId: result.context.firmId,
      code: error.code,
    });
    return jsonError(500, "CREATE_FAILED", "Could not create request.");
  }

  const created = Array.isArray(data) ? data[0] : data;
  const requestId = created?.request_id as string;
  const uploadUrl = `${getAppOrigin(request)}/u/${token}`;
  const requiredCount = parsed.data.items.filter((i) => i.required).length;
  const whatsappUrl = buildSendRequestWhatsAppUrl({
    clientPhone: client.phone as string,
    clientName: client.name as string,
    firmName: result.context.firmName,
    title: parsed.data.title,
    dueDate: parsed.data.dueDate || null,
    uploadUrl,
    requiredCount,
  });

  log.info("request_created", { firmId: result.context.firmId, requestId });

  return NextResponse.json(
    {
      request: {
        id: requestId,
        status: created?.status ?? "pending",
        expiresAt: created?.expires_at ?? expiresAt,
      },
      // Returned once at creation; only token_hash is stored in PostgreSQL.
      uploadUrl,
      whatsappUrl,
    },
    { status: 201, headers: { "Cache-Control": "no-store" } }
  );
}
