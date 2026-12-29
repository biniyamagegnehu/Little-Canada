import { PrismaPg } from "@prisma/adapter-pg";
import { Pool, type PoolConfig } from "pg";
import { PrismaClient } from "@/generated/prisma/client";
import { getRequiredDatabaseUrl } from "@/lib/config/env";

interface GlobalPrismaState {
  prismaPool?: Pool;
  prismaClient?: PrismaClient;
}

const globalForPrisma = globalThis as unknown as GlobalPrismaState;

export const DEFAULT_PG_POOL_MAX = 5;
export const DEFAULT_PG_POOL_IDLE_TIMEOUT_MS = 30_000;
export const DEFAULT_PG_POOL_CONNECTION_TIMEOUT_MS = 5_000;

function parsePositiveIntEnv(
  rawValue: string | undefined,
  fallback: number,
  min = 1,
  max = 100,
): number {
  if (!rawValue || rawValue.trim() === "") {
    return fallback;
  }
  const parsed = Number.parseInt(rawValue, 10);
  if (!Number.isFinite(parsed) || parsed < min) {
    return fallback;
  }
  return Math.min(parsed, max);
}

/**
 * Builds conservative `pg.Pool` settings suitable for free/low-resource
 * PostgreSQL plans. Override via environment variables when scaling:
 * - `PG_POOL_MAX` (default: 5, min: 1, max: 100)
 * - `PG_POOL_IDLE_TIMEOUT_MS` (default: 30000)
 * - `PG_POOL_CONNECTION_TIMEOUT_MS` (default: 5000)
 *
 * IMPORTANT: `max` is a PER-PROCESS pool limit, not a global database limit.
 * If running N concurrent Node.js / serverless instances, total potential
 * connections = N × PG_POOL_MAX. Use a provider connection pooler (e.g.
 * PgBouncer / Supabase Transaction Pooler / Neon pooler) when running multiple
 * instances.
 */
export function buildPgPoolConfig(
  connectionString: string,
  env: Record<string, string | undefined> = process.env,
): PoolConfig {
  return {
    connectionString,
    max: parsePositiveIntEnv(env.PG_POOL_MAX, DEFAULT_PG_POOL_MAX, 1, 100),
    idleTimeoutMillis: parsePositiveIntEnv(
      env.PG_POOL_IDLE_TIMEOUT_MS,
      DEFAULT_PG_POOL_IDLE_TIMEOUT_MS,
      1_000,
      600_000,
    ),
    connectionTimeoutMillis: parsePositiveIntEnv(
      env.PG_POOL_CONNECTION_TIMEOUT_MS,
      DEFAULT_PG_POOL_CONNECTION_TIMEOUT_MS,
      1_000,
      60_000,
    ),
  };
}

/**
 * Returns a server-only PrismaClient backed by a shared `pg.Pool` for the
 * Node.js runtime. Reuses one pool and client per long-lived process in both
 * development (across hot reloads) and production (preventing connection leaks).
 *
 * Do NOT disconnect this shared pool after individual requests.
 *
 * Note: For Cloudflare Workers production runtime, a per-request Pool/PrismaClient
 * lifecycle (or Hyperdrive binding) will be configured and tested separately.
 */
export function getPrismaClient(): PrismaClient {
  if (typeof window !== "undefined") {
    throw new Error("PrismaClient cannot be used in client-side code.");
  }

  if (globalForPrisma.prismaClient) {
    return globalForPrisma.prismaClient;
  }

  const connectionString = getRequiredDatabaseUrl();
  const pool =
    globalForPrisma.prismaPool ?? new Pool(buildPgPoolConfig(connectionString));
  const adapter = new PrismaPg(pool);
  const client = new PrismaClient({ adapter });

  globalForPrisma.prismaPool = pool;
  globalForPrisma.prismaClient = client;

  return client;
}
