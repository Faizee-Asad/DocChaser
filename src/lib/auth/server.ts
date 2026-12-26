import { cookies } from "next/headers";
import {
  createServerAdmin,
  createServerAuth,
  type ServerAdmin,
} from "@aws-amplifygen3/auth-js/server";
import { NextResponse } from "next/server";
import {
  DOCCHASER_AUTH_STORAGE_KEY,
  getPublicBackendConfig,
  isSecureCookieContext,
} from "@/lib/auth/config";
import { createServiceClient } from "@/lib/db/server";
import type { FirmContext, FirmRow, MembershipRow } from "@/lib/db/types";

let cachedAdmin: ServerAdmin | null = null;
let cachedAdminUrl = "";

export function getServerAdmin(): ServerAdmin {
  const { backendUrl } = getPublicBackendConfig();
  if (cachedAdmin && cachedAdminUrl === backendUrl) {
    return cachedAdmin;
  }

  cachedAdmin = createServerAdmin({
    baseUrl: `${backendUrl}/auth`,
  });
  cachedAdminUrl = backendUrl;
  return cachedAdmin;
}

export async function getServerAuth() {
  const { backendUrl, publishableKey } = getPublicBackendConfig();
  const cookieStore = await cookies();
  return createServerAuth({
    baseUrl: `${backendUrl}/auth`,
    publishableKey,
    cookies: cookieStore,
    storageKey: DOCCHASER_AUTH_STORAGE_KEY,
    secureCookies: isSecureCookieContext(backendUrl),
  });
}

export function getServerAuthFromRequest(request: Request) {
  const { backendUrl, publishableKey } = getPublicBackendConfig();
  return createServerAuth({
    baseUrl: `${backendUrl}/auth`,
    publishableKey,
    headers: request.headers,
    storageKey: DOCCHASER_AUTH_STORAGE_KEY,
    secureCookies: isSecureCookieContext(backendUrl),
  });
}

export interface VerifiedSessionUser {
  id: string;
  email: string;
  name: string;
}

/**
 * Reads the server-authoritative Better Auth user (`GET /auth/get-session`).
 * Never trusts client-cached JWT claims.
 */
export async function getVerifiedUser(
  request?: Request
): Promise<VerifiedSessionUser | null> {
  const auth = request ? getServerAuthFromRequest(request) : await getServerAuth();
  const { data, error } = await auth.getUser();
  if (error || !data.user) {
    return null;
  }
  return {
    id: data.user.id,
    email: data.user.email ?? "",
    name: data.user.name ?? "",
  };
}

/**
 * Resolves the signed-in user AND their live `memberships` + `firms` record on every call.
 * Because membership is checked fresh on every request, removing a staff member revokes access
 * immediately — even before any short-lived JWT cache expires.
 */
export async function getFirmContext(
  request?: Request
): Promise<
  | { status: "unauthenticated" }
  | { status: "no_firm"; user: VerifiedSessionUser }
  | { status: "ok"; context: FirmContext }
> {
  const user = await getVerifiedUser(request);
  if (!user) {
    return { status: "unauthenticated" };
  }

  const adminDb = createServiceClient();
  const { data: membership, error: membershipError } = await adminDb
    .from("memberships")
    .select("firm_id, user_id, role, display_name, created_at")
    .eq("user_id", user.id)
    .maybeSingle<MembershipRow>();

  if (membershipError || !membership) {
    return { status: "no_firm", user };
  }

  const { data: firm, error: firmError } = await adminDb
    .from("firms")
    .select("id, name, retention_days, created_at, updated_at")
    .eq("id", membership.firm_id)
    .maybeSingle<FirmRow>();

  if (firmError || !firm) {
    return { status: "no_firm", user };
  }

  return {
    status: "ok",
    context: {
      userId: user.id,
      userEmail: user.email,
      userName: membership.display_name || user.name,
      firmId: firm.id,
      firmName: firm.name,
      retentionDays: firm.retention_days,
      role: membership.role,
    },
  };
}

export function jsonError(status: number, code: string, message: string) {
  return NextResponse.json(
    { error: { code, message } },
    { status, headers: { "Cache-Control": "no-store" } }
  );
}

/**
 * Simple same-origin CSRF check for cookie-authenticated mutating Route Handlers.
 */
export function verifySameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) {
    // Allow non-browser server/test requests without Origin header (they still need auth cookie/JWT).
    return true;
  }
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
  if (!host) return false;
  try {
    const parsedOrigin = new URL(origin);
    return parsedOrigin.host === host;
  } catch {
    return false;
  }
}
