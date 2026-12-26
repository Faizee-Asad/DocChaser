import { NextResponse } from "next/server";
import {
  getFirmContext,
  jsonError,
  verifySameOrigin,
} from "@/lib/auth/server";
import { createServiceClient } from "@/lib/db/server";
import type { ClientDto } from "@/lib/db/types";
import { sanitizeSearchQuery } from "@/lib/domain/phone";
import { log } from "@/lib/security/logger";
import { createClientSchema } from "@/lib/validation/m3";

export const dynamic = "force-dynamic";

interface RawClientRow {
  id: string;
  name: string;
  phone: string;
  notes: string;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}

function mapClient(row: RawClientRow): ClientDto {
  return {
    id: row.id,
    name: row.name,
    phone: row.phone,
    notes: row.notes,
    archivedAt: row.archived_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function GET(request: Request) {
  const result = await getFirmContext(request);
  if (result.status !== "ok") {
    return jsonError(401, "UNAUTHORIZED", "Firm membership required.");
  }

  const url = new URL(request.url);
  const archived = url.searchParams.get("archived") === "1";
  const q = sanitizeSearchQuery(url.searchParams.get("q") ?? "");

  const adminDb = createServiceClient();
  let query = adminDb
    .from("clients")
    .select("id, name, phone, notes, archived_at, created_at, updated_at")
    .eq("firm_id", result.context.firmId);

  query = archived
    ? query.not("archived_at", "is", null)
    : query.is("archived_at", null);

  if (q.length > 0) {
    query = query.or(`name.ilike.%${q}%,phone.ilike.%${q}%`);
  }

  const { data, error } = await query.order("name", { ascending: true }).limit(200);

  if (error) {
    log.error("list_clients_failed", {
      firmId: result.context.firmId,
      code: error.code,
    });
    return jsonError(500, "FETCH_FAILED", "Could not load clients.");
  }

  return NextResponse.json(
    { clients: ((data ?? []) as RawClientRow[]).map(mapClient) },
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

  const parsed = createClientSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      400,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Invalid client details."
    );
  }

  const adminDb = createServiceClient();
  const { data, error } = await adminDb
    .from("clients")
    .insert({
      firm_id: result.context.firmId,
      name: parsed.data.name,
      phone: parsed.data.phone,
      notes: parsed.data.notes,
    })
    .select("id, name, phone, notes, archived_at, created_at, updated_at")
    .single();

  if (error || !data) {
    log.error("create_client_failed", {
      firmId: result.context.firmId,
      code: error?.code,
    });
    return jsonError(500, "CREATE_FAILED", "Could not create client.");
  }

  await adminDb.from("audit_log").insert({
    firm_id: result.context.firmId,
    actor: result.context.userId,
    action: "client.created",
    target_id: (data as RawClientRow).id,
    metadata: {},
  });

  return NextResponse.json(
    { client: mapClient(data as RawClientRow) },
    { status: 201, headers: { "Cache-Control": "no-store" } }
  );
}
