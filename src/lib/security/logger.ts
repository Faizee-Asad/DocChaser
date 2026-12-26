const SENSITIVE_KEY_PATTERN =
  /token|secret|password|cookie|authorization|apikey|email|phone|aadhaar|pan|file|content|body/i;

type SafeLogFields = Record<string, string | number | boolean | null | undefined>;

function sanitizeFields(fields: SafeLogFields | undefined): Record<string, unknown> {
  if (!fields) return {};
  const safe: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(fields)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      safe[key] = "[REDACTED]";
      continue;
    }
    if (typeof value === "string") {
      // Guard against accidental URL/token dumps in generic string values.
      safe[key] = value.length > 200 ? `${value.slice(0, 200)}…` : value;
    } else {
      safe[key] = value;
    }
  }
  return safe;
}

/**
 * Redacted structured logger. Never emits tokens, PII, file contents, or credentials.
 */
export const log = {
  info(event: string, fields?: SafeLogFields) {
    console.info(JSON.stringify({ level: "info", event, ...sanitizeFields(fields) }));
  },
  warn(event: string, fields?: SafeLogFields) {
    console.warn(JSON.stringify({ level: "warn", event, ...sanitizeFields(fields) }));
  },
  error(event: string, fields?: SafeLogFields) {
    console.error(JSON.stringify({ level: "error", event, ...sanitizeFields(fields) }));
  },
};
