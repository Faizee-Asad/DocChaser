export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB (PRD F8)
export const PRESIGNED_TTL_SECONDS = 5 * 60; // 5 minutes (PRD §10)

export const ALLOWED_MIME_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
] as const;

export type AllowedMimeType = (typeof ALLOWED_MIME_TYPES)[number];

export function isAllowedMimeType(mime: string): mime is AllowedMimeType {
  return (ALLOWED_MIME_TYPES as readonly string[]).includes(mime);
}

export function extensionForMime(mime: AllowedMimeType): string {
  switch (mime) {
    case "application/pdf":
      return "pdf";
    case "image/jpeg":
      return "jpg";
    case "image/png":
      return "png";
  }
}

/**
 * Inspects file magic bytes on the server so spoofed extensions or Content-Type
 * headers cannot bypass PRD F8 file-type validation.
 */
export function detectMimeFromMagicBytes(bytes: Uint8Array): AllowedMimeType | null {
  // PDF: "%PDF-" (25 50 44 46 2D)
  if (
    bytes.length >= 5 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  ) {
    return "application/pdf";
  }

  // JPEG: FF D8 FF
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return "image/jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }

  return null;
}

/**
 * Strips path separators, control characters, quotes, and excessive length from
 * client-supplied filenames before persisting metadata or setting Content-Disposition.
 */
export function sanitizeOriginalFilename(raw: string): string {
  const base = raw
    .replace(/\\/g, "/")
    .split("/")
    .pop() ?? "document";
  const cleaned = base
    .replace(/[\u0000-\u001f\u007f"'<>|:*?]/g, "_")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned || cleaned === "." || cleaned === "..") {
    return "document";
  }
  if (cleaned.length <= 120) {
    return cleaned;
  }
  const dotIdx = cleaned.lastIndexOf(".");
  if (dotIdx > 0 && cleaned.length - dotIdx <= 10) {
    const ext = cleaned.slice(dotIdx);
    return `${cleaned.slice(0, 120 - ext.length)}${ext}`;
  }
  return cleaned.slice(0, 120);
}
