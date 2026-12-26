import { ShieldAlert } from "lucide-react";
import { ClientUploadClient } from "@/components/upload/ClientUploadClient";
import { getPublicUploadPayload } from "@/lib/domain/public-upload";
import { UPLOAD_COPY } from "@/lib/i18n/upload";

export const dynamic = "force-dynamic";

export default async function ClientUploadPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const payload = await getPublicUploadPayload(token);

  if (!payload) {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-4 py-12">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] p-6 text-center shadow-sm">
          <ShieldAlert
            className="mx-auto h-10 w-10 text-amber-600"
            aria-hidden="true"
          />
          <h1 className="mt-3 text-lg font-semibold text-[var(--ink)]">
            {UPLOAD_COPY.en.invalidLinkTitle} / {UPLOAD_COPY.hi.invalidLinkTitle}
          </h1>
          <p className="mt-2 text-sm text-[var(--ink-muted)]">
            {UPLOAD_COPY.en.invalidLinkBody}
          </p>
          <p className="mt-2 text-xs text-[var(--ink-muted)]">
            {UPLOAD_COPY.hi.invalidLinkBody}
          </p>
        </div>
      </main>
    );
  }

  return <ClientUploadClient token={token} initialData={payload} />;
}
