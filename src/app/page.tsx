import Link from "next/link";
import { redirect } from "next/navigation";
import { getFirmContext } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  if (process.env.AMPLIFY_BACKEND_URL && process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY) {
    const ctx = await getFirmContext();
    if (ctx.status === "ok") redirect("/dashboard");
    if (ctx.status === "no_firm") redirect("/onboarding");
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center px-5 py-16">
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-8 shadow-sm sm:p-10">
        <div className="mb-6 inline-flex items-center gap-2 rounded-full bg-[var(--brand-soft)] px-3 py-1 text-xs font-medium text-[var(--brand)]">
          <span
            className="h-2 w-2 rounded-full bg-[var(--brand)]"
            aria-hidden="true"
          />
          Open Source · AGPL-3.0
        </div>

        <h1 className="text-3xl font-semibold tracking-tight text-[var(--ink)] sm:text-4xl">
          DocChaser
        </h1>
        <p className="mt-3 max-w-xl text-base leading-relaxed text-[var(--ink-muted)]">
          Open-source client document collection portal for small CA and tax
          consultant firms. Send a secure link over WhatsApp, let clients upload
          without logging in, and track what is pending in one view.
        </p>

        <div className="mt-7 flex flex-wrap gap-3">
          <Link
            href="/signup"
            className="rounded-lg bg-[var(--brand)] px-4 py-2.5 text-sm font-medium text-white transition hover:bg-[var(--brand-hover)]"
          >
            Create firm account
          </Link>
          <Link
            href="/login"
            className="rounded-lg border border-[var(--border)] bg-white px-4 py-2.5 text-sm font-medium text-[var(--ink)] transition hover:bg-[var(--surface)]"
          >
            Sign in
          </Link>
        </div>

        <dl className="mt-8 grid grid-cols-1 gap-4 border-t border-[var(--border)] pt-6 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-[var(--ink-muted)]">Maintainer</dt>
            <dd className="mt-1 font-medium text-[var(--ink)]">Noor Infotech</dd>
          </div>
          <div>
            <dt className="text-[var(--ink-muted)]">License</dt>
            <dd className="mt-1 font-medium text-[var(--ink)]">AGPL-3.0</dd>
          </div>
          <div>
            <dt className="text-[var(--ink-muted)]">Platform</dt>
            <dd className="mt-1 font-medium text-[var(--ink)]">
              AWS Amplify Gen 3 · ap-south-1
            </dd>
          </div>
        </dl>

        <p className="mt-6 text-xs text-[var(--ink-muted)]">
          Health check available at{" "}
          <a
            href="/api/health"
            className="font-medium text-[var(--brand)] underline underline-offset-2 hover:text-[var(--brand-hover)]"
          >
            /api/health
          </a>
          .
        </p>
      </div>
    </main>
  );
}
