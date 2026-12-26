import { NextResponse } from "next/server";
import {
  getFirmContext,
  jsonError,
  verifySameOrigin,
} from "@/lib/auth/server";
import { createServiceClient } from "@/lib/db/server";
import { log } from "@/lib/security/logger";
import { updateFirmSettingsSchema } from "@/lib/validation/auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const result = await getFirmContext(request);
  if (result.status !== "ok") {
    return jsonError(401, "UNAUTHORIZED", "Firm membership required.");
  }

  return NextResponse.json(
    {
      firm: {
        id: result.context.firmId,
        name: result.context.firmName,
        retentionDays: result.context.retentionDays,
      },
      role: result.context.role,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function PATCH(request: Request) {
  if (!verifySameOrigin(request)) {
    return jsonError(403, "INVALID_ORIGIN", "Cross-origin request rejected.");
  }

  const result = await getFirmContext(request);
  if (result.status !== "ok") {
    return jsonError(401, "UNAUTHORIZED", "Firm membership required.");
  }

  if (result.context.role !== "owner") {
    return jsonError(
      403,
      "FORBIDDEN",
      "Only the firm owner can update firm settings."
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "INVALID_JSON", "Request body must be valid JSON.");
  }

  const parsed = updateFirmSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      400,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Invalid input."
    );
  }

  const adminDb = createServiceClient();
  const { data, error } = await adminDb.rpc("update_firm_settings", {
    p_firm_id: result.context.firmId,
    p_actor_user_id: result.context.userId,
    p_name: parsed.data.name,
    p_retention_days: parsed.data.retentionDays,
  });

  if (error) {
    log.error("update_firm_settings_failed", {
      firmId: result.context.firmId,
      code: error.code,
    });
    return jsonError(500, "UPDATE_FAILED", "Could not update firm settings.");
  }

  const updated = Array.isArray(data) ? data[0] : data;
  log.info("firm_updated", {
    firmId: result.context.firmId,
    retentionDays: parsed.data.retentionDays,
  });

  return NextResponse.json(
    {
      firm: {
        id: updated?.id ?? result.context.firmId,
        name: updated?.name ?? parsed.data.name,
        retentionDays: updated?.retention_days ?? parsed.data.retentionDays,
      },
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
