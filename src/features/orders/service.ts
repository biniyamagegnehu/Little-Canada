import "server-only";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { getPrismaClient } from "@/lib/db/prisma";
import { AppError } from "@/lib/errors/app-error";
import {
  buildScopedOrderIdempotencyKey,
  computeOrderRequestHash,
  deserializeOrderFromIdempotency,
  ORDER_IDEMPOTENCY_TTL_MS,
  serializeOrderForIdempotency,
} from "@/features/orders/idempotency";
import type { CreateOrderInput } from "@/features/orders/schemas";
import {
  generateOrderNumber,
  generateTrackingToken,
  hashTrackingToken,
} from "@/features/orders/tracking";
import type {
  CustomerOrderDto,
  SubmitCustomerOrderResult,
} from "@/features/orders/types";

function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

async function resolveIdempotencyReplayOrConflict(
  scopedKey: string,
  requestHash: string,
  prismaClient: PrismaClient,
): Promise<SubmitCustomerOrderResult | null> {
  const existing = await prismaClient.idempotencyRecord.findUnique({
    where: { idempotencyKey: scopedKey },
  });

  if (!existing || existing.expiresAt <= new Date()) {
    return null;
  }

  if (existing.requestHash !== requestHash) {
    throw new AppError(
      "Idempotency-Key has already been used with a different order payload.",
      "CONFLICT",
      409,
    );
  }

  return {
    order: deserializeOrderFromIdempotency(existing.responseData),
    replayed: true,
  };
}

export async function submitCustomerOrder(
  input: CreateOrderInput,
  rawIdempotencyKey: string,
  prismaClient: PrismaClient = getPrismaClient(),
): Promise<SubmitCustomerOrderResult> {
  const table = await prismaClient.restaurantTable.findUnique({
    where: { qrToken: input.qrToken },
    select: {
      id: true,
      tableNumber: true,
      isActive: true,
    },
  });

  if (!table) {
    throw new AppError("Table QR code not found.", "NOT_FOUND", 404);
  }

  if (!table.isActive) {
    throw new AppError(
      "This table is currently inactive and cannot accept orders.",
      "CONFLICT",
      409,
    );
  }

  const scopedKey = buildScopedOrderIdempotencyKey(table.id, rawIdempotencyKey);
  const requestHash = computeOrderRequestHash(table.id, input);

  const runTransaction = async (): Promise<SubmitCustomerOrderResult> => {
    return prismaClient.$transaction(async (tx) => {
      const now = new Date();
      const existingIdempotency = await tx.idempotencyRecord.findUnique({
        where: { idempotencyKey: scopedKey },
      });

      if (existingIdempotency) {
        if (existingIdempotency.expiresAt > now) {
          if (existingIdempotency.requestHash !== requestHash) {
            throw new AppError(
              "Idempotency-Key has already been used with a different order payload.",
              "CONFLICT",
              409,
            );
          }
          return {
            order: deserializeOrderFromIdempotency(
              existingIdempotency.responseData,
            ),
            replayed: true,
          };
        }

        await tx.idempotencyRecord.delete({
          where: { id: existingIdempotency.id },
        });
      }

      // Lock the table's OPEN session row so concurrent session closure cannot
      // race with order insertion.
      const openSessions = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id"
        FROM "table_sessions"
        WHERE "tableId" = ${table.id} AND "status" = 'OPEN'
        LIMIT 1
        FOR UPDATE
      `;

      const openSession = openSessions[0];
      if (!openSession) {
        throw new AppError(
          "This table does not have an open dining session. Please ask a staff member to open the table.",
          "CONFLICT",
          409,
        );
      }

      const productIds = input.items.map((item) => item.productId);
      const products = await tx.product.findMany({
        where: { id: { in: productIds } },
        select: {
          id: true,
          name: true,
          price: true,
          isActive: true,
          isAvailable: true,
          category: { select: { isActive: true } },
        },
      });

      const productById = new Map(products.map((p) => [p.id, p]));

      let totalDecimal = new Prisma.Decimal(0);
      const preparedItems = input.items.map((item) => {
        const product = productById.get(item.productId);
        if (!product) {
          throw new AppError(
            "One or more requested products were not found.",
            "NOT_FOUND",
            404,
          );
        }

        if (!product.isActive || !product.category.isActive) {
          throw new AppError(
            `Product "${product.name}" is not available in the active menu.`,
            "CONFLICT",
            409,
          );
        }

        if (!product.isAvailable) {
          throw new AppError(
            `Product "${product.name}" is currently out of stock.`,
            "CONFLICT",
            409,
          );
        }

        const unitPrice = new Prisma.Decimal(product.price);
        const lineTotal = unitPrice.mul(item.quantity);
        totalDecimal = totalDecimal.add(lineTotal);

        return {
          productId: product.id,
          productNameSnapshot: product.name,
          unitPriceSnapshot: unitPrice,
          quantity: item.quantity,
          lineTotal,
        };
      });

      const orderNumber = generateOrderNumber(now);
      const trackingToken = generateTrackingToken();
      const trackingTokenHash = hashTrackingToken(trackingToken);

      const createdOrder = await tx.order.create({
        data: {
          tableSessionId: openSession.id,
          orderNumber,
          trackingTokenHash,
          status: "RECEIVED",
          notes: input.notes ?? null,
          items: {
            create: preparedItems,
          },
        },
        include: {
          items: {
            orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          },
        },
      });

      const orderDto: CustomerOrderDto = {
        orderNumber: createdOrder.orderNumber,
        tableNumber: table.tableNumber,
        status: createdOrder.status,
        notes: createdOrder.notes,
        items: createdOrder.items.map((item) => ({
          productName: item.productNameSnapshot,
          quantity: item.quantity,
          unitPrice: item.unitPriceSnapshot.toFixed(2),
          lineTotal: item.lineTotal.toFixed(2),
        })),
        totalAmount: totalDecimal.toFixed(2),
        createdAt: createdOrder.createdAt.toISOString(),
        trackingToken,
      };

      await tx.idempotencyRecord.create({
        data: {
          idempotencyKey: scopedKey,
          requestHash,
          responseData: serializeOrderForIdempotency(orderDto),
          expiresAt: new Date(now.getTime() + ORDER_IDEMPOTENCY_TTL_MS),
        },
      });

      return {
        order: orderDto,
        replayed: false,
      };
    });
  };

  try {
    return await runTransaction();
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      const concurrent = await resolveIdempotencyReplayOrConflict(
        scopedKey,
        requestHash,
        prismaClient,
      );
      if (concurrent) {
        return concurrent;
      }
      // Retry once in the rare event of an orderNumber collision
      return await runTransaction();
    }
    throw error;
  }
}
