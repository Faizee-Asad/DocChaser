import Link from "next/link";
import { AuthShell } from "@/components/auth/AuthShell";
import { ResetPasswordForm } from "@/components/auth/ResetPasswordForm";
import { getPublicBackendConfig } from "@/lib/auth/config";

export const dynamic = "force-dynamic";

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const params = await searchParams;
  const backendConfig = getPublicBackendConfig();

  return (
    <AuthShell
      title="Choose a new password"
      subtitle="Set a new password of at least 8 characters."
      footer={
        <Link
          href="/login"
          className="font-medium text-[var(--brand)] hover:underline"
        >
          Back to sign in
        </Link>
      }
    >
      <ResetPasswordForm
        backendConfig={backendConfig}
        token={params.token ?? ""}
      />
    </AuthShell>
  );
}
