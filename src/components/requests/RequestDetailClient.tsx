"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import {
  Ban,
  Bell,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FolderArchive,
  RefreshCw,
  Trash2,
  UploadCloud,
  XCircle,
} from "lucide-react";
import type { MemberRole, RequestItemStatus, RequestStatus } from "@/lib/db/types";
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

function uploadViaXhr(
  url: string,
  fields: Record<string, string>,
  file: File,
  onProgress: (percent: number) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    const fd = new FormData();
    for (const [k, v] of Object.entries(fields)) {
      fd.append(k, v);
    }
    fd.append("file", file);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url, true);
    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && evt.total > 0) {
        onProgress(Math.round((evt.loaded / evt.total) * 100));
      }
    };
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300
        ? resolve()
        : reject(new Error(`Upload failed (${xhr.status})`));
    xhr.onerror = () => reject(new Error("Network error during upload."));
    xhr.send(fd);
  });
}

export function RequestDetailClient({
  initialData,
  userRole,
}: {
  initialData: RequestDetailData;
  userRole: MemberRole;
}) {
  const [data, setData] = useState(initialData);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [freshLink, setFreshLink] = useState<{
    uploadUrl: string;
    whatsappUrl: string | null;
    expiresAt: string;
    reminded: boolean;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const [rejectingItemId, setRejectingItemId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [uploadProgress, setUploadProgress] = useState<Record<string, number>>({});
  const staffFileInputs = useRef<Record<string, HTMLInputElement | null>>({});

  async function rotateLink(mode: "reminder" | "regenerate") {
    const msg =
      mode === "reminder"
        ? "Create a reminder message with a fresh link? The previous link will stop working immediately (expiry resets to 30 days)."
        : "Generate a new secret link? The previous link will stop working immediately.";
    if (!window.confirm(msg)) return;

    setBusy(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/requests/${encodeURIComponent(data.id)}/token`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode }),
        }
      );
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        setError(body?.error?.message || "Could not generate new link.");
        return;
      }
      setFreshLink({
        uploadUrl: body.uploadUrl as string,
        whatsappUrl: (body.whatsappUrl as string | null) ?? null,
        expiresAt: body.expiresAt as string,
        reminded: mode === "reminder",
      });
      setData((prev) => ({
        ...prev,
        revokedAt: null,
        expiresAt: body.expiresAt as string,
        lastRemindedAt:
          mode === "reminder" ? new Date().toISOString() : prev.lastRemindedAt,
      }));
    } finally {
      setBusy(false);
    }
  }

  async function handleRevoke() {
    if (
      !window.confirm(
        "Revoke this upload link now? The client cannot upload until you generate a new link."
      )
    ) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/requests/${encodeURIComponent(data.id)}/token`,
        { method: "DELETE" }
      );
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

  async function handleReview(
    itemId: string,
    decision: "approved" | "rejected",
    reason?: string
  ) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/requests/${encodeURIComponent(data.id)}/items/${encodeURIComponent(itemId)}/review`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ decision, reason }),
        }
      );
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        setError(body?.error?.message || "Could not save review.");
        return;
      }
      setRejectingItemId(null);
      setRejectReason("");
      setData((prev) => ({
        ...prev,
        status: (body.requestStatus as RequestStatus) ?? prev.status,
        items: prev.items.map((item) =>
          item.id === itemId
            ? {
                ...item,
                status: body.itemStatus as RequestItemStatus,
                rejectReason: (body.rejectReason as string | null) ?? null,
              }
            : item
        ),
      }));
    } finally {
      setBusy(false);
    }
  }

  async function handleStaffUpload(itemId: string, fileList: FileList | null) {
    const file = fileList?.[0];
    if (!file) return;
    const input = staffFileInputs.current[itemId];
    if (input) input.value = "";

    setError(null);
    setUploadProgress((prev) => ({ ...prev, [itemId]: 0 }));
    try {
      const presignRes = await fetch(
        `/api/requests/${encodeURIComponent(data.id)}/items/${encodeURIComponent(itemId)}/presign`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            requestItemId: itemId,
            fileName: file.name,
            contentType: file.type,
            size: file.size,
          }),
        }
      );
      const presignBody = await presignRes.json().catch(() => null);
      if (!presignRes.ok) {
        throw new Error(presignBody?.error?.message || "Could not prepare upload.");
      }

      await uploadViaXhr(
        presignBody.url as string,
        presignBody.fields as Record<string, string>,
        file,
        (pct) => setUploadProgress((prev) => ({ ...prev, [itemId]: pct }))
      );

      const confirmRes = await fetch(
        `/api/requests/${encodeURIComponent(data.id)}/items/${encodeURIComponent(itemId)}/confirm`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            pendingUploadId: presignBody.pendingUploadId as string,
          }),
        }
      );
      const confirmBody = await confirmRes.json().catch(() => null);
      if (!confirmRes.ok) {
        throw new Error(confirmBody?.error?.message || "Could not verify upload.");
      }

      // Refresh full request state so soft-deleted rejected files disappear cleanly.
      const detailRes = await fetch(`/api/requests/${encodeURIComponent(data.id)}`, {
        cache: "no-store",
      });
      if (detailRes.ok) {
        const refreshed = await detailRes.json();
        setData(refreshed.request as RequestDetailData);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploadProgress((prev) => {
        const next = { ...prev };
        delete next[itemId];
        return next;
      });
    }
  }

  async function handleFileAction(
    fileId: string,
    mode: "preview" | "download"
  ) {
    setError(null);
    const res = await fetch(
      `/api/requests/${encodeURIComponent(data.id)}/files/${encodeURIComponent(fileId)}?mode=${mode}`,
      { cache: "no-store" }
    );
    const body = await res.json().catch(() => null);
    if (!res.ok || !body?.url) {
      setError(body?.error?.message || "Could not open file.");
      return;
    }
    window.open(body.url as string, "_blank", "noopener,noreferrer");
  }

  async function handleCopy() {
    if (!freshLink) return;
    await navigator.clipboard.writeText(freshLink.uploadUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function handleDeleteFile(fileId: string, originalName: string) {
    if (
      !window.confirm(
        `Permanently delete "${originalName}" from storage? This cannot be undone.`
      )
    ) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/requests/${encodeURIComponent(data.id)}/files/${encodeURIComponent(fileId)}`,
        { method: "DELETE" }
      );
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        setError(body?.error?.message || "Could not delete file.");
        return;
      }
      const detailRes = await fetch(`/api/requests/${encodeURIComponent(data.id)}`, {
        cache: "no-store",
      });
      if (detailRes.ok) {
        const refreshed = await detailRes.json();
        setData(refreshed.request as RequestDetailData);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handlePurgeAllFiles() {
    if (
      !window.confirm(
        "Permanently delete ALL files uploaded for this request from S3 and revoke the upload link? Request and audit history rows will be kept."
      )
    ) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/requests/${encodeURIComponent(data.id)}`, {
        method: "DELETE",
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        setError(body?.error?.message || "Could not delete request files.");
        return;
      }
      setFreshLink(null);
      const detailRes = await fetch(`/api/requests/${encodeURIComponent(data.id)}`, {
        cache: "no-store",
      });
      if (detailRes.ok) {
        const refreshed = await detailRes.json();
        setData(refreshed.request as RequestDetailData);
      }
    } finally {
      setBusy(false);
    }
  }

  const pendingCount = data.items.filter(
    (i) => i.status === "pending" || i.status === "rejected"
  ).length;
  const totalActiveFiles = data.items.reduce((sum, i) => sum + i.files.length, 0);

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
            {" · "}Due: {formatDueDate(data.dueDate)}
            {data.lastRemindedAt
              ? ` · Last reminded: ${new Date(data.lastRemindedAt).toLocaleDateString("en-IN")}`
              : ""}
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

      {/* Link & reminder controls */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm">
            <p className="font-semibold text-[var(--ink)]">
              Client Upload Link &amp; Reminder
            </p>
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
            {totalActiveFiles > 0 ? (
              <a
                href={`/api/requests/${encodeURIComponent(data.id)}/zip`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--brand)] bg-white px-3.5 py-1.5 text-xs font-medium text-[var(--brand)] hover:bg-[var(--brand-soft)]"
              >
                <FolderArchive className="h-3.5 w-3.5" aria-hidden="true" />
                Download ZIP ({totalActiveFiles})
              </a>
            ) : null}
            {pendingCount > 0 ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void rotateLink("reminder")}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--brand)] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[var(--brand-hover)] disabled:opacity-60"
              >
                <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                Send reminder ({pendingCount} pending)
              </button>
            ) : null}
            <button
              type="button"
              disabled={busy}
              onClick={() => void rotateLink("regenerate")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-white px-3.5 py-1.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface)] disabled:opacity-60"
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
                Revoke
              </button>
            ) : null}
          </div>
        </div>

        {freshLink ? (
          <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-900">
              {freshLink.reminded
                ? "Reminder ready (old link invalidated, expiry reset to 30 days)"
                : "New link (shown once — previous link stopped working)"}
            </p>
            <p className="mt-1.5 break-all rounded-md border border-emerald-200 bg-white px-3 py-2 font-mono text-xs">
              {freshLink.uploadUrl}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {freshLink.whatsappUrl ? (
                <a
                  href={freshLink.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--brand)] px-3.5 py-1.5 text-xs font-medium text-white"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  {freshLink.reminded ? "Open WhatsApp Reminder" : "Send on WhatsApp"}
                </a>
              ) : null}
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-medium text-emerald-900"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? "Copied" : "Copy link"}
              </button>
            </div>
          </div>
        ) : null}
      </section>

      {/* Checklist items */}
      <section className="space-y-3">
        <h2 className="text-base font-semibold text-[var(--ink)]">
          Checklist items ({data.items.length})
        </h2>
        {data.items.map((item) => {
          const pct = uploadProgress[item.id];
          const isRejecting = rejectingItemId === item.id;

          return (
            <article
              key={item.id}
              className="rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-5 shadow-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <h3 className="font-medium text-[var(--ink)]">
                    {item.labelEn}{" "}
                    <span className="ml-1.5 text-xs font-normal text-[var(--ink-muted)]">
                      {item.required ? "(Required)" : "(Optional)"}
                    </span>
                  </h3>
                  <p className="text-xs text-[var(--ink-muted)]">{item.labelHi}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${
                      STATUS_STYLES[item.status] ?? "bg-slate-100 text-slate-700"
                    }`}
                  >
                    {item.status}
                  </span>

                  <input
                    ref={(el) => {
                      staffFileInputs.current[item.id] = el;
                    }}
                    type="file"
                    accept="application/pdf,image/jpeg,image/png"
                    className="sr-only"
                    onChange={(e) => void handleStaffUpload(item.id, e.target.files)}
                  />
                  <button
                    type="button"
                    disabled={pct !== undefined}
                    onClick={() => staffFileInputs.current[item.id]?.click()}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-white px-2.5 py-1 text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface)]"
                  >
                    <UploadCloud className="h-3.5 w-3.5" aria-hidden="true" />
                    Upload for client
                  </button>
                </div>
              </div>

              {pct !== undefined ? (
                <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface)]">
                  <div
                    className="h-full rounded-full bg-[var(--brand)] transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              ) : null}

              {item.rejectReason ? (
                <p className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900">
                  Rejection reason: {item.rejectReason}
                </p>
              ) : null}

              {/* Uploaded files */}
              <div className="mt-3 border-t border-[var(--border)] pt-3 text-xs">
                {item.files.length === 0 ? (
                  <p className="text-[var(--ink-muted)]">No files uploaded yet.</p>
                ) : (
                  <ul className="space-y-2">
                    {item.files.map((file) => (
                      <li
                        key={file.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[var(--surface)] px-3 py-2"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-medium text-[var(--ink)]">
                            {file.originalName}
                          </p>
                          <p className="text-[11px] text-[var(--ink-muted)]">
                            {formatBytes(file.size)} · uploaded by {file.uploadedByRole}
                          </p>
                        </div>
                        <div className="flex shrink-0 gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleFileAction(file.id, "preview")}
                            className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-white px-2 py-1 text-[11px] font-medium text-[var(--ink)] hover:bg-[var(--brand-soft)]"
                          >
                            <Eye className="h-3 w-3" aria-hidden="true" />
                            Preview
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleFileAction(file.id, "download")}
                            className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-white px-2 py-1 text-[11px] font-medium text-[var(--ink)] hover:bg-[var(--brand-soft)]"
                          >
                            <Download className="h-3 w-3" aria-hidden="true" />
                            Download
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleDeleteFile(file.id, file.originalName)}
                            className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2 py-1 text-[11px] font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                          >
                            <Trash2 className="h-3 w-3" aria-hidden="true" />
                            Delete
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Approve / Reject controls */}
              <div className="mt-3 flex flex-wrap gap-2">
                {item.files.length > 0 && item.status !== "approved" ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleReview(item.id, "approved")}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-800 disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Approve
                  </button>
                ) : null}

                {item.status !== "rejected" && item.files.length > 0 ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setRejectingItemId(item.id);
                      setRejectReason("");
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-60"
                  >
                    <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    Reject
                  </button>
                ) : null}
              </div>

              {isRejecting ? (
                <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 space-y-2">
                  <label className="block text-xs font-medium text-red-950">
                    Reason shown to the client
                  </label>
                  <input
                    type="text"
                    maxLength={300}
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="e.g. Photo is blurry — please upload a clearer scan"
                    className="block w-full rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-red-400"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busy || rejectReason.trim().length < 3}
                      onClick={() =>
                        void handleReview(item.id, "rejected", rejectReason.trim())
                      }
                      className="rounded-lg bg-red-700 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
                    >
                      Confirm reject
                    </button>
                    <button
                      type="button"
                      onClick={() => setRejectingItemId(null)}
                      className="rounded-lg border border-[var(--border)] bg-white px-3 py-1.5 text-xs font-medium text-[var(--ink)]"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : null}
            </article>
          );
        })}

        {userRole === "owner" ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-xs text-red-950">
            <p>
              <span className="font-semibold">Manual data deletion:</span>{" "}
              Permanently remove all S3 files for this request and revoke the
              link. Request and audit history rows are retained.
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handlePurgeAllFiles()}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-red-700 px-3 py-1.5 font-medium text-white hover:bg-red-800 disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Delete all files
            </button>
          </div>
        ) : null}
      </section>
    </div>
  );
}
