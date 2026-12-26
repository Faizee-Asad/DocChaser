import {
  DashboardClient,
  type DashboardRequestItem,
} from "@/components/dashboard/DashboardClient";
import { getFirmContext } from "@/lib/auth/server";
import { createServiceClient } from "@/lib/db/server";
import { isRequestOverdue, type RequestStatus } from "@/lib/domain/request-status";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const result = await getFirmContext();
  if (result.status !== "ok") return null;

  const { context } = result;
  const adminDb = createServiceClient();
  const [clientsCountRes, templatesCountRes, requestsRes, clientsRes] =
    await Promise.all([
      adminDb
        .from("clients")
        .select("id", { count: "exact", head: true })
        .eq("firm_id", context.firmId)
        .is("archived_at", null),
      adminDb
        .from("templates")
        .select("id", { count: "exact", head: true })
        .eq("firm_id", context.firmId),
      adminDb
        .from("requests")
        .select("id, client_id, title, due_date, status, last_reminded_at, created_at")
        .eq("firm_id", context.firmId)
        .order("created_at", { ascending: false })
        .limit(200),
      adminDb
        .from("clients")
        .select("id, name")
        .eq("firm_id", context.firmId),
    ]);

  const clientNames = new Map(
    (clientsRes.data ?? []).map((c) => [c.id as string, c.name as string])
  );

  const requests: DashboardRequestItem[] = (requestsRes.data ?? []).map((r) => {
    const status = r.status as RequestStatus;
    const dueDate = (r.due_date as string | null) ?? null;
    return {
      id: r.id as string,
      clientName: clientNames.get(r.client_id as string) ?? "Client",
      title: r.title as string,
      dueDate,
      status,
      overdue: isRequestOverdue(dueDate, status),
      lastRemindedAt: (r.last_reminded_at as string | null) ?? null,
      createdAt: r.created_at as string,
    };
  });

  return (
    <DashboardClient
      firmName={context.firmName}
      userName={context.userName}
      role={context.role}
      requests={requests}
      activeClientsCount={clientsCountRes.count ?? 0}
      templatesCount={templatesCountRes.count ?? 0}
    />
  );
}
