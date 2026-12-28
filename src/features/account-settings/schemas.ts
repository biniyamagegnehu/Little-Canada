import { z } from "zod";
import { emailSchema, passwordSchema } from "@/features/auth/schemas";
import { staffPasswordSchema } from "@/features/staff-management/schemas";

export const changeEmailSchema = z
  .object({
    currentPassword: passwordSchema,
    newEmail: emailSchema,
    confirmNewEmail: emailSchema,
  })
  .refine((data) => data.newEmail === data.confirmNewEmail, {
    path: ["confirmNewEmail"],
    message: "New email addresses do not match.",
  });

export const changePasswordSchema = z
  .object({
    currentPassword: passwordSchema,
    newPassword: staffPasswordSchema,
    confirmNewPassword: z.string().min(1, "Please confirm your new password."),
  })
  .refine((data) => data.newPassword === data.confirmNewPassword, {
    path: ["confirmNewPassword"],
    message: "New passwords do not match.",
  });

export type ChangeEmailInput = z.infer<typeof changeEmailSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
