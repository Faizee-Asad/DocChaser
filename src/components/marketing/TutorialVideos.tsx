import { MonitorPlay, Smartphone } from "lucide-react";

export function TutorialVideos() {
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Firm desktop walkthrough (16:9) */}
      <article className="flex flex-col rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-5 shadow-sm lg:col-span-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[var(--brand)]">
            <MonitorPlay className="h-4 w-4" aria-hidden="true" />
            For CA &amp; Tax Firms · Desktop
          </div>
          <span className="rounded-full bg-[var(--brand-soft)] px-2.5 py-0.5 text-xs font-medium text-[var(--brand)]">
            1:12 · English voiceover
          </span>
        </div>

        <h3 className="mt-2 text-xl font-semibold text-[var(--ink)]">
          Complete Firm Walkthrough: How to Use DocChaser
        </h3>
        <p className="mt-1 text-sm text-[var(--ink-muted)]">
          Sign in, track overdue and submitted requests, add clients (+91
          default), create requests from templates, preview WhatsApp reminders,
          approve/reject files with reasons, preview PDFs, and download ZIPs.
        </p>

        <div className="mt-4 overflow-hidden rounded-xl border border-[var(--border)] bg-[#0b241e]">
          <video
            controls
            playsInline
            preload="metadata"
            poster="/videos/01-firm-tutorial-poster.jpg"
            className="aspect-video w-full object-cover"
          >
            <source src="/videos/01-firm-tutorial.mp4" type="video/mp4" />
            Your browser does not support HTML5 video.{" "}
            <a href="/videos/01-firm-tutorial.mp4">Download the firm video</a>.
          </video>
        </div>

        <ul className="mt-4 grid grid-cols-1 gap-1.5 text-xs text-[var(--ink-muted)] sm:grid-cols-2">
          <li>
            <span className="font-semibold text-[var(--ink)]">0:03</span> · Sign
            in &amp; dashboard filters
          </li>
          <li>
            <span className="font-semibold text-[var(--ink)]">0:20</span> · Add
            client (+91 WhatsApp)
          </li>
          <li>
            <span className="font-semibold text-[var(--ink)]">0:30</span> ·
            Create request from template
          </li>
          <li>
            <span className="font-semibold text-[var(--ink)]">0:40</span> ·
            WhatsApp reminder preview
          </li>
          <li>
            <span className="font-semibold text-[var(--ink)]">0:50</span> ·
            Approve, reject &amp; PDF preview
          </li>
          <li>
            <span className="font-semibold text-[var(--ink)]">1:02</span> ·
            One-click ZIP download
          </li>
        </ul>
      </article>

      {/* Client mobile upload guide (9:16) */}
      <article className="flex flex-col rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-5 shadow-sm lg:col-span-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[var(--brand)]">
            <Smartphone className="h-4 w-4" aria-hidden="true" />
            For Clients · Mobile
          </div>
          <span className="rounded-full bg-[var(--brand-soft)] px-2.5 py-0.5 text-xs font-medium text-[var(--brand)]">
            0:40 · English voiceover
          </span>
        </div>

        <h3 className="mt-2 text-xl font-semibold text-[var(--ink)]">
          Upload Documents on Mobile
        </h3>
        <p className="mt-1 text-sm text-[var(--ink-muted)]">
          Share this 40-second guide with clients: no login, English / हिंदी
          toggle, consent notice, and secure upload in a few taps.
        </p>

        <div className="mx-auto mt-4 w-full max-w-[260px] overflow-hidden rounded-2xl border-4 border-[#11221e] bg-[#0b241e] shadow-md">
          <video
            controls
            playsInline
            preload="metadata"
            poster="/videos/06-client-upload-poster.jpg"
            className="aspect-[9/16] w-full object-cover"
          >
            <source src="/videos/06-client-upload.mp4" type="video/mp4" />
            Your browser does not support HTML5 video.{" "}
            <a href="/videos/06-client-upload.mp4">
              Download the client video
            </a>
            .
          </video>
        </div>

        <p className="mt-3 text-center text-xs text-[var(--ink-muted)]">
          Recorded exclusively with fictional demo data on{" "}
          <strong className="font-medium text-[var(--ink)]">
            Mehta &amp; Associates (Demo)
          </strong>
          .
        </p>
      </article>
    </div>
  );
}
