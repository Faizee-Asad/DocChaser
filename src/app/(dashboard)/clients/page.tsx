import { ClientsClient } from "@/components/clients/ClientsClient";
import { getFirmContext } from "@/lib/auth/server";
import { createServiceClient } from "@/lib/db/server";
import type { ClientDto } from "@/lib/db/types";

export const dynamic = "force-dynamic";

export default async function ClientsPage() {
  const result = await getFirmContext();
  if (result.status !== "ok") return null;

  const adminDb = createServiceClient();
  const { data } = await adminDb
    .from("clients")
    .select("id, name, phone, notes, archived_at, created_at, updated_at")
    .eq("firm_id", result.context.firmId)
    .is("archived_at", null)
    .order("name", { ascending: true })
    .limit(200);

  const initialClients: ClientDto[] = (data ?? []).map((row) => ({
    id: row.id as string,
    name: row.name as string,
    phone: row.phone as string,
    notes: row.notes as string,
    archivedAt: (row.archived_at as string | null) ?? null,
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  }));

  return <ClientsClient initialClients={initialClients} />;
}
