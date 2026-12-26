"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Copy, ExternalLink, Trash2, UserPlus } from "lucide-react";
import { getBrowserBackendClient } from "@/lib/auth/client";
import type { PublicBackendConfig } from "@/lib/auth/config";
import type { MemberRole, StaffInviteDto, StaffMemberDto } from "@/lib/db/types";

interface SettingsClientProps {
  backendConfig: PublicBackendConfig;
  initialFirmName: string;
  initialRetentionDays: number;
  role: MemberRole;
  currentUserId: string;
}

export function SettingsClient({
  backendConfig,
  initialFirmName,
  initialRetentionDays,
  role,
  currentUserId,
}: SettingsClientProps) {
  const isOwner = role === "owner";

  // Firm settings state
  const [firmName, setFirmName] = useState(initialFirmName);
  const [retentionDays, setRetentionDays] = useState(String(initialRetentionDays));
  const [firmStatus, setFirmStatus] = useState<string | null>(null);
  const [firmError, setFirmError] = useState<string | null>(null);
  const [savingFirm, setSavingFirm] = useState(false);

  // Staff & invites state (owner only)
  const [members, setMembers] = useState<StaffMemberDto[]>([]);
  const [invites, setInvites] = useState<StaffInviteDto[]>([]);
  const [staffLoading, setStaffLoading] = useState(isOwner);
  const [staffError, setStaffError] = useState<string | null>(null);
  const [inviteEmail, setInviteEmail] = useState("");
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [latestInviteUrl, setLatestInviteUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Password change state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [passwordStatus, setPasswordStatus] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [savingPassword, setSavingPassword] = useState(false);

  const loadStaff = useCallback(async () => {
    if (!isOwner) return;
    setStaffLoading(true);
    setStaffError(null);
    try {
      const res = await fetch("/api/settings/staff", { cache: "no-store" });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        setStaffError(body?.error?.message || "Could not load staff list.");
        return;
      }
      setMembers(body.members ?? []);
      setInvites(body.invites ?? []);
    } catch {
      setStaffError("Could not load staff list.");
    } finally {
      setStaffLoading(false);
    }
  }, [isOwner]);

  useEffect(() => {
    if (!isOwner) return;
    let active = true;
    fetch("/api/settings/staff", { cache: "no-store" })
      .then(async (res) => {
        const body = await res.json().catch(() => null);
        if (!active) return;
        if (!res.ok) {
          setStaffError(body?.error?.message || "Could not load staff list.");
          return;
        }
        setMembers(body.members ?? []);
        setInvites(body.invites ?? []);
      })
      .catch(() => {
        if (active) setStaffError("Could not load staff list.");
      })
      .finally(() => {
        if (active) setStaffLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isOwner]);

  async function handleSaveFirm(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFirmError(null);
    setFirmStatus(null);
    setSavingFirm(true);
    try {
      const res = await fetch("/api/settings/firm", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: firmName.trim(),
          retentionDays: Number.parseInt(retentionDays, 10),
        }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        setFirmError(body?.error?.message || "Could not save firm settings.");
        return;
      }
      setFirmName(body.firm.name);
      setRetentionDays(String(body.firm.retentionDays));
      setFirmStatus("Settings saved.");
    } catch {
      setFirmError("Could not save firm settings.");
    } finally {
      setSavingFirm(false);
    }
  }

  async function handleCreateInvite(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStaffError(null);
    setLatestInviteUrl(null);
    setCopied(false);
    setCreatingInvite(true);
    try {
      const res = await fetch("/api/settings/staff/invites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: inviteEmail.trim().toLowerCase() }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        setStaffError(body?.error?.message || "Could not create invite link.");
        return;
      }
      setLatestInviteUrl(body.inviteUrl as string);
      setInviteEmail("");
      await loadStaff();
    } catch {
      setStaffError("Could not create invite link.");
    } finally {
      setCreatingInvite(false);
    }
  }

  async function handleCopyInvite() {
    if (!latestInviteUrl) return;
    await navigator.clipboard.writeText(latestInviteUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function handleRevokeInvite(inviteId: string) {
    setStaffError(null);
    const res = await fetch(`/api/settings/staff/invites/${encodeURIComponent(inviteId)}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      setStaffError(body?.error?.message || "Could not revoke invite.");
      return;
    }
    await loadStaff();
  }

  async function handleRemoveMember(userId: string, name: string) {
    const confirmed = window.confirm(
      `Remove ${name} immediately? They will lose access and be signed out of all devices.`
    );
    if (!confirmed) return;

    setStaffError(null);
    const res = await fetch(`/api/settings/staff/${encodeURIComponent(userId)}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      setStaffError(body?.error?.message || "Could not remove staff member.");
      return;
    }
    await loadStaff();
  }

  async function handleChangePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordError(null);
    setPasswordStatus(null);
    setSavingPassword(true);
    try {
      const client = getBrowserBackendClient(backendConfig);
      const { error } = await client.auth.changePassword({
        currentPassword,
        newPassword,
        revokeOtherSessions: true,
      });
      if (error) {
        setPasswordError(error.message || "Could not change password.");
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setPasswordStatus("Password updated. Other sessions signed out.");
    } catch {
      setPasswordError("Could not change password right now.");
    } finally {
      setSavingPassword(false);
    }
  }

  const whatsappInviteUrl = latestInviteUrl
    ? `https://wa.me/?text=${encodeURIComponent(
        `Join ${firmName} on DocChaser using this invite link (valid for 7 days):\n${latestInviteUrl}`
      )}`
    : null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-[var(--ink)]">
          Settings
        </h1>
        <p className="mt-1 text-sm text-[var(--ink-muted)]">
          Manage your firm details, document retention period, and team access.
        </p>
      </div>

      {/* Firm settings */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-6 shadow-sm">
        <h2 className="text-base font-semibold text-[var(--ink)]">Firm Profile</h2>
        <p className="mt-1 text-sm text-[var(--ink-muted)]">
          Clients see your firm name on the upload page and consent notice.
        </p>

        <form onSubmit={handleSaveFirm} className="mt-5 max-w-md space-y-4">
          {firmError ? (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900"
            >
              {firmError}
            </div>
          ) : null}
          {firmStatus ? (
            <div
              role="status"
              className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900"
            >
              {firmStatus}
            </div>
          ) : null}

          <div>
            <label
              htmlFor="firm-name"
              className="block text-sm font-medium text-[var(--ink)]"
            >
              Firm name
            </label>
            <input
              id="firm-name"
              type="text"
              required
              minLength={2}
              maxLength={120}
              disabled={!isOwner}
              value={firmName}
              onChange={(e) => setFirmName(e.target.value)}
              className="mt-1.5 block w-full rounded-lg border border-[var(--border)] bg-white px-3 py-2 text-sm outline-none focus:border-[var(--brand)] focus:ring-2 focus:ring-[var(--brand-soft)] disabled:bg-[var(--surface)] disabled:text-[var(--ink-muted)]"
            />
          </div>

          <div>
            <label
              htmlFor="retention-days"
              className="block text-sm font-medium text-[var(--ink)]"
            >
              Auto-delete retention (days)
            </label>
            <input
              id="retention-days"
              type="number"
              required
              min={7}
              max={365}
              disabled={!isOwner}
              value={retentionDays}
              onChange={(e) => setRetentionDays(e.target.value)}
              className="mt-1.5 block w-36 rounded-lg border border-[var(--border)] bg-white px-3 py-2 text-sm outline-none focus:border-[var(--brand)] focus:ring-2 focus:ring-[var(--brand-soft)] disabled:bg-[var(--surface)] disabled:text-[var(--ink-muted)]"
            />
            <p className="mt-1 text-xs text-[var(--ink-muted)]">
              Files are deleted after this period following request completion
              (or link expiry if never completed). Default: 90 days.
            </p>
          </div>

          {isOwner ? (
            <button
              type="submit"
              disabled={savingFirm}
              className="rounded-lg bg-[var(--brand)] px-4 py-2 text-sm font-medium text-white transition hover:bg-[var(--brand-hover)] disabled:opacity-60"
            >
              {savingFirm ? "Saving..." : "Save changes"}
            </button>
          ) : (
            <p className="text-xs text-[var(--ink-muted)]">
              Only the firm owner can edit firm settings.
            </p>
          )}
        </form>
      </section>

      {/* Staff management (Owner only) */}
      {isOwner ? (
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-6 shadow-sm">
          <h2 className="text-base font-semibold text-[var(--ink)]">
            Staff & Invites
          </h2>
          <p className="mt-1 text-sm text-[var(--ink-muted)]">
            Generate a 7-day invite link for a staff member. Removing a staff
            member revokes their access and signs them out immediately.
          </p>

          {staffError ? (
            <div
              role="alert"
              className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900"
            >
              {staffError}
            </div>
          ) : null}

          <form
            onSubmit={handleCreateInvite}
            className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-end"
          >
            <div className="flex-1 max-w-sm">
              <label
                htmlFor="invite-email"
                className="block text-sm font-medium text-[var(--ink)]"
              >
                Staff email
              </label>
              <input
                id="invite-email"
                type="email"
                required
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="staff@firm.in"
                className="mt-1.5 block w-full rounded-lg border border-[var(--border)] bg-white px-3 py-2 text-sm outline-none focus:border-[var(--brand)] focus:ring-2 focus:ring-[var(--brand-soft)]"
              />
            </div>
            <button
              type="submit"
              disabled={creatingInvite}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[var(--brand)] px-4 py-2 text-sm font-medium text-white transition hover:bg-[var(--brand-hover)] disabled:opacity-60"
            >
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              {creatingInvite ? "Generating..." : "Create invite link"}
            </button>
          </form>

          {latestInviteUrl ? (
            <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-emerald-900">
                One-time invite link (shown once — copy now)
              </p>
              <p className="mt-1.5 break-all rounded-md bg-white px-3 py-2 font-mono text-xs text-[var(--ink)] border border-emerald-200">
                {latestInviteUrl}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleCopyInvite}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--brand)] px-3 py-1.5 text-xs font-medium text-white hover:bg-[var(--brand-hover)]"
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {copied ? "Copied" : "Copy link"}
                </button>
                {whatsappInviteUrl ? (
                  <a
                    href={whatsappInviteUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-medium text-emerald-900 hover:bg-emerald-100"
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    Share on WhatsApp
                  </a>
                ) : null}
              </div>
            </div>
          ) : null}

          <div className="mt-6">
            <h3 className="text-sm font-medium text-[var(--ink)]">
              Team members
            </h3>
            {staffLoading ? (
              <p className="mt-2 text-sm text-[var(--ink-muted)]">Loading...</p>
            ) : (
              <ul className="mt-2 divide-y divide-[var(--border)] rounded-xl border border-[var(--border)]">
                {members.map((member) => (
                  <li
                    key={member.userId}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-[var(--ink)]">
                        {member.name}
                        {member.userId === currentUserId ? (
                          <span className="ml-2 text-xs text-[var(--ink-muted)]">
                            (you)
                          </span>
                        ) : null}
                      </p>
                      <p className="truncate text-xs text-[var(--ink-muted)]">
                        {member.email}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-[var(--brand-soft)] px-2.5 py-0.5 text-xs font-medium capitalize text-[var(--brand)]">
                        {member.role}
                      </span>
                      {member.role === "staff" ? (
                        <button
                          type="button"
                          onClick={() => handleRemoveMember(member.userId, member.name)}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Remove
                        </button>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {invites.length > 0 ? (
            <div className="mt-6">
              <h3 className="text-sm font-medium text-[var(--ink)]">
                Pending invites
              </h3>
              <ul className="mt-2 divide-y divide-[var(--border)] rounded-xl border border-[var(--border)]">
                {invites.map((invite) => (
                  <li
                    key={invite.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
                  >
                    <div>
                      <p className="font-medium text-[var(--ink)]">{invite.email}</p>
                      <p className="text-xs text-[var(--ink-muted)]">
                        Expires{" "}
                        {new Date(invite.expiresAt).toLocaleDateString("en-IN")}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRevokeInvite(invite.id)}
                      className="rounded-lg border border-[var(--border)] px-2.5 py-1 text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface)]"
                    >
                      Revoke
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>
      ) : null}

      {/* Change password */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-6 shadow-sm">
        <h2 className="text-base font-semibold text-[var(--ink)]">
          Change Password
        </h2>
        <form onSubmit={handleChangePassword} className="mt-4 max-w-md space-y-4">
          {passwordError ? (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900"
            >
              {passwordError}
            </div>
          ) : null}
          {passwordStatus ? (
            <div
              role="status"
              className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900"
            >
              {passwordStatus}
            </div>
          ) : null}

          <div>
            <label
              htmlFor="current-password"
              className="block text-sm font-medium text-[var(--ink)]"
            >
              Current password
            </label>
            <input
              id="current-password"
              type="password"
              required
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="mt-1.5 block w-full rounded-lg border border-[var(--border)] bg-white px-3 py-2 text-sm outline-none focus:border-[var(--brand)] focus:ring-2 focus:ring-[var(--brand-soft)]"
            />
          </div>

          <div>
            <label
              htmlFor="new-password"
              className="block text-sm font-medium text-[var(--ink)]"
            >
              New password
            </label>
            <input
              id="new-password"
              type="password"
              required
              minLength={8}
              maxLength={128}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="mt-1.5 block w-full rounded-lg border border-[var(--border)] bg-white px-3 py-2 text-sm outline-none focus:border-[var(--brand)] focus:ring-2 focus:ring-[var(--brand-soft)]"
            />
          </div>

          <button
            type="submit"
            disabled={savingPassword}
            className="rounded-lg border border-[var(--border)] bg-white px-4 py-2 text-sm font-medium text-[var(--ink)] transition hover:bg-[var(--surface)] disabled:opacity-60"
          >
            {savingPassword ? "Updating..." : "Update password"}
          </button>
        </form>
      </section>
    </div>
  );
}
