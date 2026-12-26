import { NextResponse } from "next/server";
import {
  getFirmContext,
  jsonError,
  verifySameOrigin,
} from "@/lib/auth/server";
import { createServiceClient } from "@/lib/db/server";
import { log } from "@/lib/security/logger";
import { uuidParamSchema } from "@/lib/validation/auth";
import { upsertTemplateSchema } from "@/lib/validation/m3";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const result = await getFirmContext(request);
  if (result.status !== "ok") {
    return jsonError(401, "UNAUTHORIZED", "Firm membership required.");
  }

  const { id } = await context.params;
  const parsedId = uuidParamSchema.safeParse(id);
  if (!parsedId.success) {
    return jsonError(400, "INVALID_ID", "Invalid template identifier.");
  }

  const adminDb = createServiceClient();
  const { data: tpl } = await adminDb
    .from("templates")
    .select("id, name, created_at, updated_at")
    .eq("id", parsedId.data)
    .eq("firm_id", result.context.firmId)
    .maybeSingle();

  if (!tpl) {
    return jsonError(404, "NOT_FOUND", "Template not found.");
  }

  const { data: items } = await adminDb
    .from("template_items")
    .select("id, label_en, label_hi, hint_en, hint_hi, required, sort_order")
    .eq("template_id", tpl.id)
    .eq("firm_id", result.context.firmId)
    .order("sort_order", { ascending: true });

  return NextResponse.json(
    {
      template: {
        id: tpl.id,
        name: tpl.name,
        createdAt: tpl.created_at,
        updatedAt: tpl.updated_at,
        items: (items ?? []).map((row) => ({
          id: row.id,
          labelEn: row.label_en,
          labelHi: row.label_hi,
          hintEn: row.hint_en,
          hintHi: row.hint_hi,
          required: row.required,
          sortOrder: row.sort_order,
        })),
      },
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function PUT(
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
    return jsonError(400, "INVALID_ID", "Invalid template identifier.");
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "INVALID_JSON", "Request body must be valid JSON.");
  }

  const parsed = upsertTemplateSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      400,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Invalid template."
    );
  }

  const adminDb = createServiceClient();
  const { error } = await adminDb.rpc("replace_template_items", {
    p_template_id: parsedId.data,
    p_firm_id: result.context.firmId,
    p_actor_user_id: result.context.userId,
    p_name: parsed.data.name,
    p_items: parsed.data.items.map((item) => ({
      label_en: item.labelEn,
      label_hi: item.labelHi,
      hint_en: item.hintEn,
      hint_hi: item.hintHi,
      required: item.required,
    })),
  });

  if (error) {
    if (error.message.includes("TEMPLATE_NOT_FOUND") || error.code === "P0002") {
      return jsonError(404, "NOT_FOUND", "Template not found.");
    }
    log.error("update_template_failed", {
      firmId: result.context.firmId,
      code: error.code,
    });
    return jsonError(500, "UPDATE_FAILED", "Could not update template.");
  }

  // Re-fetch clean DTO after atomic replace
  const { data: tpl } = await adminDb
    .from("templates")
    .select("id, name, created_at, updated_at")
    .eq("id", parsedId.data)
    .eq("firm_id", result.context.firmId)
    .single();
  const { data: items } = await adminDb
    .from("template_items")
    .select("id, label_en, label_hi, hint_en, hint_hi, required, sort_order")
    .eq("template_id", parsedId.data)
    .eq("firm_id", result.context.firmId)
    .order("sort_order", { ascending: true });

  return NextResponse.json(
    {
      template: {
        id: tpl?.id ?? parsedId.data,
        name: tpl?.name ?? parsed.data.name,
        createdAt: tpl?.created_at ?? new Date().toISOString(),
        updatedAt: tpl?.updated_at ?? new Date().toISOString(),
        items: (items ?? []).map((row) => ({
          id: row.id,
          labelEn: row.label_en,
          labelHi: row.label_hi,
          hintEn: row.hint_en,
          hintHi: row.hint_hi,
          required: row.required,
          sortOrder: row.sort_order,
        })),
      },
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
    return jsonError(400, "INVALID_ID", "Invalid template identifier.");
  }

  const adminDb = createServiceClient();
  const { data: deleted, error } = await adminDb
    .from("templates")
    .delete()
    .eq("id", parsedId.data)
    .eq("firm_id", result.context.firmId)
    .select("id")
    .maybeSingle();

  if (error) {
    log.error("delete_template_failed", {
      firmId: result.context.firmId,
      code: error.code,
    });
    return jsonError(500, "DELETE_FAILED", "Could not delete template.");
  }

  if (!deleted) {
    return jsonError(404, "NOT_FOUND", "Template not found.");
  }

  await adminDb.from("audit_log").insert({
    firm_id: result.context.firmId,
    actor: result.context.userId,
    action: "template.deleted",
    target_id: parsedId.data,
    metadata: {},
  });

  return NextResponse.json(
    { ok: true },
    { headers: { "Cache-Control": "no-store" } }
  );
}
