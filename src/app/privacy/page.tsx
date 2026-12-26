import type { Metadata } from "next";
import Link from "next/link";
import { MarketingShell } from "@/components/marketing/MarketingShell";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "How DocChaser collects, encrypts, retains, and automatically deletes client tax and compliance documents.",
};

export default function PrivacyPolicyPage() {
  return (
    <MarketingShell>
      <article className="mx-auto max-w-3xl px-4 py-12 sm:px-6 sm:py-16">
        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--brand)]">
          Legal &amp; Trust
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-[var(--ink)] sm:text-4xl">
          Privacy Policy
        </h1>
        <p className="mt-2 text-sm text-[var(--ink-muted)]">
          Last updated: 26 December 2026 · Maintainer: Noor Infotech
        </p>

        <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-950">
          <strong>Important compliance notice:</strong> DocChaser is open-source
          software released under GNU AGPL-3.0. This policy describes how the
          application handles data by design. Each CA or tax firm operating a
          DocChaser instance acts as the Data Fiduciary for its clients and must
          obtain professional legal review under India&apos;s Digital Personal
          Data Protection (DPDP) Act before serving paying customers or storing
          live client records at scale.
        </div>

        <div className="mt-8 space-y-8 text-sm leading-relaxed text-[var(--ink-muted)]">
          <section>
            <h2 className="text-lg font-semibold text-[var(--ink)]">
              1. What Information We Collect
            </h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-5">
              <li>
                <strong className="text-[var(--ink)]">Firm users:</strong> name,
                email address, password (managed securely by AWS Amplify Gen 3
                Auth), firm name, role, and retention period settings.
              </li>
              <li>
                <strong className="text-[var(--ink)]">Clients:</strong> name,
                WhatsApp phone number (country code + number), optional firm
                notes (firms are warned not to store PAN, Aadhaar, passwords, or
                bank account numbers in notes), and uploaded tax/compliance
                documents (PDF, JPG, or PNG, max 10 MB per file).
              </li>
              <li>
                <strong className="text-[var(--ink)]">Security metadata:</strong>{" "}
                salted IP hashes for rate limiting on public upload routes,
                document verification MIME/size metadata, and audit history
                events (<code>audit_log</code>). Logs deliberately exclude phone numbers,
                emails, secret tokens, file contents, PAN, and Aadhaar numbers.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-[var(--ink)]">
              2. How Client Upload Links Protect Privacy
            </h2>
            <p className="mt-2">
              Upload links use cryptographically random tokens (≥32 bytes). Only
              the SHA-256 hash is stored in the database — plaintext tokens are
              never stored or logged. Even if someone opens a valid upload link,
              the page displays <strong>only</strong> checklist item status,
              file count, and any rejection reason. Previously uploaded
              filenames, S3 keys, phone numbers, and file contents are never
              shown on the public upload link.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-[var(--ink)]">
              3. Purpose, Consent &amp; Masked Aadhaar
            </h2>
            <p className="mt-2">
              Before uploading any file, clients see a bilingual (English /
              हिंदी) Privacy &amp; Consent Notice explaining which firm receives
              the files, why they are collected (solely for tax and compliance
              filings), and when they will be deleted automatically. Uploading
              is disabled until consent is ticked.
            </p>
            <p className="mt-2">
              Aadhaar is marked optional in the default ITR checklist and both
              firms and clients are prompted to prefer a{" "}
              <strong className="text-[var(--ink)]">masked Aadhaar copy</strong>{" "}
              (with the first 8 digits hidden).
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-[var(--ink)]">
              4. Storage Location &amp; Encryption
            </h2>
            <p className="mt-2">
              The reference deployment stores the database and private Amazon S3
              bucket in <strong>AWS ap-south-1 (Mumbai, India)</strong>. All
              traffic uses HTTPS. S3 Block Public Access is enabled on every
              bucket, server-side encryption (SSE-S3 AES-256) protects files at
              rest, and short-lived presigned URLs expire in 5 minutes.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-[var(--ink)]">
              5. Retention &amp; Automatic Deletion
            </h2>
            <p className="mt-2">
              Each firm chooses a retention period between{" "}
              <strong>7 and 365 days</strong> (default: 90 days):
            </p>
            <ul className="mt-2 list-disc space-y-1.5 pl-5">
              <li>
                Completed requests: files are purged from S3 after{" "}
                <code>retention_days</code> from completion.
              </li>
              <li>
                Never-completed requests: files are purged from S3 after{" "}
                <code>retention_days</code> from link expiry.
              </li>
              <li>
                Rejected files replaced by re-upload: soft-deleted immediately
                and purged from S3 on the same retention schedule.
              </li>
              <li>
                Request metadata and <code>audit_log</code> rows are kept for
                accountability after file bytes are removed.
              </li>
              <li>
                Firm members can manually delete individual files anytime, and
                firm owners can purge all files for a request immediately.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-[var(--ink)]">
              6. Cookies &amp; Third-Party Trackers
            </h2>
            <p className="mt-2">
              DocChaser uses only essential session cookies for authenticated
              firm users. There are <strong>no advertising cookies</strong>, no
              third-party analytics scripts, and no data selling.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-[var(--ink)]">
              7. Your Rights &amp; Contact
            </h2>
            <p className="mt-2">
              Clients wishing to access, correct, or request early deletion of
              their uploaded documents should contact the CA or tax consultant
              firm that sent their upload link. For software privacy inquiries
              or vulnerability reports, contact:
            </p>
            <p className="mt-2 rounded-lg border border-[var(--border)] bg-[var(--surface-card)] px-4 py-3 text-[var(--ink)]">
              <strong>Noor Infotech (Placeholder contact):</strong>{" "}
              <a
                href="mailto:security@example.com"
                className="font-medium text-[var(--brand)] hover:underline"
              >
                security@example.com
              </a>{" "}
              <span className="text-xs text-[var(--ink-muted)]">
                (replace with live firm inbox before public launch)
              </span>
            </p>
          </section>
        </div>

        <div className="mt-10 flex flex-wrap gap-4 border-t border-[var(--border)] pt-6 text-sm font-medium">
          <Link href="/terms" className="text-[var(--brand)] hover:underline">
            Terms of Use →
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
