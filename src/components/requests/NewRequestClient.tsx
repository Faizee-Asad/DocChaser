"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Copy, ExternalLink, Plus, Trash2 } from "lucide-react";
import type { ClientDto, TemplateDto } from "@/lib/db/types";
import { formatPhoneDisplay } from "@/lib/domain/phone";

interface NewRequestClientProps {
  clients: ClientDto[];
  templates: TemplateDto[];
}

interface EditableItem {
  labelEn: string;
  labelHi: string;
  hintEn: string;
  hintHi: string;
  required: boolean;
}

export function NewRequestClient({ clients, templates }: NewRequestClientProps) {
  const defaultTemplate = templates[0] ?? null;
  const [clientId, setClientId] = useState(clients[0]?.id ?? "");
  const [templateId, setTemplateId] = useState(defaultTemplate?.id ?? "");
  const [title, setTitle] = useState(defaultTemplate?.name ?? "");
  const [dueDate, setDueDate] = useState(() => {
    const d = new Date(Date.now() + 7 * 86_400_000);
    return d.toISOString().slice(0, 10);
  });
  const [items, setItems] = useState<EditableItem[]>(
    defaultTemplate
      ? defaultTemplate.items.map((i) => ({
          labelEn: i.labelEn,
          labelHi: i.labelHi,
          hintEn: i.hintEn,
          hintHi: i.hintHi,
          required: i.required,
        }))
      : []
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [createdResult, setCreatedResult] = useState<{
    requestId: string;
    uploadUrl: string;
    whatsappUrl: string;
    expiresAt: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  function handleTemplateChange(nextId: string) {
    setTemplateId(nextId);
    const tpl = templates.find((t) => t.id === nextId);
    if (!tpl) return;
    setTitle(tpl.name);
    setItems(
      tpl.items.map((i) => ({
        labelEn: i.labelEn,
        labelHi: i.labelHi,
        hintEn: i.hintEn,
        hintHi: i.hintHi,
        required: i.required,
      }))
    );
  }

  function updateItem(idx: number, patch: Partial<EditableItem>) {
    setItems((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, ...patch } : item))
    );
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId,
          title: title.trim(),
          dueDate: dueDate || null,
          items: items.map((i) => ({
            labelEn: i.labelEn.trim(),
            labelHi: i.labelHi.trim() || i.labelEn.trim(),
            hintEn: i.hintEn.trim(),
            hintHi: i.hintHi.trim(),
            required: i.required,
          })),
        }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        setError(body?.error?.message || "Could not create document request.");
        return;
      }
      setCreatedResult({
        requestId: body.request.id as string,
        uploadUrl: body.uploadUrl as string,
        whatsappUrl: body.whatsappUrl as string,
        expiresAt: body.request.expiresAt as string,
      });
    } catch {
      setError("Could not create document request.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCopy() {
    if (!createdResult) return;
    await navigator.clipboard.writeText(createdResult.uploadUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  if (clients.length === 0) {
    return (
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-8 text-center shadow-sm">
        <h1 className="text-xl font-semibold text-[var(--ink)]">
          Add a client first
        </h1>
        <p className="mt-2 text-sm text-[var(--ink-muted)]">
          You need at least one active client with a WhatsApp number before
          sending a document request.
        </p>
        <Link
          href="/clients"
          className="mt-5 inline-flex rounded-lg bg-[var(--brand)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--brand-hover)]"
        >
          Go to Clients
        </Link>
      </div>
    );
  }

  if (createdResult) {
    return (
      <div className="mx-auto max-w-2xl rounded-2xl border border-emerald-200 bg-emerald-50 p-6 shadow-sm sm:p-8">
        <h1 className="text-2xl font-semibold text-emerald-950">
          Request ready to send
        </h1>
        <p className="mt-1.5 text-sm text-emerald-900">
          Copy or send this secure link on WhatsApp now. For security, only its
          hash is stored — if you lose it, regenerate a fresh link from the
          request page. Expires{" "}
          {new Date(createdResult.expiresAt).toLocaleDateString("en-IN")}.
        </p>

        <div className="mt-5 flex flex-wrap gap-3">
          <a
            href={createdResult.whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-lg bg-[var(--brand)] px-5 py-2.5 text-sm font-medium text-white hover:bg-[var(--brand-hover)]"
          >
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
            Send on WhatsApp
          </a>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-2 rounded-lg border border-emerald-300 bg-white px-4 py-2.5 text-sm font-medium text-emerald-950 hover:bg-emerald-100"
          >
            {copied ? (
              <Check className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Copy className="h-4 w-4" aria-hidden="true" />
            )}
            {copied ? "Copied" : "Copy upload link"}
          </button>
        </div>

        <p className="mt-4 break-all rounded-lg border border-emerald-200 bg-white px-3 py-2 font-mono text-xs text-[var(--ink)]">
          {createdResult.uploadUrl}
        </p>

        <div className="mt-6 flex flex-wrap gap-3 text-sm">
          <Link
            href={`/requests/${createdResult.requestId}`}
            className="font-medium text-[var(--brand)] hover:underline"
          >
            View request detail →
          </Link>
          <Link
            href="/dashboard"
            className="font-medium text-[var(--ink-muted)] hover:underline"
          >
            Back to dashboard
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-[var(--ink)]">
          New Document Request
        </h1>
        <p className="mt-1 text-sm text-[var(--ink-muted)]">
          Pick a client and template, customize items if needed, and send via WhatsApp.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {error ? (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-900"
          >
            {error}
          </div>
        ) : null}

        <section className="grid grid-cols-1 gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-5 shadow-sm sm:grid-cols-2">
          <div>
            <label
              htmlFor="req-client"
              className="block text-sm font-medium text-[var(--ink)]"
            >
              Client
            </label>
            <select
              id="req-client"
              required
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              className="mt-1.5 block w-full rounded-lg border border-[var(--border)] bg-white px-3 py-2 text-sm outline-none focus:border-[var(--brand)]"
            >
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({formatPhoneDisplay(c.phone)})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="req-template"
              className="block text-sm font-medium text-[var(--ink)]"
            >
              Checklist template
            </label>
            <select
              id="req-template"
              value={templateId}
              onChange={(e) => handleTemplateChange(e.target.value)}
              className="mt-1.5 block w-full rounded-lg border border-[var(--border)] bg-white px-3 py-2 text-sm outline-none focus:border-[var(--brand)]"
            >
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.items.length} items)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="req-title"
              className="block text-sm font-medium text-[var(--ink)]"
            >
              Request title
            </label>
            <input
              id="req-title"
              type="text"
              required
              minLength={2}
              maxLength={160}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. ITR FY 2025–26"
              className="mt-1.5 block w-full rounded-lg border border-[var(--border)] bg-white px-3 py-2 text-sm outline-none focus:border-[var(--brand)]"
            />
          </div>

          <div>
            <label
              htmlFor="req-due"
              className="block text-sm font-medium text-[var(--ink)]"
            >
              Due date
            </label>
            <input
              id="req-due"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="mt-1.5 block w-full rounded-lg border border-[var(--border)] bg-white px-3 py-2 text-sm outline-none focus:border-[var(--brand)]"
            />
          </div>
        </section>

        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-5 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[var(--ink)]">
                Requested documents ({items.length})
              </h2>
              <p className="text-xs text-[var(--ink-muted)]">
                Changes here apply only to this request — your template stays unchanged.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                setItems((prev) => [
                  ...prev,
                  {
                    labelEn: "",
                    labelHi: "",
                    hintEn: "",
                    hintHi: "",
                    required: true,
                  },
                ])
              }
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-white px-2.5 py-1.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface)]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add item
            </button>
          </div>

          <div className="space-y-2.5">
            {items.map((item, idx) => (
              <div
                key={idx}
                className="flex flex-col gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 sm:flex-row sm:items-center"
              >
                <input
                  type="text"
                  required
                  maxLength={160}
                  value={item.labelEn}
                  onChange={(e) => updateItem(idx, { labelEn: e.target.value })}
                  placeholder="Document name (English)"
                  className="flex-1 rounded-lg border border-[var(--border)] bg-white px-3 py-1.5 text-sm outline-none focus:border-[var(--brand)]"
                />
                <input
                  type="text"
                  maxLength={160}
                  value={item.labelHi}
                  onChange={(e) => updateItem(idx, { labelHi: e.target.value })}
                  placeholder="नाम (हिंदी)"
                  className="flex-1 rounded-lg border border-[var(--border)] bg-white px-3 py-1.5 text-sm outline-none focus:border-[var(--brand)]"
                />
                <div className="flex shrink-0 items-center justify-between gap-2 sm:justify-end">
                  <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ink)]">
                    <input
                      type="checkbox"
                      checked={item.required}
                      onChange={(e) =>
                        updateItem(idx, { required: e.target.checked })
                      }
                    />
                    Required
                  </label>
                  <button
                    type="button"
                    disabled={items.length <= 1}
                    onClick={() =>
                      setItems((prev) =>
                        prev.length <= 1 ? prev : prev.filter((_, i) => i !== idx)
                      )
                    }
                    className="rounded border border-red-200 bg-white p-1.5 text-red-700 disabled:opacity-40"
                    aria-label={`Remove item ${idx + 1}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        <div className="flex flex-wrap gap-3">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-lg bg-[var(--brand)] px-5 py-2.5 text-sm font-medium text-white hover:bg-[var(--brand-hover)] disabled:opacity-60"
          >
            {submitting ? "Creating link..." : "Create & Send on WhatsApp"}
          </button>
          <Link
            href="/dashboard"
            className="rounded-lg border border-[var(--border)] bg-white px-4 py-2.5 text-sm font-medium text-[var(--ink)] hover:bg-[var(--surface)]"
          >
            Cancel
          </Link>
        </div>
      </form>
    </div>
  );
}
