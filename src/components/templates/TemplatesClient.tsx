"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2, X } from "lucide-react";
import type { TemplateDto } from "@/lib/db/types";

interface TemplatesClientProps {
  initialTemplates: TemplateDto[];
}

interface EditableItem {
  labelEn: string;
  labelHi: string;
  hintEn: string;
  hintHi: string;
  required: boolean;
}

function createBlankItem(): EditableItem {
  return {
    labelEn: "",
    labelHi: "",
    hintEn: "",
    hintHi: "",
    required: true,
  };
}

export function TemplatesClient({ initialTemplates }: TemplatesClientProps) {
  const [templates, setTemplates] = useState<TemplateDto[]>(initialTemplates);
  const [editingId, setEditingId] = useState<string | "new" | null>(null);
  const [name, setName] = useState("");
  const [items, setItems] = useState<EditableItem[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function refreshTemplates() {
    const res = await fetch("/api/templates", { cache: "no-store" });
    const body = await res.json().catch(() => null);
    if (res.ok && body?.templates) {
      setTemplates(body.templates as TemplateDto[]);
    }
  }

  function startCreate() {
    setEditingId("new");
    setName("");
    setItems([createBlankItem()]);
    setError(null);
  }

  function startEdit(template: TemplateDto) {
    setEditingId(template.id);
    setName(template.name);
    setItems(
      template.items.map((item) => ({
        labelEn: item.labelEn,
        labelHi: item.labelHi,
        hintEn: item.hintEn,
        hintHi: item.hintHi,
        required: item.required,
      }))
    );
    setError(null);
  }

  function updateItem(index: number, patch: Partial<EditableItem>) {
    setItems((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item))
    );
  }

  function moveItem(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= items.length) return;
    setItems((prev) => {
      const next = [...prev];
      const current = next[index];
      const swap = next[target];
      if (!current || !swap) return prev;
      next[index] = swap;
      next[target] = current;
      return next;
    });
  }

  function removeItem(index: number) {
    setItems((prev) => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== index)));
  }

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const isNew = editingId === "new";
      const url = isNew
        ? "/api/templates"
        : `/api/templates/${encodeURIComponent(editingId ?? "")}`;
      const method = isNew ? "POST" : "PUT";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          items: items.map((item) => ({
            labelEn: item.labelEn.trim(),
            labelHi: item.labelHi.trim(),
            hintEn: item.hintEn.trim(),
            hintHi: item.hintHi.trim(),
            required: item.required,
          })),
        }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        setError(body?.error?.message || "Could not save template.");
        return;
      }
      setEditingId(null);
      await refreshTemplates();
    } catch {
      setError("Could not save template.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(template: TemplateDto) {
    const confirmed = window.confirm(
      `Delete template "${template.name}"? Existing requests created from it will not be affected.`
    );
    if (!confirmed) return;

    setError(null);
    const res = await fetch(`/api/templates/${encodeURIComponent(template.id)}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      setError(body?.error?.message || "Could not delete template.");
      return;
    }
    if (editingId === template.id) {
      setEditingId(null);
    }
    await refreshTemplates();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--ink)]">
            Templates
          </h1>
          <p className="mt-1 text-sm text-[var(--ink-muted)]">
            Reusable English &amp; Hindi document checklists. Editing a template never changes past requests.
          </p>
        </div>
        <button
          type="button"
          onClick={startCreate}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--brand)] px-4 py-2 text-sm font-medium text-white transition hover:bg-[var(--brand-hover)]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          New template
        </button>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900"
        >
          {error}
        </div>
      ) : null}

      {editingId ? (
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[var(--ink)]">
              {editingId === "new" ? "New template" : "Edit template"}
            </h2>
            <button
              type="button"
              onClick={() => setEditingId(null)}
              className="rounded-lg p-1 text-[var(--ink-muted)] hover:bg-[var(--surface)]"
              aria-label="Close editor"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={handleSave} className="mt-4 space-y-5">
            <div className="max-w-md">
              <label
                htmlFor="tpl-name"
                className="block text-sm font-medium text-[var(--ink)]"
              >
                Template name
              </label>
              <input
                id="tpl-name"
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. ITR — Business / Professional"
                className="mt-1.5 block w-full rounded-lg border border-[var(--border)] bg-white px-3 py-2 text-sm outline-none focus:border-[var(--brand)] focus:ring-2 focus:ring-[var(--brand-soft)]"
              />
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-medium text-[var(--ink)]">
                  Checklist items ({items.length})
                </h3>
                <button
                  type="button"
                  onClick={() => setItems((prev) => [...prev, createBlankItem()])}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-white px-2.5 py-1.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface)]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add item
                </button>
              </div>

              {items.map((item, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--ink-muted)]">
                      Item {idx + 1}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <label className="mr-2 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ink)]">
                        <input
                          type="checkbox"
                          checked={item.required}
                          onChange={(e) =>
                            updateItem(idx, { required: e.target.checked })
                          }
                          className="rounded border-[var(--border)]"
                        />
                        Required
                      </label>
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveItem(idx, -1)}
                        className="rounded border border-[var(--border)] bg-white p-1 text-[var(--ink)] disabled:opacity-40"
                        aria-label={`Move item ${idx + 1} up`}
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === items.length - 1}
                        onClick={() => moveItem(idx, 1)}
                        className="rounded border border-[var(--border)] bg-white p-1 text-[var(--ink)] disabled:opacity-40"
                        aria-label={`Move item ${idx + 1} down`}
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={items.length <= 1}
                        onClick={() => removeItem(idx)}
                        className="rounded border border-red-200 bg-white p-1 text-red-700 disabled:opacity-40"
                        aria-label={`Remove item ${idx + 1}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-[var(--ink-muted)]">
                        English label
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={160}
                        value={item.labelEn}
                        onChange={(e) =>
                          updateItem(idx, { labelEn: e.target.value })
                        }
                        placeholder="PAN Card"
                        className="mt-1 block w-full rounded-lg border border-[var(--border)] bg-white px-3 py-1.5 text-sm outline-none focus:border-[var(--brand)]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[var(--ink-muted)]">
                        Hindi label
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={160}
                        value={item.labelHi}
                        onChange={(e) =>
                          updateItem(idx, { labelHi: e.target.value })
                        }
                        placeholder="पैन कार्ड"
                        className="mt-1 block w-full rounded-lg border border-[var(--border)] bg-white px-3 py-1.5 text-sm outline-none focus:border-[var(--brand)]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[var(--ink-muted)]">
                        English hint (optional)
                      </label>
                      <input
                        type="text"
                        maxLength={240}
                        value={item.hintEn}
                        onChange={(e) =>
                          updateItem(idx, { hintEn: e.target.value })
                        }
                        placeholder="e.g. Prefer masked Aadhaar"
                        className="mt-1 block w-full rounded-lg border border-[var(--border)] bg-white px-3 py-1.5 text-sm outline-none focus:border-[var(--brand)]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[var(--ink-muted)]">
                        Hindi hint (optional)
                      </label>
                      <input
                        type="text"
                        maxLength={240}
                        value={item.hintHi}
                        onChange={(e) =>
                          updateItem(idx, { hintHi: e.target.value })
                        }
                        placeholder="उदा. मास्क्ड आधार अपलोड करें"
                        className="mt-1 block w-full rounded-lg border border-[var(--border)] bg-white px-3 py-1.5 text-sm outline-none focus:border-[var(--brand)]"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <p className="text-xs text-[var(--ink-muted)]">
              Privacy tip: Ask for Aadhaar only when required and instruct clients to upload a masked copy.
            </p>

            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-[var(--brand)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--brand-hover)] disabled:opacity-60"
              >
                {saving ? "Saving..." : "Save template"}
              </button>
              <button
                type="button"
                onClick={() => setEditingId(null)}
                className="rounded-lg border border-[var(--border)] bg-white px-4 py-2 text-sm font-medium text-[var(--ink)] hover:bg-[var(--surface)]"
              >
                Cancel
              </button>
            </div>
          </form>
        </section>
      ) : null}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {templates.map((template) => {
          const requiredCount = template.items.filter((i) => i.required).length;
          return (
            <article
              key={template.id}
              className="flex flex-col rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-5 shadow-sm"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-[var(--ink)]">
                    {template.name}
                  </h2>
                  <p className="mt-1 text-xs text-[var(--ink-muted)]">
                    {template.items.length} items · {requiredCount} required
                  </p>
                </div>
                <div className="flex shrink-0 gap-1.5">
                  <button
                    type="button"
                    onClick={() => startEdit(template)}
                    className="rounded-lg border border-[var(--border)] bg-white px-2.5 py-1 text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface)]"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(template)}
                    className="rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                  >
                    Delete
                  </button>
                </div>
              </div>

              <ul className="mt-4 space-y-1.5 border-t border-[var(--border)] pt-3 text-sm">
                {template.items.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-2 text-[var(--ink)]"
                  >
                    <span className="truncate">{item.labelEn}</span>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        item.required
                          ? "bg-[var(--brand-soft)] text-[var(--brand)]"
                          : "bg-[var(--surface)] text-[var(--ink-muted)]"
                      }`}
                    >
                      {item.required ? "Required" : "Optional"}
                    </span>
                  </li>
                ))}
              </ul>
            </article>
          );
        })}
      </div>
    </div>
  );
}
