"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { getBrowserBackendClient } from "@/lib/auth/client";
import type { PublicBackendConfig } from "@/lib/auth/config";

interface SignupFormProps {
  backendConfig: PublicBackendConfig;
}

export function SignupForm({ backendConfig }: SignupFormProps) {
  const router = useRouter();
  const [displayName, setDisplayName] = useState("");
  const [firmName, setFirmName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const client = getBrowserBackendClient(backendConfig);
      const { error: signUpError } = await client.auth.signUp.email({
        email: email.trim().toLowerCase(),
        password,
        name: displayName.trim(),
      });

      if (signUpError) {
        setError(signUpError.message || "Could not create your account.");
        return;
      }

      const bootstrapRes = await fetch("/api/auth/bootstrap-firm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firmName: firmName.trim(),
          displayName: displayName.trim(),
        }),
      });

      if (!bootstrapRes.ok) {
        const body = await bootstrapRes.json().catch(() => null);
        setError(
          body?.error?.message ||
            "Account created, but firm setup did not finish. Continue on the setup screen."
        );
        router.push("/onboarding");
        router.refresh();
        return;
      }

      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Could not complete signup right now. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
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
          name="displayName"
          type="text"
          required
          maxLength={120}
          autoComplete="name"
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          className="mt-1.5 block w-full rounded-lg border border-[var(--border)] bg-white px-3 py-2 text-sm text-[var(--ink)] outline-none focus:border-[var(--brand)] focus:ring-2 focus:ring-[var(--brand-soft)]"
          placeholder="CA Rajesh Mehta"
        />
      </div>

      <div>
        <label
          htmlFor="firmName"
          className="block text-sm font-medium text-[var(--ink)]"
        >
          Firm name
        </label>
        <input
          id="firmName"
          name="firmName"
          type="text"
          required
          minLength={2}
          maxLength={120}
          value={firmName}
          onChange={(e) => setFirmName(e.target.value)}
          className="mt-1.5 block w-full rounded-lg border border-[var(--border)] bg-white px-3 py-2 text-sm text-[var(--ink)] outline-none focus:border-[var(--brand)] focus:ring-2 focus:ring-[var(--brand-soft)]"
          placeholder="Mehta & Associates"
        />
      </div>

      <div>
        <label
          htmlFor="email"
          className="block text-sm font-medium text-[var(--ink)]"
        >
          Work email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="mt-1.5 block w-full rounded-lg border border-[var(--border)] bg-white px-3 py-2 text-sm text-[var(--ink)] outline-none focus:border-[var(--brand)] focus:ring-2 focus:ring-[var(--brand-soft)]"
          placeholder="owner@firm.in"
        />
      </div>

      <div>
        <label
          htmlFor="password"
          className="block text-sm font-medium text-[var(--ink)]"
        >
          Password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          required
          minLength={8}
          maxLength={128}
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="mt-1.5 block w-full rounded-lg border border-[var(--border)] bg-white px-3 py-2 text-sm text-[var(--ink)] outline-none focus:border-[var(--brand)] focus:ring-2 focus:ring-[var(--brand-soft)]"
        />
        <p className="mt-1 text-xs text-[var(--ink-muted)]">
          Minimum 8 characters.
        </p>
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="w-full rounded-lg bg-[var(--brand)] px-4 py-2.5 text-sm font-medium text-white transition hover:bg-[var(--brand-hover)] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {submitting ? "Creating firm..." : "Create firm account"}
      </button>
    </form>
  );
}
