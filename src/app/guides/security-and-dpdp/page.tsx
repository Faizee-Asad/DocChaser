import type { Metadata } from "next";
import Link from "next/link";
import { MarketingShell } from "@/components/marketing/MarketingShell";

export const metadata: Metadata = {
  title: "Client Document Privacy, Masked Aadhaar & Auto-Deletion",
  description:
    "Plain-English guide to DocChaser privacy protections, masked Aadhaar best practices, retention cleanup, and DPDP Act considerations.",
};

export default function SecurityAndDpdpArticle() {
  return (
    <MarketingShell>
      <article className="mx-auto max-w-3xl px-4 py-12 sm:px-6 sm:py-16">
        <Link
          href="/guides"
          className="text-xs font-semibold text-[var(--brand)] hover:underline"
        >
          ← All guides
        </Link>
        <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-[var(--brand)]">
          Privacy &amp; Compliance · 4 min read
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-[var(--ink)] sm:text-4xl">
          Client Document Privacy, Masked Aadhaar &amp; Auto-Deletion Explained
        </h1>
        <p className="mt-3 text-base leading-relaxed text-[var(--ink-muted)]">
          Handling tax and identity documents brings real responsibility. Here
          is how DocChaser minimizes exposure by default — and what every CA
          firm should still verify before accepting live client records.
        </p>

        <div className="mt-8 space-y-7 text-sm leading-7 text-[var(--ink-muted)] sm:text-[15px]">
          <section>
            <h2 className="text-xl font-semibold text-[var(--ink)]">
              1. Ask Only for What You Need — Prefer Masked Aadhaar
            </h2>
            <p className="mt-2">
              In DocChaser&apos;s default ITR template, Aadhaar is{" "}
              <strong className="text-[var(--ink)]">optional</strong> and both
              the template hint and the client consent box explicitly recommend
              uploading a <strong>masked Aadhaar copy</strong> (hiding the first
              8 digits). Remove the item entirely if your engagement does not
              require it.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-[var(--ink)]">
              2. Why Forwarded Links Still Stay Private
            </h2>
            <p className="mt-2">
              Unlike shared Google Drive folders, a DocChaser upload link acts
              strictly as a one-way dropbox. Even if a client accidentally
              forwards their link, anyone opening it sees only:
            </p>
            <ul className="mt-2 list-disc space-y-1.5 pl-5">
              <li>Item status (Pending, Uploaded, Approved, Needs re-upload)</li>
              <li>How many files were uploaded (e.g., &ldquo;1 file uploaded&rdquo;)</li>
              <li>Any firm rejection reason</li>
            </ul>
            <p className="mt-2">
              They cannot view, download, or even see the filenames of uploaded
              documents. Plus, clicking <em>Revoke</em> or{" "}
              <em>Send reminder</em> invalidates the old link immediately.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-[var(--ink)]">
              3. Automatic Deletion Stops Files Piling Up Forever
            </h2>
            <p className="mt-2">
              Every firm picks a retention window from 7 to 365 days (default:{" "}
              <strong>90 days</strong>). Using the included AWS SAM +
              EventBridge daily cleanup stack:
            </p>
            <ul className="mt-2 list-disc space-y-1.5 pl-5">
              <li>
                Completed requests purge S3 file bytes after{" "}
                <code>retention_days</code> from completion.
              </li>
              <li>
                Incomplete requests purge S3 file bytes after{" "}
                <code>retention_days</code> from link expiry.
              </li>
              <li>
                Soft-deleted rejected files purge on the same schedule, while
                audit history rows are preserved so you keep proof of what
                happened and when.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-[var(--ink)]">
              4. DPDP Act Checklist Before Going Live
            </h2>
            <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-950">
              <strong>Legal review reminder:</strong> Software controls alone do
              not make a firm legally compliant. Obtain professional legal
              review of India&apos;s DPDP Act obligations before accepting
              paying customers or collecting live client data at scale.
            </div>
            <ul className="mt-3 list-disc space-y-1.5 pl-5">
              <li>Replace placeholder security contact (<code>security@example.com</code>) with your live firm inbox.</li>
              <li>Deploy the scheduled auto-delete SAM stack (<code>functions/template.yaml</code>).</li>
              <li>Use a least-privilege IAM user/SSO profile with MFA (never AWS root).</li>
              <li>Schedule encrypted database backups using the included scripts on Basic plans.</li>
            </ul>
          </section>
        </div>

        <div className="mt-10 flex flex-wrap gap-4 border-t border-[var(--border)] pt-6 text-sm font-medium">
          <Link href="/security" className="text-[var(--brand)] hover:underline">
            Technical security architecture →
          </Link>
          <Link href="/privacy" className="text-[var(--brand)] hover:underline">
            Privacy Policy →
          </Link>
          <Link
            href="/guides/how-to-use"
            className="text-[var(--brand)] hover:underline"
          >
            How to use guide →
          </Link>
        </div>
      </article>
    </MarketingShell>
  );
}
