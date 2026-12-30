import { migrateStaffToSupabaseAuth } from "@/features/auth/staff-migration";
import { getPrismaClient } from "@/lib/db/prisma";

/**
 * CLI script to migrate existing staff accounts and their Argon2id hashes to Supabase Auth.
 *
 * Defaults to `--dry-run` (read-only; zero Supabase or PostgreSQL writes).
 * Explicit `--execute` is required to perform real account migration.
 *
 * Usage:
 *   npx tsx --conditions=react-server --env-file-if-exists=.env.local scripts/migrate-staff-to-supabase.ts --dry-run
 *   npx tsx --conditions=react-server --env-file-if-exists=.env.local scripts/migrate-staff-to-supabase.ts --execute
 */
async function main() {
  const args = new Set(process.argv.slice(2));
  const execute = args.has("--execute");

  if (args.has("--execute") && args.has("--dry-run")) {
    console.error("[migrate-staff] Cannot specify both --execute and --dry-run.");
    process.exit(1);
  }

  const prisma = getPrismaClient();
  const summary = await migrateStaffToSupabaseAuth({
    execute,
    prismaClient: prisma,
  });

  console.log(
    `[migrate-staff] Mode=${summary.mode} Scanned=${summary.totalScanned} AlreadyLinked=${summary.alreadyLinked} EligibleActive=${summary.eligibleActive} EligibleInactive=${summary.eligibleInactive} SkippedInvalid=${summary.skippedInvalid} Migrated=${summary.migrated} Failed=${summary.failed} NeedsReconciliation=${summary.needsManualReconciliation}`,
  );
  console.log(JSON.stringify(summary.items, null, 2));

  if (summary.failed > 0) {
    process.exitCode = 1;
  }
}

main()
  .then(() => {
    process.exit(process.exitCode ?? 0);
  })
  .catch((error: unknown) => {
    console.error(
      "[migrate-staff] Fatal error:",
      error instanceof Error ? error.message : "Unknown error",
    );
    process.exit(1);
  });
