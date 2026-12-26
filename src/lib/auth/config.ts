export const DOCCHASER_AUTH_STORAGE_KEY = "docchaser-auth";

export const INVITE_EXPIRY_DAYS = 7;

export interface PublicBackendConfig {
  backendUrl: string;
  publishableKey: string;
}

/**
 * Reads the Amplify Gen 3 backend endpoint and publishable key on the server.
 * Both values are safe to pass to the browser (the publishable key only grants `anon`).
 */
export function getPublicBackendConfig(): PublicBackendConfig {
  const backendUrl =
    process.env.AMPLIFY_BACKEND_URL ||
    process.env.NEXT_PUBLIC_AMPLIFY_BACKEND_URL ||
    "";
  const publishableKey =
    process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_AMPLIFY_BACKEND_PUBLISHABLE_KEY ||
    "";

  if (!backendUrl || !publishableKey) {
    throw new Error(
      "Missing AMPLIFY_BACKEND_URL or AMPLIFY_BACKEND_PUBLISHABLE_KEY. Run via `aws amplifygen3 local run` or configure environment variables."
    );
  }

  return {
    backendUrl: backendUrl.replace(/\/+$/, ""),
    publishableKey,
  };
}

/**
 * Returns the canonical app origin for building invite and password-reset URLs.
 * Prefers NEXT_PUBLIC_APP_URL when set; otherwise uses the request's origin header / URL.
 */
export function getAppOrigin(request?: Request): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, "");
  }
  if (request) {
    const url = new URL(request.url);
    return url.origin;
  }
  return "http://localhost:3000";
}

export function isSecureCookieContext(backendUrl: string): boolean {
  try {
    const parsed = new URL(backendUrl);
    if (parsed.protocol === "https:") return true;
    // In local dev Chrome/Firefox treat http://localhost as secure for __Host- cookies.
    return (
      parsed.hostname === "localhost" ||
      parsed.hostname === "127.0.0.1" ||
      parsed.hostname === "::1"
    );
  } catch {
    return true;
  }
}
