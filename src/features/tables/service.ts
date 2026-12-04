import "server-only";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { getPrismaClient } from "@/lib/db/prisma";
import { AppError } from "@/lib/errors/app-error";
import {
  buildTableQrUrl,
  generatePublicQrToken,
} from "@/features/tables/qr";
import type {
  CreateTableInput,
  ListTablesQuery,
  UpdateTableInput,
} from "@/features/tables/schemas";
import type {
  AdminTableDto,
  PaginatedTablesResult,
  PublicTableVerificationDto,
} from "@/features/tables/types";

function mapTable(row: {
  id: string;
  tableNumber: string;
  qrToken: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  _count: { tableSessions: number };
}): AdminTableDto {
  return {
    id: row.id,
    tableNumber: row.tableNumber,
    qrToken: row.qrToken,
    qrUrl: buildTableQrUrl(row.qrToken),
    isActive: row.isActive,
    sessionCount: row._count.tableSessions,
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

// =============================================================================
// Admin / Staff Table Management (`TABLES_AND_SESSIONS`)
// =============================================================================

export async function listAdminTables(
  query: ListTablesQuery,
  prismaClient: PrismaClient = getPrismaClient(),
): Promise<PaginatedTablesResult> {
  const where: Prisma.RestaurantTableWhereInput = {
    ...(query.search
      ? { tableNumber: { contains: query.search, mode: "insensitive" } }
      : {}),
    ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
  };

  const skip = (query.page - 1) * query.pageSize;

  const [total, rows] = await Promise.all([
    prismaClient.restaurantTable.count({ where }),
    prismaClient.restaurantTable.findMany({
      where,
      skip,
      take: query.pageSize,
      orderBy: [{ tableNumber: "asc" }],
      include: { _count: { select: { tableSessions: true } } },
    }),
  ]);

  return {
    items: rows.map(mapTable),
    pagination: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    },
  };
}

export async function getAdminTableById(
  id: string,
  prismaClient: PrismaClient = getPrismaClient(),
): Promise<AdminTableDto> {
  const row = await prismaClient.restaurantTable.findUnique({
    where: { id },
    include: { _count: { select: { tableSessions: true } } },
  });

  if (!row) {
    throw new AppError("Table not found.", "NOT_FOUND", 404);
  }

  return mapTable(row);
}

export async function createTable(
  input: CreateTableInput,
  prismaClient: PrismaClient = getPrismaClient(),
): Promise<AdminTableDto> {
  const duplicate = await prismaClient.restaurantTable.findFirst({
    where: { tableNumber: { equals: input.tableNumber, mode: "insensitive" } },
    select: { id: true },
  });
  if (duplicate) {
    throw new AppError(
      "A table with this number or name already exists.",
      "CONFLICT",
      409,
    );
  }

  try {
    const created = await prismaClient.restaurantTable.create({
      data: {
        tableNumber: input.tableNumber,
        qrToken: generatePublicQrToken(),
        isActive: input.isActive,
      },
      include: { _count: { select: { tableSessions: true } } },
    });
    return mapTable(created);
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new AppError(
        "A table with this number or QR identifier already exists.",
        "CONFLICT",
        409,
      );
    }
    throw error;
  }
}

export async function updateTable(
  id: string,
  input: UpdateTableInput,
  prismaClient: PrismaClient = getPrismaClient(),
): Promise<AdminTableDto> {
  try {
    return await prismaClient.$transaction(async (tx) => {
      const existing = await tx.restaurantTable.findUnique({
        where: { id },
        select: { id: true },
      });
      if (!existing) {
        throw new AppError("Table not found.", "NOT_FOUND", 404);
      }

      if (input.tableNumber !== undefined) {
        const duplicate = await tx.restaurantTable.findFirst({
          where: {
            id: { not: id },
            tableNumber: { equals: input.tableNumber, mode: "insensitive" },
          },
          select: { id: true },
        });
        if (duplicate) {
          throw new AppError(
            "A table with this number or name already exists.",
            "CONFLICT",
            409,
          );
        }
      }

      // Note: qrToken is never modified during ordinary table updates
      const updated = await tx.restaurantTable.update({
        where: { id },
        data: {
          ...(input.tableNumber !== undefined
            ? { tableNumber: input.tableNumber }
            : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        },
        include: { _count: { select: { tableSessions: true } } },
      });

      return mapTable(updated);
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new AppError(
        "A table with this number or name already exists.",
        "CONFLICT",
        409,
      );
    }
    throw error;
  }
}

export async function deleteTable(
  id: string,
  prismaClient: PrismaClient = getPrismaClient(),
): Promise<{ id: string; deleted: true }> {
  return prismaClient.$transaction(async (tx) => {
    const existing = await tx.restaurantTable.findUnique({
      where: { id },
      select: { id: true, _count: { select: { tableSessions: true } } },
    });

    if (!existing) {
      throw new AppError("Table not found.", "NOT_FOUND", 404);
    }

    if (existing._count.tableSessions > 0) {
      throw new AppError(
        "Cannot delete table with existing session history. Deactivate the table instead.",
        "CONFLICT",
        409,
      );
    }

    await tx.restaurantTable.delete({ where: { id } });
    return { id, deleted: true };
  });
}

// =============================================================================
// Public QR Verification (Unauthenticated, Read-Only)
// =============================================================================

export async function verifyPublicTable(
  qrToken: string,
  prismaClient: PrismaClient = getPrismaClient(),
): Promise<PublicTableVerificationDto> {
  const table = await prismaClient.restaurantTable.findUnique({
    where: { qrToken },
    select: {
      tableNumber: true,
      isActive: true,
      tableSessions: {
        where: { status: "OPEN" },
        take: 1,
        select: { status: true },
      },
    },
  });

  if (!table) {
    throw new AppError("Table QR code not found.", "NOT_FOUND", 404);
  }

  if (!table.isActive) {
    return {
      tableNumber: table.tableNumber,
      isActive: false,
      hasOpenSession: false,
      canOrder: false,
      canProceed: false,
      status: "INACTIVE",
      message: "This table is currently inactive. Ordering is unavailable.",
    };
  }

  const hasOpenSession = table.tableSessions.length > 0;
  if (!hasOpenSession) {
    return {
      tableNumber: table.tableNumber,
      isActive: true,
      hasOpenSession: false,
      canOrder: false,
      canProceed: false,
      status: "NO_OPEN_SESSION",
      message:
        "No active dining session for this table. Please ask a staff member to open a session.",
    };
  }

  return {
    tableNumber: table.tableNumber,
    isActive: true,
    hasOpenSession: true,
    canOrder: true,
    canProceed: true,
    status: "AVAILABLE",
    message: "Table is ready for ordering.",
  };
}
