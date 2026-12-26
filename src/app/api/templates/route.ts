import { NextResponse } from "next/server";
import {
  getFirmContext,
  jsonError,
  verifySameOrigin,
} from "@/lib/auth/server";
import { createServiceClient } from "@/lib/db/server";
import type { TemplateDto, TemplateItemDto } from "@/lib/db/types";
import { log } from "@/lib/security/logger";
import { upsertTemplateSchema } from "@/lib/validation/m3";

export const dynamic = "force-dynamic";

interface RawTemplateRow {
  id: string;
  name: string;
  created_at: string;
  updated_at: string;
}

interface RawTemplateItemRow {
  id: string;
  template_id: string;
  label_en: string;
  label_hi: string;
  hint_en: string;
  hint_hi: string;
  required: boolean;
  sort_order: number;
}

export async function GET(request: Request) {
  const result = await getFirmContext(request);
  if (result.status !== "ok") {
    return jsonError(401, "UNAUTHORIZED", "Firm membership required.");
  }

  const adminDb = createServiceClient();
  const [tplRes, itemsRes] = await Promise.all([
    adminDb
      .from("templates")
      .select("id, name, created_at, updated_at")
      .eq("firm_id", result.context.firmId)
      .order("name", { ascending: true }),
    adminDb
      .from("template_items")
      .select(
        "id, template_id, label_en, label_hi, hint_en, hint_hi, required, sort_order"
      )
      .eq("firm_id", result.context.firmId)
      .order("sort_order", { ascending: true }),
  ]);

  if (tplRes.error || itemsRes.error) {
    log.error("list_templates_failed", {
      firmId: result.context.firmId,
      tplCode: tplRes.error?.code,
      itemsCode: itemsRes.error?.code,
    });
    return jsonError(500, "FETCH_FAILED", "Could not load templates.");
  }

  const itemsByTemplate = new Map<string, TemplateItemDto[]>();
  for (const row of (itemsRes.data ?? []) as RawTemplateItemRow[]) {
    const list = itemsByTemplate.get(row.template_id) ?? [];
    list.push({
      id: row.id,
      labelEn: row.label_en,
      labelHi: row.label_hi,
      hintEn: row.hint_en,
      hintHi: row.hint_hi,
      required: row.required,
      sortOrder: row.sort_order,
    });
    itemsByTemplate.set(row.template_id, list);
  }

  const templates: TemplateDto[] = ((tplRes.data ?? []) as RawTemplateRow[]).map(
    (tpl) => ({
      id: tpl.id,
      name: tpl.name,
      createdAt: tpl.created_at,
      updatedAt: tpl.updated_at,
      items: itemsByTemplate.get(tpl.id) ?? [],
    })
  );

  return NextResponse.json(
    { templates },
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

  const parsed = upsertTemplateSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      400,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Invalid template."
    );
  }

  const adminDb = createServiceClient();
  const { data: tpl, error: tplErr } = await adminDb
    .from("templates")
    .insert({
      firm_id: result.context.firmId,
      name: parsed.data.name,
    })
    .select("id, name, created_at, updated_at")
    .single();

  if (tplErr || !tpl) {
    log.error("create_template_failed", {
      firmId: result.context.firmId,
      code: tplErr?.code,
    });
    return jsonError(500, "CREATE_FAILED", "Could not create template.");
  }

  const itemPayload = parsed.data.items.map((item, idx) => ({
    template_id: tpl.id,
    firm_id: result.context.firmId,
    label_en: item.labelEn,
    label_hi: item.labelHi,
    hint_en: item.hintEn,
    hint_hi: item.hintHi,
    required: item.required,
    sort_order: idx,
  }));

  const { data: insertedItems, error: itemsErr } = await adminDb
    .from("template_items")
    .insert(itemPayload)
    .select("id, label_en, label_hi, hint_en, hint_hi, required, sort_order")
    .order("sort_order", { ascending: true });

  if (itemsErr) {
    // Clean up orphaned template row if item insert failed.
    await adminDb
      .from("templates")
      .delete()
      .eq("id", tpl.id)
      .eq("firm_id", result.context.firmId);
    log.error("create_template_items_failed", {
      firmId: result.context.firmId,
      code: itemsErr.code,
    });
    return jsonError(500, "CREATE_FAILED", "Could not save template items.");
  }

  await adminDb.from("audit_log").insert({
    firm_id: result.context.firmId,
    actor: result.context.userId,
    action: "template.created",
    target_id: tpl.id,
    metadata: { item_count: itemPayload.length },
  });

  const template: TemplateDto = {
    id: tpl.id,
    name: tpl.name,
    createdAt: tpl.created_at,
    updatedAt: tpl.updated_at,
    items: (insertedItems ?? []).map((row) => ({
      id: row.id,
      labelEn: row.label_en,
      labelHi: row.label_hi,
      hintEn: row.hint_en,
      hintHi: row.hint_hi,
      required: row.required,
      sortOrder: row.sort_order,
    })),
  };

  return NextResponse.json(
    { template },
    { status: 201, headers: { "Cache-Control": "no-store" } }
  );
}
