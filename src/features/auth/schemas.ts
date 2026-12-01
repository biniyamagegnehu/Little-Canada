import { z } from "zod";

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email("Please enter a valid email address.");

export const passwordSchema = z
  .string()
  .min(1, "Password is required.")
  .max(128, "Password must not exceed 128 characters.");

export const staffLoginSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
});

export type StaffLoginInput = z.infer<typeof staffLoginSchema>;
