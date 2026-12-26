import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/AuthShell";
import { InviteAcceptClient } from "@/components/auth/InviteAcceptClient";
import { getPublicBackendConfig } from "@/lib/auth/config";
import { getFirmContext } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

export default async function InvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const ctx = await getFirmContext();
  if (ctx.status === "ok") redirect("/dashboard");

  const backendConfig = getPublicBackendConfig();

  return (
    <AuthShell
      title="Join firm team"
      subtitle="Accept your staff invitation to access client document requests."
    >
      <InviteAcceptClient
        backendConfig={backendConfig}
        token={token}
        signedInUser={
          ctx.status === "no_firm"
            ? { email: ctx.user.email, name: ctx.user.name }
            : null
        }
      />
    </AuthShell>
  );
}
