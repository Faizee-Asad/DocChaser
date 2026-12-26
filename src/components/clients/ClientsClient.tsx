"use client";

import { useCallback, useEffect, useState } from "react";
import { Archive, Pencil, Plus, RotateCcw, Search, X } from "lucide-react";
import type { ClientDto } from "@/lib/db/types";
import { formatPhoneDisplay, splitPhoneForForm } from "@/lib/domain/phone";

interface ClientsClientProps {
  initialClients: ClientDto[];
}

export function ClientsClient({ initialClients }: ClientsClientProps) {
  const [clients, setClients] = useState<ClientDto[]>(initialClients);
  const [showArchived, setShowArchived] = useState(false);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Add / Edit panel state
  const [panelOpen, setPanelOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [countryCode, setCountryCode] = useState("+91");
  const [nationalNumber, setNationalNumber] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const fetchClients = useCallback(async (search: string, archived: boolean) => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("q", search.trim());
      if (archived) params.set("archived", "1");
      const res = await fetch(`/api/clients?${params.toString()}`, {
        cache: "no-store",
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        setError(body?.error?.message || "Could not load clients.");
        return;
      }
      setClients(body.clients ?? []);
    } catch {
      setError("Could not load clients.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchClients(query, showArchived);
    }, 200);
    return () => clearTimeout(timer);
  }, [query, showArchived, fetchClients]);

  function openAdd() {
    setEditingId(null);
    setName("");
    setCountryCode("+91");
    setNationalNumber("");
    setNotes("");
    setFormError(null);
    setPanelOpen(true);
  }

  function openEdit(client: ClientDto) {
    const split = splitPhoneForForm(client.phone);
    setEditingId(client.id);
    setName(client.name);
    setCountryCode(split.countryCode);
    setNationalNumber(split.nationalNumber);
    setNotes(client.notes);
    setFormError(null);
    setPanelOpen(true);
  }

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      const url = editingId ? `/api/clients/${encodeURIComponent(editingId)}` : "/api/clients";
      const method = editingId ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          countryCode: countryCode.trim() || "+91",
          nationalNumber: nationalNumber.trim(),
          notes: notes.trim(),
        }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        setFormError(body?.error?.message || "Could not save client.");
        return;
      }
      setPanelOpen(false);
      await fetchClients(query, showArchived);
    } catch {
      setFormError("Could not save client.");
    } finally {
      setSaving(false);
    }
  }

  async function handleArchiveToggle(client: ClientDto) {
    setError(null);
    const archived = !client.archivedAt;
    const res = await fetch(`/api/clients/${encodeURIComponent(client.id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ archived }),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      setError(body?.error?.message || "Could not update client.");
      return;
    }
    await fetchClients(query, showArchived);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--ink)]">
            Clients
          </h1>
          <p className="mt-1 text-sm text-[var(--ink-muted)]">
            Store client names and WhatsApp numbers with country codes (+91 default).
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--brand)] px-4 py-2 text-sm font-medium text-white transition hover:bg-[var(--brand-hover)]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add client
        </button>
      </div>

      {/* Add / Edit form panel */}
      {panelOpen ? (
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[var(--ink)]">
              {editingId ? "Edit client" : "Add client"}
            </h2>
            <button
              type="button"
              onClick={() => setPanelOpen(false)}
              className="rounded-lg p-1 text-[var(--ink-muted)] hover:bg-[var(--surface)]"
              aria-label="Close form"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={handleSave} className="mt-4 space-y-4">
            {formError ? (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900"
              >
                {formError}
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="client-name"
                  className="block text-sm font-medium text-[var(--ink)]"
                >
                  Client name
                </label>
                <input
                  id="client-name"
                  type="text"
                  required
                  maxLength={120}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Rohan Verma"
                  className="mt-1.5 block w-full rounded-lg border border-[var(--border)] bg-white px-3 py-2 text-sm outline-none focus:border-[var(--brand)] focus:ring-2 focus:ring-[var(--brand-soft)]"
                />
              </div>

              <div>
                <label
                  htmlFor="client-phone"
                  className="block text-sm font-medium text-[var(--ink)]"
                >
                  WhatsApp number
                </label>
                <div className="mt-1.5 flex gap-2">
                  <input
                    id="client-cc"
                    type="text"
                    aria-label="Country code"
                    required
                    maxLength={5}
                    value={countryCode}
                    onChange={(e) => setCountryCode(e.target.value)}
                    className="w-20 rounded-lg border border-[var(--border)] bg-white px-2.5 py-2 text-sm outline-none focus:border-[var(--brand)] focus:ring-2 focus:ring-[var(--brand-soft)]"
                  />
                  <input
                    id="client-phone"
                    type="tel"
                    required
                    value={nationalNumber}
                    onChange={(e) => setNationalNumber(e.target.value)}
                    placeholder="98765 43210"
                    className="flex-1 rounded-lg border border-[var(--border)] bg-white px-3 py-2 text-sm outline-none focus:border-[var(--brand)] focus:ring-2 focus:ring-[var(--brand-soft)]"
                  />
                </div>
              </div>
            </div>

            <div>
              <label
                htmlFor="client-notes"
                className="block text-sm font-medium text-[var(--ink)]"
              >
                Notes (optional)
              </label>
              <textarea
                id="client-notes"
                rows={2}
                maxLength={500}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Salaried ITR client, prefers evening reminders"
                className="mt-1.5 block w-full rounded-lg border border-[var(--border)] bg-white px-3 py-2 text-sm outline-none focus:border-[var(--brand)] focus:ring-2 focus:ring-[var(--brand-soft)]"
              />
              <p className="mt-1 text-xs text-[var(--ink-muted)]">
                Do not store PAN, Aadhaar, passwords, or bank account numbers in notes.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-[var(--brand)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--brand-hover)] disabled:opacity-60"
              >
                {saving ? "Saving..." : editingId ? "Save changes" : "Add client"}
              </button>
              <button
                type="button"
                onClick={() => setPanelOpen(false)}
                className="rounded-lg border border-[var(--border)] bg-white px-4 py-2 text-sm font-medium text-[var(--ink)] hover:bg-[var(--surface)]"
              >
                Cancel
              </button>
            </div>
          </form>
        </section>
      ) : null}

      {/* Search & filter bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-sm">
          <Search
            className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--ink-muted)]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name or phone..."
            aria-label="Search clients"
            className="block w-full rounded-lg border border-[var(--border)] bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-[var(--brand)] focus:ring-2 focus:ring-[var(--brand-soft)]"
          />
        </div>

        <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface-card)] p-0.5 text-sm">
          <button
            type="button"
            onClick={() => setShowArchived(false)}
            className={`rounded-md px-3 py-1.5 font-medium transition ${
              !showArchived
                ? "bg-[var(--brand-soft)] text-[var(--brand)]"
                : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
            }`}
          >
            Active
          </button>
          <button
            type="button"
            onClick={() => setShowArchived(true)}
            className={`rounded-md px-3 py-1.5 font-medium transition ${
              showArchived
                ? "bg-[var(--brand-soft)] text-[var(--brand)]"
                : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
            }`}
          >
            Archived
          </button>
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

      {/* Client list */}
      <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] shadow-sm">
        {loading ? (
          <p className="px-5 py-8 text-center text-sm text-[var(--ink-muted)]">
            Loading clients...
          </p>
        ) : clients.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-[var(--ink-muted)]">
            {showArchived
              ? "No archived clients."
              : query.trim()
                ? "No clients match your search."
                : "No clients yet. Add your first client to get started."}
          </p>
        ) : (
          <ul className="divide-y divide-[var(--border)]">
            {clients.map((client) => (
              <li
                key={client.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
              >
                <div className="min-w-0">
                  <p className="font-medium text-[var(--ink)]">{client.name}</p>
                  <p className="mt-0.5 text-sm text-[var(--ink-muted)]">
                    {formatPhoneDisplay(client.phone)}
                  </p>
                  {client.notes ? (
                    <p className="mt-1 text-xs text-[var(--ink-muted)]">
                      {client.notes}
                    </p>
                  ) : null}
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openEdit(client)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-white px-2.5 py-1.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface)]"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleArchiveToggle(client)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-white px-2.5 py-1.5 text-xs font-medium text-[var(--ink-muted)] hover:bg-[var(--surface)] hover:text-[var(--ink)]"
                  >
                    {client.archivedAt ? (
                      <>
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        Restore
                      </>
                    ) : (
                      <>
                        <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                        Archive
                      </>
                    )}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
