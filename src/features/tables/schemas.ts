import { z } from "zod";

const optionalBooleanQuery = z
  .enum(["true", "false"])
  .transform((val) => val === "true")
  .optional();

export const tableIdParamSchema = z
  .string()
  .trim()
  .min(1, "Table ID is required.");

export const tableNumberSchema = z
  .string()
  .trim()
  .min(1, "Table number or name is required.")
  .max(40, "Table number must not exceed 40 characters.");

export const createTableSchema = z.object({
  tableNumber: tableNumberSchema,
  isActive: z.boolean().default(true),
});

export const updateTableSchema = createTableSchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for update.",
  });

export const listTablesQuerySchema = z.object({
  search: z.string().trim().max(40).optional(),
  isActive: optionalBooleanQuery,
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const verifyTableQuerySchema = z.object({
  qrToken: z
    .string()
    .trim()
    .min(1, "QR identifier is required.")
    .max(128, "Invalid QR identifier."),
});

export type CreateTableInput = z.infer<typeof createTableSchema>;
export type UpdateTableInput = z.infer<typeof updateTableSchema>;
export type ListTablesQuery = z.infer<typeof listTablesQuerySchema>;
