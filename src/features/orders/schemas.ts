import { z } from "zod";

export const MAX_ORDER_ITEMS = 50;
export const MAX_ITEM_QUANTITY = 50;

export const idempotencyKeySchema = z
  .string()
  .trim()
  .min(8, "Idempotency-Key header must be at least 8 characters.")
  .max(128, "Idempotency-Key header must be at most 128 characters.")
  .regex(
    /^[A-Za-z0-9._:-]+$/,
    "Idempotency-Key may only contain letters, numbers, '.', '_', ':', and '-'.",
  );

export const createOrderItemSchema = z
  .object({
    productId: z
      .string()
      .trim()
      .min(1, "Product ID is required.")
      .max(64, "Product ID is too long."),
    quantity: z
      .number()
      .int("Quantity must be a whole number.")
      .min(1, "Quantity must be at least 1.")
      .max(
        MAX_ITEM_QUANTITY,
        `Quantity cannot exceed ${MAX_ITEM_QUANTITY} per item.`,
      ),
  })
  .strict();

export const createOrderSchema = z
  .object({
    qrToken: z
      .string()
      .trim()
      .min(10, "Valid table QR token is required.")
      .max(128, "Table QR token is too long."),
    items: z
      .array(createOrderItemSchema)
      .min(1, "At least one item is required.")
      .max(
        MAX_ORDER_ITEMS,
        `An order cannot contain more than ${MAX_ORDER_ITEMS} distinct items.`,
      ),
    notes: z
      .string()
      .trim()
      .max(500, "Order notes cannot exceed 500 characters.")
      .optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    const seen = new Set<string>();
    data.items.forEach((item, index) => {
      if (seen.has(item.productId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["items", index, "productId"],
          message:
            "Duplicate product IDs are not allowed; combine quantities into one line item.",
        });
      }
      seen.add(item.productId);
    });
  });

export type CreateOrderItemInput = z.infer<typeof createOrderItemSchema>;
export type CreateOrderInput = z.infer<typeof createOrderSchema>;

export const orderIdParamSchema = z
  .string()
  .trim()
  .min(1, "Order ID is required.")
  .max(64, "Order ID is too long.");

export const trackingTokenParamSchema = z
  .string()
  .trim()
  .min(16, "Invalid tracking token.")
  .max(128, "Invalid tracking token.")
  .regex(/^[A-Za-z0-9_-]+$/, "Invalid tracking token.");

export const listKitchenOrdersQuerySchema = z.object({
  status: z
    .enum(["ACTIVE", "ALL", "RECEIVED", "PREPARING", "READY", "SERVED", "CANCELLED"])
    .default("ACTIVE"),
  tableId: z.string().trim().min(1).max(64).optional(),
  tableNumber: z.string().trim().min(1).max(40).optional(),
  updatedAfter: z.string().datetime().optional(),
  sort: z.enum(["asc", "desc"]).default("asc"),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

export const updateOrderStatusSchema = z
  .object({
    status: z.enum(["RECEIVED", "PREPARING", "READY", "SERVED", "CANCELLED"]),
    reason: z
      .string()
      .trim()
      .min(1, "Cancellation reason cannot be empty.")
      .max(300, "Reason cannot exceed 300 characters.")
      .optional(),
  })
  .strict();

export type ListKitchenOrdersQuery = z.infer<
  typeof listKitchenOrdersQuerySchema
>;
export type UpdateOrderStatusInput = z.infer<typeof updateOrderStatusSchema>;
