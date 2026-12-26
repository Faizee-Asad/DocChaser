"use client";

import { createClient, type BackendClient } from "@aws-amplifygen3/backend-client-js";
import {
  DOCCHASER_AUTH_STORAGE_KEY,
  type PublicBackendConfig,
} from "@/lib/auth/config";

let cachedClient: BackendClient | null = null;
let cachedKey = "";

/**
 * Browser-side Amplify Gen 3 client configured with `sessionStore: 'cookie'` so
 * Next.js Server Components and Route Handlers can read the Better Auth session.
 */
export function getBrowserBackendClient(config: PublicBackendConfig): BackendClient {
  const cacheId = `${config.backendUrl}|${config.publishableKey}`;
  if (cachedClient && cachedKey === cacheId) {
    return cachedClient;
  }

  cachedClient = createClient(config.backendUrl, config.publishableKey, {
    auth: {
      storageKey: DOCCHASER_AUTH_STORAGE_KEY,
      sessionStore: "cookie",
    },
  });
  cachedKey = cacheId;
  return cachedClient;
}
