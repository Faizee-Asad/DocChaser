"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getBrowserBackendClient } from "@/lib/auth/client";
import type { PublicBackendConfig } from "@/lib/auth/config";

interface InviteAcceptClientProps {
  backendConfig: PublicBackendConfig;
  token: string;
  signedInUser: { email: string; name: string } | null;
}

interface InvitePreview {
  firmName: string;
  role: "staff";
  maskedEmail: string;
  expiresAt: string;
}

export function InviteAcceptClient({
  backendConfig,
  token,
  signedInUser,
}: InviteAcceptClientProps) {
  const router = useRouter();
  const [invite, setInvite] = useState<InvitePreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<"signup" | "signin">("signup");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    fetch(`/api/invites/${encodeURIComponent(token)}`, { cache: "no-store" })
      .then(async (res) => {
        const body = await res.json().catch(() => null);
        if (!active) return;
        if (!res.ok) {
          setError(body?.error?.message || "This invite link is invalid or expired.");
        } else {
          setInvite(body as InvitePreview);
        }
      })
      .catch(() => {
        if (active) setError("Could not load invite details.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  async function acceptNow() {
    const res = await fetch(`/api/invites/${encodeURIComponent(token)}/accept`, {
      method: "POST",
    });
    const body = await res.json().catch(() => null);
    if (!res.ok) {
      setError(body?.error?.message || "Could not accept invite.");
      return;
    }
    router.push("/dashboard");
    router.refresh();
  }

  async function handleSignedInAccept() {
    setError(null);
    setSubmitting(true);
    try {
      await acceptNow();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAuthAndAccept(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const client = getBrowserBackendClient(backendConfig);
      const normalizedEmail = email.trim().toLowerCase();

      if (mode === "signup") {
        const { error: signUpError } = await client.auth.signUp.email({
          email: normalizedEmail,
          password,
          name: name.trim(),
        });
        if (signUpError) {
          setError(signUpError.message || "Could not create account.");
          return;
        }
      } else {
        const { error: signInError } = await client.auth.signIn.email({
          email: normalizedEmail,
          password,
        });
        if (signInError) {
          setError(signInError.message || "Invalid email or password.");
          return;
        }
      }

      await acceptNow();
    } catch {
      setError("Could not accept invite right now.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSignOut() {
    const client = getBrowserBackendClient(backendConfig);
    await client.auth.signOut();
    router.refresh();
  }

  if (loading) {
    return (
      <p className="text-sm text-[var(--ink-muted)]">Checking invite link...</p>
    );
  }

  if (!invite) {
    return (
      <div
        role="alert"
        className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-900"
      >
        {error || "This invite link is invalid or expired."}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 py-3 text-sm">
        <p className="font-medium text-[var(--ink)]">{invite.firmName}</p>
        <p className="mt-1 text-[var(--ink-muted)]">
          Invited as <span className="font-medium text-[var(--ink)]">staff</span>{" "}
          for <span className="font-mono text-xs">{invite.maskedEmail}</span>
        </p>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-900"
        >
          {error}
        </div>
      ) : null}

      {signedInUser ? (
        <div className="space-y-3">
          <p className="text-sm text-[var(--ink-muted)]">
            Signed in as{" "}
            <span className="font-medium text-[var(--ink)]">
              {signedInUser.email}
            </span>
            .
          </p>
          <button
            type="button"
            disabled={submitting}
            onClick={handleSignedInAccept}
            className="w-full rounded-lg bg-[var(--brand)] px-4 py-2.5 text-sm font-medium text-white transition hover:bg-[var(--brand-hover)] disabled:opacity-60"
          >
            {submitting ? "Joining firm..." : `Join ${invite.firmName}`}
          </button>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full rounded-lg border border-[var(--border)] bg-white px-4 py-2 text-sm font-medium text-[var(--ink)] hover:bg-[var(--surface)]"
          >
            Use a different account
          </button>
        </div>
      ) : (
        <form onSubmit={handleAuthAndAccept} className="space-y-4">
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-[var(--surface)] p-1 text-sm">
            <button
              type="button"
              onClick={() => setMode("signup")}
              className={`rounded-md py-1.5 font-medium transition ${
                mode === "signup"
                  ? "bg-white text-[var(--ink)] shadow-xs"
                  : "text-[var(--ink-muted)]"
              }`}
            >
              New account
            </button>
            <button
              type="button"
              onClick={() => setMode("signin")}
              className={`rounded-md py-1.5 font-medium transition ${
                mode === "signin"
                  ? "bg-white text-[var(--ink)] shadow-xs"
                  : "text-[var(--ink-muted)]"
              }`}
            >
              Sign in
            </button>
          </div>

          {mode === "signup" ? (
            <div>
              <label
                htmlFor="invite-name"
                className="block text-sm font-medium text-[var(--ink)]"
              >
                Your name
              </label>
              <input
                id="invite-name"
                type="text"
                required
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1.5 block w-full rounded-lg border border-[var(--border)] bg-white px-3 py-2 text-sm outline-none focus:border-[var(--brand)] focus:ring-2 focus:ring-[var(--brand-soft)]"
              />
            </div>
          ) : null}

          <div>
            <label
              htmlFor="invite-email"
              className="block text-sm font-medium text-[var(--ink)]"
            >
              Invited email
            </label>
            <input
              id="invite-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1.5 block w-full rounded-lg border border-[var(--border)] bg-white px-3 py-2 text-sm outline-none focus:border-[var(--brand)] focus:ring-2 focus:ring-[var(--brand-soft)]"
              placeholder={invite.maskedEmail}
            />
          </div>

          <div>
            <label
              htmlFor="invite-password"
              className="block text-sm font-medium text-[var(--ink)]"
            >
              Password
            </label>
            <input
              id="invite-password"
              type="password"
              required
              minLength={8}
              maxLength={128}
              autoComplete={
                mode === "signup" ? "new-password" : "current-password"
              }
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1.5 block w-full rounded-lg border border-[var(--border)] bg-white px-3 py-2 text-sm outline-none focus:border-[var(--brand)] focus:ring-2 focus:ring-[var(--brand-soft)]"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-[var(--brand)] px-4 py-2.5 text-sm font-medium text-white transition hover:bg-[var(--brand-hover)] disabled:opacity-60"
          >
            {submitting
              ? "Joining firm..."
              : mode === "signup"
                ? `Create account & join`
                : `Sign in & join`}
          </button>
        </form>
      )}
    </div>
  );
}
