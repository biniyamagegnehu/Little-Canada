import "server-only";
import type { PrismaClient } from "@/generated/prisma/client";
import type { UserRole } from "@/generated/prisma/enums";
import { getPrismaClient } from "@/lib/db/prisma";
import { getCurrentUser, hasRole } from "@/features/auth/auth";
import { getRoleHomeRoute } from "@/features/auth/navigation";
import type { AuthenticatedStaffUser } from "@/features/auth/types";

export type ProtectedRouteAccess =
  | { status: "allowed"; user: AuthenticatedStaffUser }
  | { status: "forbidden"; user: AuthenticatedStaffUser }
  | { status: "unauthenticated"; redirectTo: "/login" };

/**
 * Evaluates whether the current request session may access a protected server page.
 * Always loads the user and role from PostgreSQL via `getCurrentUser()`.
 */
export async function resolveProtectedRouteAccess(
  allowedRoles: readonly UserRole[],
  prismaClient: PrismaClient = getPrismaClient(),
  rawTokenOverride?: string | null,
): Promise<ProtectedRouteAccess> {
  const user = await getCurrentUser(prismaClient, rawTokenOverride);
  if (!user) {
    return { status: "unauthenticated", redirectTo: "/login" };
  }

  if (!hasRole(user, allowedRoles)) {
    return { status: "forbidden", user };
  }

  return { status: "allowed", user };
}

/**
 * Resolves whether an already-authenticated user visiting `/login` should be redirected
 * to their role-based workspace.
 */
export async function resolveLoginRedirect(
  prismaClient: PrismaClient = getPrismaClient(),
  rawTokenOverride?: string | null,
): Promise<string | null> {
  const user = await getCurrentUser(prismaClient, rawTokenOverride);
  return user ? getRoleHomeRoute(user.role) : null;
}
