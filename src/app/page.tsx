import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  BellRing,
  CheckCircle2,
  Clock,
  FileCheck2,
  FolderArchive,
  Languages,
  Lock,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { MarketingShell } from "@/components/marketing/MarketingShell";
import { TutorialVideos } from "@/components/marketing/TutorialVideos";
import { getFirmContext } from "@/lib/auth/server";
import { DEFAULT_TEMPLATES } from "@/lib/domain/default-templates";

export const dynamic = "force-dynamic";

const FEATURES = [
  {
    icon: Languages,
    title: "Zero-Login Client Upload (EN / हिंदी)",
    body: "Clients tap a WhatsApp link on their phone, switch between English and Hindi, tick consent, and upload PDFs or photos — no app install or password required.",
  },
  {
    icon: BellRing,
    title: "Smart WhatsApp Reminders",
    body: "Generate a prefilled reminder message listing only pending or rejected items. Each reminder rotates the link, invalidates the old URL, and resets expiry to 30 days.",
  },
  {
    icon: FileCheck2,
    title: "Per-Item Review & Clear Rejections",
    body: "Approve documents individually or reject blurry/wrong files with a clear reason shown to the client. Re-uploads automatically soft-delete old rejected files.",
  },
  {
    icon: Lock,
    title: "Private Encrypted Storage (Mumbai)",
    body: "Uploads go directly to a private Amazon S3 bucket in ap-south-1 via 5-minute presigned POSTs with AES-256 encryption, Block Public Access, and magic-byte validation.",
  },
  {
    icon: FolderArchive,
    title: "One-Click Streaming ZIP & Preview",
    body: "Preview files securely via 5-minute signed URLs or stream an entire client request as an organized ZIP archive (folders by checklist item, no Zip Slip).",
  },
  {
    icon: Trash2,
    title: "Auto-Delete & Audit History",
    body: "Configure retention from 7–365 days (default 90). Automated cleanup deletes S3 objects after completion or link expiry while keeping request and audit_log rows.",
  },
];

const GUIDES = [
  {
    href: "/guides/what-is-docchaser",
    tag: "Product Overview",
    readTime: "4 min read",
    title: "What Is DocChaser? Why CA Firms Are Replacing WhatsApp Document Chasing",
    excerpt:
      "How small CA and tax consultant firms save hours during ITR and GST season while protecting client PAN, Form 16, and bank statements.",
  },
  {
    href: "/guides/how-to-use",
    tag: "Step-by-Step Guide",
    readTime: "5 min read",
    title: "Complete Guide: How to Use DocChaser (Firm & Client Walkthrough)",
    excerpt:
      "From setting up your firm and templates to sending WhatsApp links, handling rejected uploads, and downloading ZIPs — with video walkthroughs.",
  },
  {
    href: "/guides/security-and-dpdp",
    tag: "Security & Privacy",
    readTime: "4 min read",
    title: "Client Document Privacy, Masked Aadhaar & Auto-Deletion Explained",
    excerpt:
      "Plain-English breakdown of encryption, zero-filename client links, SHA-256 token hashing, row-level isolation, and DPDP Act readiness notes.",
  },
];

const FAQS = [
  {
    q: "Do clients need to create an account or install an app?",
    a: "No. Clients open a private, time-limited link sent on WhatsApp directly in their phone browser, toggle English or Hindi, accept the consent notice, and upload PDF, JPG, or PNG files up to 10 MB each.",
  },
  {
    q: "Can another person see filenames if a link is forwarded?",
    a: "No. The public upload page shows only each item's status (Pending, Uploaded, Approved, Needs re-upload), total file count, and any rejection reason. Filenames, S3 keys, and previously uploaded files are never exposed publicly.",
  },
  {
    q: "Does DocChaser automatically send WhatsApp messages?",
    a: "No. It prepares a prefilled wa.me link listing pending items so your team reviews and taps Send inside WhatsApp. That keeps firms in full control and avoids WhatsApp Business API fees.",
  },
  {
    q: "Should clients upload unmasked Aadhaar cards?",
    a: "DocChaser asks for Aadhaar only as an optional checklist item and reminds both firms and clients to prefer a masked copy (hiding the first 8 digits).",
  },
  {
    q: "How much does it cost to run DocChaser?",
    a: "DocChaser is open-source (GNU AGPL-3.0). Self-hosting a small pilot on AWS Amplify Gen 3 Basic (ap-south-1) fits inside the $0/month hosting tier, with S3 storage typically costing $0.05–$1/month depending on volume.",
  },
];

export default async function HomePage() {
  if (
    process.env.AMPLIFY_BACKEND_URL &&
    process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY
  ) {
    const ctx = await getFirmContext();
    if (ctx.status === "ok") redirect("/dashboard");
    if (ctx.status === "no_firm") redirect("/onboarding");
  }

  return (
    <MarketingShell>
      {/* Hero */}
      <section className="border-b border-[var(--border)] bg-gradient-to-b from-[var(--surface-card)] to-[var(--surface)]">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-[var(--brand)]/20 bg-[var(--brand-soft)] px-3 py-1 text-xs font-semibold text-[var(--brand)]">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Open Source · GNU AGPL-3.0 · AWS ap-south-1 (Mumbai)
            </div>

            <h1 className="mt-5 text-3xl font-bold tracking-tight text-[var(--ink)] sm:text-5xl sm:leading-[1.12]">
              Stop chasing client documents on WhatsApp.
            </h1>

            <p className="mt-4 max-w-2xl text-base leading-relaxed text-[var(--ink-muted)] sm:text-lg">
              DocChaser is a secure, open-source client document collection
              portal built by{" "}
              <strong className="font-semibold text-[var(--ink)]">
                Noor Infotech
              </strong>{" "}
              for small CA and tax consultant firms. Send a private WhatsApp
              checklist link, let clients upload PDFs or photos in English or
              हिंदी with no login, review every item, and download everything as
              a ZIP.
            </p>

            <div className="mt-7 flex flex-wrap gap-3">
              <Link
                href="/signup"
                className="inline-flex items-center gap-2 rounded-lg bg-[var(--brand)] px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[var(--brand-hover)]"
              >
                Create firm account
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <a
                href="#videos"
                className="inline-flex items-center gap-2 rounded-lg border border-[var(--border)] bg-white px-5 py-3 text-sm font-semibold text-[var(--ink)] transition hover:bg-[var(--surface)]"
              >
                Watch video tutorials
              </a>
              <Link
                href="/guides/how-to-use"
                className="inline-flex items-center gap-2 rounded-lg px-4 py-3 text-sm font-semibold text-[var(--brand)] transition hover:bg-[var(--brand-soft)]"
              >
                Read how-to guide
              </Link>
            </div>
          </div>

          <dl className="mt-10 grid grid-cols-2 gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-5 shadow-sm sm:grid-cols-4">
            <div>
              <dt className="text-xs font-medium text-[var(--ink-muted)]">
                Client experience
              </dt>
              <dd className="mt-1 text-lg font-semibold text-[var(--ink)]">
                Zero login
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-[var(--ink-muted)]">
                Upload languages
              </dt>
              <dd className="mt-1 text-lg font-semibold text-[var(--ink)]">
                English &amp; हिंदी
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-[var(--ink-muted)]">
                Data residency
              </dt>
              <dd className="mt-1 text-lg font-semibold text-[var(--ink)]">
                Mumbai (ap-south-1)
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-[var(--ink-muted)]">
                Auto-deletion
              </dt>
              <dd className="mt-1 text-lg font-semibold text-[var(--ink)]">
                7–365 days
              </dd>
            </div>
          </dl>
        </div>
      </section>

      {/* How it works */}
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="max-w-2xl">
          <h2 className="text-2xl font-bold tracking-tight text-[var(--ink)] sm:text-3xl">
            How DocChaser works
          </h2>
          <p className="mt-2 text-sm text-[var(--ink-muted)] sm:text-base">
            Designed around the real workflow of Indian CA and tax practices —
            WhatsApp for communication, encrypted private storage for documents.
          </p>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-6 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--brand)]">
              For CA &amp; Tax Firms
            </p>
            <ol className="mt-4 space-y-4 text-sm">
              <li className="flex gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--brand-soft)] font-semibold text-[var(--brand)]">
                  1
                </span>
                <div>
                  <p className="font-semibold text-[var(--ink)]">
                    Add client &amp; pick a template
                  </p>
                  <p className="mt-0.5 text-[var(--ink-muted)]">
                    Start with built-in ITR — Salaried or GST — GSTR-1/3B
                    checklists, customize items for a client, and generate a
                    private upload link.
                  </p>
                </div>
              </li>
              <li className="flex gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--brand-soft)] font-semibold text-[var(--brand)]">
                  2
                </span>
                <div>
                  <p className="font-semibold text-[var(--ink)]">
                    Send link &amp; track overdue requests
                  </p>
                  <p className="mt-0.5 text-[var(--ink-muted)]">
                    Share via WhatsApp. Filter your dashboard by Pending,
                    Partial, Submitted, Completed, or Overdue (IST).
                  </p>
                </div>
              </li>
              <li className="flex gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--brand-soft)] font-semibold text-[var(--brand)]">
                  3
                </span>
                <div>
                  <p className="font-semibold text-[var(--ink)]">
                    Review, remind, and download ZIP
                  </p>
                  <p className="mt-0.5 text-[var(--ink-muted)]">
                    Approve clean files, reject blurry scans with a clear
                    reason, preview PDFs securely, and download the full request
                    as one ZIP.
                  </p>
                </div>
              </li>
            </ol>
          </div>

          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-6 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--brand)]">
              For Clients (Mobile First)
            </p>
            <ol className="mt-4 space-y-4 text-sm">
              <li className="flex gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--brand-soft)] font-semibold text-[var(--brand)]">
                  1
                </span>
                <div>
                  <p className="font-semibold text-[var(--ink)]">
                    Tap the WhatsApp link — no login
                  </p>
                  <p className="mt-0.5 text-[var(--ink-muted)]">
                    Opens immediately in Chrome or Safari on any smartphone.
                    Switch between English and हिंदी anytime.
                  </p>
                </div>
              </li>
              <li className="flex gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--brand-soft)] font-semibold text-[var(--brand)]">
                  2
                </span>
                <div>
                  <p className="font-semibold text-[var(--ink)]">
                    Review consent notice &amp; masked Aadhaar tip
                  </p>
                  <p className="mt-0.5 text-[var(--ink-muted)]">
                    Clear privacy notice states who receives the files and how
                    many days until automatic deletion.
                  </p>
                </div>
              </li>
              <li className="flex gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--brand-soft)] font-semibold text-[var(--brand)]">
                  3
                </span>
                <div>
                  <p className="font-semibold text-[var(--ink)]">
                    Snap a photo or attach PDFs
                  </p>
                  <p className="mt-0.5 text-[var(--ink-muted)]">
                    Upload multiple files per item with progress bars and retry.
                    Previously uploaded filenames are never revealed on the link.
                  </p>
                </div>
              </li>
            </ol>
          </div>
        </div>
      </section>

      {/* Tutorial Videos */}
      <section
        id="videos"
        className="border-y border-[var(--border)] bg-[var(--surface-card)]"
      >
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--brand)]">
                Video Tutorials
              </p>
              <h2 className="mt-1 text-2xl font-bold tracking-tight text-[var(--ink)] sm:text-3xl">
                Watch DocChaser in action
              </h2>
              <p className="mt-2 text-sm text-[var(--ink-muted)] sm:text-base">
                Short narrated English walkthroughs for both your firm team and
                your clients — recorded with fictional demo data only.
              </p>
            </div>
            <Link
              href="/guides/how-to-use"
              className="text-sm font-semibold text-[var(--brand)] hover:underline"
            >
              Read written walkthrough →
            </Link>
          </div>

          <TutorialVideos />
        </div>
      </section>

      {/* Product Features */}
      <section id="features" className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--brand)]">
            Product Details
          </p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-[var(--ink)] sm:text-3xl">
            Everything small firms need — without bloat
          </h2>
          <p className="mt-2 text-sm text-[var(--ink-muted)] sm:text-base">
            Focused on reliable document collection, clear status visibility,
            and strong privacy controls.
          </p>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => {
            const Icon = f.icon;
            return (
              <div
                key={f.title}
                className="rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-5 shadow-sm"
              >
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--brand-soft)] text-[var(--brand)]">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <h3 className="mt-4 text-base font-semibold text-[var(--ink)]">
                  {f.title}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[var(--ink-muted)]">
                  {f.body}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Built-in Checklists */}
      <section
        id="checklists"
        className="border-y border-[var(--border)] bg-[var(--surface-card)]"
      >
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--brand)]">
              Ready-to-Use Templates
            </p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-[var(--ink)] sm:text-3xl">
              Bilingual ITR &amp; GST checklists cloned per firm
            </h2>
            <p className="mt-2 text-sm text-[var(--ink-muted)] sm:text-base">
              Every firm gets editable English and Hindi templates on signup.
              Updating a template never alters previously sent requests.
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
            {DEFAULT_TEMPLATES.map((tpl) => (
              <div
                key={tpl.name}
                className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-lg font-semibold text-[var(--ink)]">
                    {tpl.name}
                  </h3>
                  <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-medium text-[var(--ink-muted)] border border-[var(--border)]">
                    {tpl.items.length} items
                  </span>
                </div>
                <ul className="mt-4 space-y-2.5 text-sm">
                  {tpl.items.map((item) => (
                    <li
                      key={item.labelEn}
                      className="flex items-start justify-between gap-3 rounded-lg border border-[var(--border)] bg-white px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-[var(--ink)]">
                          {item.labelEn}
                        </p>
                        <p className="text-xs text-[var(--ink-muted)]">
                          {item.labelHi}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          item.required
                            ? "bg-[var(--brand-soft)] text-[var(--brand)]"
                            : "bg-[var(--surface)] text-[var(--ink-muted)]"
                        }`}
                      >
                        {item.required ? "Required" : "Optional"}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Articles & Guides */}
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--brand)]">
              Guides &amp; Articles
            </p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-[var(--ink)] sm:text-3xl">
              Learn about DocChaser &amp; best practices
            </h2>
          </div>
          <Link
            href="/guides"
            className="text-sm font-semibold text-[var(--brand)] hover:underline"
          >
            View all guides →
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {GUIDES.map((g) => (
            <Link
              key={g.href}
              href={g.href}
              className="group flex flex-col justify-between rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-5 shadow-sm transition hover:border-[var(--brand)]"
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs text-[var(--ink-muted)]">
                  <span className="font-semibold text-[var(--brand)]">
                    {g.tag}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3" aria-hidden="true" />
                    {g.readTime}
                  </span>
                </div>
                <h3 className="mt-3 text-base font-semibold leading-snug text-[var(--ink)] group-hover:text-[var(--brand)]">
                  {g.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[var(--ink-muted)]">
                  {g.excerpt}
                </p>
              </div>
              <span className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-[var(--brand)]">
                Read article
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Security & FAQ */}
      <section className="border-t border-[var(--border)] bg-[var(--surface-card)]">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--brand)]">
                Security by Design
              </p>
              <h2 className="mt-1 text-2xl font-bold tracking-tight text-[var(--ink)]">
                Built for sensitive tax &amp; ID records
              </h2>
              <ul className="mt-4 space-y-2.5 text-sm text-[var(--ink-muted)]">
                {[
                  "PostgreSQL Row-Level Security isolates every firm",
                  "SHA-256 hashed upload & staff invite tokens",
                  "Magic-byte verification before files leave quarantine",
                  "No third-party analytics, cookies for ads, or trackers",
                  "Automated retention cleanup & immutable audit_log",
                ].map((line) => (
                  <li key={line} className="flex items-start gap-2">
                    <CheckCircle2
                      className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand)]"
                      aria-hidden="true"
                    />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-6 flex flex-wrap gap-3 text-sm font-medium">
                <Link
                  href="/security"
                  className="text-[var(--brand)] hover:underline"
                >
                  Security overview →
                </Link>
                <Link
                  href="/privacy"
                  className="text-[var(--brand)] hover:underline"
                >
                  Privacy Policy →
                </Link>
              </div>
            </div>

            <div className="lg:col-span-7">
              <h2 className="text-2xl font-bold tracking-tight text-[var(--ink)]">
                Frequently asked questions
              </h2>
              <dl className="mt-5 divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-5">
                {FAQS.map((item) => (
                  <div key={item.q} className="py-4">
                    <dt className="text-sm font-semibold text-[var(--ink)]">
                      {item.q}
                    </dt>
                    <dd className="mt-1.5 text-sm leading-relaxed text-[var(--ink-muted)]">
                      {item.a}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="rounded-3xl bg-[#0f5c4d] px-6 py-12 text-center text-white shadow-sm sm:px-12">
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Ready to simplify client document collection?
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-sm text-emerald-50/90 sm:text-base">
            Create your firm account in under two minutes, or self-host the
            complete GNU AGPL-3.0 codebase on your own AWS account.
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link
              href="/signup"
              className="rounded-lg bg-white px-5 py-3 text-sm font-semibold text-[#0f5c4d] transition hover:bg-emerald-50"
            >
              Create firm account
            </Link>
            <a
              href="https://github.com/Faizee-Asad/DocChaser"
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg border border-white/35 bg-white/10 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/20"
            >
              View source on GitHub
            </a>
          </div>
        </div>
      </section>
    </MarketingShell>
  );
}
