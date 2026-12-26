import { describe, expect, it } from "vitest";
import { reviewItemSchema } from "@/lib/validation/m5";

describe("validation/m5", () => {
  it("allows approval without reason and requires reason on rejection", () => {
    expect(reviewItemSchema.safeParse({ decision: "approved" }).success).toBe(true);
    expect(reviewItemSchema.safeParse({ decision: "rejected" }).success).toBe(false);
    expect(
      reviewItemSchema.safeParse({ decision: "rejected", reason: "ok" }).success
    ).toBe(false);
    expect(
      reviewItemSchema.safeParse({
        decision: "rejected",
        reason: "Image is blurry, please re-upload clearly.",
      }).success
    ).toBe(true);
  });
});
