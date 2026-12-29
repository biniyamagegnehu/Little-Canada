import { cleanupExpiredRecords } from "@/lib/db/cleanup-expired";
import { getPrismaClient } from "@/lib/db/prisma";

/**
 * Standalone bounded cleanup script for expired database records.
 *
 * Safe to execute manually or from an external scheduler (cron / GitHub Actions /
 * platform scheduled job) — never runs on individual HTTP requests.
 *
 * Usage:
 *   npm run db:cleanup
 */
async function main() {
  const prisma = getPrismaClient();
  const result = await cleanupExpiredRecords({}, prisma);
  console.log("[db:cleanup] Completed:", JSON.stringify(result, null, 2));
}

main()
  .then(() => {
    process.exit(0);
  })
  .catch((error: unknown) => {
    console.error("[db:cleanup] Failed:", error);
    process.exit(1);
  });
