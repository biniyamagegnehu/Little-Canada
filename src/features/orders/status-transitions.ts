import type { OrderStatus } from "@/generated/prisma/enums";

export const ACTIVE_KITCHEN_STATUSES: readonly OrderStatus[] = [
  "RECEIVED",
  "PREPARING",
  "READY",
] as const;

export const ALLOWED_ORDER_TRANSITIONS: Record<
  OrderStatus,
  readonly OrderStatus[]
> = {
  RECEIVED: ["PREPARING", "CANCELLED"],
  PREPARING: ["READY", "CANCELLED"],
  READY: ["SERVED"],
  SERVED: [],
  CANCELLED: [],
};

export function isValidOrderStatusTransition(
  fromStatus: OrderStatus,
  toStatus: OrderStatus,
): boolean {
  return ALLOWED_ORDER_TRANSITIONS[fromStatus].includes(toStatus);
}
