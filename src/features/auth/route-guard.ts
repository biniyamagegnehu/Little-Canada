import "server-only";
import { redirect } from "next/navigation";
import type { PrismaClient } from "@/generated/prisma/client";
import type { UserRole } from "@/generated/prisma/enums";
import { getPrismaClient } from "@/lib/db/prisma";
import {
  resolveLoginRedirect,
  resolveProtectedRouteAccess,
} from "@/features/auth/route-access";
import type { AuthenticatedStaffUser } from "@/features/auth/types";

/**
 * Server-Component guard for protected staff layouts.
 * Redirects unauthenticated users to `/login`; returns `{ status: "forbidden", user }`
 * when authenticated without a permitted role so protected content is never rendered.
 */
export async function requirePageRole(
  allowedRoles: readonly UserRole[],
  prismaClient: PrismaClient = getPrismaClient(),
  rawTokenOverride?: string | null,
): Promise<
  | { status: "allowed"; user: AuthenticatedStaffUser }
  | { status: "forbidden"; user: AuthenticatedStaffUser }
> {
  const access = await resolveProtectedRouteAccess(
    allowedRoles,
    prismaClient,
    rawTokenOverride,
  );

  if (access.status === "unauthenticated") {
    redirect(access.redirectTo);
  }

  return access;
}

/**
 * Redirects already-authenticated staff away from `/login` to their role home route.
 */
export async function redirectIfAuthenticated(
  prismaClient: PrismaClient = getPrismaClient(),
  rawTokenOverride?: string | null,
): Promise<void> {
  const destination = await resolveLoginRedirect(
    prismaClient,
    rawTokenOverride,
  );
  if (destination) {
    redirect(destination);
  }
}
