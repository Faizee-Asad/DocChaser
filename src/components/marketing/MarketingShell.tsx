import Link from "next/link";
import { ShieldCheck } from "lucide-react";

const NAV_LINKS = [
  { href: "/#features", label: "Features" },
  { href: "/#videos", label: "Videos" },
  { href: "/guides", label: "Guides" },
  { href: "/security", label: "Security" },
];

export function MarketingHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--surface-card)]/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 sm:px-6">
        <Link
          href="/"
          className="inline-flex shrink-0 items-center gap-2 text-base font-semibold tracking-tight text-[var(--ink)]"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--brand)] text-white">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          </span>
          <span>DocChaser</span>
        </Link>

        <nav
          aria-label="Primary"
          className="order-3 flex w-full items-center gap-4 overflow-x-auto pb-0.5 text-sm font-medium text-[var(--ink-muted)] sm:order-2 sm:w-auto sm:gap-6 sm:pb-0"
        >
          {NAV_LINKS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="shrink-0 transition hover:text-[var(--brand)]"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="order-2 flex shrink-0 items-center gap-2 sm:order-3">
          <Link
            href="/login"
            className="rounded-lg border border-[var(--border)] bg-white px-3 py-1.5 text-sm font-medium text-[var(--ink)] transition hover:bg-[var(--surface)]"
          >
            Sign in
          </Link>
          <Link
            href="/signup"
            className="rounded-lg bg-[var(--brand)] px-3 py-1.5 text-sm font-medium text-white transition hover:bg-[var(--brand-hover)]"
          >
            Get started
          </Link>
        </div>
      </div>
    </header>
  );
}

export function MarketingFooter() {
  return (
    <footer className="border-t border-[var(--border)] bg-[var(--surface-card)]">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-3">
            <Link
              href="/"
              className="inline-flex items-center gap-2 text-base font-semibold text-[var(--ink)]"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--brand)] text-white">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              </span>
              DocChaser
            </Link>
            <p className="text-xs leading-relaxed text-[var(--ink-muted)]">
              Open-source client document collection portal for small CA and tax
              consultant firms. Built by Noor Infotech on AWS Amplify Gen 3
              (ap-south-1, Mumbai).
            </p>
          </div>

          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--ink)]">
              Product
            </h2>
            <ul className="mt-3 space-y-2 text-sm text-[var(--ink-muted)]">
              <li>
                <Link href="/#features" className="hover:text-[var(--brand)]">
                  Features
                </Link>
              </li>
              <li>
                <Link href="/#videos" className="hover:text-[var(--brand)]">
                  Tutorial videos
                </Link>
              </li>
              <li>
                <Link href="/#checklists" className="hover:text-[var(--brand)]">
                  Default checklists
                </Link>
              </li>
              <li>
                <Link href="/signup" className="hover:text-[var(--brand)]">
                  Create firm account
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--ink)]">
              Guides &amp; Articles
            </h2>
            <ul className="mt-3 space-y-2 text-sm text-[var(--ink-muted)]">
              <li>
                <Link href="/guides" className="hover:text-[var(--brand)]">
                  All guides
                </Link>
              </li>
              <li>
                <Link
                  href="/guides/what-is-docchaser"
                  className="hover:text-[var(--brand)]"
                >
                  What is DocChaser?
                </Link>
              </li>
              <li>
                <Link
                  href="/guides/how-to-use"
                  className="hover:text-[var(--brand)]"
                >
                  How to use DocChaser
                </Link>
              </li>
              <li>
                <Link
                  href="/guides/security-and-dpdp"
                  className="hover:text-[var(--brand)]"
                >
                  Privacy &amp; masked Aadhaar
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--ink)]">
              Trust &amp; Legal
            </h2>
            <ul className="mt-3 space-y-2 text-sm text-[var(--ink-muted)]">
              <li>
                <Link href="/privacy" className="hover:text-[var(--brand)]">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link href="/terms" className="hover:text-[var(--brand)]">
                  Terms of Use
                </Link>
              </li>
              <li>
                <Link href="/security" className="hover:text-[var(--brand)]">
                  Security &amp; Data Handling
                </Link>
              </li>
              <li>
                <a
                  href="/api/health"
                  className="hover:text-[var(--brand)]"
                >
                  System status (/api/health)
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-6 text-xs text-[var(--ink-muted)]">
          <span>
            © 2026 Noor Infotech · DocChaser · Released under GNU AGPL-3.0
          </span>
          <div className="flex flex-wrap items-center gap-4">
            <span>
              Security contact:{" "}
              <a
                href="mailto:security@example.com"
                className="font-medium text-[var(--brand)] hover:underline"
              >
                security@example.com
              </a>
            </span>
            <a
              href="https://github.com/Faizee-Asad/DocChaser"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-[var(--brand)] hover:underline"
            >
              Source code (GitHub)
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}

export function MarketingShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-[var(--surface)] text-[var(--ink)]">
      <MarketingHeader />
      <main className="flex-1">{children}</main>
      <MarketingFooter />
    </div>
  );
}
