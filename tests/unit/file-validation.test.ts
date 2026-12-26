import { describe, expect, it } from "vitest";
import {
  detectMimeFromMagicBytes,
  extensionForMime,
  isAllowedMimeType,
  sanitizeOriginalFilename,
} from "@/lib/storage/file-validation";

describe("storage/file-validation", () => {
  it("detects valid PDF, JPEG, and PNG magic bytes", () => {
    expect(
      detectMimeFromMagicBytes(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31]))
    ).toBe("application/pdf");
    expect(
      detectMimeFromMagicBytes(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00]))
    ).toBe("image/jpeg");
    expect(
      detectMimeFromMagicBytes(
        new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00])
      )
    ).toBe("image/png");
  });

  it("rejects spoofed/disallowed file signatures", () => {
    // EXE / HTML / text pretending to be PDF
    expect(detectMimeFromMagicBytes(new Uint8Array([0x4d, 0x5a, 0x90, 0x00]))).toBeNull();
    expect(
      detectMimeFromMagicBytes(Buffer.from("<html><script>alert(1)</script>"))
    ).toBeNull();
    expect(detectMimeFromMagicBytes(Buffer.from("hello world"))).toBeNull();
    expect(detectMimeFromMagicBytes(new Uint8Array([]))).toBeNull();
  });

  it("allows only PDF, JPG, PNG mime types", () => {
    expect(isAllowedMimeType("application/pdf")).toBe(true);
    expect(isAllowedMimeType("image/jpeg")).toBe(true);
    expect(isAllowedMimeType("image/png")).toBe(true);
    expect(isAllowedMimeType("image/svg+xml")).toBe(false);
    expect(isAllowedMimeType("text/html")).toBe(false);
    expect(extensionForMime("image/jpeg")).toBe("jpg");
  });

  it("sanitizes filenames against traversal and header injection", () => {
    expect(sanitizeOriginalFilename("../../evil.pdf")).toBe("evil.pdf");
    expect(sanitizeOriginalFilename('pan\r\n"card".jpg')).toBe("pan___card_.jpg");
    expect(sanitizeOriginalFilename("C:\\Users\\foo\\form16.pdf")).toBe("form16.pdf");
    expect(sanitizeOriginalFilename("a".repeat(150) + ".pdf").length).toBeLessThanOrEqual(
      120
    );
    expect(sanitizeOriginalFilename("a".repeat(150) + ".pdf").endsWith(".pdf")).toBe(
      true
    );
  });
});
