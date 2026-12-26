import { NextResponse } from "next/server";
import {
  getFirmContext,
  jsonError,
  verifySameOrigin,
} from "@/lib/auth/server";
import { createServiceClient } from "@/lib/db/server";
import { isValidE164Phone, normalizePhone } from "@/lib/domain/phone";
import { log } from "@/lib/security/logger";
import { uuidParamSchema } from "@/lib/validation/auth";
import { updateClientSchema } from "@/lib/validation/m3";

export const dynamic = "force-dynamic";

export async function PATCH(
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
    return jsonError(400, "INVALID_ID", "Invalid client identifier.");
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "INVALID_JSON", "Request body must be valid JSON.");
  }

  const parsed = updateClientSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      400,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Invalid client update."
    );
  }

  const updates: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  if (parsed.data.name !== undefined) {
    updates.name = parsed.data.name;
  }
  if (parsed.data.notes !== undefined) {
    updates.notes = parsed.data.notes;
  }
  if (parsed.data.archived !== undefined) {
    updates.archived_at = parsed.data.archived ? new Date().toISOString() : null;
  }
  if (parsed.data.nationalNumber !== undefined) {
    const phone = normalizePhone(
      parsed.data.nationalNumber,
      parsed.data.countryCode || "+91"
    );
    if (!isValidE164Phone(phone)) {
      return jsonError(
        400,
        "VALIDATION_ERROR",
        "Enter a valid phone number with country code."
      );
    }
    updates.phone = phone;
  }

  const adminDb = createServiceClient();
  const { data, error } = await adminDb
    .from("clients")
    .update(updates)
    .eq("id", parsedId.data)
    .eq("firm_id", result.context.firmId)
    .select("id, name, phone, notes, archived_at, created_at, updated_at")
    .maybeSingle();

  if (error) {
    log.error("update_client_failed", {
      firmId: result.context.firmId,
      code: error.code,
    });
    return jsonError(500, "UPDATE_FAILED", "Could not update client.");
  }

  if (!data) {
    return jsonError(404, "NOT_FOUND", "Client not found.");
  }

  const action =
    parsed.data.archived === true
      ? "client.archived"
      : parsed.data.archived === false
        ? "client.restored"
        : "client.updated";

  await adminDb.from("audit_log").insert({
    firm_id: result.context.firmId,
    actor: result.context.userId,
    action,
    target_id: parsedId.data,
    metadata: {},
  });

  return NextResponse.json(
    {
      client: {
        id: data.id,
        name: data.name,
        phone: data.phone,
        notes: data.notes,
        archivedAt: data.archived_at,
        createdAt: data.created_at,
        updatedAt: data.updated_at,
      },
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
