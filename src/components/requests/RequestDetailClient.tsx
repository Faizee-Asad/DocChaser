"use client";

import { useState } from "react";
import Link from "next/link";
import { Ban, Check, Copy, ExternalLink, RefreshCw } from "lucide-react";
import type { RequestItemStatus, RequestStatus } from "@/lib/db/types";
import { formatPhoneDisplay } from "@/lib/domain/phone";
import { formatDueDate } from "@/lib/domain/request-status";

interface FileEntry {
  id: string;
  originalName: string;
  mime: string;
  size: number;
  uploadedByRole: "client" | "staff";
  uploadedAt: string;
}

interface ItemEntry {
  id: string;
  labelEn: string;
  labelHi: string;
  hintEn: string;
  required: boolean;
  status: RequestItemStatus;
  rejectReason: string | null;
  files: FileEntry[];
}

export interface RequestDetailData {
  id: string;
  title: string;
  dueDate: string | null;
  status: RequestStatus;
  overdue: boolean;
  expiresAt: string;
  revokedAt: string | null;
  lastRemindedAt: string | null;
  client: { id: string; name: string; phone: string } | null;
  items: ItemEntry[];
}

const STATUS_STYLES: Record<string, string> = {
  pending: "bg-slate-100 text-slate-700",
  partial: "bg-amber-100 text-amber-900",
  submitted: "bg-blue-100 text-blue-900",
  completed: "bg-emerald-100 text-emerald-900",
  uploaded: "bg-blue-100 text-blue-900",
  approved: "bg-emerald-100 text-emerald-900",
  rejected: "bg-red-100 text-red-900",
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function RequestDetailClient({
  initialData,
}: {
  initialData: RequestDetailData;
}) {
  const [data, setData] = useState(initialData);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [freshLink, setFreshLink] = useState<{
    uploadUrl: string;
    whatsappUrl: string | null;
    expiresAt: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  async function handleRegenerate() {
    const ok = window.confirm(
      "Generate a new secret link? The previous link will stop working immediately."
    );
    if (!ok) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/requests/${encodeURIComponent(data.id)}/token`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "regenerate" }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        setError(body?.error?.message || "Could not regenerate link.");
        return;
      }
      setFreshLink({
        uploadUrl: body.uploadUrl as string,
        whatsappUrl: (body.whatsappUrl as string | null) ?? null,
        expiresAt: body.expiresAt as string,
      });
      setData((prev) => ({
        ...prev,
        revokedAt: null,
        expiresAt: body.expiresAt as string,
      }));
    } finally {
      setBusy(false);
    }
  }

  async function handleRevoke() {
    const ok = window.confirm(
      "Revoke this upload link now? The client will no longer be able to upload until you generate a new link."
    );
    if (!ok) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/requests/${encodeURIComponent(data.id)}/token`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        setError(body?.error?.message || "Could not revoke link.");
        return;
      }
      setFreshLink(null);
      setData((prev) => ({ ...prev, revokedAt: new Date().toISOString() }));
    } finally {
      setBusy(false);
    }
  }

  async function handleCopy() {
    if (!freshLink) return;
    await navigator.clipboard.writeText(freshLink.uploadUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            href="/dashboard"
            className="text-xs font-medium text-[var(--brand)] hover:underline"
          >
            ← Back to dashboard
          </Link>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[var(--ink)]">
            {data.title}
          </h1>
          <p className="mt-1 text-sm text-[var(--ink-muted)]">
            {data.client
              ? `${data.client.name} · ${formatPhoneDisplay(data.client.phone)}`
              : "Client"}
            {" · "}
            Due: {formatDueDate(data.dueDate)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${
              STATUS_STYLES[data.status] ?? "bg-slate-100 text-slate-700"
            }`}
          >
            {data.status}
          </span>
          {data.overdue ? (
            <span className="rounded-full bg-red-100 px-3 py-1 text-xs font-semibold text-red-900">
              Overdue
            </span>
          ) : null}
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900"
        >
          {error}
        </div>
      ) : null}

      {/* Link controls */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm">
            <p className="font-semibold text-[var(--ink)]">Client Upload Link</p>
            <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
              {data.revokedAt ? (
                <span className="font-medium text-red-700">
                  Link revoked — client cannot upload.
                </span>
              ) : (
                <>
                  Active · expires{" "}
                  {new Date(data.expiresAt).toLocaleDateString("en-IN")} (only
                  hash stored).
                </>
              )}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={handleRegenerate}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--brand)] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[var(--brand-hover)] disabled:opacity-60"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Regenerate link
            </button>
            {!data.revokedAt ? (
              <button
                type="button"
                disabled={busy}
                onClick={handleRevoke}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-60"
              >
                <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                Revoke link
              </button>
            ) : null}
          </div>
        </div>

        {freshLink ? (
          <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-900">
              New link (shown once — previous link stopped working)
            </p>
            <p className="mt-1.5 break-all rounded-md border border-emerald-200 bg-white px-3 py-2 font-mono text-xs">
              {freshLink.uploadUrl}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--brand)] px-3 py-1.5 text-xs font-medium text-white"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? "Copied" : "Copy link"}
              </button>
              {freshLink.whatsappUrl ? (
                <a
                  href={freshLink.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-medium text-emerald-900"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Send on WhatsApp
                </a>
              ) : null}
            </div>
          </div>
        ) : null}
      </section>

      {/* Checklist items */}
      <section className="space-y-3">
        <h2 className="text-base font-semibold text-[var(--ink)]">
          Checklist items ({data.items.length})
        </h2>
        {data.items.map((item) => (
          <article
            key={item.id}
            className="rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-5 shadow-sm"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="font-medium text-[var(--ink)]">
                  {item.labelEn}{" "}
                  <span className="ml-1.5 text-xs font-normal text-[var(--ink-muted)]">
                    {item.required ? "(Required)" : "(Optional)"}
                  </span>
                </h3>
                <p className="text-xs text-[var(--ink-muted)]">{item.labelHi}</p>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${
                  STATUS_STYLES[item.status] ?? "bg-slate-100 text-slate-700"
                }`}
              >
                {item.status}
              </span>
            </div>

            {item.rejectReason ? (
              <p className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900">
                Rejection reason: {item.rejectReason}
              </p>
            ) : null}

            <div className="mt-3 border-t border-[var(--border)] pt-3 text-xs text-[var(--ink-muted)]">
              {item.files.length === 0 ? (
                <p>No files uploaded yet.</p>
              ) : (
                <ul className="space-y-1.5">
                  {item.files.map((file) => (
                    <li
                      key={file.id}
                      className="flex flex-wrap items-center justify-between gap-2 text-[var(--ink)]"
                    >
                      <span className="truncate font-medium">
                        {file.originalName}
                      </span>
                      <span className="text-[var(--ink-muted)]">
                        {formatBytes(file.size)} · {file.uploadedByRole}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </article>
        ))}
        <p className="text-xs text-[var(--ink-muted)]">
          Approve/reject controls, staff upload, reminders, and file previews arrive in Milestone 5. Single-file &amp; ZIP downloads arrive in Milestone 6.
        </p>
      </section>
    </div>
  );
}
