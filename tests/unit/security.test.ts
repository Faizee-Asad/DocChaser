import { describe, expect, it, vi } from "vitest";
import { log } from "@/lib/security/logger";
import { getClientIpForRateLimit } from "@/lib/security/rate-limit";
import {
  generateSecretToken,
  hashSecretToken,
  isValidTokenFormat,
  maskEmail,
} from "@/lib/security/tokens";
import {
  bootstrapFirmSchema,
  createInviteSchema,
  updateFirmSettingsSchema,
} from "@/lib/validation/auth";

describe("security/tokens", () => {
  it("generates at least 32-byte random tokens and stores SHA-256 hex digest", () => {
    const { token, tokenHash } = generateSecretToken(32);
    expect(isValidTokenFormat(token)).toBe(true);
    expect(tokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(tokenHash).toBe(hashSecretToken(token));
    expect(tokenHash).not.toBe(token);
  });

  it("refuses token lengths under 32 bytes", () => {
    expect(() => generateSecretToken(16)).toThrow(/32 bytes/);
  });

  it("rejects malformed tokens", () => {
    expect(isValidTokenFormat("short")).toBe(false);
    expect(isValidTokenFormat("a".repeat(43) + "!")).toBe(false);
    expect(isValidTokenFormat("../etc/passwd")).toBe(false);
  });

  it("masks email addresses safely", () => {
    expect(maskEmail("priya.sharma@firm.in")).toBe("p***@firm.in");
    expect(maskEmail("invalid")).toBe("***");
  });
});

describe("security/logger", () => {
  it("redacts sensitive keys before writing logs", () => {
    const spy = vi.spyOn(console, "info").mockImplementation(() => {});
    log.info("test_event", {
      firmId: "firm-123",
      token: "secret-token-value",
      email: "user@example.com",
      phone: "+919876543210",
      aadhaar: "1234-5678-9012",
      pan: "ABCDE1234F",
      password: "Password123!",
      action: "ok",
    });

    expect(spy).toHaveBeenCalledTimes(1);
    const written = String(spy.mock.calls[0]?.[0] ?? "");
    expect(written).toContain("firm-123");
    expect(written).not.toContain("secret-token-value");
    expect(written).not.toContain("user@example.com");
    expect(written).not.toContain("9876543210");
    expect(written).not.toContain("1234-5678-9012");
    expect(written).not.toContain("ABCDE1234F");
    expect(written).not.toContain("Password123!");
    spy.mockRestore();
  });
});

describe("security/rate-limit helpers", () => {
  it("uses first forwarded IP hop", () => {
    const req = new Request("http://localhost:3000/api/invites/x", {
      headers: { "x-forwarded-for": "203.0.113.10, 10.0.0.1" },
    });
    expect(getClientIpForRateLimit(req)).toBe("203.0.113.10");
  });
});

describe("validation/auth", () => {
  it("validates firm bootstrap and settings bounds", () => {
    expect(
      bootstrapFirmSchema.safeParse({
        firmName: "Mehta & Associates",
        displayName: "Rajesh Mehta",
      }).success
    ).toBe(true);
    expect(
      updateFirmSettingsSchema.safeParse({ name: "A", retentionDays: 90 }).success
    ).toBe(false);
    expect(
      updateFirmSettingsSchema.safeParse({ name: "Firm OK", retentionDays: 3 })
        .success
    ).toBe(false);
    expect(
      updateFirmSettingsSchema.safeParse({ name: "Firm OK", retentionDays: 400 })
        .success
    ).toBe(false);
    expect(
      createInviteSchema.safeParse({ email: "  STAFF@FIRM.IN  " }).data?.email
    ).toBe("staff@firm.in");
  });
});
