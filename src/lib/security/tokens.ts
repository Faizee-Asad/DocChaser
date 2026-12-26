import crypto from "node:crypto";

const MIN_TOKEN_BYTES = 32;

/**
 * Generates a cryptographically secure random token (base64url) and its SHA-256 hex digest.
 * Only `tokenHash` is ever persisted in PostgreSQL; `token` is returned once to the caller.
 */
export function generateSecretToken(byteLength: number = MIN_TOKEN_BYTES): {
  token: string;
  tokenHash: string;
} {
  if (!Number.isInteger(byteLength) || byteLength < MIN_TOKEN_BYTES) {
    throw new Error(`Secret token must be at least ${MIN_TOKEN_BYTES} bytes.`);
  }
  const token = crypto.randomBytes(byteLength).toString("base64url");
  return { token, tokenHash: hashSecretToken(token) };
}

export function hashSecretToken(token: string): string {
  return crypto.createHash("sha256").update(token, "utf8").digest("hex");
}

export function isValidTokenFormat(token: string): boolean {
  // 32 random bytes in base64url is 43 chars; allow 43..128 URL-safe chars.
  return /^[A-Za-z0-9_-]{43,128}$/.test(token);
}

/**
 * Masks an email address for minimal exposure on invite acceptance pages.
 * Example: "priya.sharma@firm.in" -> "p***@firm.in"
 */
export function maskEmail(email: string): string {
  const trimmed = email.trim();
  const atIndex = trimmed.indexOf("@");
  if (atIndex <= 0 || atIndex === trimmed.length - 1) {
    return "***";
  }
  const firstChar = trimmed.charAt(0);
  const domain = trimmed.slice(atIndex + 1);
  return `${firstChar}***@${domain}`;
}
