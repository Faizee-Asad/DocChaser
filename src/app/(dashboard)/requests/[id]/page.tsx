import { notFound } from "next/navigation";
import {
  RequestDetailClient,
  type RequestDetailData,
} from "@/components/requests/RequestDetailClient";
import { getFirmContext } from "@/lib/auth/server";
import { createServiceClient } from "@/lib/db/server";
import {
  isRequestOverdue,
  type RequestItemStatus,
  type RequestStatus,
} from "@/lib/domain/request-status";
import { uuidParamSchema } from "@/lib/validation/auth";

export const dynamic = "force-dynamic";

export default async function RequestDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const result = await getFirmContext();
  if (result.status !== "ok") return null;

  const { id } = await params;
  if (!uuidParamSchema.safeParse(id).success) {
    notFound();
  }

  const adminDb = createServiceClient();
  const { data: reqRow } = await adminDb
    .from("requests")
    .select(
      "id, client_id, title, due_date, status, expires_at, revoked_at, last_reminded_at"
    )
    .eq("id", id)
    .eq("firm_id", result.context.firmId)
    .maybeSingle();

  if (!reqRow) {
    notFound();
  }

  const [clientRes, itemsRes, filesRes] = await Promise.all([
    adminDb
      .from("clients")
      .select("id, name, phone")
      .eq("id", reqRow.client_id)
      .eq("firm_id", result.context.firmId)
      .maybeSingle(),
    adminDb
      .from("request_items")
      .select("id, label_en, label_hi, hint_en, required, status, reject_reason")
      .eq("request_id", reqRow.id)
      .eq("firm_id", result.context.firmId)
      .order("sort_order", { ascending: true }),
    adminDb
      .from("files")
      .select("id, request_item_id, original_name, mime, size, uploaded_by_role, uploaded_at")
      .eq("firm_id", result.context.firmId)
      .is("deleted_at", null)
      .order("uploaded_at", { ascending: false }),
  ]);

  const itemIds = new Set((itemsRes.data ?? []).map((i) => i.id as string));
  const filesByItem = new Map<
    string,
    Array<{
      id: string;
      originalName: string;
      mime: string;
      size: number;
      uploadedByRole: "client" | "staff";
      uploadedAt: string;
    }>
  >();
  for (const f of filesRes.data ?? []) {
    const itemId = f.request_item_id as string;
    if (!itemIds.has(itemId)) continue;
    const list = filesByItem.get(itemId) ?? [];
    list.push({
      id: f.id as string,
      originalName: f.original_name as string,
      mime: f.mime as string,
      size: Number(f.size),
      uploadedByRole: f.uploaded_by_role as "client" | "staff",
      uploadedAt: f.uploaded_at as string,
    });
    filesByItem.set(itemId, list);
  }

  const status = reqRow.status as RequestStatus;
  const dueDate = (reqRow.due_date as string | null) ?? null;

  const initialData: RequestDetailData = {
    id: reqRow.id as string,
    title: reqRow.title as string,
    dueDate,
    status,
    overdue: isRequestOverdue(dueDate, status),
    expiresAt: reqRow.expires_at as string,
    revokedAt: (reqRow.revoked_at as string | null) ?? null,
    lastRemindedAt: (reqRow.last_reminded_at as string | null) ?? null,
    client: clientRes.data
      ? {
          id: clientRes.data.id as string,
          name: clientRes.data.name as string,
          phone: clientRes.data.phone as string,
        }
      : null,
    items: (itemsRes.data ?? []).map((item) => ({
      id: item.id as string,
      labelEn: item.label_en as string,
      labelHi: item.label_hi as string,
      hintEn: item.hint_en as string,
      required: item.required as boolean,
      status: item.status as RequestItemStatus,
      rejectReason: (item.reject_reason as string | null) ?? null,
      files: filesByItem.get(item.id as string) ?? [],
    })),
  };

  return (
    <RequestDetailClient
      initialData={initialData}
      userRole={result.context.role}
    />
  );
}
