import type { Metadata } from "next";
import Link from "next/link";
import {
  Database,
  FileKey2,
  HardDriveUpload,
  Lock,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { MarketingShell } from "@/components/marketing/MarketingShell";

export const metadata: Metadata = {
  title: "Security & Data Handling",
  description:
    "Defense-in-depth architecture behind DocChaser: PostgreSQL RLS, SHA-256 tokens, encrypted S3 storage, magic-byte checks, and audit logs.",
};

const CONTROLS = [
  {
    icon: Database,
    title: "Tenant Isolation & Hardened Database",
    body: "Every table in PostgreSQL enables Row-Level Security (RLS) with zero grants to anonymous roles. Composite foreign keys prevent cross-firm linking. Direct Data API tampering against audit_log, files, token_hash, or request status is blocked by grants and RLS and verified by automated integration tests.",
  },
  {
    icon: FileKey2,
    title: "SHA-256 Hashed Secret Links",
    body: "Client upload tokens (30-day default expiry) and staff invite tokens (7-day expiry) contain at least 32 cryptographically random bytes. Only their SHA-256 hashes are stored in PostgreSQL — plaintext tokens never appear in database rows or logs. Sending a reminder automatically rotates the token and kills the old link.",
  },
  {
    icon: HardDriveUpload,
    title: "Quarantine Upload & Magic-Byte Validation",
    body: "Client uploads go straight to a private S3 pending/ prefix via 5-minute presigned POST URLs (PDF/JPG/PNG only, max 10 MB). Before a file is promoted to the request folder, the server executes HeadObject + reads magic bytes to verify the true file format and deletes invalid uploads immediately.",
  },
  {
    icon: Lock,
    title: "Private Encrypted Storage (No Static Keys)",
    body: "S3 Block Public Access is fully enabled, AES-256 server-side encryption protects objects at rest, and bucket policies deny non-HTTPS requests. Production runs via AWS IAM execution roles and scoped Amplify Gen 3 session policies — zero static AWS keys are stored in the app.",
  },
  {
    icon: ShieldCheck,
    title: "Zero-Filename Public Page & Rate Limiting",
    body: "Public upload pages never list filenames, S3 keys, phone numbers, or file previews — only status, file count, and rejection reason. Public endpoints apply a PostgreSQL-backed rate limiter with salted IP hashes, alongside strict CSP and security headers.",
  },
  {
    icon: ShieldAlert,
    title: "Immutable Audit Log & Fast Staff Removal",
    body: "Key events (invites, reminders, uploads, reviews, previews, ZIP downloads, deletions) write to audit_log, which users cannot edit or delete. Removing a staff member deletes their membership and revokes sessions immediately.",
  },
];

export default function SecurityPage() {
  return (
    <MarketingShell>
      <section className="mx-auto max-w-5xl px-4 py-12 sm:px-6 sm:py-16">
        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--brand)]">
          Security Architecture
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-[var(--ink)] sm:text-4xl">
          Security &amp; Data Handling
        </h1>
        <p className="mt-3 max-w-2xl text-base leading-relaxed text-[var(--ink-muted)]">
          Because CA and tax consultant firms handle sensitive PAN, Form 16, GST,
          and bank statements, DocChaser applies defense in depth across
          database, storage, API, and browser layers.
        </p>

        <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-2">
          {CONTROLS.map((c) => {
            const Icon = c.icon;
            return (
              <div
                key={c.title}
                className="rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-6 shadow-sm"
              >
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--brand-soft)] text-[var(--brand)]">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <h2 className="mt-4 text-base font-semibold text-[var(--ink)]">
                  {c.title}
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-[var(--ink-muted)]">
                  {c.body}
                </p>
              </div>
            );
          })}
        </div>

        <section className="mt-10 rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-6 shadow-sm sm:p-8">
          <h2 className="text-xl font-semibold text-[var(--ink)]">
            Reporting a Security Vulnerability
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[var(--ink-muted)]">
            Please do <strong>not</strong> open a public GitHub issue for
            security vulnerabilities. Report issues privately with steps to
            reproduce and affected routes/tables:
          </p>
          <p className="mt-3 inline-block rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-sm font-medium text-[var(--ink)]">
            Security inbox (placeholder):{" "}
            <a
              href="mailto:security@example.com"
              className="text-[var(--brand)] hover:underline"
            >
              security@example.com
            </a>
          </p>
          <p className="mt-3 text-xs text-[var(--ink-muted)]">
            See the full policy in{" "}
            <a
              href="https://github.com/Faizee-Asad/DocChaser/blob/main/SECURITY.md"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-[var(--brand)] hover:underline"
            >
              SECURITY.md on GitHub
            </a>
            . Replace the placeholder inbox before public launch or paid pilot.
          </p>
        </section>

        <div className="mt-8 flex flex-wrap gap-4 text-sm font-medium">
          <Link
            href="/guides/security-and-dpdp"
            className="text-[var(--brand)] hover:underline"
          >
            Read Security &amp; DPDP guide →
          </Link>
          <Link href="/privacy" className="text-[var(--brand)] hover:underline">
            Privacy Policy →
          </Link>
          <Link href="/" className="text-[var(--ink-muted)] hover:underline">
            ← Back to Home
          </Link>
        </div>
      </section>
    </MarketingShell>
  );
}
