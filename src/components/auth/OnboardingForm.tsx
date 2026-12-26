"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { getBrowserBackendClient } from "@/lib/auth/client";
import type { PublicBackendConfig } from "@/lib/auth/config";

interface OnboardingFormProps {
  backendConfig: PublicBackendConfig;
  initialDisplayName: string;
}

export function OnboardingForm({
  backendConfig,
  initialDisplayName,
}: OnboardingFormProps) {
  const router = useRouter();
  const [displayName, setDisplayName] = useState(initialDisplayName);
  const [firmName, setFirmName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/auth/bootstrap-firm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firmName: firmName.trim(),
          displayName: displayName.trim(),
        }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        setError(body?.error?.message || "Could not create firm.");
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Could not create firm right now.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSignOut() {
    const client = getBrowserBackendClient(backendConfig);
    await client.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="space-y-5">
      <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-950">
        Your account is not currently a member of any firm. If you were removed
        by an owner, ask them for a new invite link—or create a new firm below.
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {error ? (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-900"
          >
            {error}
          </div>
        ) : null}

        <div>
          <label
            htmlFor="displayName"
            className="block text-sm font-medium text-[var(--ink)]"
          >
            Your name
          </label>
          <input
            id="displayName"
            type="text"
            required
            maxLength={120}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="mt-1.5 block w-full rounded-lg border border-[var(--border)] bg-white px-3 py-2 text-sm text-[var(--ink)] outline-none focus:border-[var(--brand)] focus:ring-2 focus:ring-[var(--brand-soft)]"
          />
        </div>

        <div>
          <label
            htmlFor="firmName"
            className="block text-sm font-medium text-[var(--ink)]"
          >
            New firm name
          </label>
          <input
            id="firmName"
            type="text"
            required
            minLength={2}
            maxLength={120}
            value={firmName}
            onChange={(e) => setFirmName(e.target.value)}
            className="mt-1.5 block w-full rounded-lg border border-[var(--border)] bg-white px-3 py-2 text-sm text-[var(--ink)] outline-none focus:border-[var(--brand)] focus:ring-2 focus:ring-[var(--brand-soft)]"
            placeholder="Your CA Firm"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-lg bg-[var(--brand)] px-4 py-2.5 text-sm font-medium text-white transition hover:bg-[var(--brand-hover)] disabled:opacity-60"
        >
          {submitting ? "Creating firm..." : "Create firm"}
        </button>
      </form>

      <button
        type="button"
        onClick={handleSignOut}
        className="w-full rounded-lg border border-[var(--border)] bg-white px-4 py-2 text-sm font-medium text-[var(--ink)] transition hover:bg-[var(--surface)]"
      >
        Sign out
      </button>
    </div>
  );
}
