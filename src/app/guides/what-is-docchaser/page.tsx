import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { MarketingShell } from "@/components/marketing/MarketingShell";

export const metadata: Metadata = {
  title: "What Is DocChaser?",
  description:
    "Why small CA and tax consultant firms use DocChaser to replace messy WhatsApp document chasing with encrypted, zero-login client checklists.",
};

export default function WhatIsDocChaserArticle() {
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
          Product Overview · 4 min read
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-[var(--ink)] sm:text-4xl">
          What Is DocChaser? Why Small CA Firms Are Replacing WhatsApp Document
          Chasing
        </h1>
        <p className="mt-3 text-base leading-relaxed text-[var(--ink-muted)]">
          Every ITR and GST season, small accounting practices lose hours
          scrolling through WhatsApp chats to figure out which client sent Form
          16, whose PAN card is blurry, and who still owes a bank statement.
          DocChaser solves that single problem cleanly — without forcing clients
          to create accounts or learn complex portals.
        </p>

        <div className="mt-8 space-y-7 text-sm leading-7 text-[var(--ink-muted)] sm:text-[15px]">
          <section>
            <h2 className="text-xl font-semibold text-[var(--ink)]">
              The Problem With Collecting Tax Files Over Chat
            </h2>
            <ul className="mt-3 list-disc space-y-2 pl-5">
              <li>
                <strong className="text-[var(--ink)]">Lost visibility:</strong>{" "}
                Important PDFs get buried beneath &ldquo;ok&rdquo;, voice notes,
                and unrelated messages across multiple staff phones.
              </li>
              <li>
                <strong className="text-[var(--ink)]">Manual renaming:</strong>{" "}
                Files arrive named <code>IMG_20261226.jpg</code> or{" "}
                <code>document(4).pdf</code>, forcing staff to sort every client
                folder by hand.
              </li>
              <li>
                <strong className="text-[var(--ink)]">Forever retention:</strong>{" "}
                Sensitive PAN, Form 16, and bank statements sit indefinitely on
                personal phones and chat backups with no automatic expiry.
              </li>
              <li>
                <strong className="text-[var(--ink)]">Portal fatigue:</strong>{" "}
                Full practice-management suites require passwords, mobile apps,
                and high monthly fees — so clients simply refuse to use them.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-[var(--ink)]">
              How DocChaser Bridges WhatsApp &amp; Secure Storage
            </h2>
            <p className="mt-2">
              DocChaser keeps WhatsApp for what it does best (reaching clients
              instantly) and moves the actual documents into a private,
              encrypted workspace:
            </p>
            <ul className="mt-3 list-disc space-y-2 pl-5">
              <li>
                Staff create a request from a ready-made{" "}
                <strong className="text-[var(--ink)]">
                  ITR — Salaried (8 items)
                </strong>{" "}
                or{" "}
                <strong className="text-[var(--ink)]">
                  GST — GSTR-1/3B (6 items)
                </strong>{" "}
                template and send one secret link on WhatsApp.
              </li>
              <li>
                Clients open the link on their phone in{" "}
                <strong className="text-[var(--ink)]">English or हिंदी</strong>,
                tick consent, and snap photos or select PDFs. No password, no
                OTP, no app install.
              </li>
              <li>
                Firms track{" "}
                <em>Pending, Partial, Submitted, Completed, and Overdue</em>{" "}
                requests from one dashboard, approve/reject each document with a
                clear reason, and download everything as an organized ZIP.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-[var(--ink)]">
              Built Open-Source &amp; India-Ready
            </h2>
            <p className="mt-2">
              Developed by <strong className="text-[var(--ink)]">Noor Infotech</strong>{" "}
              and licensed under <strong className="text-[var(--ink)]">GNU AGPL-3.0</strong>,
              DocChaser runs exclusively on{" "}
              <strong className="text-[var(--ink)]">
                AWS Amplify Gen 3 (ap-south-1, Mumbai)
              </strong>{" "}
              plus a private encrypted Amazon S3 bucket. Small pilot firms fit
              comfortably inside the AWS Basic <strong>$0/month</strong> hosting
              tier (with S3 storage billed separately at roughly $0.05–$1/month),
              and you can inspect or self-host the entire codebase.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-[var(--ink)]">
              Who Should Use DocChaser?
            </h2>
            <p className="mt-2">
              DocChaser is ideal for solo practitioners, small CA firms (1–15
              staff), GST consultants, and tax return preparers who already
              coordinate with clients over WhatsApp and want a simple, private,
              zero-friction document checklist.
            </p>
          </section>
        </div>

        <div className="mt-10 rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-[var(--ink)]">
            Next step: watch &amp; follow the complete guide
          </h2>
          <p className="mt-1 text-sm text-[var(--ink-muted)]">
            See both the 1:12 firm walkthrough and the 0:40 client mobile upload
            video in one place.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link
              href="/guides/how-to-use"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--brand)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--brand-hover)]"
            >
              Read How to Use Guide
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/guides/security-and-dpdp"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-white px-4 py-2 text-sm font-semibold text-[var(--ink)] hover:bg-[var(--surface)]"
            >
              Security &amp; Privacy Guide
            </Link>
          </div>
        </div>
      </article>
    </MarketingShell>
  );
}
