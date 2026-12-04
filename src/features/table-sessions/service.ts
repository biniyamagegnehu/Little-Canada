import "server-only";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import type {
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  TableSessionStatus,
} from "@/generated/prisma/enums";
import { getPrismaClient } from "@/lib/db/prisma";
import { AppError } from "@/lib/errors/app-error";
import type {
  ListTableSessionsQuery,
  OpenTableSessionInput,
} from "@/features/table-sessions/schemas";
import type {
  AdminTableSessionDetailDto,
  AdminTableSessionSummaryDto,
  PaginatedTableSessionsResult,
  SessionPaymentSummaryDto,
} from "@/features/table-sessions/types";

function mapPayment(
  payment: {
    id: string;
    amount: Prisma.Decimal;
    method: PaymentMethod;
    status: PaymentStatus;
    reference: string | null;
    paidAt: Date | null;
    createdAt: Date;
  } | null,
): SessionPaymentSummaryDto | null {
  if (!payment) return null;
  return {
    id: payment.id,
    amount: payment.amount.toFixed(2),
    method: payment.method,
    status: payment.status,
    reference: payment.reference,
    paidAt: payment.paidAt ? payment.paidAt.toISOString() : null,
    createdAt: payment.createdAt.toISOString(),
  };
}

function mapSessionSummary(row: {
  id: string;
  tableId: string;
  status: TableSessionStatus;
  openedAt: Date;
  closedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  table: { tableNumber: string; isActive: boolean };
  openedBy: { id: string; name: string } | null;
  closedBy: { id: string; name: string } | null;
  payment: {
    id: string;
    amount: Prisma.Decimal;
    method: PaymentMethod;
    status: PaymentStatus;
    reference: string | null;
    paidAt: Date | null;
    createdAt: Date;
  } | null;
  _count: { orders: number };
}): AdminTableSessionSummaryDto {
  return {
    id: row.id,
    tableId: row.tableId,
    tableNumber: row.table.tableNumber,
    tableIsActive: row.table.isActive,
    status: row.status,
    openedAt: row.openedAt.toISOString(),
    closedAt: row.closedAt ? row.closedAt.toISOString() : null,
    openedBy: row.openedBy,
    closedBy: row.closedBy,
    orderCount: row._count.orders,
    payment: mapPayment(row.payment),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

const SESSION_SUMMARY_INCLUDE = {
  table: { select: { tableNumber: true, isActive: true } },
  openedBy: { select: { id: true, name: true } },
  closedBy: { select: { id: true, name: true } },
  payment: {
    select: {
      id: true,
      amount: true,
      method: true,
      status: true,
      reference: true,
      paidAt: true,
      createdAt: true,
    },
  },
  _count: { select: { orders: true } },
} as const;

export async function listTableSessions(
  query: ListTableSessionsQuery,
  prismaClient: PrismaClient = getPrismaClient(),
): Promise<PaginatedTableSessionsResult> {
  const where: Prisma.TableSessionWhereInput = {
    ...(query.status ? { status: query.status } : {}),
    ...(query.tableId ? { tableId: query.tableId } : {}),
    ...(query.search
      ? {
          table: {
            tableNumber: { contains: query.search, mode: "insensitive" },
          },
        }
      : {}),
  };

  const skip = (query.page - 1) * query.pageSize;

  const [total, rows] = await Promise.all([
    prismaClient.tableSession.count({ where }),
    prismaClient.tableSession.findMany({
      where,
      skip,
      take: query.pageSize,
      orderBy: [{ openedAt: query.sortOrder }, { id: "asc" }],
      include: SESSION_SUMMARY_INCLUDE,
    }),
  ]);

  return {
    items: rows.map(mapSessionSummary),
    pagination: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    },
  };
}

export async function getTableSessionById(
  id: string,
  prismaClient: PrismaClient = getPrismaClient(),
): Promise<AdminTableSessionDetailDto> {
  const row = await prismaClient.tableSession.findUnique({
    where: { id },
    include: {
      ...SESSION_SUMMARY_INCLUDE,
      orders: {
        orderBy: [{ createdAt: "asc" }],
        select: {
          id: true,
          orderNumber: true,
          status: true,
          notes: true,
          createdAt: true,
          servedAt: true,
          cancelledAt: true,
          _count: { select: { items: true } },
        },
      },
    },
  });

  if (!row) {
    throw new AppError("Table session not found.", "NOT_FOUND", 404);
  }

  return {
    ...mapSessionSummary(row),
    orders: row.orders.map((order) => ({
      id: order.id,
      orderNumber: order.orderNumber,
      status: order.status as OrderStatus,
      notes: order.notes,
      itemCount: order._count.items,
      createdAt: order.createdAt.toISOString(),
      servedAt: order.servedAt ? order.servedAt.toISOString() : null,
      cancelledAt: order.cancelledAt ? order.cancelledAt.toISOString() : null,
    })),
  };
}

export async function openTableSession(
  input: OpenTableSessionInput,
  staffUserId: string,
  prismaClient: PrismaClient = getPrismaClient(),
): Promise<AdminTableSessionSummaryDto> {
  try {
    return await prismaClient.$transaction(async (tx) => {
      const table = await tx.restaurantTable.findUnique({
        where: { id: input.tableId },
        select: { id: true, isActive: true },
      });

      if (!table) {
        throw new AppError("Table not found.", "NOT_FOUND", 404);
      }

      if (!table.isActive) {
        throw new AppError(
          "Cannot open a session for an inactive table.",
          "CONFLICT",
          409,
        );
      }

      const existingOpen = await tx.tableSession.findFirst({
        where: { tableId: table.id, status: "OPEN" },
        select: { id: true },
      });

      if (existingOpen) {
        throw new AppError(
          "This table already has an active session.",
          "CONFLICT",
          409,
        );
      }

      const created = await tx.tableSession.create({
        data: {
          tableId: table.id,
          status: "OPEN",
          openedById: staffUserId,
        },
        include: SESSION_SUMMARY_INCLUDE,
      });

      return mapSessionSummary(created);
    });
  } catch (error) {
    // PostgreSQL partial unique index (table_sessions_one_open_per_table_idx)
    // protects against concurrent open requests
    if (isUniqueConstraintError(error)) {
      throw new AppError(
        "This table already has an active session.",
        "CONFLICT",
        409,
      );
    }
    throw error;
  }
}

export async function closeTableSession(
  sessionId: string,
  staffUserId: string,
  prismaClient: PrismaClient = getPrismaClient(),
): Promise<AdminTableSessionDetailDto> {
  await prismaClient.$transaction(async (tx) => {
    // Lock the parent TableSession row first (consistent with submitCustomerOrder
    // and recordSessionPayment) so concurrent order submissions, payment recording,
    // and closure requests serialize cleanly without deadlocks.
    const lockedSessions = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT "id"
      FROM "table_sessions"
      WHERE "id" = ${sessionId}
      FOR UPDATE
    `;

    if (lockedSessions.length === 0) {
      throw new AppError("Table session not found.", "NOT_FOUND", 404);
    }

    const session = await tx.tableSession.findUnique({
      where: { id: sessionId },
      select: {
        id: true,
        tableId: true,
        status: true,
        orders: {
          select: { id: true, status: true },
        },
        payment: {
          select: { id: true, status: true, amount: true, method: true },
        },
      },
    });

    if (!session) {
      throw new AppError("Table session not found.", "NOT_FOUND", 404);
    }

    if (session.status === "CLOSED") {
      throw new AppError("Table session is already closed.", "CONFLICT", 409);
    }

    const unfinishedCount = session.orders.filter(
      (order) => order.status !== "SERVED" && order.status !== "CANCELLED",
    ).length;

    if (unfinishedCount > 0) {
      throw new AppError(
        `Cannot close table session while ${unfinishedCount} order(s) are not served or cancelled.`,
        "CONFLICT",
        409,
      );
    }

    if (!session.payment || session.payment.status !== "PAID") {
      throw new AppError(
        "Cannot close table session until full payment has been recorded.",
        "CONFLICT",
        409,
      );
    }

    const closedAt = new Date();

    // Conditional update ensures concurrent close requests cannot double-close
    const updated = await tx.tableSession.updateMany({
      where: { id: sessionId, status: "OPEN" },
      data: {
        status: "CLOSED",
        closedAt,
        closedById: staffUserId,
      },
    });

    if (updated.count === 0) {
      throw new AppError("Table session is already closed.", "CONFLICT", 409);
    }

    await tx.auditLog.create({
      data: {
        userId: staffUserId,
        action: "TABLE_SESSION_CLOSED",
        entityType: "TableSession",
        entityId: sessionId,
        metadata: {
          tableSessionId: sessionId,
          tableId: session.tableId,
          paymentId: session.payment.id,
          amount: session.payment.amount.toFixed(2),
          method: session.payment.method,
          closedAt: closedAt.toISOString(),
          staffUserId,
        },
      },
    });
  });

  return getTableSessionById(sessionId, prismaClient);
}
