import { SettingsClient } from "@/components/settings/SettingsClient";
import { getPublicBackendConfig } from "@/lib/auth/config";
import { getFirmContext } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const result = await getFirmContext();
  if (result.status !== "ok") {
    return null;
  }

  const backendConfig = getPublicBackendConfig();

  return (
    <SettingsClient
      backendConfig={backendConfig}
      initialFirmName={result.context.firmName}
      initialRetentionDays={result.context.retentionDays}
      role={result.context.role}
      currentUserId={result.context.userId}
    />
  );
}
