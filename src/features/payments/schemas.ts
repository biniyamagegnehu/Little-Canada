import { z } from "zod";

export const PAYMENT_METHODS = [
  "CASH",
  "CARD",
  "MOBILE_TRANSFER",
  "OTHER",
] as const;

export const paymentMethodSchema = z.enum(PAYMENT_METHODS, {
  message:
    "Payment method must be one of CASH, CARD, MOBILE_TRANSFER, or OTHER.",
});

export const recordPaymentSchema = z
  .object({
    method: paymentMethodSchema,
    reference: z
      .string()
      .trim()
      .max(120, "Payment reference cannot exceed 120 characters.")
      .nullable()
      .optional()
      .transform((value) => (value && value.length > 0 ? value : null)),
  })
  .strict();

export type RecordPaymentInput = z.infer<typeof recordPaymentSchema>;
