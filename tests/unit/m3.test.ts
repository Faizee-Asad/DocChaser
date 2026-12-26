import { describe, expect, it } from "vitest";
import { DEFAULT_TEMPLATES } from "@/lib/domain/default-templates";
import {
  formatPhoneDisplay,
  isValidE164Phone,
  normalizePhone,
  sanitizeSearchQuery,
  splitPhoneForForm,
} from "@/lib/domain/phone";
import { createClientSchema, upsertTemplateSchema } from "@/lib/validation/m3";

describe("domain/phone", () => {
  it("normalizes Indian local numbers with +91 default", () => {
    expect(normalizePhone("98765 43210")).toBe("+919876543210");
    expect(normalizePhone("098765-43210")).toBe("+919876543210");
    expect(normalizePhone("+44 7700 900077", "+91")).toBe("+447700900077");
    expect(normalizePhone("555 123 4567", "+1")).toBe("+15551234567");
  });

  it("validates E.164 format and formats display cleanly", () => {
    expect(isValidE164Phone("+919876543210")).toBe(true);
    expect(isValidE164Phone("9876543210")).toBe(false);
    expect(isValidE164Phone("+0123456789")).toBe(false);
    expect(formatPhoneDisplay("+919876543210")).toBe("+91 98765 43210");
    expect(splitPhoneForForm("+919876543210")).toEqual({
      countryCode: "+91",
      nationalNumber: "9876543210",
    });
  });

  it("sanitizes PostgREST filter characters from search input", () => {
    expect(sanitizeSearchQuery("mehta,id.eq.123)%_\\*")).toBe("mehtaideq123");
  });
});

describe("domain/default-templates", () => {
  it("provides ITR (8 items) and GST (6 items) with optional masked Aadhaar", () => {
    expect(DEFAULT_TEMPLATES).toHaveLength(2);
    const itr = DEFAULT_TEMPLATES.find((t) => t.name.startsWith("ITR"));
    const gst = DEFAULT_TEMPLATES.find((t) => t.name.startsWith("GST"));
    expect(itr?.items).toHaveLength(8);
    expect(gst?.items).toHaveLength(6);

    const aadhaar = itr?.items.find((i) =>
      i.labelEn.toLowerCase().includes("aadhaar")
    );
    expect(aadhaar?.required).toBe(false);
    expect(aadhaar?.hintEn.toLowerCase()).toContain("mask");
  });
});

describe("validation/m3", () => {
  it("validates clients and templates", () => {
    const client = createClientSchema.safeParse({
      name: "Rohan Verma",
      countryCode: "+91",
      nationalNumber: "98765 43210",
    });
    expect(client.success).toBe(true);
    expect(client.data?.phone).toBe("+919876543210");

    expect(
      createClientSchema.safeParse({
        name: "Bad",
        countryCode: "+91",
        nationalNumber: "123",
      }).success
    ).toBe(false);

    expect(
      upsertTemplateSchema.safeParse({
        name: "Custom Checklist",
        items: [],
      }).success
    ).toBe(false);
  });
});
