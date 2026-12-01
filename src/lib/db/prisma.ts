import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { PrismaClient } from "@/generated/prisma/client";
import { getRequiredDatabaseUrl } from "@/lib/config/env";

interface GlobalPrismaState {
  prismaPool?: Pool;
  prismaClient?: PrismaClient;
}

const globalForPrisma = globalThis as unknown as GlobalPrismaState;

/**
 * Returns a server-only PrismaClient backed by a shared pg.Pool for Node.js runtime.
 * Reuses the client and pool across Next.js hot reloads in development.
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
  const pool = globalForPrisma.prismaPool ?? new Pool({ connectionString });
  const adapter = new PrismaPg(pool);
  const client = new PrismaClient({ adapter });

  if (process.env.NODE_ENV !== "production") {
    globalForPrisma.prismaPool = pool;
    globalForPrisma.prismaClient = client;
  }

  return client;
}
