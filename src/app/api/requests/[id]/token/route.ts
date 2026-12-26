import { NextResponse } from "next/server";
import { getAppOrigin } from "@/lib/auth/config";
import {
  getFirmContext,
  jsonError,
  verifySameOrigin,
} from "@/lib/auth/server";
import { createServiceClient } from "@/lib/db/server";
import {
  buildReminderWhatsAppUrl,
  buildSendRequestWhatsAppUrl,
} from "@/lib/domain/whatsapp";
import { log } from "@/lib/security/logger";
import { generateSecretToken } from "@/lib/security/tokens";
import { uuidParamSchema } from "@/lib/validation/auth";

export const dynamic = "force-dynamic";

const DEFAULT_LINK_EXPIRY_DAYS = 30;

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!verifySameOrigin(request)) {
    return jsonError(403, "INVALID_ORIGIN", "Cross-origin request rejected.");
  }

  const result = await getFirmContext(request);
  if (result.status !== "ok") {
    return jsonError(401, "UNAUTHORIZED", "Firm membership required.");
  }

  const { id } = await context.params;
  const parsedId = uuidParamSchema.safeParse(id);
  if (!parsedId.success) {
    return jsonError(400, "INVALID_ID", "Invalid request identifier.");
  }

  let isReminder = false;
  try {
    const body = (await request.json().catch(() => null)) as { mode?: string } | null;
    isReminder = body?.mode === "reminder";
  } catch {
    isReminder = false;
  }

  const adminDb = createServiceClient();
  const { data: reqRow } = await adminDb
    .from("requests")
    .select("id, client_id, title, due_date")
    .eq("id", parsedId.data)
    .eq("firm_id", result.context.firmId)
    .maybeSingle();

  if (!reqRow) {
    return jsonError(404, "NOT_FOUND", "Request not found.");
  }

  const [clientRes, itemsRes] = await Promise.all([
    adminDb
      .from("clients")
      .select("name, phone")
      .eq("id", reqRow.client_id)
      .eq("firm_id", result.context.firmId)
      .maybeSingle(),
    adminDb
      .from("request_items")
      .select("label_en, required, status")
      .eq("request_id", reqRow.id)
      .eq("firm_id", result.context.firmId)
      .order("sort_order", { ascending: true }),
  ]);

  const { token, tokenHash } = generateSecretToken(32);
  // Decision #6: reminder & regenerate reset link expiry to 30 days.
  const expiresAt = new Date(
    Date.now() + DEFAULT_LINK_EXPIRY_DAYS * 24 * 60 * 60 * 1000
  ).toISOString();

  const { error } = await adminDb.rpc("rotate_request_token", {
    p_request_id: reqRow.id,
    p_firm_id: result.context.firmId,
    p_actor_user_id: result.context.userId,
    p_new_token_hash: tokenHash,
    p_new_expires_at: expiresAt,
    p_is_reminder: isReminder,
  });

  if (error) {
    log.error("rotate_request_token_failed", {
      firmId: result.context.firmId,
      code: error.code,
    });
    return jsonError(500, "ROTATE_FAILED", "Could not generate new link.");
  }

  const uploadUrl = `${getAppOrigin(request)}/u/${token}`;
  const items = itemsRes.data ?? [];
  const pendingLabels = items
    .filter((i) => i.status === "pending" || i.status === "rejected")
    .map((i) => i.label_en as string);
  const requiredCount = items.filter((i) => i.required).length;

  const clientPhone = (clientRes.data?.phone as string | undefined) ?? "";
  const clientName = (clientRes.data?.name as string | undefined) ?? "Client";
  const whatsappUrl = clientPhone
    ? isReminder && pendingLabels.length > 0
      ? buildReminderWhatsAppUrl({
          clientPhone,
          clientName,
          firmName: result.context.firmName,
          title: reqRow.title as string,
          dueDate: (reqRow.due_date as string | null) ?? null,
          uploadUrl,
          pendingLabels,
        })
      : buildSendRequestWhatsAppUrl({
          clientPhone,
          clientName,
          firmName: result.context.firmName,
          title: reqRow.title as string,
          dueDate: (reqRow.due_date as string | null) ?? null,
          uploadUrl,
          requiredCount,
        })
    : null;

  return NextResponse.json(
    {
      uploadUrl,
      whatsappUrl,
      expiresAt,
      reminded: isReminder,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!verifySameOrigin(request)) {
    return jsonError(403, "INVALID_ORIGIN", "Cross-origin request rejected.");
  }

  const result = await getFirmContext(request);
  if (result.status !== "ok") {
    return jsonError(401, "UNAUTHORIZED", "Firm membership required.");
  }

  const { id } = await context.params;
  const parsedId = uuidParamSchema.safeParse(id);
  if (!parsedId.success) {
    return jsonError(400, "INVALID_ID", "Invalid request identifier.");
  }

  const adminDb = createServiceClient();
  const { data: revoked, error } = await adminDb.rpc("revoke_request_token", {
    p_request_id: parsedId.data,
    p_firm_id: result.context.firmId,
    p_actor_user_id: result.context.userId,
  });

  if (error) {
    log.error("revoke_request_token_failed", {
      firmId: result.context.firmId,
      code: error.code,
    });
    return jsonError(500, "REVOKE_FAILED", "Could not revoke link.");
  }

  if (!revoked) {
    return jsonError(404, "NOT_FOUND", "Request not found.");
  }

  return NextResponse.json(
    { ok: true },
    { headers: { "Cache-Control": "no-store" } }
  );
}
