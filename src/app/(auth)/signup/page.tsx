import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/AuthShell";
import { SignupForm } from "@/components/auth/SignupForm";
import { getPublicBackendConfig } from "@/lib/auth/config";
import { getFirmContext } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

export default async function SignupPage() {
  const ctx = await getFirmContext();
  if (ctx.status === "ok") redirect("/dashboard");
  if (ctx.status === "no_firm") redirect("/onboarding");

  const backendConfig = getPublicBackendConfig();

  return (
    <AuthShell
      title="Create your firm"
      subtitle="Start collecting client documents securely over WhatsApp links."
      footer={
        <>
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-medium text-[var(--brand)] hover:underline"
          >
            Sign in
          </Link>
        </>
      }
    >
      <SignupForm backendConfig={backendConfig} />
    </AuthShell>
  );
}
