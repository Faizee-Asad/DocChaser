"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  FileText,
  LayoutDashboard,
  LogOut,
  Settings,
  ShieldCheck,
  Users,
} from "lucide-react";
import { getBrowserBackendClient } from "@/lib/auth/client";
import type { PublicBackendConfig } from "@/lib/auth/config";
import type { MemberRole } from "@/lib/db/types";

interface DashboardShellProps {
  backendConfig: PublicBackendConfig;
  firmName: string;
  userName: string;
  role: MemberRole;
  children: React.ReactNode;
}

const navItems = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/clients", label: "Clients", icon: Users },
  { href: "/templates", label: "Templates", icon: FileText },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function DashboardShell({
  backendConfig,
  firmName,
  userName,
  role,
  children,
}: DashboardShellProps) {
  const pathname = usePathname();
  const router = useRouter();

  async function handleSignOut() {
    const client = getBrowserBackendClient(backendConfig);
    await client.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="min-h-screen bg-[var(--surface)]">
      <header className="border-b border-[var(--border)] bg-[var(--surface-card)]">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              href="/dashboard"
              className="flex shrink-0 items-center gap-2 text-sm font-semibold text-[var(--ink)]"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--brand)] text-white">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="hidden sm:inline">DocChaser</span>
            </Link>
            <span className="text-[var(--border)]" aria-hidden="true">
              /
            </span>
            <span className="truncate text-sm font-medium text-[var(--ink)]">
              {firmName}
            </span>
            <span className="hidden rounded-full bg-[var(--brand-soft)] px-2.5 py-0.5 text-xs font-medium capitalize text-[var(--brand)] sm:inline-flex">
              {role}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span className="hidden text-xs text-[var(--ink-muted)] md:inline">
              {userName}
            </span>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-white px-2.5 py-1.5 text-xs font-medium text-[var(--ink)] transition hover:bg-[var(--surface)]"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              Sign out
            </button>
          </div>
        </div>

        <nav
          aria-label="Primary"
          className="mx-auto flex max-w-5xl gap-1 px-4 sm:px-6"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-medium transition ${
                  active
                    ? "border-[var(--brand)] text-[var(--brand)]"
                    : "border-transparent text-[var(--ink-muted)] hover:text-[var(--ink)]"
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">{children}</main>

      <footer className="border-t border-[var(--border)] bg-[var(--surface-card)]">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs text-[var(--ink-muted)] sm:px-6">
          <span>DocChaser · Noor Infotech · GNU AGPL-3.0</span>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/guides/how-to-use" className="hover:text-[var(--brand)] hover:underline">
              How to use
            </Link>
            <Link href="/privacy" className="hover:text-[var(--brand)] hover:underline">
              Privacy
            </Link>
            <Link href="/terms" className="hover:text-[var(--brand)] hover:underline">
              Terms
            </Link>
            <Link href="/security" className="hover:text-[var(--brand)] hover:underline">
              Security
            </Link>
            <a
              href="https://github.com/Faizee-Asad/DocChaser"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-[var(--brand)] hover:underline"
            >
              Source code
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
