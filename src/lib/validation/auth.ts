import { z } from "zod";

export const firmNameSchema = z
  .string()
  .trim()
  .min(2, "Firm name must be at least 2 characters.")
  .max(120, "Firm name must be at most 120 characters.");

export const displayNameSchema = z
  .string()
  .trim()
  .min(1, "Name is required.")
  .max(120, "Name must be at most 120 characters.");

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email("Enter a valid email address.")
  .max(254, "Email is too long.");

export const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters.")
  .max(128, "Password must be at most 128 characters.");

export const retentionDaysSchema = z
  .number()
  .int("Retention period must be a whole number of days.")
  .min(7, "Minimum retention period is 7 days.")
  .max(365, "Maximum retention period is 365 days.");

export const bootstrapFirmSchema = z.object({
  firmName: firmNameSchema,
  displayName: displayNameSchema,
});

export const updateFirmSettingsSchema = z.object({
  name: firmNameSchema,
  retentionDays: retentionDaysSchema,
});

export const createInviteSchema = z.object({
  email: emailSchema,
});

export const uuidParamSchema = z.string().uuid("Invalid identifier.");

export const userIdParamSchema = z.string().trim().min(1).max(128);
