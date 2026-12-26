import Link from "next/link";
import { FileText, Plus, Users } from "lucide-react";
import { getFirmContext } from "@/lib/auth/server";
import { createServiceClient } from "@/lib/db/server";
import {
  formatDueDate,
  isRequestOverdue,
  type RequestStatus,
} from "@/lib/domain/request-status";

export const dynamic = "force-dynamic";

const STATUS_BADGE: Record<RequestStatus, string> = {
  pending: "bg-slate-100 text-slate-700",
  partial: "bg-amber-100 text-amber-900",
  submitted: "bg-blue-100 text-blue-900",
  completed: "bg-emerald-100 text-emerald-900",
};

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
        .select("id, client_id, title, due_date, status, created_at")
        .eq("firm_id", context.firmId)
        .order("created_at", { ascending: false })
        .limit(20),
      adminDb
        .from("clients")
        .select("id, name")
        .eq("firm_id", context.firmId),
    ]);

  const clientNames = new Map(
    (clientsRes.data ?? []).map((c) => [c.id as string, c.name as string])
  );
  const requests = requestsRes.data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--ink)]">
            {context.firmName}
          </h1>
          <p className="mt-1 text-sm text-[var(--ink-muted)]">
            Signed in as {context.userName} ({context.role}).
          </p>
        </div>
        <Link
          href="/requests/new"
          className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--brand)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--brand-hover)]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          New request
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-5 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wide text-[var(--ink-muted)]">
            Document Requests
          </p>
          <p className="mt-2 text-2xl font-semibold text-[var(--ink)]">
            {requests.length}
          </p>
        </div>
        <Link
          href="/clients"
          className="rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-5 shadow-sm transition hover:border-[var(--brand)]"
        >
          <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-[var(--ink-muted)]">
            <Users className="h-3.5 w-3.5" aria-hidden="true" />
            Active Clients
          </p>
          <p className="mt-2 text-2xl font-semibold text-[var(--ink)]">
            {clientsCountRes.count ?? 0}
          </p>
        </Link>
        <Link
          href="/templates"
          className="rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-5 shadow-sm transition hover:border-[var(--brand)]"
        >
          <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-[var(--ink-muted)]">
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            Templates
          </p>
          <p className="mt-2 text-2xl font-semibold text-[var(--ink)]">
            {templatesCountRes.count ?? 0}
          </p>
        </Link>
      </div>

      <section className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] shadow-sm">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-3.5">
          <h2 className="text-sm font-semibold text-[var(--ink)]">
            Recent requests
          </h2>
          <Link
            href="/requests/new"
            className="text-xs font-medium text-[var(--brand)] hover:underline"
          >
            + New
          </Link>
        </div>

        {requests.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-[var(--ink-muted)]">
            No document requests yet. Create your first request and send the link on WhatsApp.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--border)]">
            {requests.map((r) => {
              const status = r.status as RequestStatus;
              const dueDate = (r.due_date as string | null) ?? null;
              const overdue = isRequestOverdue(dueDate, status);
              return (
                <li key={r.id as string}>
                  <Link
                    href={`/requests/${r.id as string}`}
                    className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 transition hover:bg-[var(--surface)]"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-[var(--ink)]">
                        {r.title as string}
                      </p>
                      <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                        {clientNames.get(r.client_id as string) ?? "Client"} ·
                        Due: {formatDueDate(dueDate)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {overdue ? (
                        <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-medium text-red-900">
                          Overdue
                        </span>
                      ) : null}
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${STATUS_BADGE[status]}`}
                      >
                        {status}
                      </span>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
