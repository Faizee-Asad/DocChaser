/**
 * Normalizes a phone number into E.164 format (default country code +91).
 * Accepts optional spaces, hyphens, or parentheses.
 */
export function normalizePhone(
  rawNumber: string,
  defaultCountryCode: string = "+91"
): string {
  const cleanedCC = defaultCountryCode.trim().startsWith("+")
    ? defaultCountryCode.trim().replace(/[^\d+]/g, "")
    : `+${defaultCountryCode.trim().replace(/\D/g, "")}`;

  const trimmed = rawNumber.trim();
  const hasPlus = trimmed.startsWith("+");
  const digitsOnly = trimmed.replace(/\D/g, "");

  if (hasPlus) {
    return `+${digitsOnly}`;
  }

  // Strip a single leading trunk '0' commonly typed on Indian local numbers.
  const withoutTrunkZero =
    digitsOnly.length > 10 && digitsOnly.startsWith("0")
      ? digitsOnly.slice(1)
      : digitsOnly;

  return `${cleanedCC}${withoutTrunkZero}`;
}

export function isValidE164Phone(phone: string): boolean {
  return /^\+[1-9][0-9]{6,14}$/.test(phone);
}

/**
 * Formats an E.164 phone number for readable display (special grouping for +91).
 */
export function formatPhoneDisplay(phone: string): string {
  if (/^\+91[0-9]{10}$/.test(phone)) {
    return `+91 ${phone.slice(3, 8)} ${phone.slice(8)}`;
  }
  return phone;
}

/**
 * Splits an E.164 number into { countryCode, nationalNumber } for edit forms.
 */
export function splitPhoneForForm(phone: string): {
  countryCode: string;
  nationalNumber: string;
} {
  if (/^\+91[0-9]{10}$/.test(phone)) {
    return { countryCode: "+91", nationalNumber: phone.slice(3) };
  }
  const match = phone.match(/^(\+[1-9][0-9]{0,2})([0-9]+)$/);
  if (match && match[1] && match[2]) {
    return { countryCode: match[1], nationalNumber: match[2] };
  }
  return { countryCode: "+91", nationalNumber: phone.replace(/\D/g, "") };
}

/**
 * Escapes/strips characters that have special meaning in PostgREST `.or()` / `ilike` filters
 * so user search input can never inject filter operators.
 */
export function sanitizeSearchQuery(raw: string): string {
  return raw
    .trim()
    .slice(0, 80)
    .replace(/[%_,().*\\]/g, "");
}
