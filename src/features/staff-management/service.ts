import "server-only";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { AppError } from "@/lib/errors/app-error";
import { getPrismaClient } from "@/lib/db/prisma";
import { hashPassword } from "@/features/auth/password";
import { revokeAllUserSessions } from "@/features/auth/session";
import type {
  CreateStaffInput,
  ListStaffQueryInput,
  UpdateStaffInput,
} from "@/features/staff-management/schemas";
import type {
  AdminStaffListResponse,
  AdminStaffMemberDto,
  ManageableStaffRole,
} from "@/features/staff-management/types";

const STAFF_SELECT = {
  id: true,
  name: true,
  email: true,
  role: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} as const;

const MANAGEABLE_ROLES: ManageableStaffRole[] = ["STAFF", "KITCHEN"];

function toStaffDto(row: {
  id: string;
  name: string;
  email: string;
  role: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}): AdminStaffMemberDto {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role as ManageableStaffRole,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "P2002"
  );
}

async function getManageableUserOrThrow(
  id: string,
  prismaClient: PrismaClient,
) {
  const user = await prismaClient.user.findUnique({
    where: { id },
    select: STAFF_SELECT,
  });

  if (!user) {
    throw new AppError("Staff account not found.", "NOT_FOUND", 404);
  }

  if (user.role === "ADMIN") {
    throw new AppError(
      "ADMIN accounts cannot be managed through staff management.",
      "FORBIDDEN",
      403,
    );
  }

  return user;
}

export async function listAdminStaff(
  query: ListStaffQueryInput,
  prismaClient: PrismaClient = getPrismaClient(),
): Promise<AdminStaffListResponse> {
  const where: Prisma.UserWhereInput = {
    role:
      query.role === "all"
        ? { in: MANAGEABLE_ROLES }
        : query.role,
  };

  if (query.isActive !== "all") {
    where.isActive = query.isActive === "true";
  }

  if (query.search.length > 0) {
    where.OR = [
      { name: { contains: query.search, mode: "insensitive" } },
      { email: { contains: query.search, mode: "insensitive" } },
    ];
  }

  const skip = (query.page - 1) * query.pageSize;

  const [rows, filteredTotal, statsGroups] = await Promise.all([
    prismaClient.user.findMany({
      where,
      select: STAFF_SELECT,
      orderBy: [{ createdAt: "desc" }],
      skip,
      take: query.pageSize,
    }),
    prismaClient.user.count({ where }),
    prismaClient.user.groupBy({
      by: ["role", "isActive"],
      where: { role: { in: MANAGEABLE_ROLES } },
      _count: { _all: true },
    }),
  ]);

  let total = 0;
  let active = 0;
  let staffCount = 0;
  let kitchenCount = 0;

  for (const group of statsGroups) {
    const count = group._count._all;
    total += count;
    if (group.isActive) {
      active += count;
    }
    if (group.role === "STAFF") {
      staffCount += count;
    } else if (group.role === "KITCHEN") {
      kitchenCount += count;
    }
  }

  return {
    items: rows.map(toStaffDto),
    stats: {
      total,
      active,
      inactive: total - active,
      staffCount,
      kitchenCount,
    },
    pagination: {
      page: query.page,
      pageSize: query.pageSize,
      total: filteredTotal,
      totalPages: Math.max(1, Math.ceil(filteredTotal / query.pageSize)),
    },
  };
}

export async function getAdminStaffById(
  id: string,
  prismaClient: PrismaClient = getPrismaClient(),
): Promise<AdminStaffMemberDto> {
  const user = await getManageableUserOrThrow(id, prismaClient);
  return toStaffDto(user);
}

export async function createAdminStaff(
  input: CreateStaffInput,
  actorUserId: string,
  prismaClient: PrismaClient = getPrismaClient(),
): Promise<AdminStaffMemberDto> {
  const existing = await prismaClient.user.findUnique({
    where: { email: input.email },
    select: { id: true },
  });

  if (existing) {
    throw new AppError(
      "An account with this email address already exists.",
      "CONFLICT",
      409,
    );
  }

  const passwordHash = await hashPassword(input.password);

  try {
    const created = await prismaClient.user.create({
      data: {
        name: input.name,
        email: input.email,
        passwordHash,
        role: input.role,
        isActive: true,
      },
      select: STAFF_SELECT,
    });

    await prismaClient.auditLog.create({
      data: {
        userId: actorUserId,
        action: "STAFF_ACCOUNT_CREATED",
        entityType: "User",
        entityId: created.id,
        metadata: { email: created.email, role: created.role },
      },
    });

    return toStaffDto(created);
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new AppError(
        "An account with this email address already exists.",
        "CONFLICT",
        409,
      );
    }
    throw error;
  }
}

export async function updateAdminStaff(
  id: string,
  input: UpdateStaffInput,
  actorUserId: string,
  prismaClient: PrismaClient = getPrismaClient(),
): Promise<AdminStaffMemberDto> {
  const current = await getManageableUserOrThrow(id, prismaClient);

  if (input.email !== undefined && input.email !== current.email) {
    const conflict = await prismaClient.user.findUnique({
      where: { email: input.email },
      select: { id: true },
    });
    if (conflict && conflict.id !== id) {
      throw new AppError(
        "An account with this email address already exists.",
        "CONFLICT",
        409,
      );
    }
  }

  const roleChanged =
    input.role !== undefined && input.role !== current.role;

  try {
    const updated = await prismaClient.user.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.email !== undefined ? { email: input.email } : {}),
        ...(input.role !== undefined ? { role: input.role } : {}),
      },
      select: STAFF_SELECT,
    });

    if (roleChanged) {
      await revokeAllUserSessions(id, prismaClient);
    }

    await prismaClient.auditLog.create({
      data: {
        userId: actorUserId,
        action: "STAFF_ACCOUNT_UPDATED",
        entityType: "User",
        entityId: updated.id,
        metadata: {
          previousRole: current.role,
          newRole: updated.role,
          roleChanged,
          email: updated.email,
        },
      },
    });

    return toStaffDto(updated);
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new AppError(
        "An account with this email address already exists.",
        "CONFLICT",
        409,
      );
    }
    throw error;
  }
}

export async function setAdminStaffStatus(
  id: string,
  isActive: boolean,
  actorUserId: string,
  prismaClient: PrismaClient = getPrismaClient(),
): Promise<{ staff: AdminStaffMemberDto; revokedSessions: number }> {
  if (id === actorUserId && !isActive) {
    throw new AppError(
      "You cannot deactivate your own account.",
      "BAD_REQUEST",
      400,
    );
  }

  await getManageableUserOrThrow(id, prismaClient);

  const updated = await prismaClient.user.update({
    where: { id },
    data: { isActive },
    select: STAFF_SELECT,
  });

  const revokedSessions = !isActive
    ? await revokeAllUserSessions(id, prismaClient)
    : 0;

  await prismaClient.auditLog.create({
    data: {
      userId: actorUserId,
      action: isActive
        ? "STAFF_ACCOUNT_ACTIVATED"
        : "STAFF_ACCOUNT_DEACTIVATED",
      entityType: "User",
      entityId: updated.id,
      metadata: { email: updated.email, revokedSessions },
    },
  });

  return { staff: toStaffDto(updated), revokedSessions };
}

export async function resetAdminStaffPassword(
  id: string,
  newPassword: string,
  actorUserId: string,
  prismaClient: PrismaClient = getPrismaClient(),
): Promise<{ staff: AdminStaffMemberDto; revokedSessions: number }> {
  const existing = await getManageableUserOrThrow(id, prismaClient);
  const passwordHash = await hashPassword(newPassword);

  const updated = await prismaClient.user.update({
    where: { id },
    data: { passwordHash },
    select: STAFF_SELECT,
  });

  const revokedSessions = await revokeAllUserSessions(id, prismaClient);

  await prismaClient.auditLog.create({
    data: {
      userId: actorUserId,
      action: "STAFF_PASSWORD_RESET",
      entityType: "User",
      entityId: updated.id,
      metadata: { email: existing.email, revokedSessions },
    },
  });

  return { staff: toStaffDto(updated), revokedSessions };
}
