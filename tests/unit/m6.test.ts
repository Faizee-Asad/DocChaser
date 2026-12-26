import { describe, expect, it } from "vitest";
import {
  buildUniqueZipEntryPath,
  sanitizeZipSegment,
} from "@/lib/storage/zip-names";

describe("storage/zip-names", () => {
  it("prevents Zip Slip and sanitizes invalid path characters", () => {
    expect(sanitizeZipSegment("../../etc/passwd")).toBe("..-..-etc-passwd".replace(/\.\./g, "."));
    expect(sanitizeZipSegment("Form 16 (Part A & B)")).toBe("Form-16-(Part-A-&-B)");
    expect(sanitizeZipSegment("\\\\\\")).toBe("item");
  });

  it("deduplicates colliding entry paths cleanly", () => {
    const used = new Set<string>();
    expect(buildUniqueZipEntryPath(used, "PAN Card", "scan.jpg")).toBe(
      "PAN-Card/scan.jpg"
    );
    expect(buildUniqueZipEntryPath(used, "PAN Card", "scan.jpg")).toBe(
      "PAN-Card/scan-2.jpg"
    );
    expect(buildUniqueZipEntryPath(used, "PAN Card", "SCAN.JPG")).toBe(
      "PAN-Card/SCAN-3.JPG"
    );
  });
});
