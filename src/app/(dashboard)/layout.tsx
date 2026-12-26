import { redirect } from "next/navigation";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { getPublicBackendConfig } from "@/lib/auth/config";
import { getFirmContext } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const result = await getFirmContext();
  if (result.status === "unauthenticated") redirect("/login");
  if (result.status === "no_firm") redirect("/onboarding");

  const backendConfig = getPublicBackendConfig();

  return (
    <DashboardShell
      backendConfig={backendConfig}
      firmName={result.context.firmName}
      userName={result.context.userName}
      role={result.context.role}
    >
      {children}
    </DashboardShell>
  );
}
