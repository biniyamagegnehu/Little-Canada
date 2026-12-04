import "server-only";
import { createHash } from "node:crypto";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import type {
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  TableSessionStatus,
} from "@/generated/prisma/enums";
import { getPrismaClient } from "@/lib/db/prisma";
import { AppError } from "@/lib/errors/app-error";
import type { RecordPaymentInput } from "@/features/payments/schemas";
import type {
  BillOrderDto,
  RecordedPaymentDto,
  RecordSessionPaymentResult,
  SessionBillSummaryDto,
} from "@/features/payments/types";

const PAYMENT_IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;

type DbClient = PrismaClient | Prisma.TransactionClient;

interface StoredPaymentIdempotencyData {
  payment: RecordedPaymentDto;
  bill: SessionBillSummaryDto;
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

function buildScopedPaymentIdempotencyKey(
  sessionId: string,
  rawIdempotencyKey: string,
): string {
  return `payment:${sessionId}:${rawIdempotencyKey}`;
}

function computePaymentRequestHash(
  sessionId: string,
  input: RecordPaymentInput,
): string {
  const canonicalPayload = JSON.stringify({
    sessionId,
    method: input.method,
    reference: input.reference ?? null,
  });
  return createHash("sha256").update(canonicalPayload).digest("hex");
}

function mapRecordedPayment(payment: {
  id: string;
  tableSessionId: string;
  amount: Prisma.Decimal;
  method: PaymentMethod;
  status: PaymentStatus;
  reference: string | null;
  paidAt: Date | null;
  createdAt: Date;
  recordedBy: { id: string; name: string };
}): RecordedPaymentDto {
  return {
    id: payment.id,
    tableSessionId: payment.tableSessionId,
    amount: payment.amount.toFixed(2),
    method: payment.method,
    status: payment.status,
    reference: payment.reference,
    recordedBy: {
      id: payment.recordedBy.id,
      name: payment.recordedBy.name,
    },
    paidAt: payment.paidAt ? payment.paidAt.toISOString() : null,
    createdAt: payment.createdAt.toISOString(),
  };
}

interface RawOrderRow {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  notes: string | null;
  createdAt: Date;
  servedAt: Date | null;
  cancelledAt: Date | null;
  items: Array<{
    id: string;
    productNameSnapshot: string;
    unitPriceSnapshot: Prisma.Decimal;
    quantity: number;
    lineTotal: Prisma.Decimal;
  }>;
}

export interface CalculatedBillTotals {
  orders: BillOrderDto[];
  payableOrderCount: number;
  cancelledOrderCount: number;
  unfinishedOrderCount: number;
  totalDecimal: Prisma.Decimal;
}

/**
 * Pure decimal calculation of an authoritative session bill from persisted
 * `Order` and `OrderItem` snapshot rows. Never uses floating-point arithmetic
 * or current catalog prices.
 */
export function calculateSessionBillFromOrders(
  rawOrders: readonly RawOrderRow[],
): CalculatedBillTotals {
  let totalDecimal = new Prisma.Decimal(0);
  let payableOrderCount = 0;
  let cancelledOrderCount = 0;
  let unfinishedOrderCount = 0;

  const orders: BillOrderDto[] = rawOrders.map((order) => {
    let orderTotal = new Prisma.Decimal(0);
    const items = order.items.map((item) => {
      const unitPrice = new Prisma.Decimal(item.unitPriceSnapshot);
      const lineTotal = new Prisma.Decimal(item.lineTotal);
      orderTotal = orderTotal.add(lineTotal);

      return {
        id: item.id,
        productName: item.productNameSnapshot,
        quantity: item.quantity,
        unitPrice: unitPrice.toFixed(2),
        lineTotal: lineTotal.toFixed(2),
      };
    });

    const includedInBill = order.status !== "CANCELLED";
    if (includedInBill) {
      payableOrderCount += 1;
      totalDecimal = totalDecimal.add(orderTotal);
    } else {
      cancelledOrderCount += 1;
    }

    if (order.status !== "SERVED" && order.status !== "CANCELLED") {
      unfinishedOrderCount += 1;
    }

    return {
      id: order.id,
      orderNumber: order.orderNumber,
      status: order.status,
      notes: order.notes,
      itemCount: items.length,
      totalAmount: orderTotal.toFixed(2),
      includedInBill,
      items,
      createdAt: order.createdAt.toISOString(),
      servedAt: order.servedAt ? order.servedAt.toISOString() : null,
      cancelledAt: order.cancelledAt ? order.cancelledAt.toISOString() : null,
    };
  });

  return {
    orders,
    payableOrderCount,
    cancelledOrderCount,
    unfinishedOrderCount,
    totalDecimal,
  };
}

function buildSessionBillDto(
  session: {
    id: string;
    tableId: string;
    status: TableSessionStatus;
    openedAt: Date;
    closedAt: Date | null;
    table: { tableNumber: string; isActive: boolean };
  },
  calculated: CalculatedBillTotals,
  payment: RecordedPaymentDto | null,
): SessionBillSummaryDto {
  const paymentStatus: PaymentStatus | "UNPAID" = payment
    ? payment.status
    : "UNPAID";

  return {
    tableSessionId: session.id,
    tableId: session.tableId,
    tableNumber: session.table.tableNumber,
    tableIsActive: session.table.isActive,
    sessionStatus: session.status,
    openedAt: session.openedAt.toISOString(),
    closedAt: session.closedAt ? session.closedAt.toISOString() : null,
    orders: calculated.orders,
    payableOrderCount: calculated.payableOrderCount,
    cancelledOrderCount: calculated.cancelledOrderCount,
    unfinishedOrderCount: calculated.unfinishedOrderCount,
    totalAmountDue: calculated.totalDecimal.toFixed(2),
    paymentStatus,
    canRecordPayment:
      session.status === "OPEN" &&
      payment === null &&
      calculated.totalDecimal.gt(0),
    canCloseSession:
      session.status === "OPEN" &&
      calculated.unfinishedOrderCount === 0 &&
      payment?.status === "PAID",
    payment,
  };
}

async function fetchSessionOrdersForBill(
  db: DbClient,
  sessionId: string,
): Promise<RawOrderRow[]> {
  return db.order.findMany({
    where: { tableSessionId: sessionId },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: {
      id: true,
      orderNumber: true,
      status: true,
      notes: true,
      createdAt: true,
      servedAt: true,
      cancelledAt: true,
      items: {
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: {
          id: true,
          productNameSnapshot: true,
          unitPriceSnapshot: true,
          quantity: true,
          lineTotal: true,
        },
      },
    },
  });
}

/**
 * Retrieves the authoritative itemized bill and recorded payment state for a
 * table session without exposing tracking tokens or internal credentials.
 */
export async function getSessionPaymentAndBill(
  sessionId: string,
  prismaClient: PrismaClient = getPrismaClient(),
): Promise<SessionBillSummaryDto> {
  const session = await prismaClient.tableSession.findUnique({
    where: { id: sessionId },
    select: {
      id: true,
      tableId: true,
      status: true,
      openedAt: true,
      closedAt: true,
      table: {
        select: {
          tableNumber: true,
          isActive: true,
        },
      },
      payment: {
        select: {
          id: true,
          tableSessionId: true,
          amount: true,
          method: true,
          status: true,
          reference: true,
          paidAt: true,
          createdAt: true,
          recordedBy: {
            select: {
              id: true,
              name: true,
            },
          },
        },
      },
    },
  });

  if (!session) {
    throw new AppError("Table session not found.", "NOT_FOUND", 404);
  }

  const rawOrders = await fetchSessionOrdersForBill(prismaClient, sessionId);
  const calculated = calculateSessionBillFromOrders(rawOrders);
  const payment = session.payment ? mapRecordedPayment(session.payment) : null;

  return buildSessionBillDto(session, calculated, payment);
}

async function resolvePaymentIdempotencyReplayOrConflict(
  scopedKey: string,
  requestHash: string,
  prismaClient: PrismaClient,
): Promise<RecordSessionPaymentResult | null> {
  const existing = await prismaClient.idempotencyRecord.findUnique({
    where: { idempotencyKey: scopedKey },
  });

  if (!existing || existing.expiresAt <= new Date()) {
    return null;
  }

  if (existing.requestHash !== requestHash) {
    throw new AppError(
      "Idempotency-Key has already been used with a different payment payload.",
      "CONFLICT",
      409,
    );
  }

  const stored = existing.responseData as unknown as StoredPaymentIdempotencyData;
  return {
    payment: stored.payment,
    bill: stored.bill,
    replayed: true,
  };
}

/**
 * Atomically calculates the authoritative session bill on the server and records
 * a single full `PAID` payment for an `OPEN` table session.
 */
export async function recordSessionPayment(
  sessionId: string,
  input: RecordPaymentInput,
  staffUserId: string,
  rawIdempotencyKey?: string,
  prismaClient: PrismaClient = getPrismaClient(),
): Promise<RecordSessionPaymentResult> {
  const scopedKey = rawIdempotencyKey
    ? buildScopedPaymentIdempotencyKey(sessionId, rawIdempotencyKey)
    : null;
  const requestHash = scopedKey
    ? computePaymentRequestHash(sessionId, input)
    : null;

  try {
    return await prismaClient.$transaction(async (tx) => {
      const now = new Date();

      if (scopedKey && requestHash) {
        const existingIdempotency = await tx.idempotencyRecord.findUnique({
          where: { idempotencyKey: scopedKey },
        });

        if (existingIdempotency) {
          if (existingIdempotency.expiresAt > now) {
            if (existingIdempotency.requestHash !== requestHash) {
              throw new AppError(
                "Idempotency-Key has already been used with a different payment payload.",
                "CONFLICT",
                409,
              );
            }

            const stored =
              existingIdempotency.responseData as unknown as StoredPaymentIdempotencyData;
            return {
              payment: stored.payment,
              bill: stored.bill,
              replayed: true,
            };
          }

          await tx.idempotencyRecord.delete({
            where: { id: existingIdempotency.id },
          });
        }
      }

      // Lock the parent TableSession row first (consistent with submitCustomerOrder
      // and closeTableSession) to serialize concurrent order creation, payment
      // recording, and session closure without deadlocks.
      const lockedSessions = await tx.$queryRaw<
        Array<{ id: string; tableId: string; status: TableSessionStatus }>
      >`
        SELECT "id", "tableId", "status"
        FROM "table_sessions"
        WHERE "id" = ${sessionId}
        FOR UPDATE
      `;

      const lockedSession = lockedSessions[0];
      if (!lockedSession) {
        throw new AppError("Table session not found.", "NOT_FOUND", 404);
      }

      if (lockedSession.status !== "OPEN") {
        throw new AppError(
          "Cannot record payment for a closed table session.",
          "CONFLICT",
          409,
        );
      }

      const existingPayment = await tx.payment.findUnique({
        where: { tableSessionId: sessionId },
        select: { id: true, status: true },
      });

      if (existingPayment) {
        throw new AppError(
          "A payment has already been recorded for this table session.",
          "CONFLICT",
          409,
        );
      }

      const rawOrders = await fetchSessionOrdersForBill(tx, sessionId);
      const calculated = calculateSessionBillFromOrders(rawOrders);

      if (calculated.totalDecimal.lte(0)) {
        throw new AppError(
          "Cannot record payment for a session with no payable orders (total amount due is $0.00).",
          "CONFLICT",
          409,
        );
      }

      const createdPayment = await tx.payment.create({
        data: {
          tableSessionId: sessionId,
          amount: calculated.totalDecimal,
          method: input.method,
          status: "PAID",
          reference: input.reference ?? null,
          recordedById: staffUserId,
          paidAt: now,
        },
        select: {
          id: true,
          tableSessionId: true,
          amount: true,
          method: true,
          status: true,
          reference: true,
          paidAt: true,
          createdAt: true,
          recordedBy: {
            select: {
              id: true,
              name: true,
            },
          },
        },
      });

      await tx.auditLog.create({
        data: {
          userId: staffUserId,
          action: "PAYMENT_RECORDED",
          entityType: "Payment",
          entityId: createdPayment.id,
          metadata: {
            tableSessionId: sessionId,
            tableId: lockedSession.tableId,
            paymentId: createdPayment.id,
            amount: createdPayment.amount.toFixed(2),
            method: createdPayment.method,
            status: createdPayment.status,
            ...(createdPayment.reference
              ? { reference: createdPayment.reference }
              : {}),
            staffUserId,
          },
        },
      });

      const sessionMeta = await tx.tableSession.findUnique({
        where: { id: sessionId },
        select: {
          id: true,
          tableId: true,
          status: true,
          openedAt: true,
          closedAt: true,
          table: {
            select: {
              tableNumber: true,
              isActive: true,
            },
          },
        },
      });

      if (!sessionMeta) {
        throw new AppError("Table session not found.", "NOT_FOUND", 404);
      }

      const paymentDto = mapRecordedPayment(createdPayment);
      const billDto = buildSessionBillDto(sessionMeta, calculated, paymentDto);

      if (scopedKey && requestHash) {
        const storedPayload: StoredPaymentIdempotencyData = {
          payment: paymentDto,
          bill: billDto,
        };

        await tx.idempotencyRecord.create({
          data: {
            idempotencyKey: scopedKey,
            requestHash,
            responseData: storedPayload as unknown as Prisma.InputJsonValue,
            expiresAt: new Date(now.getTime() + PAYMENT_IDEMPOTENCY_TTL_MS),
          },
        });
      }

      return {
        payment: paymentDto,
        bill: billDto,
        replayed: false,
      };
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      if (scopedKey && requestHash) {
        const concurrent = await resolvePaymentIdempotencyReplayOrConflict(
          scopedKey,
          requestHash,
          prismaClient,
        );
        if (concurrent) {
          return concurrent;
        }
      }

      throw new AppError(
        "A payment has already been recorded for this table session.",
        "CONFLICT",
        409,
      );
    }

    throw error;
  }
}
