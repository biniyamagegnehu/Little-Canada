import "server-only";
import { createHash } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import type { CreateOrderInput } from "@/features/orders/schemas";
import {
  decryptTrackingTokenFromIdempotency,
  encryptTrackingTokenForIdempotency,
  type EncryptedTrackingTokenPayload,
} from "@/features/orders/tracking";
import type { CustomerOrderDto } from "@/features/orders/types";

export const ORDER_IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;

interface StoredIdempotencyOrderData {
  order: Omit<CustomerOrderDto, "trackingToken">;
  encryptedTrackingToken: EncryptedTrackingTokenPayload;
}

export function buildScopedOrderIdempotencyKey(
  tableId: string,
  rawIdempotencyKey: string,
): string {
  return `order:${tableId}:${rawIdempotencyKey}`;
}

export function computeOrderRequestHash(
  tableId: string,
  input: CreateOrderInput,
): string {
  const canonicalItems = [...input.items]
    .map((item) => ({
      productId: item.productId,
      quantity: item.quantity,
    }))
    .sort((a, b) => a.productId.localeCompare(b.productId));

  const canonicalPayload = JSON.stringify({
    tableId,
    qrToken: input.qrToken,
    notes: input.notes ?? null,
    items: canonicalItems,
  });

  return createHash("sha256").update(canonicalPayload).digest("hex");
}

export function serializeOrderForIdempotency(
  order: CustomerOrderDto,
): Prisma.InputJsonValue {
  const { trackingToken, ...orderWithoutToken } = order;
  const encryptedTrackingToken =
    encryptTrackingTokenForIdempotency(trackingToken);

  return {
    order: orderWithoutToken,
    encryptedTrackingToken,
  } as unknown as Prisma.InputJsonValue;
}

export function deserializeOrderFromIdempotency(
  responseData: Prisma.JsonValue,
): CustomerOrderDto {
  const parsed = responseData as unknown as StoredIdempotencyOrderData;
  const trackingToken = decryptTrackingTokenFromIdempotency(
    parsed.encryptedTrackingToken,
  );
  return {
    ...parsed.order,
    trackingToken,
  };
}
