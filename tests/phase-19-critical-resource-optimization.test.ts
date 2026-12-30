import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { NextRequest } from "next/server";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { PrismaClient } from "@/generated/prisma/client";
import { getRequiredDatabaseUrl } from "@/lib/config/env";
import {
  buildPgPoolConfig,
  DEFAULT_PG_POOL_CONNECTION_TIMEOUT_MS,
  DEFAULT_PG_POOL_IDLE_TIMEOUT_MS,
  DEFAULT_PG_POOL_MAX,
  getPrismaClient,
} from "@/lib/db/prisma";
import {
  createLinkedTestUser,
  createMockSupabaseFetch,
  createTestSupabaseAuthUserId,
  MOCK_SUPABASE_CONFIG,
} from "./helpers/auth-test-helpers";
import {
  BoundedRateLimiter,
  completeAdminPasswordReset,
  hashResetToken,
} from "@/features/auth/password-reset";
import {
  createStaffSession,
  validateStaffSession,
} from "@/features/auth/session";
import { GET as trackOrderGet } from "@/app/api/orders/track/[token]/route";
import {
  generateOrderNumber,
  generateTrackingToken,
  hashTrackingToken,
} from "@/features/orders/tracking";

const NO_CACHE_CONTROL = "no-store, no-cache, must-revalidate, private";

describe("Phase 19 — Critical Database & Server Resource Optimization", () => {
  describe("PrismaClient & pg.Pool lifecycle", () => {
    it("reuses the same PrismaClient and Pool across repeated calls in production mode", () => {
      const mutableEnv = process.env as Record<string, string | undefined>;
      const originalNodeEnv = mutableEnv.NODE_ENV;
      const g = globalThis as unknown as {
        prismaPool?: Pool;
        prismaClient?: PrismaClient;
      };

      try {
        mutableEnv.NODE_ENV = "production";
        const first = getPrismaClient();
        const firstPool = g.prismaPool;
        const second = getPrismaClient();
        const secondPool = g.prismaPool;

        assert.equal(first, second);
        assert.ok(firstPool);
        assert.equal(firstPool, secondPool);
      } finally {
        mutableEnv.NODE_ENV = originalNodeEnv;
      }
    });

    it("builds conservative default pool limits and validates env overrides", () => {
      const defaults = buildPgPoolConfig("postgresql://localhost:5432/db", {});
      assert.equal(defaults.max, DEFAULT_PG_POOL_MAX);
      assert.equal(defaults.idleTimeoutMillis, DEFAULT_PG_POOL_IDLE_TIMEOUT_MS);
      assert.equal(
        defaults.connectionTimeoutMillis,
        DEFAULT_PG_POOL_CONNECTION_TIMEOUT_MS,
      );

      const overridden = buildPgPoolConfig("postgresql://localhost:5432/db", {
        PG_POOL_MAX: "8",
        PG_POOL_IDLE_TIMEOUT_MS: "15000",
        PG_POOL_CONNECTION_TIMEOUT_MS: "3000",
      });
      assert.equal(overridden.max, 8);
      assert.equal(overridden.idleTimeoutMillis, 15_000);
      assert.equal(overridden.connectionTimeoutMillis, 3_000);

      const invalid = buildPgPoolConfig("postgresql://localhost:5432/db", {
        PG_POOL_MAX: "-5",
        PG_POOL_IDLE_TIMEOUT_MS: "abc",
        PG_POOL_CONNECTION_TIMEOUT_MS: "999999",
      });
      assert.equal(invalid.max, DEFAULT_PG_POOL_MAX);
      assert.equal(invalid.idleTimeoutMillis, DEFAULT_PG_POOL_IDLE_TIMEOUT_MS);
      assert.equal(invalid.connectionTimeoutMillis, 60_000);
    });
  });

  describe("BoundedRateLimiter", () => {
    it("enforces rate limits for active keys and frees them after window expiry", () => {
      const limiter = new BoundedRateLimiter(1_000, 3, 10, 5);
      const t0 = 10_000;

      limiter.check("ip:1.1.1.1", t0);
      limiter.check("ip:1.1.1.1", t0 + 100);
      limiter.check("ip:1.1.1.1", t0 + 200);

      assert.throws(() => limiter.check("ip:1.1.1.1", t0 + 300), /Too many/);

      // After window expires, key is allowed again
      limiter.check("ip:1.1.1.1", t0 + 1_500);
      assert.equal(limiter.size, 1);
    });

    it("prunes expired keys periodically and never exceeds maxKeys", () => {
      const limiter = new BoundedRateLimiter(1_000, 5, 5, 3);
      const t0 = 1_000;

      for (let i = 0; i < 20; i += 1) {
        limiter.check(`ip:key-${i}`, t0 + i * 10);
        assert.ok(limiter.size <= 5);
      }

      // Advance past window and trigger periodic prune
      limiter.check("ip:fresh-1", t0 + 5_000);
      limiter.check("ip:fresh-2", t0 + 5_010);
      limiter.check("ip:fresh-3", t0 + 5_020);
      assert.equal(limiter.size, 3);
    });
  });

  describe("Password reset hashing order, concurrency & order tracking cache headers", () => {
    let pool: Pool;
    let prisma: PrismaClient;
    const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    const createdUserIds: string[] = [];
    const mockUsers = new Map<string, { id: string; password: string }>();
    let remoteCalls = 0;
    const supabaseOpts = {
      config: MOCK_SUPABASE_CONFIG,
      fetchFn: createMockSupabaseFetch({
        users: mockUsers,
        onCall: () => {
          remoteCalls += 1;
        },
      }),
    };
    let adminId = "";
    let inactiveAdminId = "";
    let staffId = "";
    let tableId = "";
    let sessionId = "";
    let orderId = "";
    let trackingToken = "";

    before(async () => {
      pool = new Pool({ connectionString: getRequiredDatabaseUrl() });
      const adapter = new PrismaPg(pool);
      prisma = new PrismaClient({ adapter });

      const adminUuid = createTestSupabaseAuthUserId();
      const admin = await createLinkedTestUser(prisma, {
        name: "P19 Admin",
        email: `p19_admin_${suffix}@littlecanada.local`,
        role: "ADMIN",
        isActive: true,
        supabaseAuthUserId: adminUuid,
      });
      createdUserIds.push(admin.id);
      adminId = admin.id;
      mockUsers.set(admin.email, { id: adminUuid, password: "InitialPass#2026" });

      const inactiveAdmin = await createLinkedTestUser(prisma, {
        name: "P19 Inactive Admin",
        email: `p19_inactive_${suffix}@littlecanada.local`,
        role: "ADMIN",
        isActive: false,
      });
      createdUserIds.push(inactiveAdmin.id);
      inactiveAdminId = inactiveAdmin.id;

      const staff = await createLinkedTestUser(prisma, {
        name: "P19 Staff",
        email: `p19_staff_${suffix}@littlecanada.local`,
        role: "STAFF",
        isActive: true,
      });
      createdUserIds.push(staff.id);
      staffId = staff.id;

      const table = await prisma.restaurantTable.create({
        data: {
          tableNumber: `P19-${suffix}`,
          qrToken: `qr_p19_${suffix}`,
          isActive: true,
        },
      });
      tableId = table.id;

      const tableSession = await prisma.tableSession.create({
        data: {
          tableId: table.id,
          status: "OPEN",
        },
      });
      sessionId = tableSession.id;

      trackingToken = generateTrackingToken();
      const order = await prisma.order.create({
        data: {
          tableSessionId: tableSession.id,
          orderNumber: generateOrderNumber(),
          trackingTokenHash: hashTrackingToken(trackingToken),
          status: "RECEIVED",
        },
      });
      orderId = order.id;
    });

    after(async () => {
      if (orderId) {
        await prisma.order.deleteMany({ where: { id: orderId } });
      }
      if (sessionId) {
        await prisma.tableSession.deleteMany({ where: { id: sessionId } });
      }
      if (tableId) {
        await prisma.restaurantTable.deleteMany({ where: { id: tableId } });
      }
      if (createdUserIds.length > 0) {
        await prisma.auditLog.deleteMany({
          where: { userId: { in: createdUserIds } },
        });
        await prisma.user.deleteMany({
          where: { id: { in: createdUserIds } },
        });
      }
      await prisma.$disconnect();
      await pool.end();
    });

    it("rejects invalid, expired, used, inactive, and non-ADMIN tokens BEFORE remote Supabase calls", async () => {
      remoteCalls = 0;

      // Invalid token
      await assert.rejects(
        completeAdminPasswordReset(
          "does-not-exist-token",
          "NewPass#2027",
          prisma,
          supabaseOpts,
        ),
      );
      assert.equal(remoteCalls, 0);

      // Expired token
      const expiredRaw = `p19_expired_${suffix}`;
      await prisma.passwordResetToken.create({
        data: {
          userId: adminId,
          tokenHash: hashResetToken(expiredRaw),
          expiresAt: new Date(Date.now() - 60_000),
        },
      });
      await assert.rejects(
        completeAdminPasswordReset(
          expiredRaw,
          "NewPass#2027",
          prisma,
          supabaseOpts,
        ),
      );
      assert.equal(remoteCalls, 0);

      // Already used token
      const usedRaw = `p19_used_${suffix}`;
      await prisma.passwordResetToken.create({
        data: {
          userId: adminId,
          tokenHash: hashResetToken(usedRaw),
          expiresAt: new Date(Date.now() + 600_000),
          usedAt: new Date(),
        },
      });
      await assert.rejects(
        completeAdminPasswordReset(
          usedRaw,
          "NewPass#2027",
          prisma,
          supabaseOpts,
        ),
      );
      assert.equal(remoteCalls, 0);

      // Inactive ADMIN account
      const inactiveRaw = `p19_inactive_${suffix}`;
      await prisma.passwordResetToken.create({
        data: {
          userId: inactiveAdminId,
          tokenHash: hashResetToken(inactiveRaw),
          expiresAt: new Date(Date.now() + 600_000),
        },
      });
      await assert.rejects(
        completeAdminPasswordReset(
          inactiveRaw,
          "NewPass#2027",
          prisma,
          supabaseOpts,
        ),
      );
      assert.equal(remoteCalls, 0);

      // Non-ADMIN account
      const staffRaw = `p19_staff_${suffix}`;
      await prisma.passwordResetToken.create({
        data: {
          userId: staffId,
          tokenHash: hashResetToken(staffRaw),
          expiresAt: new Date(Date.now() + 600_000),
        },
      });
      await assert.rejects(
        completeAdminPasswordReset(
          staffRaw,
          "NewPass#2027",
          prisma,
          supabaseOpts,
        ),
      );
      assert.equal(remoteCalls, 0);
    });

    it("allows exactly one concurrent reset to consume a token and revokes active sessions", async () => {
      const validRaw = `p19_concurrent_${suffix}`;
      await prisma.passwordResetToken.create({
        data: {
          userId: adminId,
          tokenHash: hashResetToken(validRaw),
          expiresAt: new Date(Date.now() + 600_000),
        },
      });

      const activeSession = await createStaffSession(adminId, prisma);
      assert.ok(await validateStaffSession(activeSession.rawToken, prisma));

      const results = await Promise.allSettled([
        completeAdminPasswordReset(
          validRaw,
          "ConcurrentPass#1",
          prisma,
          supabaseOpts,
        ),
        completeAdminPasswordReset(
          validRaw,
          "ConcurrentPass#2",
          prisma,
          supabaseOpts,
        ),
      ]);

      const fulfilled = results.filter((r) => r.status === "fulfilled");
      const rejected = results.filter((r) => r.status === "rejected");
      assert.equal(fulfilled.length, 1);
      assert.equal(rejected.length, 1);

      assert.equal(
        await validateStaffSession(activeSession.rawToken, prisma),
        null,
      );
    });

    it("applies no-store cache headers to both successful and error order-tracking responses", async () => {
      const okReq = new NextRequest(
        `http://localhost:3000/api/orders/track/${trackingToken}`,
      );
      const okRes = await trackOrderGet(okReq, {
        params: Promise.resolve({ token: trackingToken }),
      });
      assert.equal(okRes.status, 200);
      assert.equal(okRes.headers.get("Cache-Control"), NO_CACHE_CONTROL);
      assert.equal(okRes.headers.get("Pragma"), "no-cache");
      assert.equal(okRes.headers.get("Vary"), "Cookie");

      const notFoundToken = generateTrackingToken();
      const errReq = new NextRequest(
        `http://localhost:3000/api/orders/track/${notFoundToken}`,
      );
      const errRes = await trackOrderGet(errReq, {
        params: Promise.resolve({ token: notFoundToken }),
      });
      assert.equal(errRes.status, 404);
      assert.equal(errRes.headers.get("Cache-Control"), NO_CACHE_CONTROL);
      assert.equal(errRes.headers.get("Pragma"), "no-cache");
      assert.equal(errRes.headers.get("Vary"), "Cookie");
    });
  });
});
