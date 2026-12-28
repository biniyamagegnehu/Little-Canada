import { z } from "zod";
import { emailSchema } from "@/features/auth/schemas";

export const manageableRoleSchema = z.enum(["STAFF", "KITCHEN"], {
  error: "Role must be STAFF or KITCHEN.",
});

export const staffNameSchema = z
  .string()
  .trim()
  .min(2, "Full name must be at least 2 characters.")
  .max(100, "Full name must not exceed 100 characters.");

export const staffPasswordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters.")
  .max(128, "Password must not exceed 128 characters.")
  .refine((val) => /[A-Za-z]/.test(val), {
    message: "Password must contain at least one letter.",
  })
  .refine((val) => /[0-9]/.test(val), {
    message: "Password must contain at least one number.",
  });

export const staffIdParamSchema = z
  .string()
  .trim()
  .min(1, "Staff ID is required.")
  .max(100, "Invalid staff ID.");

export const listStaffQuerySchema = z.object({
  search: z.string().trim().max(100).optional().default(""),
  role: z.enum(["all", "STAFF", "KITCHEN"]).optional().default("all"),
  isActive: z.enum(["all", "true", "false"]).optional().default("all"),
  page: z.coerce.number().int().min(1).optional().default(1),
  pageSize: z.coerce.number().int().min(1).max(100).optional().default(20),
});

export const createStaffSchema = z
  .object({
    name: staffNameSchema,
    email: emailSchema,
    password: staffPasswordSchema,
    confirmPassword: z.string().min(1, "Please confirm the password."),
    role: manageableRoleSchema,
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });

export const updateStaffSchema = z
  .object({
    name: staffNameSchema.optional(),
    email: emailSchema.optional(),
    role: manageableRoleSchema.optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.email !== undefined ||
      data.role !== undefined,
    { message: "At least one field must be provided." },
  );

export const setStaffStatusSchema = z.object({
  isActive: z.boolean(),
});

export const resetStaffPasswordSchema = z
  .object({
    password: staffPasswordSchema,
    confirmPassword: z.string().min(1, "Please confirm the new password."),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });

export type ListStaffQueryInput = z.infer<typeof listStaffQuerySchema>;
export type CreateStaffInput = z.infer<typeof createStaffSchema>;
export type UpdateStaffInput = z.infer<typeof updateStaffSchema>;
export type SetStaffStatusInput = z.infer<typeof setStaffStatusSchema>;
export type ResetStaffPasswordInput = z.infer<typeof resetStaffPasswordSchema>;
