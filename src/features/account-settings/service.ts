import "server-only";
import type { PrismaClient } from "@/generated/prisma/client";
import { AppError } from "@/lib/errors/app-error";
import { getPrismaClient } from "@/lib/db/prisma";
import { revokeAllUserSessions } from "@/features/auth/session";
import {
  updateSupabaseAuthUser,
  verifyPasswordWithSupabase,
  type SupabaseAuthRequestOptions,
} from "@/features/auth/supabase-auth";
import type {
  ChangeEmailInput,
  ChangePasswordInput,
} from "@/features/account-settings/schemas";
import type { AccountProfileDto } from "@/features/account-settings/types";

function toProfileDto(user: {
  id: string;
  name: string;
  email: string;
  role: AccountProfileDto["role"];
  createdAt: Date;
}): AccountProfileDto {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt.toISOString(),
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

export async function getAccountProfile(
  userId: string,
  prismaClient: PrismaClient = getPrismaClient(),
): Promise<AccountProfileDto> {
  const user = await prismaClient.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      createdAt: true,
    },
  });

  if (!user) {
    throw new AppError("Account not found.", "NOT_FOUND", 404);
  }

  return toProfileDto(user);
}

export async function changeAccountEmail(
  userId: string,
  input: ChangeEmailInput,
  prismaClient: PrismaClient = getPrismaClient(),
  supabaseOptions?: SupabaseAuthRequestOptions,
): Promise<AccountProfileDto> {
  const user = await prismaClient.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      supabaseAuthUserId: true,
      name: true,
      email: true,
      role: true,
      createdAt: true,
    },
  });

  if (!user) {
    throw new AppError("Account not found.", "NOT_FOUND", 404);
  }

  if (user.supabaseAuthUserId === null) {
    throw new AppError(
      "This account is not linked to the authentication provider.",
      "FORBIDDEN",
      403,
    );
  }

  const verified = await verifyPasswordWithSupabase(
    user.email,
    input.currentPassword,
    supabaseOptions,
  );
  const passwordValid =
    verified !== null &&
    verified.supabaseAuthUserId === user.supabaseAuthUserId;

  if (!passwordValid) {
    throw new AppError(
      "Current password is incorrect.",
      "UNAUTHORIZED",
      401,
    );
  }

  if (input.newEmail === user.email) {
    throw new AppError(
      "New email address must be different from your current email address.",
      "BAD_REQUEST",
      400,
    );
  }

  const existing = await prismaClient.user.findUnique({
    where: { email: input.newEmail },
    select: { id: true },
  });
  if (existing && existing.id !== userId) {
    throw new AppError(
      "An account with this email address already exists.",
      "CONFLICT",
      409,
    );
  }

  const supabaseAuthUserId = user.supabaseAuthUserId;
  await updateSupabaseAuthUser(
    supabaseAuthUserId,
    { email: input.newEmail, emailConfirm: true },
    supabaseOptions,
  );

  try {
    const updated = await prismaClient.user.update({
      where: { id: userId },
      data: { email: input.newEmail },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        createdAt: true,
      },
    });

    await prismaClient.auditLog.create({
      data: {
        userId,
        action: "ACCOUNT_EMAIL_CHANGED",
        entityType: "User",
        entityId: userId,
        metadata: {
          previousEmail: user.email,
          newEmail: updated.email,
        },
      },
    });

    return toProfileDto(updated);
  } catch (error) {
    try {
      await updateSupabaseAuthUser(
        supabaseAuthUserId,
        { email: user.email, emailConfirm: true },
        supabaseOptions,
      );
    } catch {
      console.warn(
        `[account-settings] Compensating email restore failed for userId=${userId} supabaseAuthUserId=${supabaseAuthUserId}. Manual reconciliation required.`,
      );
    }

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

export async function changeAccountPassword(
  userId: string,
  input: ChangePasswordInput,
  prismaClient: PrismaClient = getPrismaClient(),
  supabaseOptions?: SupabaseAuthRequestOptions,
): Promise<{ changed: true; revokedSessions: number }> {
  const user = await prismaClient.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      supabaseAuthUserId: true,
    },
  });

  if (!user) {
    throw new AppError("Account not found.", "NOT_FOUND", 404);
  }

  if (user.supabaseAuthUserId === null) {
    throw new AppError(
      "This account is not linked to the authentication provider.",
      "FORBIDDEN",
      403,
    );
  }

  const verified = await verifyPasswordWithSupabase(
    user.email,
    input.currentPassword,
    supabaseOptions,
  );
  const passwordValid =
    verified !== null &&
    verified.supabaseAuthUserId === user.supabaseAuthUserId;

  if (!passwordValid) {
    throw new AppError(
      "Current password is incorrect.",
      "UNAUTHORIZED",
      401,
    );
  }

  await updateSupabaseAuthUser(
    user.supabaseAuthUserId,
    { password: input.newPassword },
    supabaseOptions,
  );

  let revokedSessions: number;
  try {
    revokedSessions = await revokeAllUserSessions(userId, prismaClient);
  } catch {
    console.warn(
      `[account-settings] Password updated but session revocation failed for userId=${userId}.`,
    );
    throw new AppError(
      "Your password may have been updated, but existing sessions could not be revoked. Please sign out and sign in again with your new password.",
      "INTERNAL_ERROR",
      500,
    );
  }

  await prismaClient.auditLog.create({
    data: {
      userId,
      action: "ACCOUNT_PASSWORD_CHANGED",
      entityType: "User",
      entityId: userId,
      metadata: { revokedSessions },
    },
  });

  return { changed: true, revokedSessions };
}
