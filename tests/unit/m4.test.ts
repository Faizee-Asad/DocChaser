import { describe, expect, it } from "vitest";
import {
  computeRequestStatus,
  formatDueDate,
  isRequestOverdue,
} from "@/lib/domain/request-status";
import {
  buildReminderWhatsAppUrl,
  buildSendRequestWhatsAppUrl,
} from "@/lib/domain/whatsapp";
import { createRequestSchema, presignUploadSchema } from "@/lib/validation/m4";

describe("domain/request-status", () => {
  it("computes pending, partial, submitted, and completed per PRD §6", () => {
    expect(
      computeRequestStatus([
        { required: true, status: "pending" },
        { required: false, status: "pending" },
      ])
    ).toBe("pending");

    expect(
      computeRequestStatus([
        { required: true, status: "uploaded" },
        { required: true, status: "pending" },
      ])
    ).toBe("partial");

    expect(
      computeRequestStatus([
        { required: true, status: "uploaded" },
        { required: true, status: "approved" },
        { required: false, status: "pending" },
      ])
    ).toBe("submitted");

    // Rejected required item returns request to partial
    expect(
      computeRequestStatus([
        { required: true, status: "approved" },
        { required: true, status: "rejected" },
      ])
    ).toBe("partial");

    expect(
      computeRequestStatus([
        { required: true, status: "approved" },
        { required: false, status: "pending" },
      ])
    ).toBe("completed");
  });

  it("evaluates overdue strictly in IST (Asia/Kolkata)", () => {
    // 2026-12-26T18:35:00Z is 2026-12-27T00:05:00+05:30 (IST = 2026-12-27!)
    const afterMidnightIST = new Date("2026-12-26T18:35:00.000Z");
    expect(isRequestOverdue("2026-12-26", "pending", afterMidnightIST)).toBe(true);
    expect(isRequestOverdue("2026-12-27", "pending", afterMidnightIST)).toBe(false);
    expect(isRequestOverdue("2026-12-20", "completed", afterMidnightIST)).toBe(false);
    expect(isRequestOverdue(null, "pending", afterMidnightIST)).toBe(false);
    expect(formatDueDate("2026-12-26")).toContain("2026");
  });
});

describe("domain/whatsapp", () => {
  it("builds wa.me links with clean digits and pending-only reminders", () => {
    const sendUrl = buildSendRequestWhatsAppUrl({
      clientPhone: "+919000000101",
      clientName: "Aarav",
      firmName: "Mehta & Associates",
      title: "ITR FY 2025-26",
      dueDate: "2026-12-31",
      uploadUrl: "https://example.app/u/token123",
      requiredCount: 3,
    });
    expect(sendUrl.startsWith("https://wa.me/919000000101?text=")).toBe(true);
    expect(decodeURIComponent(sendUrl)).toContain("https://example.app/u/token123");

    const remUrl = buildReminderWhatsAppUrl({
      clientPhone: "+919000000101",
      clientName: "Aarav",
      firmName: "Mehta & Associates",
      title: "ITR FY 2025-26",
      dueDate: "2026-12-31",
      uploadUrl: "https://example.app/u/newtoken",
      pendingLabels: ["Form 16", "Bank Statement"],
    });
    const decoded = decodeURIComponent(remUrl);
    expect(decoded).toContain("- Form 16");
    expect(decoded).toContain("- Bank Statement");
    expect(decoded).toContain("https://example.app/u/newtoken");
  });
});

describe("validation/m4", () => {
  it("enforces at least one required item and strict file limits", () => {
    expect(
      createRequestSchema.safeParse({
        clientId: "11111111-1111-4111-8111-111111111111",
        title: "GST Nov",
        items: [{ labelEn: "Optional only", labelHi: "केवल", required: false }],
      }).success
    ).toBe(false);

    expect(
      presignUploadSchema.safeParse({
        requestItemId: "11111111-1111-4111-8111-111111111111",
        fileName: "doc.pdf",
        contentType: "application/pdf",
        size: 10 * 1024 * 1024 + 1,
      }).success
    ).toBe(false);

    expect(
      presignUploadSchema.safeParse({
        requestItemId: "11111111-1111-4111-8111-111111111111",
        fileName: "evil.svg",
        contentType: "image/svg+xml",
        size: 1024,
      }).success
    ).toBe(false);
  });
});
