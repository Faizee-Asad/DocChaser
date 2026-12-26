import { z } from "zod";
import { isValidE164Phone, normalizePhone } from "@/lib/domain/phone";

export const clientNameSchema = z
  .string()
  .trim()
  .min(1, "Client name is required.")
  .max(120, "Client name must be at most 120 characters.");

export const phoneInputSchema = z
  .object({
    countryCode: z.string().trim().default("+91"),
    nationalNumber: z.string().trim().min(6, "Enter a valid phone number.").max(20),
  })
  .transform(({ countryCode, nationalNumber }, ctx) => {
    const normalized = normalizePhone(nationalNumber, countryCode || "+91");
    if (!isValidE164Phone(normalized)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Enter a valid phone number with country code (e.g. +91 98765 43210).",
      });
      return z.NEVER;
    }
    return normalized;
  });

export const clientNotesSchema = z
  .string()
  .trim()
  .max(500, "Notes must be at most 500 characters.")
  .optional()
  .default("");

export const createClientSchema = z.object({
  name: clientNameSchema,
  countryCode: z.string().trim().default("+91"),
  nationalNumber: z.string().trim().min(6, "Enter a valid phone number.").max(20),
  notes: clientNotesSchema,
}).transform((val, ctx) => {
  const phone = normalizePhone(val.nationalNumber, val.countryCode || "+91");
  if (!isValidE164Phone(phone)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Enter a valid phone number with country code (e.g. +91 98765 43210).",
    });
    return z.NEVER;
  }
  return { name: val.name, phone, notes: val.notes };
});

export const updateClientSchema = z.object({
  name: clientNameSchema.optional(),
  countryCode: z.string().trim().optional(),
  nationalNumber: z.string().trim().min(6).max(20).optional(),
  notes: z.string().trim().max(500).optional(),
  archived: z.boolean().optional(),
});

export const templateNameSchema = z
  .string()
  .trim()
  .min(2, "Template name must be at least 2 characters.")
  .max(120, "Template name must be at most 120 characters.");

export const templateItemInputSchema = z.object({
  labelEn: z
    .string()
    .trim()
    .min(1, "English label is required.")
    .max(160, "English label must be at most 160 characters."),
  labelHi: z
    .string()
    .trim()
    .min(1, "Hindi label is required.")
    .max(160, "Hindi label must be at most 160 characters."),
  hintEn: z.string().trim().max(240).optional().default(""),
  hintHi: z.string().trim().max(240).optional().default(""),
  required: z.boolean().default(true),
});

export const upsertTemplateSchema = z.object({
  name: templateNameSchema,
  items: z
    .array(templateItemInputSchema)
    .min(1, "Add at least one checklist item.")
    .max(50, "Templates can contain at most 50 items."),
});
