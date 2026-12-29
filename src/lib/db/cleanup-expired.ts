import "server-only";
import type { PrismaClient } from "@/generated/prisma/client";
import { getPrismaClient } from "@/lib/db/prisma";

export const DEFAULT_CLEANUP_BATCH_SIZE = 500;
export const DEFAULT_REVOKED_SESSION_RETENTION_DAYS = 7;
export const DEFAULT_USED_TOKEN_RETENTION_DAYS = 7;
export const DEFAULT_EXPIRED_SESSION_GRACE_DAYS = 1;
export const DEFAULT_EXPIRED_TOKEN_GRACE_DAYS = 1;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface CleanupOptions {
  /** Maximum rows deleted per table per invocation (default: 500, clamped 1..5000). */
  batchSize?: number;
  /** Reference timestamp for eligibility calculations (default: current time). */
  now?: Date;
  /** Retention window for revoked `StaffSession` rows before deletion (default: 7 days). */
  revokedSessionRetentionDays?: number;
  /** Extra grace period after `expiresAt` before deleting expired `StaffSession` rows (default: 1 day). */
  expiredSessionGraceDays?: number;
  /** Retention window for already-used `PasswordResetToken` rows before deletion (default: 7 days). */
  usedTokenRetentionDays?: number;
  /** Extra grace period after `expiresAt` before deleting expired `PasswordResetToken` rows (default: 1 day). */
  expiredTokenGraceDays?: number;
}

export interface CleanupResult {
  executedAt: string;
  batchSize: number;
  deleted: {
    idempotencyRecords: number;
    staffSessions: number;
    passwordResetTokens: number;
    total: number;
  };
}

function clampBatchSize(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value)) {
    return DEFAULT_CLEANUP_BATCH_SIZE;
  }
  return Math.max(1, Math.min(5_000, Math.floor(value)));
}

/**
 * Safely deletes a bounded batch of expired/ineligible records using atomic
 * PostgreSQL CTEs (`SELECT "id" ... LIMIT $batch FOR UPDATE SKIP LOCKED` + `DELETE`).
 *
 * Guarantees:
 * - `IdempotencyRecord`: only deletes rows where `"expiresAt" <= now` (never inside the 24h TTL window).
 * - `StaffSession`: only deletes expired rows past grace period (`"expiresAt" <= expiredCutoff`)
 *   OR revoked rows older than retention (`"revokedAt" <= revokedCutoff`). Never deletes active valid sessions.
 * - `PasswordResetToken`: only deletes expired rows past grace period (`"expiresAt" <= expiredCutoff`)
 *   OR used rows older than retention (`"usedAt" <= usedCutoff`). Never deletes unused, unexpired tokens.
 * - Concurrency safe: `FOR UPDATE SKIP LOCKED` prevents concurrent cleanup runs from blocking or conflicting,
 *   and the `DELETE` rechecks eligibility atomically in the database.
 */
export async function cleanupExpiredRecords(
  options: CleanupOptions = {},
  prismaClient: PrismaClient = getPrismaClient(),
): Promise<CleanupResult> {
  const batchSize = clampBatchSize(options.batchSize);
  const now = options.now ?? new Date();

  const revokedSessionRetentionDays =
    options.revokedSessionRetentionDays ??
    DEFAULT_REVOKED_SESSION_RETENTION_DAYS;
  const expiredSessionGraceDays =
    options.expiredSessionGraceDays ?? DEFAULT_EXPIRED_SESSION_GRACE_DAYS;
  const usedTokenRetentionDays =
    options.usedTokenRetentionDays ?? DEFAULT_USED_TOKEN_RETENTION_DAYS;
  const expiredTokenGraceDays =
    options.expiredTokenGraceDays ?? DEFAULT_EXPIRED_TOKEN_GRACE_DAYS;

  const expiredSessionCutoff = new Date(
    now.getTime() - expiredSessionGraceDays * MS_PER_DAY,
  );
  const revokedSessionCutoff = new Date(
    now.getTime() - revokedSessionRetentionDays * MS_PER_DAY,
  );
  const expiredTokenCutoff = new Date(
    now.getTime() - expiredTokenGraceDays * MS_PER_DAY,
  );
  const usedTokenCutoff = new Date(
    now.getTime() - usedTokenRetentionDays * MS_PER_DAY,
  );

  // 1. IdempotencyRecord: strictly past `expiresAt`
  const deletedIdempotency = await prismaClient.$executeRaw`
    WITH candidates AS (
      SELECT "id"
      FROM "idempotency_records"
      WHERE "expiresAt" <= ${now}
      ORDER BY "expiresAt" ASC
      LIMIT ${batchSize}
      FOR UPDATE SKIP LOCKED
    )
    DELETE FROM "idempotency_records" AS t
    USING candidates AS c
    WHERE t."id" = c."id"
      AND t."expiresAt" <= ${now}
  `;

  // 2. StaffSession: expired past grace period OR revoked past retention
  const deletedSessions = await prismaClient.$executeRaw`
    WITH candidates AS (
      SELECT "id"
      FROM "staff_sessions"
      WHERE "expiresAt" <= ${expiredSessionCutoff}
         OR ("revokedAt" IS NOT NULL AND "revokedAt" <= ${revokedSessionCutoff})
      ORDER BY "expiresAt" ASC
      LIMIT ${batchSize}
      FOR UPDATE SKIP LOCKED
    )
    DELETE FROM "staff_sessions" AS t
    USING candidates AS c
    WHERE t."id" = c."id"
      AND (
        t."expiresAt" <= ${expiredSessionCutoff}
        OR (t."revokedAt" IS NOT NULL AND t."revokedAt" <= ${revokedSessionCutoff})
      )
  `;

  // 3. PasswordResetToken: expired past grace period OR used past retention
  const deletedResetTokens = await prismaClient.$executeRaw`
    WITH candidates AS (
      SELECT "id"
      FROM "password_reset_tokens"
      WHERE "expiresAt" <= ${expiredTokenCutoff}
         OR ("usedAt" IS NOT NULL AND "usedAt" <= ${usedTokenCutoff})
      ORDER BY "expiresAt" ASC
      LIMIT ${batchSize}
      FOR UPDATE SKIP LOCKED
    )
    DELETE FROM "password_reset_tokens" AS t
    USING candidates AS c
    WHERE t."id" = c."id"
      AND (
        t."expiresAt" <= ${expiredTokenCutoff}
        OR (t."usedAt" IS NOT NULL AND t."usedAt" <= ${usedTokenCutoff})
      )
  `;

  const idempotencyRecords = Number(deletedIdempotency);
  const staffSessions = Number(deletedSessions);
  const passwordResetTokens = Number(deletedResetTokens);

  return {
    executedAt: now.toISOString(),
    batchSize,
    deleted: {
      idempotencyRecords,
      staffSessions,
      passwordResetTokens,
      total: idempotencyRecords + staffSessions + passwordResetTokens,
    },
  };
}
