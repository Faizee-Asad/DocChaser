import { createServiceClient } from "@/lib/db/server";
import type {
  PublicUploadItemDto,
  PublicUploadRequestDto,
  RequestItemStatus,
  RequestStatus,
} from "@/lib/db/types";
import { hashSecretToken, isValidTokenFormat } from "@/lib/security/tokens";

export interface ActiveRequestLookup {
  id: string;
  firmId: string;
  title: string;
  dueDate: string | null;
  status: RequestStatus;
  expiresAt: string;
}

/**
 * Looks up an active, non-revoked, unexpired request using ONLY the SHA-256 hash
 * of the secret token. Returns null for any invalid/expired/revoked token.
 */
export async function findActiveRequestByToken(
  token: string
): Promise<ActiveRequestLookup | null> {
  if (!isValidTokenFormat(token)) {
    return null;
  }

  const tokenHash = hashSecretToken(token);
  const adminDb = createServiceClient();
  const { data: reqRow } = await adminDb
    .from("requests")
    .select("id, firm_id, title, due_date, status, expires_at, revoked_at")
    .eq("token_hash", tokenHash)
    .maybeSingle();

  if (
    !reqRow ||
    reqRow.revoked_at ||
    new Date(reqRow.expires_at as string).getTime() <= Date.now()
  ) {
    return null;
  }

  return {
    id: reqRow.id as string,
    firmId: reqRow.firm_id as string,
    title: reqRow.title as string,
    dueDate: (reqRow.due_date as string | null) ?? null,
    status: reqRow.status as RequestStatus,
    expiresAt: reqRow.expires_at as string,
  };
}

/**
 * Builds the strictly allowlisted DTO for public `/u/[token]` views.
 * Per PRD §10 & Decision #6: NEVER returns filenames, S3 keys, client phone,
 * or previously uploaded file contents/URLs — only item status, count, and reject reason.
 */
export async function getPublicUploadPayload(
  token: string
): Promise<PublicUploadRequestDto | null> {
  const active = await findActiveRequestByToken(token);
  if (!active) return null;

  const adminDb = createServiceClient();
  const [firmRes, itemsRes, filesRes] = await Promise.all([
    adminDb
      .from("firms")
      .select("name, retention_days")
      .eq("id", active.firmId)
      .maybeSingle(),
    adminDb
      .from("request_items")
      .select("id, label_en, label_hi, hint_en, hint_hi, required, sort_order, status, reject_reason")
      .eq("request_id", active.id)
      .eq("firm_id", active.firmId)
      .order("sort_order", { ascending: true }),
    adminDb
      .from("files")
      .select("request_item_id")
      .eq("firm_id", active.firmId)
      .is("deleted_at", null),
  ]);

  if (!firmRes.data || !itemsRes.data) {
    return null;
  }

  const itemIdSet = new Set(itemsRes.data.map((i) => i.id as string));
  const countByItem = new Map<string, number>();
  for (const f of filesRes.data ?? []) {
    const itemId = f.request_item_id as string;
    if (!itemIdSet.has(itemId)) continue;
    countByItem.set(itemId, (countByItem.get(itemId) ?? 0) + 1);
  }

  const items: PublicUploadItemDto[] = itemsRes.data.map((row) => ({
    id: row.id as string,
    labelEn: row.label_en as string,
    labelHi: row.label_hi as string,
    hintEn: row.hint_en as string,
    hintHi: row.hint_hi as string,
    required: row.required as boolean,
    sortOrder: row.sort_order as number,
    status: row.status as RequestItemStatus,
    rejectReason: (row.reject_reason as string | null) ?? null,
    fileCount: countByItem.get(row.id as string) ?? 0,
  }));

  return {
    firmName: firmRes.data.name as string,
    retentionDays: firmRes.data.retention_days as number,
    title: active.title,
    dueDate: active.dueDate,
    status: active.status,
    expiresAt: active.expiresAt,
    items,
  };
}
