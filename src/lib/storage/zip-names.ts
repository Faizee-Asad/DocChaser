import { sanitizeOriginalFilename } from "@/lib/storage/file-validation";

/**
 * Turns a checklist label or request title into a safe ZIP folder/file segment
 * (prevents Zip Slip `../`, backslashes, control chars, and excessive lengths).
 */
export function sanitizeZipSegment(raw: string, fallback: string = "item"): string {
  const cleaned = raw
    .replace(/[^\x20-\x7e]/g, " ")
    .replace(/[\\/\u0000-\u001f\u007f:*?"<>|;]/g, " ")
    .replace(/\.\.+/g, ".")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return cleaned || fallback;
}

/**
 * Builds collision-free ZIP entry paths (`<item-folder>/<filename>`) so two files
 * with the same name never overwrite each other in the archive.
 */
export function buildUniqueZipEntryPath(
  usedPaths: Set<string>,
  itemLabel: string,
  originalName: string
): string {
  const folder = sanitizeZipSegment(itemLabel, "document");
  const safeName = sanitizeOriginalFilename(originalName);
  const candidate = `${folder}/${safeName}`;

  if (!usedPaths.has(candidate.toLowerCase())) {
    usedPaths.add(candidate.toLowerCase());
    return candidate;
  }

  const dotIdx = safeName.lastIndexOf(".");
  const stem = dotIdx > 0 ? safeName.slice(0, dotIdx) : safeName;
  const ext = dotIdx > 0 ? safeName.slice(dotIdx) : "";

  for (let i = 2; i < 1000; i += 1) {
    const next = `${folder}/${stem}-${i}${ext}`;
    if (!usedPaths.has(next.toLowerCase())) {
      usedPaths.add(next.toLowerCase());
      return next;
    }
  }

  const fallback = `${folder}/${stem}-${Date.now()}${ext}`;
  usedPaths.add(fallback.toLowerCase());
  return fallback;
}
