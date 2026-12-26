import { z } from "zod";
import { ALLOWED_MIME_TYPES, MAX_UPLOAD_BYTES } from "@/lib/storage/file-validation";
import { templateItemInputSchema } from "@/lib/validation/m3";

export const createRequestSchema = z.object({
  clientId: z.string().uuid("Choose a valid client."),
  title: z
    .string()
    .trim()
    .min(2, "Title must be at least 2 characters.")
    .max(160, "Title must be at most 160 characters."),
  dueDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid due date.")
    .nullable()
    .optional(),
  items: z
    .array(templateItemInputSchema)
    .min(1, "Include at least one document item.")
    .max(50, "A request can have at most 50 items.")
    .refine((items) => items.some((i) => i.required), {
      message: "Mark at least one item as required.",
    }),
});

export const presignUploadSchema = z.object({
  requestItemId: z.string().uuid("Invalid item identifier."),
  fileName: z.string().trim().min(1).max(200),
  contentType: z.enum(ALLOWED_MIME_TYPES),
  size: z
    .number()
    .int()
    .min(1, "File is empty.")
    .max(MAX_UPLOAD_BYTES, "File exceeds the 10 MB limit."),
});

export const confirmUploadSchema = z.object({
  pendingUploadId: z.string().uuid("Invalid upload identifier."),
});

export const rejectItemSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(3, "Please give a short reason so the client knows what to fix.")
    .max(300, "Reason must be at most 300 characters."),
});
