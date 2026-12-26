import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Clock } from "lucide-react";
import { MarketingShell } from "@/components/marketing/MarketingShell";
import { TutorialVideos } from "@/components/marketing/TutorialVideos";

export const metadata: Metadata = {
  title: "Guides & Articles",
  description:
    "Product overview, step-by-step tutorials, video walkthroughs, and privacy guides for CA and tax firms using DocChaser.",
};

const ARTICLES = [
  {
    href: "/guides/what-is-docchaser",
    category: "Product Overview",
    readTime: "4 min read",
    title: "What Is DocChaser? Why CA Firms Are Replacing WhatsApp Document Chasing",
    description:
      "Learn how small CA and tax consultant firms cut follow-up chaos during ITR and GST season while keeping sensitive client files encrypted and organized.",
  },
  {
    href: "/guides/how-to-use",
    category: "Complete Tutorial",
    readTime: "5 min read",
    title: "How to Use DocChaser: Complete Firm & Client Guide",
    description:
      "Step-by-step written walkthrough paired with both narrated tutorial videos — from adding your first client to approving files and downloading ZIP archives.",
  },
  {
    href: "/guides/security-and-dpdp",
    category: "Privacy & Compliance",
    readTime: "4 min read",
    title: "Client Document Privacy, Masked Aadhaar & Auto-Deletion Explained",
    description:
      "A plain-English look at how zero-filename links, retention rules, encrypted Mumbai S3 storage, and audit logs help firms handle client data responsibly.",
  },
];

export default function GuidesIndexPage() {
  return (
    <MarketingShell>
      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--brand)]">
          Resources
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-[var(--ink)] sm:text-4xl">
          Guides, Articles &amp; Video Tutorials
        </h1>
        <p className="mt-3 max-w-2xl text-base text-[var(--ink-muted)]">
          Everything firm owners, staff, and clients need to understand
          DocChaser and collect tax documents smoothly.
        </p>

        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
          {ARTICLES.map((a) => (
            <Link
              key={a.href}
              href={a.href}
              className="group flex flex-col justify-between rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-6 shadow-sm transition hover:border-[var(--brand)]"
            >
              <div>
                <div className="flex items-center justify-between text-xs text-[var(--ink-muted)]">
                  <span className="font-semibold text-[var(--brand)]">
                    {a.category}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3" aria-hidden="true" />
                    {a.readTime}
                  </span>
                </div>
                <h2 className="mt-3 text-lg font-semibold leading-snug text-[var(--ink)] group-hover:text-[var(--brand)]">
                  {a.title}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[var(--ink-muted)]">
                  {a.description}
                </p>
              </div>
              <span className="mt-5 inline-flex items-center gap-1 text-sm font-semibold text-[var(--brand)]">
                Read guide
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </span>
            </Link>
          ))}
        </div>

        <div className="mt-14">
          <h2 className="mb-5 text-2xl font-bold tracking-tight text-[var(--ink)]">
            Video walkthroughs
          </h2>
          <TutorialVideos />
        </div>
      </section>
    </MarketingShell>
  );
}
