import { z } from "zod";

export const reviewItemSchema = z
  .object({
    decision: z.enum(["approved", "rejected"]),
    reason: z.string().trim().max(300, "Reason must be at most 300 characters.").optional(),
  })
  .superRefine((val, ctx) => {
    if (val.decision === "rejected") {
      if (!val.reason || val.reason.length < 3) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Give a short rejection reason (at least 3 characters) so the client knows what to fix.",
        });
      }
    }
  });
