import Link from "next/link";
import { AuthShell } from "@/components/auth/AuthShell";
import { ForgotPasswordForm } from "@/components/auth/ForgotPasswordForm";
import { getPublicBackendConfig } from "@/lib/auth/config";

export const dynamic = "force-dynamic";

export default function ForgotPasswordPage() {
  const backendConfig = getPublicBackendConfig();

  return (
    <AuthShell
      title="Reset password"
      subtitle="Enter your work email and we will send a reset link."
      footer={
        <Link
          href="/login"
          className="font-medium text-[var(--brand)] hover:underline"
        >
          Back to sign in
        </Link>
      }
    >
      <ForgotPasswordForm backendConfig={backendConfig} />
    </AuthShell>
  );
}
