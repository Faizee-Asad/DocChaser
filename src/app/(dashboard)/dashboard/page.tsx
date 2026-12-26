import Link from "next/link";
import { FileText, Settings, Users } from "lucide-react";
import { getFirmContext } from "@/lib/auth/server";
import { createServiceClient } from "@/lib/db/server";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const result = await getFirmContext();
  if (result.status !== "ok") return null;

  const { context } = result;
  const adminDb = createServiceClient();
  const [clientsCountRes, templatesCountRes] = await Promise.all([
    adminDb
      .from("clients")
      .select("id", { count: "exact", head: true })
      .eq("firm_id", context.firmId)
      .is("archived_at", null),
    adminDb
      .from("templates")
      .select("id", { count: "exact", head: true })
      .eq("firm_id", context.firmId),
  ]);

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
        <div className="flex flex-wrap gap-2">
          <Link
            href="/clients"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--brand)] px-3.5 py-2 text-sm font-medium text-white hover:bg-[var(--brand-hover)]"
          >
            <Users className="h-4 w-4" aria-hidden="true" />
            Clients
          </Link>
          <Link
            href="/templates"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-white px-3.5 py-2 text-sm font-medium text-[var(--ink)] hover:bg-[var(--surface)]"
          >
            <FileText className="h-4 w-4" aria-hidden="true" />
            Templates
          </Link>
          <Link
            href="/settings"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-white px-3.5 py-2 text-sm font-medium text-[var(--ink)] hover:bg-[var(--surface)]"
          >
            <Settings className="h-4 w-4" aria-hidden="true" />
            Settings
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Link
          href="/clients"
          className="rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-5 shadow-sm transition hover:border-[var(--brand)]"
        >
          <p className="text-xs font-medium uppercase tracking-wide text-[var(--ink-muted)]">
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
          <p className="text-xs font-medium uppercase tracking-wide text-[var(--ink-muted)]">
            Checklist Templates
          </p>
          <p className="mt-2 text-2xl font-semibold text-[var(--ink)]">
            {templatesCountRes.count ?? 0}
          </p>
        </Link>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-5 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wide text-[var(--ink-muted)]">
            Retention Period
          </p>
          <p className="mt-2 text-2xl font-semibold text-[var(--ink)]">
            {context.retentionDays} days
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface-card)] p-6 text-sm text-[var(--ink-muted)]">
        Document requests and the mobile upload page arrive in{" "}
        <span className="font-medium text-[var(--ink)]">Milestone 4</span>.
        Review, reminders, and status filters arrive in{" "}
        <span className="font-medium text-[var(--ink)]">Milestone 5</span>.
      </div>
    </div>
  );
}
