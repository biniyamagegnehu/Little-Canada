import "server-only";
import { createHash, randomBytes } from "node:crypto";
import type { PrismaClient } from "@/generated/prisma/client";
import { AppError } from "@/lib/errors/app-error";
import { getPrismaClient } from "@/lib/db/prisma";
import { publicEnv } from "@/lib/config/env";
import { sendPasswordResetEmail } from "@/features/auth/email";
import { emailSchema } from "@/features/auth/schemas";
import { revokeAllUserSessions } from "@/features/auth/session";
import {
  updateSupabaseAuthUser,
  type SupabaseAuthRequestOptions,
} from "@/features/auth/supabase-auth";

const RESET_TOKEN_BYTES = 32;
export const RESET_TOKEN_TTL_MINUTES = 30;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_MAX_REQUESTS = 5;
const RATE_LIMIT_MAX_KEYS = 2_000;
const RATE_LIMIT_PRUNE_INTERVAL = 100;

const INVALID_RESET_TOKEN_MESSAGE =
  "This password reset link is invalid, expired, or has already been used.";

/**
 * Dependency-free bounded in-memory sliding-window rate limiter.
 *
 * NOTE: This state is strictly PER-PROCESS and is not shared across multiple
 * production instances or preserved across restarts.
 */
export class BoundedRateLimiter {
  private readonly log = new Map<string, number[]>();
  private checksSincePrune = 0;

  constructor(
    private readonly windowMs: number = RATE_LIMIT_WINDOW_MS,
    private readonly maxRequests: number = RATE_LIMIT_MAX_REQUESTS,
    private readonly maxKeys: number = RATE_LIMIT_MAX_KEYS,
    private readonly pruneInterval: number = RATE_LIMIT_PRUNE_INTERVAL,
  ) {}

  private pruneExpired(now: number): void {
    for (const [key, timestamps] of this.log) {
      const active = timestamps.filter((t) => now - t < this.windowMs);
      if (active.length === 0) {
        this.log.delete(key);
      } else if (active.length !== timestamps.length) {
        this.log.set(key, active);
      }
    }
  }

  check(key: string, now: number = Date.now()): void {
    this.checksSincePrune += 1;
    if (this.checksSincePrune >= this.pruneInterval) {
      this.checksSincePrune = 0;
      this.pruneExpired(now);
    }

    const timestamps = (this.log.get(key) ?? []).filter(
      (t) => now - t < this.windowMs,
    );

    if (timestamps.length >= this.maxRequests) {
      // Refresh insertion order so active keys are treated as recently used
      this.log.delete(key);
      this.log.set(key, timestamps);
      throw new AppError(
        "Too many password reset requests. Please try again later.",
        "BAD_REQUEST",
        429,
      );
    }

    timestamps.push(now);

    if (this.log.has(key)) {
      this.log.delete(key);
    } else if (this.log.size >= this.maxKeys) {
      this.pruneExpired(now);
      while (this.log.size >= this.maxKeys) {
        const oldestKey = this.log.keys().next().value;
        if (oldestKey === undefined) break;
        this.log.delete(oldestKey);
      }
    }

    this.log.set(key, timestamps);
  }

  get size(): number {
    return this.log.size;
  }

  clear(): void {
    this.log.clear();
    this.checksSincePrune = 0;
  }
}

const passwordResetRateLimiter = new BoundedRateLimiter();

export function generateResetToken(): string {
  return randomBytes(RESET_TOKEN_BYTES).toString("base64url");
}

export function hashResetToken(rawToken: string): string {
  return createHash("sha256").update(rawToken).digest("hex");
}

function checkRateLimit(key: string): void {
  passwordResetRateLimiter.check(key);
}

/**
 * Initiates an ADMIN-only password reset.
 * Always returns a generic confirmation message to prevent email enumeration.
 */
export async function requestAdminPasswordReset(
  emailInput: string,
  clientKey: string,
  prismaClient: PrismaClient = getPrismaClient(),
  sendEmailFn = sendPasswordResetEmail,
  options?: { skipRateLimit?: boolean },
): Promise<{
  message: string;
  emailSent: boolean;
  emailConfigured: boolean;
  devResetToken?: string;
}> {
  const parsed = emailSchema.safeParse(emailInput);
  if (!parsed.success) {
    throw new AppError("Please enter a valid email address.", "BAD_REQUEST", 400);
  }

  const email = parsed.data;
  if (!options?.skipRateLimit) {
    checkRateLimit(`ip:${clientKey}`);
    checkRateLimit(`email:${email}`);
  }

  const genericMessage =
    "If an active administrator account matches that email, a password reset link has been sent.";

  const user = await prismaClient.user.findUnique({
    where: { email },
    select: { id: true, name: true, email: true, role: true, isActive: true },
  });

  if (!user || !user.isActive || user.role !== "ADMIN") {
    return {
      message: genericMessage,
      emailSent: false,
      emailConfigured: true,
    };
  }

  // Invalidate any previous unused reset tokens for this ADMIN
  await prismaClient.passwordResetToken.updateMany({
    where: { userId: user.id, usedAt: null },
    data: { usedAt: new Date() },
  });

  const rawToken = generateResetToken();
  const tokenHash = hashResetToken(rawToken);
  const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MINUTES * 60 * 1000);

  await prismaClient.passwordResetToken.create({
    data: {
      userId: user.id,
      tokenHash,
      expiresAt,
    },
  });

  const baseUrl = publicEnv.NEXT_PUBLIC_APP_URL.replace(/\/+$/, "");
  const resetUrl = `${baseUrl}/reset-password?token=${encodeURIComponent(rawToken)}`;

  const emailResult = await sendEmailFn({
    to: user.email,
    recipientName: user.name,
    resetUrl,
    expiresMinutes: RESET_TOKEN_TTL_MINUTES,
  });

  await prismaClient.auditLog.create({
    data: {
      userId: user.id,
      action: "ADMIN_PASSWORD_RESET_REQUESTED",
      entityType: "User",
      entityId: user.id,
      metadata: {
        emailSent: emailResult.sent,
        emailConfigured: emailResult.configured,
      },
    },
  });

  return {
    message: genericMessage,
    emailSent: emailResult.sent,
    emailConfigured: emailResult.configured,
    ...(process.env.NODE_ENV === "test" ? { devResetToken: rawToken } : {}),
  };
}

/**
 * Validates and atomically consumes a single-use ADMIN reset token,
 * updates the password in Supabase Auth, revokes all active sessions, and audits.
 */
export async function completeAdminPasswordReset(
  rawToken: string,
  newPassword: string,
  prismaClient: PrismaClient = getPrismaClient(),
  supabaseOptions?: SupabaseAuthRequestOptions,
): Promise<{ reset: true; revokedSessions: number }> {
  const token = rawToken.trim();
  if (!token) {
    throw new AppError("Reset token is required.", "BAD_REQUEST", 400);
  }

  const tokenHash = hashResetToken(token);
  const now = new Date();

  // Preliminary validation BEFORE claiming token or calling Supabase Auth.
  const existing = await prismaClient.passwordResetToken.findUnique({
    where: { tokenHash },
    select: {
      id: true,
      userId: true,
      expiresAt: true,
      usedAt: true,
      user: { select: { role: true, isActive: true, supabaseAuthUserId: true } },
    },
  });

  if (
    !existing ||
    existing.usedAt !== null ||
    existing.expiresAt <= now ||
    !existing.user.isActive ||
    existing.user.role !== "ADMIN" ||
    existing.user.supabaseAuthUserId === null
  ) {
    throw new AppError(INVALID_RESET_TOKEN_MESSAGE, "BAD_REQUEST", 400);
  }

  const claimNow = new Date();
  // Atomically claim the single-use reset token first.
  const claimed = await prismaClient.passwordResetToken.updateMany({
    where: {
      id: existing.id,
      usedAt: null,
      expiresAt: { gt: claimNow },
    },
    data: { usedAt: claimNow },
  });

  if (claimed.count !== 1) {
    throw new AppError(INVALID_RESET_TOKEN_MESSAGE, "BAD_REQUEST", 400);
  }

  try {
    await updateSupabaseAuthUser(
      existing.user.supabaseAuthUserId,
      { password: newPassword },
      supabaseOptions,
    );
  } catch (error) {
    const isTimeout =
      error instanceof AppError && error.statusCode === 504;
    if (!isTimeout) {
      // Definite rejection/failure: release token so admin can retry safely.
      await prismaClient.passwordResetToken
        .updateMany({
          where: { id: existing.id, usedAt: claimNow },
          data: { usedAt: null },
        })
        .catch(() => {
          console.warn(
            `[password-reset] Failed to release reset tokenId=${existing.id} after Supabase rejection.`,
          );
        });
    } else {
      // Timeout outcome is unknown: keep token claimed to prevent duplicate blind retries.
      console.warn(
        `[password-reset] Supabase password update timed out for userId=${existing.userId}; token kept claimed for safety.`,
      );
    }
    throw error;
  }

  const userId = existing.userId;

  let revokedSessions: number;
  try {
    revokedSessions = await revokeAllUserSessions(userId, prismaClient);
  } catch {
    console.warn(
      `[password-reset] Password reset completed but session revocation failed for userId=${userId}.`,
    );
    throw new AppError(
      "Your password may have been reset, but existing sessions could not be revoked. Please sign out and sign in again with your new password.",
      "INTERNAL_ERROR",
      500,
    );
  }

  await prismaClient.auditLog.create({
    data: {
      userId,
      action: "ADMIN_PASSWORD_RESET_COMPLETED",
      entityType: "User",
      entityId: userId,
      metadata: { revokedSessions },
    },
  });

  return { reset: true, revokedSessions };
}
