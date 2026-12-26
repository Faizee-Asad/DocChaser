import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/AuthShell";
import { OnboardingForm } from "@/components/auth/OnboardingForm";
import { getPublicBackendConfig } from "@/lib/auth/config";
import { getFirmContext } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

export default async function OnboardingPage() {
  const ctx = await getFirmContext();
  if (ctx.status === "unauthenticated") redirect("/login");
  if (ctx.status === "ok") redirect("/dashboard");

  const backendConfig = getPublicBackendConfig();

  return (
    <AuthShell
      title="No active firm"
      subtitle="Finish setting up a firm workspace to continue."
    >
      <OnboardingForm
        backendConfig={backendConfig}
        initialDisplayName={ctx.user.name}
      />
    </AuthShell>
  );
}
