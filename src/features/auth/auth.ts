import "server-only";
import { cache } from "react";
import type { NextRequest } from "next/server";
import type { PrismaClient } from "@/generated/prisma/client";
import type { UserRole } from "@/generated/prisma/enums";
import { AppError } from "@/lib/errors/app-error";
import { getPrismaClient } from "@/lib/db/prisma";
import {
  getSessionTokenFromCookies,
  SESSION_COOKIE_NAME,
} from "@/features/auth/cookies";
import { emailSchema } from "@/features/auth/schemas";
import { validateStaffSession } from "@/features/auth/session";
import {
  verifyPasswordWithSupabase,
  type SupabaseAuthRequestOptions,
} from "@/features/auth/supabase-auth";
import type { AuthenticatedStaffUser } from "@/features/auth/types";

const INVALID_CREDENTIALS_MESSAGE = "Invalid email or password.";

/**
 * Authenticates staff credentials against the database.
 * Always returns a generic error message for unknown emails, inactive users,
 * or incorrect passwords to prevent account enumeration.
 */
export async function authenticateStaffCredentials(
  emailInput: string,
  plainTextPassword: string,
  prismaClient: PrismaClient = getPrismaClient(),
  supabaseOptions?: SupabaseAuthRequestOptions,
): Promise<AuthenticatedStaffUser> {
  const parsedEmail = emailSchema.safeParse(emailInput);
  if (!parsedEmail.success || !plainTextPassword) {
    throw new AppError(INVALID_CREDENTIALS_MESSAGE, "UNAUTHORIZED", 401);
  }

  const user = await prismaClient.user.findUnique({
    where: { email: parsedEmail.data },
    select: {
      id: true,
      supabaseAuthUserId: true,
      name: true,
      email: true,
      role: true,
      isActive: true,
    },
  });

  if (!user || !user.isActive) {
    throw new AppError(INVALID_CREDENTIALS_MESSAGE, "UNAUTHORIZED", 401);
  }

  if (user.supabaseAuthUserId === null) {
    // Unlinked accounts fail closed: never fall back to Argon2, auto-link, or create a Supabase user.
    throw new AppError(INVALID_CREDENTIALS_MESSAGE, "UNAUTHORIZED", 401);
  }

  const verified = await verifyPasswordWithSupabase(
    user.email,
    plainTextPassword,
    supabaseOptions,
  );
  if (!verified) {
    throw new AppError(INVALID_CREDENTIALS_MESSAGE, "UNAUTHORIZED", 401);
  }

  if (verified.supabaseAuthUserId !== user.supabaseAuthUserId) {
    console.warn(
      `[auth] Supabase identity mismatch detected for staff userId=${user.id}.`,
    );
    throw new AppError(INVALID_CREDENTIALS_MESSAGE, "UNAUTHORIZED", 401);
  }

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    isActive: user.isActive,
  };
}

/**
 * Per-request deduplicated cookie-based session lookup using React `cache()`.
 * Strictly scoped to the current server render — never shared across requests.
 */
const getCurrentUserFromCookiesCached = cache(
  async (): Promise<AuthenticatedStaffUser | null> => {
    const rawToken = await getSessionTokenFromCookies();
    if (!rawToken) {
      return null;
    }

    const validated = await validateStaffSession(rawToken, getPrismaClient());
    return validated?.user ?? null;
  },
);

/**
 * Retrieves the currently authenticated staff user from the session cookie
 * (or an explicit raw token when supplied by a Route Handler), or `null` if
 * unauthenticated, expired, revoked, or inactive.
 *
 * Uses per-request React `cache()` deduplication when called in SSR without
 * custom `prismaClient` or `rawTokenOverride` arguments.
 */
export async function getCurrentUser(
  prismaClient?: PrismaClient,
  rawTokenOverride?: string | null,
): Promise<AuthenticatedStaffUser | null> {
  if (prismaClient === undefined && rawTokenOverride === undefined) {
    return getCurrentUserFromCookiesCached();
  }

  const rawToken =
    rawTokenOverride !== undefined
      ? rawTokenOverride
      : await getSessionTokenFromCookies();
  if (!rawToken) {
    return null;
  }

  const validated = await validateStaffSession(
    rawToken,
    prismaClient ?? getPrismaClient(),
  );
  return validated?.user ?? null;
}

/**
 * Requires an authenticated staff user, throwing `UNAUTHORIZED` (401) otherwise.
 */
export async function requireAuth(
  prismaClient: PrismaClient = getPrismaClient(),
  rawTokenOverride?: string | null,
): Promise<AuthenticatedStaffUser> {
  const user = await getCurrentUser(prismaClient, rawTokenOverride);
  if (!user) {
    throw new AppError("Authentication required.", "UNAUTHORIZED", 401);
  }
  return user;
}

/**
 * Checks whether a user holds one of the permitted roles.
 */
export function hasRole(
  user: Pick<AuthenticatedStaffUser, "role">,
  allowedRoles: readonly UserRole[],
): boolean {
  return allowedRoles.includes(user.role);
}

/**
 * Requires an authenticated staff user whose database-backed role is in `allowedRoles`.
 * Throws `UNAUTHORIZED` (401) if unauthenticated or `FORBIDDEN` (403) if unauthorized.
 */
export async function requireRole(
  allowedRoles: readonly UserRole[],
  prismaClient: PrismaClient = getPrismaClient(),
  rawTokenOverride?: string | null,
): Promise<AuthenticatedStaffUser> {
  const user = await requireAuth(prismaClient, rawTokenOverride);
  if (!hasRole(user, allowedRoles)) {
    throw new AppError(
      "You do not have permission to perform this action.",
      "FORBIDDEN",
      403,
    );
  }
  return user;
}

/**
 * Route Handler helper that requires a valid staff session cookie on the incoming `NextRequest`.
 */
export async function requireRequestAuth(
  request: NextRequest,
  prismaClient: PrismaClient = getPrismaClient(),
): Promise<AuthenticatedStaffUser> {
  const rawToken = request.cookies.get(SESSION_COOKIE_NAME)?.value ?? null;
  return requireAuth(prismaClient, rawToken);
}

/**
 * Route Handler helper that requires a valid staff session cookie AND a permitted database role.
 */
export async function requireRequestRole(
  request: NextRequest,
  allowedRoles: readonly UserRole[],
  prismaClient: PrismaClient = getPrismaClient(),
): Promise<AuthenticatedStaffUser> {
  const rawToken = request.cookies.get(SESSION_COOKIE_NAME)?.value ?? null;
  return requireRole(allowedRoles, prismaClient, rawToken);
}

/**
 * Pure role assertion helper for server contexts where the authenticated user
 * has already been loaded from the database.
 */
export function assertRole(
  user: AuthenticatedStaffUser | null | undefined,
  allowedRoles: readonly UserRole[],
): AuthenticatedStaffUser {
  if (!user) {
    throw new AppError("Authentication required.", "UNAUTHORIZED", 401);
  }
  if (!hasRole(user, allowedRoles)) {
    throw new AppError(
      "You do not have permission to perform this action.",
      "FORBIDDEN",
      403,
    );
  }
  return user;
}
