import "server-only";
import { createHash, randomBytes } from "node:crypto";
import type { PrismaClient } from "@/generated/prisma/client";
import { getPrismaClient } from "@/lib/db/prisma";
import { SESSION_TTL_SECONDS } from "@/features/auth/cookies";
import type {
  CreatedStaffSession,
  ValidatedStaffSession,
} from "@/features/auth/types";

const SESSION_TOKEN_BYTES = 32; // 256 bits of CSPRNG entropy

/**
 * Generates a cryptographically secure random session token.
 */
export function generateSessionToken(): string {
  return randomBytes(SESSION_TOKEN_BYTES).toString("base64url");
}

/**
 * Computes a deterministic SHA-256 hex digest of a raw session token for storage/lookup.
 */
export function hashSessionToken(rawToken: string): string {
  return createHash("sha256").update(rawToken).digest("hex");
}

/**
 * Creates a new database-backed staff session and returns the raw token
 * strictly for setting the HttpOnly cookie.
 */
export async function createStaffSession(
  userId: string,
  prismaClient: PrismaClient = getPrismaClient(),
): Promise<CreatedStaffSession> {
  const rawToken = generateSessionToken();
  const tokenHash = hashSessionToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000);

  const session = await prismaClient.staffSession.create({
    data: {
      userId,
      tokenHash,
      expiresAt,
    },
    select: {
      id: true,
      expiresAt: true,
    },
  });

  return {
    sessionId: session.id,
    rawToken,
    expiresAt: session.expiresAt,
  };
}

/**
 * Validates a raw session token against the database.
 * Rejects missing, revoked, expired sessions, or inactive users.
 */
export async function validateStaffSession(
  rawToken: string,
  prismaClient: PrismaClient = getPrismaClient(),
): Promise<ValidatedStaffSession | null> {
  if (!rawToken || rawToken.trim().length === 0) {
    return null;
  }

  const tokenHash = hashSessionToken(rawToken);

  const session = await prismaClient.staffSession.findUnique({
    where: { tokenHash },
    select: {
      id: true,
      expiresAt: true,
      revokedAt: true,
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          isActive: true,
        },
      },
    },
  });

  if (!session) {
    return null;
  }

  const now = new Date();
  if (session.revokedAt !== null || session.expiresAt <= now) {
    return null;
  }

  if (!session.user.isActive) {
    return null;
  }

  return {
    sessionId: session.id,
    expiresAt: session.expiresAt,
    user: session.user,
  };
}

/**
 * Revokes an active session using its raw token (e.g., on logout).
 */
export async function revokeStaffSessionByToken(
  rawToken: string,
  prismaClient: PrismaClient = getPrismaClient(),
): Promise<boolean> {
  if (!rawToken || rawToken.trim().length === 0) {
    return false;
  }

  const tokenHash = hashSessionToken(rawToken);
  const result = await prismaClient.staffSession.updateMany({
    where: {
      tokenHash,
      revokedAt: null,
    },
    data: {
      revokedAt: new Date(),
    },
  });

  return result.count > 0;
}

/**
 * Revokes an active session by its database ID.
 */
export async function revokeStaffSessionById(
  sessionId: string,
  prismaClient: PrismaClient = getPrismaClient(),
): Promise<boolean> {
  const result = await prismaClient.staffSession.updateMany({
    where: {
      id: sessionId,
      revokedAt: null,
    },
    data: {
      revokedAt: new Date(),
    },
  });

  return result.count > 0;
}

/**
 * Revokes all active sessions for a given staff user (e.g., on deactivation or password change).
 */
export async function revokeAllUserSessions(
  userId: string,
  prismaClient: PrismaClient = getPrismaClient(),
): Promise<number> {
  const result = await prismaClient.staffSession.updateMany({
    where: {
      userId,
      revokedAt: null,
    },
    data: {
      revokedAt: new Date(),
    },
  });

  return result.count;
}
