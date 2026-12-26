import { TemplatesClient } from "@/components/templates/TemplatesClient";
import { getFirmContext } from "@/lib/auth/server";
import { createServiceClient } from "@/lib/db/server";
import type { TemplateDto, TemplateItemDto } from "@/lib/db/types";

export const dynamic = "force-dynamic";

export default async function TemplatesPage() {
  const result = await getFirmContext();
  if (result.status !== "ok") return null;

  const adminDb = createServiceClient();
  const [tplRes, itemsRes] = await Promise.all([
    adminDb
      .from("templates")
      .select("id, name, created_at, updated_at")
      .eq("firm_id", result.context.firmId)
      .order("name", { ascending: true }),
    adminDb
      .from("template_items")
      .select("id, template_id, label_en, label_hi, hint_en, hint_hi, required, sort_order")
      .eq("firm_id", result.context.firmId)
      .order("sort_order", { ascending: true }),
  ]);

  const itemsByTemplate = new Map<string, TemplateItemDto[]>();
  for (const row of itemsRes.data ?? []) {
    const templateId = row.template_id as string;
    const list = itemsByTemplate.get(templateId) ?? [];
    list.push({
      id: row.id as string,
      labelEn: row.label_en as string,
      labelHi: row.label_hi as string,
      hintEn: row.hint_en as string,
      hintHi: row.hint_hi as string,
      required: row.required as boolean,
      sortOrder: row.sort_order as number,
    });
    itemsByTemplate.set(templateId, list);
  }

  const initialTemplates: TemplateDto[] = (tplRes.data ?? []).map((tpl) => ({
    id: tpl.id as string,
    name: tpl.name as string,
    createdAt: tpl.created_at as string,
    updatedAt: tpl.updated_at as string,
    items: itemsByTemplate.get(tpl.id as string) ?? [],
  }));

  return <TemplatesClient initialTemplates={initialTemplates} />;
}
