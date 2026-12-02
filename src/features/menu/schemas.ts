import { z } from "zod";

const emptyStringToNull = (value: unknown): unknown =>
  typeof value === "string" && value.trim() === "" ? null : value;

const optionalBooleanQuery = z
  .enum(["true", "false"])
  .transform((val) => val === "true")
  .optional();

export const idParamSchema = z.string().trim().min(1, "ID is required.");

export const priceSchema = z
  .union([z.number(), z.string().trim()])
  .transform((val, ctx) => {
    const str = typeof val === "number" ? val.toString() : val;
    if (!/^\d+(\.\d{1,2})?$/.test(str)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Price must be a valid monetary amount with up to 2 decimal places.",
      });
      return z.NEVER;
    }
    const num = Number(str);
    if (!Number.isFinite(num) || num <= 0 || num > 99999.99) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Price must be greater than 0 and at most 99999.99.",
      });
      return z.NEVER;
    }
    return num.toFixed(2);
  });

const LOCAL_UPLOAD_PATH_REGEX = /^\/uploads\/products\/[a-zA-Z0-9._-]+$/;

export const imageUrlSchema = z.preprocess(
  emptyStringToNull,
  z
    .string()
    .trim()
    .max(500, "Image URL must not exceed 500 characters.")
    .refine(
      (val) => {
        if (LOCAL_UPLOAD_PATH_REGEX.test(val)) {
          return !val.includes("..");
        }
        try {
          const parsed = new URL(val);
          return parsed.protocol === "http:" || parsed.protocol === "https:";
        } catch {
          return false;
        }
      },
      {
        message:
          "Image must be an uploaded product image or a valid http(s) URL.",
      },
    )
    .nullable()
    .optional(),
);

export const createCategorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Category name is required.")
    .max(80, "Category name must not exceed 80 characters."),
  description: z.preprocess(
    emptyStringToNull,
    z
      .string()
      .trim()
      .max(500, "Description must not exceed 500 characters.")
      .nullable()
      .optional(),
  ),
  sortOrder: z
    .number()
    .int("Sort order must be an integer.")
    .min(0, "Sort order must be 0 or greater.")
    .max(10000)
    .default(0),
  isActive: z.boolean().default(true),
});

export const updateCategorySchema = createCategorySchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for update.",
  });

export const listCategoriesQuerySchema = z.object({
  search: z.string().trim().max(80).optional(),
  isActive: optionalBooleanQuery,
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const createProductSchema = z.object({
  categoryId: z.string().trim().min(1, "Category ID is required."),
  name: z
    .string()
    .trim()
    .min(1, "Product name is required.")
    .max(120, "Product name must not exceed 120 characters."),
  description: z.preprocess(
    emptyStringToNull,
    z
      .string()
      .trim()
      .max(1000, "Description must not exceed 1000 characters.")
      .nullable()
      .optional(),
  ),
  price: priceSchema,
  imageUrl: imageUrlSchema,
  isActive: z.boolean().default(true),
  isAvailable: z.boolean().default(true),
  sortOrder: z
    .number()
    .int("Sort order must be an integer.")
    .min(0, "Sort order must be 0 or greater.")
    .max(10000)
    .default(0),
});

export const updateProductSchema = createProductSchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for update.",
  });

export const listProductsQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  categoryId: z.string().trim().min(1).optional(),
  isAvailable: optionalBooleanQuery,
  isActive: optionalBooleanQuery,
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;
export type ListCategoriesQuery = z.infer<typeof listCategoriesQuerySchema>;
export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;
export type ListProductsQuery = z.infer<typeof listProductsQuerySchema>;
