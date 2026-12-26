import Link from "next/link";
import { ShieldCheck } from "lucide-react";

interface AuthShellProps {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export function AuthShell({ title, subtitle, children, footer }: AuthShellProps) {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-4 py-10">
      <Link
        href="/"
        className="mb-6 inline-flex items-center gap-2 self-start text-sm font-semibold text-[var(--ink)]"
      >
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--brand)] text-white">
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
        </span>
        DocChaser
      </Link>

      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-6 shadow-sm sm:p-8">
        <h1 className="text-2xl font-semibold tracking-tight text-[var(--ink)]">
          {title}
        </h1>
        <p className="mt-1.5 text-sm text-[var(--ink-muted)]">{subtitle}</p>
        <div className="mt-6">{children}</div>
      </div>

      {footer ? (
        <div className="mt-5 text-center text-sm text-[var(--ink-muted)]">
          {footer}
        </div>
      ) : null}
    </main>
  );
}
