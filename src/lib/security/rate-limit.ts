import crypto from "node:crypto";
import { createServiceClient } from "@/lib/db/server";
import { log } from "@/lib/security/logger";

export interface RateLimitRule {
  scope: string;
  limit: number;
  windowSeconds: number;
}

/**
 * Extracts a client IP header for rate-limiting only. Never logged or stored in plaintext.
 */
export function getClientIpForRateLimit(request: Request): string {
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) {
    const firstHop = forwardedFor.split(",")[0]?.trim();
    if (firstHop) return firstHop;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "unknown";
}

function hashRateLimitBucket(scope: string, ip: string): string {
  const salt =
    process.env.RATE_LIMIT_SALT ||
    process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY ||
    "docchaser-local-rate-limit-salt";
  const digest = crypto
    .createHmac("sha256", salt)
    .update(`${scope}:${ip}`, "utf8")
    .digest("hex");
  return `${scope.slice(0, 32)}:${digest.slice(0, 48)}`;
}

/**
 * App-layer Postgres-backed rate limiter (service_role RPC).
 * Works on Basic plan ($0/mo), locally, and in self-hosted environments without custom WAF.
 */
export async function checkRateLimit(
  request: Request,
  rule: RateLimitRule
): Promise<{ allowed: boolean }> {
  const ip = getClientIpForRateLimit(request);
  const bucketKey = hashRateLimitBucket(rule.scope, ip);

  try {
    const adminDb = createServiceClient();
    const { data, error } = await adminDb.rpc("consume_rate_limit", {
      p_bucket_key: bucketKey,
      p_limit: rule.limit,
      p_window_seconds: rule.windowSeconds,
    });

    if (error) {
      log.error("rate_limit_rpc_failed", {
        scope: rule.scope,
        code: error.code,
      });
      // Fail closed on sensitive endpoints so DB issues cannot disable brute-force limits.
      return { allowed: false };
    }

    return { allowed: data === true };
  } catch {
    log.error("rate_limit_exception", { scope: rule.scope });
    return { allowed: false };
  }
}
