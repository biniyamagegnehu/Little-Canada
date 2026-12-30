import "server-only";
import type { PrismaClient } from "@/generated/prisma/client";
import type { UserRole } from "@/generated/prisma/enums";
import { getPrismaClient } from "@/lib/db/prisma";
import { AppError } from "@/lib/errors/app-error";
import { emailSchema } from "@/features/auth/schemas";
import {
  createSupabaseAuthUser,
  deleteSupabaseAuthUser,
  type SupabaseAuthRequestOptions,
} from "@/features/auth/supabase-auth";

const STAFF_ROLES: readonly UserRole[] = ["ADMIN", "STAFF", "KITCHEN"];
const EXPECTED_ARGON2_PARAMS = "m=19456,t=2,p=1";

export type MigrationItemStatus =
  | "would_migrate_active"
  | "would_migrate_inactive_banned"
  | "migrated_active"
  | "migrated_inactive_banned"
  | "skipped_already_linked"
  | "skipped_invalid_email"
  | "skipped_missing_hash"
  | "skipped_invalid_hash"
  | "failed_conflict"
  | "failed_supabase_create"
  | "failed_timeout_unknown"
  | "failed_pg_mapping_compensated"
  | "failed_needs_reconciliation";

export interface MigrationItemReport {
  userId: string;
  email: string;
  role: UserRole;
  isActive: boolean;
  status: MigrationItemStatus;
  supabaseAuthUserId?: string;
  note?: string;
}

export interface StaffMigrationSummary {
  mode: "dry-run" | "execute";
  totalScanned: number;
  alreadyLinked: number;
  eligibleActive: number;
  eligibleInactive: number;
  skippedInvalid: number;
  migrated: number;
  failed: number;
  needsManualReconciliation: number;
  items: MigrationItemReport[];
}

export interface StaffMigrationOptions {
  /** Must be explicitly `true` to perform any Supabase or PostgreSQL write. Defaults to `false`. */
  execute?: boolean;
  prismaClient?: PrismaClient;
  supabaseOptions?: SupabaseAuthRequestOptions;
}

function unpaddedBase64ByteLength(value: string): number | null {
  if (!value || !/^[A-Za-z0-9+/]+$/.test(value)) {
    return null;
  }
  return Math.floor((value.length * 3) / 4);
}

/**
 * Strictly validates Little Canada's exact Argon2id PHC hash format accepted by
 * Supabase Auth GoTrue (`$argon2id$v=19$m=19456,t=2,p=1$<16B>$<32B>`, no `data=`/`keyid=`).
 * Never logs or returns the hash.
 */
export function isValidLittleCanadaArgon2idHash(
  hash: string | null | undefined,
): boolean {
  if (!hash || typeof hash !== "string") {
    return false;
  }
  if (hash.includes("keyid=") || hash.includes("data=")) {
    return false;
  }
  const parts = hash.split("$");
  if (parts.length !== 6) {
    return false;
  }
  if (parts[0] !== "" || parts[1] !== "argon2id" || parts[2] !== "v=19") {
    return false;
  }
  if (parts[3] !== EXPECTED_ARGON2_PARAMS) {
    return false;
  }
  const saltBytes = unpaddedBase64ByteLength(parts[4] ?? "");
  const hashBytes = unpaddedBase64ByteLength(parts[5] ?? "");
  return saltBytes === 16 && hashBytes === 32;
}

/**
 * Migrates eligible unlinked staff accounts and their existing Argon2id hashes
 * to Supabase Auth while preserving `User.id` CUIDs, `passwordHash`, roles,
 * active status, and all foreign keys.
 *
 * - Default mode is `dry-run` (`execute: false`): performs zero writes to
 *   Supabase Auth and zero writes to PostgreSQL.
 * - Never auto-links existing Supabase identities by matching email.
 * - Never blindly retries after a timeout (unknown outcome).
 */
export async function migrateStaffToSupabaseAuth(
  options: StaffMigrationOptions = {},
): Promise<StaffMigrationSummary> {
  const execute = options.execute === true;
  const prismaClient = options.prismaClient ?? getPrismaClient();

  const users = await prismaClient.user.findMany({
    where: { role: { in: [...STAFF_ROLES] } },
    orderBy: [{ createdAt: "asc" }],
    select: {
      id: true,
      supabaseAuthUserId: true,
      email: true,
      role: true,
      isActive: true,
      passwordHash: true,
    },
  });

  const summary: StaffMigrationSummary = {
    mode: execute ? "execute" : "dry-run",
    totalScanned: users.length,
    alreadyLinked: 0,
    eligibleActive: 0,
    eligibleInactive: 0,
    skippedInvalid: 0,
    migrated: 0,
    failed: 0,
    needsManualReconciliation: 0,
    items: [],
  };

  for (const user of users) {
    if (user.supabaseAuthUserId !== null) {
      summary.alreadyLinked += 1;
      summary.items.push({
        userId: user.id,
        email: user.email,
        role: user.role,
        isActive: user.isActive,
        status: "skipped_already_linked",
        supabaseAuthUserId: user.supabaseAuthUserId,
      });
      continue;
    }

    const parsedEmail = emailSchema.safeParse(user.email);
    if (!parsedEmail.success) {
      summary.skippedInvalid += 1;
      summary.items.push({
        userId: user.id,
        email: user.email,
        role: user.role,
        isActive: user.isActive,
        status: "skipped_invalid_email",
        note: "Invalid email format.",
      });
      continue;
    }

    if (!user.passwordHash) {
      summary.skippedInvalid += 1;
      summary.items.push({
        userId: user.id,
        email: user.email,
        role: user.role,
        isActive: user.isActive,
        status: "skipped_missing_hash",
        note: "Missing legacy passwordHash.",
      });
      continue;
    }

    if (!isValidLittleCanadaArgon2idHash(user.passwordHash)) {
      summary.skippedInvalid += 1;
      summary.items.push({
        userId: user.id,
        email: user.email,
        role: user.role,
        isActive: user.isActive,
        status: "skipped_invalid_hash",
        note: "passwordHash does not match expected Argon2id PHC format.",
      });
      continue;
    }

    if (user.isActive) {
      summary.eligibleActive += 1;
    } else {
      summary.eligibleInactive += 1;
    }

    // Dry-run stops BEFORE any external or database write.
    if (!execute) {
      summary.items.push({
        userId: user.id,
        email: user.email,
        role: user.role,
        isActive: user.isActive,
        status: user.isActive
          ? "would_migrate_active"
          : "would_migrate_inactive_banned",
      });
      continue;
    }

    // Execute mode: create identity in Supabase Auth with existing Argon2id hash.
    let createdAuthUserId: string;
    try {
      const created = await createSupabaseAuthUser(
        {
          email: parsedEmail.data,
          passwordHash: user.passwordHash,
          emailConfirm: true,
          banned: !user.isActive,
        },
        options.supabaseOptions,
      );
      createdAuthUserId = created.supabaseAuthUserId;
    } catch (error) {
      summary.failed += 1;
      if (error instanceof AppError && error.statusCode === 504) {
        summary.needsManualReconciliation += 1;
        summary.items.push({
          userId: user.id,
          email: user.email,
          role: user.role,
          isActive: user.isActive,
          status: "failed_timeout_unknown",
          note: "Supabase creation timed out; verify manually before retrying.",
        });
      } else if (
        error instanceof AppError &&
        (error.statusCode === 409 || error.statusCode === 422)
      ) {
        summary.needsManualReconciliation += 1;
        summary.items.push({
          userId: user.id,
          email: user.email,
          role: user.role,
          isActive: user.isActive,
          status: "failed_conflict",
          note: "Supabase reported email/identity conflict; never auto-linked.",
        });
      } else {
        summary.items.push({
          userId: user.id,
          email: user.email,
          role: user.role,
          isActive: user.isActive,
          status: "failed_supabase_create",
          note: "Supabase user creation failed safely.",
        });
      }
      continue;
    }

    // Store UUID mapping in PostgreSQL atomically (preserve passwordHash for rollback).
    try {
      const linked = await prismaClient.user.updateMany({
        where: { id: user.id, supabaseAuthUserId: null },
        data: { supabaseAuthUserId: createdAuthUserId },
      });

      if (linked.count !== 1) {
        throw new Error("Account was linked concurrently or no longer eligible.");
      }

      summary.migrated += 1;
      summary.items.push({
        userId: user.id,
        email: user.email,
        role: user.role,
        isActive: user.isActive,
        status: user.isActive
          ? "migrated_active"
          : "migrated_inactive_banned",
        supabaseAuthUserId: createdAuthUserId,
      });
    } catch {
      summary.failed += 1;
      // Attempt compensating deletion of the orphaned Supabase Auth user.
      try {
        await deleteSupabaseAuthUser(createdAuthUserId, options.supabaseOptions);
        summary.items.push({
          userId: user.id,
          email: user.email,
          role: user.role,
          isActive: user.isActive,
          status: "failed_pg_mapping_compensated",
          note: "PostgreSQL mapping failed; compensating Supabase delete succeeded.",
        });
      } catch {
        summary.needsManualReconciliation += 1;
        summary.items.push({
          userId: user.id,
          email: user.email,
          role: user.role,
          isActive: user.isActive,
          status: "failed_needs_reconciliation",
          supabaseAuthUserId: createdAuthUserId,
          note: "PostgreSQL mapping AND compensating delete failed; reconcile manually.",
        });
      }
    }
  }

  return summary;
}
