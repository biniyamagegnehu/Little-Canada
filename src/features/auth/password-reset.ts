import "server-only";
import { createHash, randomBytes } from "node:crypto";
import type { PrismaClient } from "@/generated/prisma/client";
import { AppError } from "@/lib/errors/app-error";
import { getPrismaClient } from "@/lib/db/prisma";
import { publicEnv } from "@/lib/config/env";
import { sendPasswordResetEmail } from "@/features/auth/email";
import { hashPassword } from "@/features/auth/password";
import { emailSchema } from "@/features/auth/schemas";
import { revokeAllUserSessions } from "@/features/auth/session";

const RESET_TOKEN_BYTES = 32;
export const RESET_TOKEN_TTL_MINUTES = 30;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_MAX_REQUESTS = 5;

const requestLog = new Map<string, number[]>();

export function generateResetToken(): string {
  return randomBytes(RESET_TOKEN_BYTES).toString("base64url");
}

export function hashResetToken(rawToken: string): string {
  return createHash("sha256").update(rawToken).digest("hex");
}

function checkRateLimit(key: string): void {
  const now = Date.now();
  const timestamps = (requestLog.get(key) ?? []).filter(
    (t) => now - t < RATE_LIMIT_WINDOW_MS,
  );
  if (timestamps.length >= RATE_LIMIT_MAX_REQUESTS) {
    throw new AppError(
      "Too many password reset requests. Please try again later.",
      "BAD_REQUEST",
      429,
    );
  }
  timestamps.push(now);
  requestLog.set(key, timestamps);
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
 * hashes the new password with Argon2id, revokes all active sessions, and audits.
 */
export async function completeAdminPasswordReset(
  rawToken: string,
  newPassword: string,
  prismaClient: PrismaClient = getPrismaClient(),
): Promise<{ reset: true; revokedSessions: number }> {
  const token = rawToken.trim();
  if (!token) {
    throw new AppError("Reset token is required.", "BAD_REQUEST", 400);
  }

  const tokenHash = hashResetToken(token);
  const now = new Date();
  const passwordHash = await hashPassword(newPassword);

  const result = await prismaClient.$transaction(async (tx) => {
    const existing = await tx.passwordResetToken.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        userId: true,
        expiresAt: true,
        usedAt: true,
        user: { select: { role: true, isActive: true } },
      },
    });

    if (
      !existing ||
      existing.usedAt !== null ||
      existing.expiresAt <= now ||
      !existing.user.isActive ||
      existing.user.role !== "ADMIN"
    ) {
      throw new AppError(
        "This password reset link is invalid, expired, or has already been used.",
        "BAD_REQUEST",
        400,
      );
    }

    // Atomic single-use claim prevents concurrent reuse
    const claimed = await tx.passwordResetToken.updateMany({
      where: {
        id: existing.id,
        usedAt: null,
        expiresAt: { gt: now },
      },
      data: { usedAt: now },
    });

    if (claimed.count !== 1) {
      throw new AppError(
        "This password reset link has already been used.",
        "BAD_REQUEST",
        400,
      );
    }

    await tx.user.update({
      where: { id: existing.userId },
      data: { passwordHash },
    });

    return existing.userId;
  });

  const revokedSessions = await revokeAllUserSessions(result, prismaClient);

  await prismaClient.auditLog.create({
    data: {
      userId: result,
      action: "ADMIN_PASSWORD_RESET_COMPLETED",
      entityType: "User",
      entityId: result,
      metadata: { revokedSessions },
    },
  });

  return { reset: true, revokedSessions };
}
