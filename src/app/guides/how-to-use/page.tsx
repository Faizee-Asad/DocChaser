import type { Metadata } from "next";
import Link from "next/link";
import { MarketingShell } from "@/components/marketing/MarketingShell";
import { TutorialVideos } from "@/components/marketing/TutorialVideos";

export const metadata: Metadata = {
  title: "How to Use DocChaser — Complete Guide",
  description:
    "Step-by-step tutorial for CA firms and clients with embedded desktop and mobile walkthrough videos.",
};

export default function HowToUseArticle() {
  return (
    <MarketingShell>
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
        <div className="max-w-3xl">
          <Link
            href="/guides"
            className="text-xs font-semibold text-[var(--brand)] hover:underline"
          >
            ← All guides
          </Link>
          <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-[var(--brand)]">
            Complete Tutorial · 5 min read
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-[var(--ink)] sm:text-4xl">
            How to Use DocChaser (Firm &amp; Client Guide)
          </h1>
          <p className="mt-3 text-base leading-relaxed text-[var(--ink-muted)]">
            Watch the short video walkthroughs below or follow the written
            checklist step by step. Both videos use fictional data from{" "}
            <strong className="font-semibold text-[var(--ink)]">
              Mehta &amp; Associates (Demo)
            </strong>
            .
          </p>
        </div>

        <div className="mt-8">
          <TutorialVideos />
        </div>

        <div className="mt-12 grid grid-cols-1 gap-8 lg:grid-cols-2">
          <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-6 shadow-sm">
            <h2 className="text-xl font-semibold text-[var(--ink)]">
              Part A — Firm Workflow (Owner &amp; Staff)
            </h2>
            <ol className="mt-4 space-y-4 text-sm leading-relaxed text-[var(--ink-muted)]">
              <li>
                <strong className="text-[var(--ink)]">1. Create your firm &amp; invite staff:</strong>{" "}
                Sign up at <Link href="/signup" className="text-[var(--brand)] hover:underline">/signup</Link>,
                name your firm, and configure your file retention period (default
                90 days) in <em>Settings</em>. Invite team members with 7-day
                one-time invite links.
              </li>
              <li>
                <strong className="text-[var(--ink)]">2. Add clients (+91 default):</strong>{" "}
                Open <em>Clients</em> and add the client&apos;s name and
                WhatsApp number (editable country code). Never store PAN,
                Aadhaar, or passwords inside notes.
              </li>
              <li>
                <strong className="text-[var(--ink)]">3. Create a request from a template:</strong>{" "}
                Click <em>New request</em>, choose the client and either{" "}
                <strong>ITR — Salaried</strong> or{" "}
                <strong>GST — GSTR-1/3B</strong> (or your own template). Add,
                edit, or remove items for this specific request — your reusable
                template stays unchanged.
              </li>
              <li>
                <strong className="text-[var(--ink)]">4. Send the WhatsApp link:</strong>{" "}
                Copy the one-time link or tap <em>Send on WhatsApp</em> to open
                a prefilled message. Remember: DocChaser never auto-sends
                WhatsApp messages on your behalf.
              </li>
              <li>
                <strong className="text-[var(--ink)]">5. Track &amp; send reminders:</strong>{" "}
                Use the dashboard cards (<em>All, Pending, Partial, Submitted,
                Completed, Overdue</em>) to spot follow-ups. Clicking{" "}
                <em>Send reminder</em> builds a message listing only pending
                items, rotates the link (old URL stops working), and resets
                expiry to 30 days.
              </li>
              <li>
                <strong className="text-[var(--ink)]">6. Review, preview &amp; download ZIP:</strong>{" "}
                Open any request to preview files securely, approve clean items,
                or reject blurry uploads with a clear reason. Staff can also
                upload files on a client&apos;s behalf. When ready, click{" "}
                <em>Download ZIP</em> to grab the whole folder cleanly.
              </li>
            </ol>
          </section>

          <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-6 shadow-sm">
            <h2 className="text-xl font-semibold text-[var(--ink)]">
              Part B — Client Upload Flow (Mobile)
            </h2>
            <ol className="mt-4 space-y-4 text-sm leading-relaxed text-[var(--ink-muted)]">
              <li>
                <strong className="text-[var(--ink)]">1. Open the WhatsApp link:</strong>{" "}
                No account, password, or app download is required. The mobile
                checklist loads instantly in Chrome or Safari.
              </li>
              <li>
                <strong className="text-[var(--ink)]">2. Pick English or हिंदी:</strong>{" "}
                Tap the top-right toggle anytime to switch all instructions and
                checklist item names between English and Hindi.
              </li>
              <li>
                <strong className="text-[var(--ink)]">3. Read consent &amp; tick the box:</strong>{" "}
                The notice explains which firm receives the files and the exact
                number of days before auto-deletion. For Aadhaar, prefer a
                masked copy (hide the first 8 digits).
              </li>
              <li>
                <strong className="text-[var(--ink)]">4. Upload photos or PDFs:</strong>{" "}
                Tap <em>Take photo / Choose file</em> on each checklist item.
                PDF, JPG, and PNG files up to 10 MB are accepted, and multiple
                files can be added per item with a progress bar and retry.
              </li>
              <li>
                <strong className="text-[var(--ink)]">5. Re-upload if rejected:</strong>{" "}
                If the firm rejects a blurry file, the item switches to{" "}
                <em>Needs re-upload</em> and displays the firm&apos;s reason.
                Upload a clearer file — the old rejected file is replaced
                automatically.
              </li>
              <li>
                <strong className="text-[var(--ink)]">6. Privacy guarantee:</strong>{" "}
                Only item status and file count are displayed on the link —
                previously uploaded filenames and files are never visible.
              </li>
            </ol>
          </section>
        </div>

        <div className="mt-10 flex flex-wrap gap-4 border-t border-[var(--border)] pt-6 text-sm font-medium">
          <Link
            href="/guides/what-is-docchaser"
            className="text-[var(--brand)] hover:underline"
          >
            What is DocChaser? →
          </Link>
          <Link
            href="/guides/security-and-dpdp"
            className="text-[var(--brand)] hover:underline"
          >
            Security &amp; DPDP Guide →
          </Link>
          <Link href="/signup" className="text-[var(--brand)] hover:underline">
            Create firm account →
          </Link>
        </div>
      </div>
    </MarketingShell>
  );
}
