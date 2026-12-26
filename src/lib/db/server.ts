import { createClient, type BackendClient } from "@aws-amplifygen3/backend-client-js";
import { defaultChainCredentialsProvider } from "@aws-amplifygen3/auth-js/server";
import { getPublicBackendConfig } from "@/lib/auth/config";

let cachedServiceClient: BackendClient | null = null;
let cachedServiceUrl = "";

/**
 * Server-only `service_role` client (SigV4-signed; bypasses RLS).
 * Against local `aws amplifygen3 local run`, the SDK signs with placeholder credentials.
 * Never import this file from Client Components.
 */
export function createServiceClient(): BackendClient {
  const { backendUrl } = getPublicBackendConfig();
  if (cachedServiceClient && cachedServiceUrl === backendUrl) {
    return cachedServiceClient;
  }

  cachedServiceClient = createClient(backendUrl, {
    awsCredentialsProvider: defaultChainCredentialsProvider("DocChaser service client"),
  });
  cachedServiceUrl = backendUrl;
  return cachedServiceClient;
}

/**
 * Server-side user-scoped Data API client (`authenticated` role, RLS enforced).
 */
export function createUserDbClient(accessToken: string): BackendClient {
  const { backendUrl, publishableKey } = getPublicBackendConfig();
  return createClient(backendUrl, publishableKey, {
    webTokenProvider: () => accessToken,
  });
}
