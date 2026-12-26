import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/AuthShell";
import { LoginForm } from "@/components/auth/LoginForm";
import { getPublicBackendConfig } from "@/lib/auth/config";
import { getFirmContext } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ reset?: string }>;
}) {
  const ctx = await getFirmContext();
  if (ctx.status === "ok") redirect("/dashboard");
  if (ctx.status === "no_firm") redirect("/onboarding");

  const params = await searchParams;
  const backendConfig = getPublicBackendConfig();

  return (
    <AuthShell
      title="Sign in"
      subtitle="Access your firm's document collection workspace."
      footer={
        <>
          New firm?{" "}
          <Link
            href="/signup"
            className="font-medium text-[var(--brand)] hover:underline"
          >
            Create a firm account
          </Link>
        </>
      }
    >
      <LoginForm
        backendConfig={backendConfig}
        resetSuccess={params.reset === "1"}
      />
    </AuthShell>
  );
}
