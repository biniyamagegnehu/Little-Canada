import "server-only";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import type { OrderStatus } from "@/generated/prisma/enums";
import { getPrismaClient } from "@/lib/db/prisma";
import { AppError } from "@/lib/errors/app-error";
import type {
  ListKitchenOrdersQuery,
  UpdateOrderStatusInput,
} from "@/features/orders/schemas";
import {
  ACTIVE_KITCHEN_STATUSES,
  isValidOrderStatusTransition,
} from "@/features/orders/status-transitions";
import { hashTrackingToken } from "@/features/orders/tracking";
import type {
  CustomerOrderTrackingDto,
  KitchenOrderDto,
  PaginatedKitchenOrdersResult,
} from "@/features/orders/types";

const KITCHEN_ORDER_SELECT = {
  id: true,
  orderNumber: true,
  status: true,
  notes: true,
  createdAt: true,
  updatedAt: true,
  servedAt: true,
  cancelledAt: true,
  tableSession: {
    select: {
      table: {
        select: {
          tableNumber: true,
        },
      },
    },
  },
  items: {
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: {
      productNameSnapshot: true,
      quantity: true,
    },
  },
} satisfies Prisma.OrderSelect;

function mapKitchenOrder(row: {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
  servedAt: Date | null;
  cancelledAt: Date | null;
  tableSession: { table: { tableNumber: string } };
  items: Array<{ productNameSnapshot: string; quantity: number }>;
}): KitchenOrderDto {
  return {
    id: row.id,
    orderNumber: row.orderNumber,
    tableNumber: row.tableSession.table.tableNumber,
    status: row.status,
    notes: row.notes,
    items: row.items.map((item) => ({
      productName: item.productNameSnapshot,
      quantity: item.quantity,
    })),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    servedAt: row.servedAt ? row.servedAt.toISOString() : null,
    cancelledAt: row.cancelledAt ? row.cancelledAt.toISOString() : null,
  };
}

// =============================================================================
// Public Customer Order Tracking (Unauthenticated)
// =============================================================================

export async function trackCustomerOrderByToken(
  rawToken: string,
  prismaClient: PrismaClient = getPrismaClient(),
): Promise<CustomerOrderTrackingDto> {
  const trackingTokenHash = hashTrackingToken(rawToken);

  const row = await prismaClient.order.findUnique({
    where: { trackingTokenHash },
    select: {
      orderNumber: true,
      status: true,
      createdAt: true,
      updatedAt: true,
      servedAt: true,
      cancelledAt: true,
      tableSession: {
        select: {
          table: {
            select: {
              tableNumber: true,
            },
          },
        },
      },
      items: {
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: {
          productNameSnapshot: true,
          quantity: true,
          lineTotal: true,
        },
      },
    },
  });

  if (!row) {
    throw new AppError("Order not found.", "NOT_FOUND", 404);
  }

  let totalDecimal = new Prisma.Decimal(0);
  for (const item of row.items) {
    totalDecimal = totalDecimal.add(item.lineTotal);
  }

  return {
    orderNumber: row.orderNumber,
    tableNumber: row.tableSession.table.tableNumber,
    status: row.status,
    items: row.items.map((item) => ({
      productName: item.productNameSnapshot,
      quantity: item.quantity,
    })),
    totalAmount: totalDecimal.toFixed(2),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    servedAt: row.servedAt ? row.servedAt.toISOString() : null,
    cancelledAt: row.cancelledAt ? row.cancelledAt.toISOString() : null,
  };
}

// =============================================================================
// Kitchen Orders Listing (`ORDERS_VIEW`)
// =============================================================================

export async function listKitchenOrders(
  query: ListKitchenOrdersQuery,
  prismaClient: PrismaClient = getPrismaClient(),
): Promise<PaginatedKitchenOrdersResult> {
  const statusFilter: Prisma.OrderWhereInput =
    query.status === "ACTIVE"
      ? { status: { in: [...ACTIVE_KITCHEN_STATUSES] } }
      : query.status === "ALL"
        ? {}
        : { status: query.status };

  const tableFilter: Prisma.TableSessionWhereInput = {
    ...(query.tableId ? { tableId: query.tableId } : {}),
    ...(query.tableNumber
      ? {
          table: {
            tableNumber: {
              contains: query.tableNumber,
              mode: "insensitive",
            },
          },
        }
      : {}),
  };

  const where: Prisma.OrderWhereInput = {
    ...statusFilter,
    ...(Object.keys(tableFilter).length > 0
      ? { tableSession: tableFilter }
      : {}),
    ...(query.updatedAfter
      ? { updatedAt: { gt: new Date(query.updatedAfter) } }
      : {}),
  };

  const skip = (query.page - 1) * query.limit;
  const serverTime = new Date().toISOString();

  // Incremental delta polls (`updatedAfter`) do not need a total count scan.
  if (query.updatedAfter) {
    const rows = await prismaClient.order.findMany({
      where,
      skip,
      take: query.limit,
      orderBy: [{ createdAt: query.sort }, { id: "asc" }],
      select: KITCHEN_ORDER_SELECT,
    });

    return {
      items: rows.map(mapKitchenOrder),
      pagination: {
        page: query.page,
        limit: query.limit,
        total: rows.length,
        totalPages: 1,
      },
      serverTime,
    };
  }

  const [total, rows] = await Promise.all([
    prismaClient.order.count({ where }),
    prismaClient.order.findMany({
      where,
      skip,
      take: query.limit,
      orderBy: [{ createdAt: query.sort }, { id: "asc" }],
      select: KITCHEN_ORDER_SELECT,
    }),
  ]);

  return {
    items: rows.map(mapKitchenOrder),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
    serverTime,
  };
}

// =============================================================================
// Kitchen Order Status Transition (`KITCHEN_OPERATIONS`)
// =============================================================================

export async function updateKitchenOrderStatus(
  orderId: string,
  input: UpdateOrderStatusInput,
  staffUserId: string,
  prismaClient: PrismaClient = getPrismaClient(),
): Promise<KitchenOrderDto> {
  return prismaClient.$transaction(async (tx) => {
    const existing = await tx.order.findUnique({
      where: { id: orderId },
      select: { id: true, status: true },
    });

    if (!existing) {
      throw new AppError("Order not found.", "NOT_FOUND", 404);
    }

    if (!isValidOrderStatusTransition(existing.status, input.status)) {
      throw new AppError(
        `Cannot transition order from ${existing.status} to ${input.status}.`,
        "CONFLICT",
        409,
      );
    }

    const now = new Date();
    const updated = await tx.order.updateMany({
      where: {
        id: orderId,
        status: existing.status,
      },
      data: {
        status: input.status,
        ...(input.status === "SERVED" ? { servedAt: now } : {}),
        ...(input.status === "CANCELLED" ? { cancelledAt: now } : {}),
      },
    });

    if (updated.count === 0) {
      throw new AppError(
        "Order status was updated by another device. Please refresh and try again.",
        "CONFLICT",
        409,
      );
    }

    await tx.auditLog.create({
      data: {
        userId: staffUserId,
        action:
          input.status === "CANCELLED"
            ? "ORDER_CANCELLED"
            : "ORDER_STATUS_UPDATED",
        entityType: "Order",
        entityId: orderId,
        metadata: {
          fromStatus: existing.status,
          toStatus: input.status,
          ...(input.reason ? { reason: input.reason } : {}),
        },
      },
    });

    const refreshed = await tx.order.findUnique({
      where: { id: orderId },
      select: KITCHEN_ORDER_SELECT,
    });

    if (!refreshed) {
      throw new AppError("Order not found.", "NOT_FOUND", 404);
    }

    return mapKitchenOrder(refreshed);
  });
}
