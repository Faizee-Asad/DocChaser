import type { Metadata } from "next";
import Link from "next/link";
import { MarketingShell } from "@/components/marketing/MarketingShell";

export const metadata: Metadata = {
  title: "Terms of Use",
  description:
    "Terms of Use, GNU AGPL-3.0 open-source license notice, and acceptable use rules for DocChaser.",
};

export default function TermsPage() {
  return (
    <MarketingShell>
      <article className="mx-auto max-w-3xl px-4 py-12 sm:px-6 sm:py-16">
        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--brand)]">
          Legal &amp; Trust
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-[var(--ink)] sm:text-4xl">
          Terms of Use
        </h1>
        <p className="mt-2 text-sm text-[var(--ink-muted)]">
          Last updated: 26 December 2026 · Maintainer: Noor Infotech
        </p>

        <div className="mt-8 space-y-8 text-sm leading-relaxed text-[var(--ink-muted)]">
          <section>
            <h2 className="text-lg font-semibold text-[var(--ink)]">
              1. Open-Source License (GNU AGPL-3.0)
            </h2>
            <p className="mt-2">
              DocChaser is free, open-source software copyrighted by{" "}
              <strong className="text-[var(--ink)]">Noor Infotech</strong> and
              distributed under the{" "}
              <strong className="text-[var(--ink)]">GNU AGPL-3.0</strong>{" "}
              license. You may self-host, inspect, and modify the source code
              under the terms of the AGPL-3.0 license. Any modified network
              deployment must offer its corresponding source code to users as
              required by AGPL-3.0. Source repository:{" "}
              <a
                href="https://github.com/Faizee-Asad/DocChaser"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-[var(--brand)] hover:underline"
              >
                github.com/Faizee-Asad/DocChaser
              </a>
              .
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-[var(--ink)]">
              2. Acceptable Use
            </h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-5">
              <li>
                Use DocChaser only for lawful tax, accounting, audit, and
                compliance document collection with client consent.
              </li>
              <li>
                Do not store PAN, Aadhaar numbers, banking passwords, OTPs, or
                secret credentials inside client note fields.
              </li>
              <li>
                Upload only PDF, JPG, or PNG files (max 10 MB each). Do not
                upload malware, illegal content, or unauthorized third-party
                records.
              </li>
              <li>
                Request owners are responsible for managing staff access and
                immediately removing departing team members in Settings.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-[var(--ink)]">
              3. Demo Environment Notice
            </h2>
            <p className="mt-2">
              The demo firm{" "}
              <strong className="text-[var(--ink)]">
                Mehta &amp; Associates (Demo)
              </strong>{" "}
              and all tutorial videos contain strictly fictional names, numbers,
              and watermarked sample PDFs. Never upload real client documents
              into a demo account. Demo data may be reset at any time without
              notice.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-[var(--ink)]">
              4. Self-Hosting &amp; Operator Responsibilities
            </h2>
            <p className="mt-2">
              Firms hosting DocChaser on their own AWS account are responsible
              for IAM least-privilege access, MFA, scheduled backups (especially
              on Basic plans without PITR), deploying the scheduled auto-delete
              stack, updating dependencies, configuring live security/contact
              addresses, and complying with applicable tax, confidentiality, and
              data protection laws (including India&apos;s DPDP Act).
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-[var(--ink)]">
              5. Disclaimer of Warranty &amp; Legal Advice
            </h2>
            <p className="mt-2">
              As provided in GNU AGPL-3.0, DocChaser is distributed{" "}
              <strong>&ldquo;AS IS&rdquo;</strong> without warranty of any kind.
              Nothing on this website constitutes legal, tax, or regulatory
              compliance advice.
            </p>
          </section>
        </div>

        <div className="mt-10 flex flex-wrap gap-4 border-t border-[var(--border)] pt-6 text-sm font-medium">
          <Link href="/privacy" className="text-[var(--brand)] hover:underline">
            Privacy Policy →
          </Link>
          <Link href="/security" className="text-[var(--brand)] hover:underline">
            Security &amp; Data Handling →
          </Link>
          <Link href="/" className="text-[var(--ink-muted)] hover:underline">
            ← Back to Home
          </Link>
        </div>
      </article>
    </MarketingShell>
  );
}
