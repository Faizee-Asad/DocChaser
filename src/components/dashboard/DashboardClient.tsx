"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Plus, Search } from "lucide-react";
import type { RequestStatus } from "@/lib/db/types";
import { formatDueDate } from "@/lib/domain/request-status";

export interface DashboardRequestItem {
  id: string;
  clientName: string;
  title: string;
  dueDate: string | null;
  status: RequestStatus;
  overdue: boolean;
  lastRemindedAt: string | null;
  createdAt: string;
}

type FilterKey = "all" | RequestStatus | "overdue";

const STATUS_BADGE: Record<RequestStatus, string> = {
  pending: "bg-slate-100 text-slate-700",
  partial: "bg-amber-100 text-amber-900",
  submitted: "bg-blue-100 text-blue-900",
  completed: "bg-emerald-100 text-emerald-900",
};

interface DashboardClientProps {
  firmName: string;
  userName: string;
  role: string;
  requests: DashboardRequestItem[];
  activeClientsCount: number;
  templatesCount: number;
}

export function DashboardClient({
  firmName,
  userName,
  role,
  requests,
  activeClientsCount,
  templatesCount,
}: DashboardClientProps) {
  const [filter, setFilter] = useState<FilterKey>("all");
  const [search, setSearch] = useState("");

  const counts = useMemo(() => {
    const map = {
      all: requests.length,
      pending: 0,
      partial: 0,
      submitted: 0,
      completed: 0,
      overdue: 0,
    };
    for (const r of requests) {
      map[r.status] += 1;
      if (r.overdue) map.overdue += 1;
    }
    return map;
  }, [requests]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return requests.filter((r) => {
      if (filter === "overdue" && !r.overdue) return false;
      if (filter !== "all" && filter !== "overdue" && r.status !== filter) {
        return false;
      }
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.clientName.toLowerCase().includes(q)
      );
    });
  }, [requests, filter, search]);

  const filterCards: Array<{
    key: FilterKey;
    label: string;
    count: number;
    accent?: string;
  }> = [
    { key: "all", label: "All", count: counts.all },
    { key: "pending", label: "Pending", count: counts.pending },
    { key: "partial", label: "Partial", count: counts.partial, accent: "text-amber-800" },
    { key: "submitted", label: "Submitted", count: counts.submitted, accent: "text-blue-800" },
    { key: "completed", label: "Completed", count: counts.completed, accent: "text-emerald-800" },
    { key: "overdue", label: "Overdue", count: counts.overdue, accent: "text-red-700" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--ink)]">
            {firmName}
          </h1>
          <p className="mt-1 text-sm text-[var(--ink-muted)]">
            {userName} ({role}) · {activeClientsCount} clients · {templatesCount} templates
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

      {/* Status count filter cards (PRD F11) */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {filterCards.map((card) => {
          const active = filter === card.key;
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => setFilter(card.key)}
              aria-pressed={active}
              className={`rounded-2xl border p-4 text-left shadow-sm transition ${
                active
                  ? "border-[var(--brand)] bg-[var(--brand-soft)]"
                  : "border-[var(--border)] bg-[var(--surface-card)] hover:border-[var(--brand)]"
              }`}
            >
              <p className="text-xs font-medium text-[var(--ink-muted)]">
                {card.label}
              </p>
              <p
                className={`mt-1 text-2xl font-semibold ${
                  card.accent ?? "text-[var(--ink)]"
                }`}
              >
                {card.count}
              </p>
            </button>
          );
        })}
      </div>

      {/* Search bar */}
      <div className="relative max-w-sm">
        <Search
          className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--ink-muted)]"
          aria-hidden="true"
        />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter by client or title..."
          aria-label="Filter requests"
          className="block w-full rounded-lg border border-[var(--border)] bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-[var(--brand)] focus:ring-2 focus:ring-[var(--brand-soft)]"
        />
      </div>

      {/* Request list */}
      <section className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] shadow-sm">
        {filtered.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-[var(--ink-muted)]">
            {requests.length === 0
              ? "No document requests yet. Click New request to send your first WhatsApp link."
              : "No requests match this filter."}
          </p>
        ) : (
          <ul className="divide-y divide-[var(--border)]">
            {filtered.map((r) => (
              <li key={r.id}>
                <Link
                  href={`/requests/${r.id}`}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 transition hover:bg-[var(--surface)]"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-[var(--ink)]">{r.title}</p>
                    <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                      {r.clientName} · Due: {formatDueDate(r.dueDate)}
                      {r.lastRemindedAt
                        ? ` · Reminded ${new Date(r.lastRemindedAt).toLocaleDateString("en-IN")}`
                        : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {r.overdue ? (
                      <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-medium text-red-900">
                        Overdue
                      </span>
                    ) : null}
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${STATUS_BADGE[r.status]}`}
                    >
                      {r.status}
                    </span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
