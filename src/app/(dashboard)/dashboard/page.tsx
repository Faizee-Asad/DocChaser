import Link from "next/link";
import { Settings } from "lucide-react";
import { getFirmContext } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const result = await getFirmContext();
  if (result.status !== "ok") {
    return null;
  }

  const { context } = result;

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
          href="/settings"
          className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-white px-3.5 py-2 text-sm font-medium text-[var(--ink)] hover:bg-[var(--surface)]"
        >
          <Settings className="h-4 w-4" aria-hidden="true" />
          Firm settings
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-5 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wide text-[var(--ink-muted)]">
            Role
          </p>
          <p className="mt-2 text-xl font-semibold capitalize text-[var(--ink)]">
            {context.role}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-5 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wide text-[var(--ink-muted)]">
            Retention Period
          </p>
          <p className="mt-2 text-xl font-semibold text-[var(--ink)]">
            {context.retentionDays} days
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-5 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wide text-[var(--ink-muted)]">
            Workspace Status
          </p>
          <p className="mt-2 text-xl font-semibold text-[var(--brand)]">
            M2 Active
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface-card)] p-6 text-sm text-[var(--ink-muted)]">
        Clients and ITR/GST checklist templates arrive in{" "}
        <span className="font-medium text-[var(--ink)]">Milestone 3</span>.
        Document requests and the mobile upload page arrive in{" "}
        <span className="font-medium text-[var(--ink)]">Milestone 4</span>.
      </div>
    </div>
  );
}
