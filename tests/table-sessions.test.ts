import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { NextRequest } from "next/server";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { PrismaClient } from "@/generated/prisma/client";
import type { UserRole } from "@/generated/prisma/enums";
import { getRequiredDatabaseUrl } from "@/lib/config/env";
import { SESSION_COOKIE_NAME } from "@/features/auth/cookies";
import { hashPassword } from "@/features/auth/password";
import { createStaffSession } from "@/features/auth/session";
import {
  GET as listSessionsGet,
  POST as openSessionPost,
} from "@/app/api/admin/table-sessions/route";
import { GET as getSessionGet } from "@/app/api/admin/table-sessions/[id]/route";
import { POST as closeSessionPost } from "@/app/api/admin/table-sessions/[id]/close/route";

function makeRequest(
  path: string,
  options: {
    method?: string;
    token?: string;
    body?: unknown;
    origin?: string;
    extraHeaders?: Record<string, string>;
  } = {},
): NextRequest {
  const method = options.method ?? "GET";
  const headers: Record<string, string> = {
    host: "localhost:3000",
    ...(options.token ? { cookie: `${SESSION_COOKIE_NAME}=${options.token}` } : {}),
    ...options.extraHeaders,
  };
  if (method !== "GET" && method !== "HEAD") {
    headers["origin"] = options.origin ?? "http://localhost:3000";
    if (options.body !== undefined) {
      headers["content-type"] = "application/json";
    }
  }

  return new NextRequest(`http://localhost:3000${path}`, {
    method,
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
}

describe("Phase 5.1 — Table Session Management Backend", () => {
  let pool: Pool;
  let prisma: PrismaClient;
  const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const createdUserIds: string[] = [];
  const createdTableIds: string[] = [];
  const createdSessionIds: string[] = [];

  let adminId = "";
  let staffId = "";
  let adminToken = "";
  let staffToken = "";
  let kitchenToken = "";

  before(async () => {
    pool = new Pool({ connectionString: getRequiredDatabaseUrl() });
    const adapter = new PrismaPg(pool);
    prisma = new PrismaClient({ adapter });

    const passwordHash = await hashPassword("SessionTest#2026!");
    const createRoleUser = async (role: UserRole) => {
      const user = await prisma.user.create({
        data: {
          name: `Sess ${role}`,
          email: `sess_${role.toLowerCase()}_${suffix}@littlecanada.local`,
          passwordHash,
          role,
          isActive: true,
        },
      });
      createdUserIds.push(user.id);
      const session = await createStaffSession(user.id, prisma);
      return { id: user.id, token: session.rawToken };
    };

    const admin = await createRoleUser("ADMIN");
    adminId = admin.id;
    adminToken = admin.token;

    const staff = await createRoleUser("STAFF");
    staffId = staff.id;
    staffToken = staff.token;

    kitchenToken = (await createRoleUser("KITCHEN")).token;
  });

  after(async () => {
    if (createdSessionIds.length > 0) {
      await prisma.payment.deleteMany({
        where: { tableSessionId: { in: createdSessionIds } },
      });
      await prisma.order.deleteMany({
        where: { tableSessionId: { in: createdSessionIds } },
      });
      await prisma.tableSession.deleteMany({
        where: { id: { in: createdSessionIds } },
      });
    }
    if (createdTableIds.length > 0) {
      await prisma.restaurantTable.deleteMany({
        where: { id: { in: createdTableIds } },
      });
    }
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({
        where: { id: { in: createdUserIds } },
      });
    }
    await prisma.$disconnect();
    await pool.end();
  });

  it("opens, lists, retrieves, enforces closure rules, and preserves historical sessions", async () => {
    const activeTable = await prisma.restaurantTable.create({
      data: {
        tableNumber: `ST-A-${suffix}`,
        qrToken: `sqr-a-${suffix}`,
        isActive: true,
      },
    });
    const inactiveTable = await prisma.restaurantTable.create({
      data: {
        tableNumber: `ST-I-${suffix}`,
        qrToken: `sqr-i-${suffix}`,
        isActive: false,
      },
    });
    createdTableIds.push(activeTable.id, inactiveTable.id);

    // 1. Reject opening on inactive table (409)
    assert.equal(
      (
        await openSessionPost(
          makeRequest("/api/admin/table-sessions", {
            method: "POST",
            token: staffToken,
            body: { tableId: inactiveTable.id },
          }),
        )
      ).status,
      409,
    );

    // 2. Reject invalid input & missing table (400 / 404)
    assert.equal(
      (
        await openSessionPost(
          makeRequest("/api/admin/table-sessions", {
            method: "POST",
            token: staffToken,
            body: { tableId: "" },
          }),
        )
      ).status,
      400,
    );
    assert.equal(
      (
        await openSessionPost(
          makeRequest("/api/admin/table-sessions", {
            method: "POST",
            token: staffToken,
            body: { tableId: `missing_${suffix}` },
          }),
        )
      ).status,
      404,
    );

    // 3. Open session on active table -> 201 with openedBy recorded
    const openRes = await openSessionPost(
      makeRequest("/api/admin/table-sessions", {
        method: "POST",
        token: staffToken,
        body: { tableId: activeTable.id },
      }),
    );
    assert.equal(openRes.status, 201);
    const s1 = (await openRes.json()).data.session;
    createdSessionIds.push(s1.id);
    assert.equal(s1.status, "OPEN");
    assert.equal(s1.openedBy.id, staffId);
    assert.equal(s1.closedBy, null);

    // 4. Reject second OPEN session on same table (409)
    assert.equal(
      (
        await openSessionPost(
          makeRequest("/api/admin/table-sessions", {
            method: "POST",
            token: adminToken,
            body: { tableId: activeTable.id },
          }),
        )
      ).status,
      409,
    );

    // 5. Reject closing when orders are RECEIVED / PREPARING / READY (409)
    const o1 = await prisma.order.create({
      data: {
        tableSessionId: s1.id,
        orderNumber: `SO-1-${suffix}`,
        trackingTokenHash: `strk-1-${suffix}`,
        status: "RECEIVED",
      },
    });
    const o2 = await prisma.order.create({
      data: {
        tableSessionId: s1.id,
        orderNumber: `SO-2-${suffix}`,
        trackingTokenHash: `strk-2-${suffix}`,
        status: "PREPARING",
      },
    });
    const o3 = await prisma.order.create({
      data: {
        tableSessionId: s1.id,
        orderNumber: `SO-3-${suffix}`,
        trackingTokenHash: `strk-3-${suffix}`,
        status: "READY",
      },
    });

    assert.equal(
      (
        await closeSessionPost(
          makeRequest(`/api/admin/table-sessions/${s1.id}/close`, {
            method: "POST",
            token: staffToken,
          }),
          { params: Promise.resolve({ id: s1.id }) },
        )
      ).status,
      409,
    );

    // Mark all orders SERVED/CANCELLED, still missing payment -> 409
    await prisma.order.update({
      where: { id: o1.id },
      data: { status: "SERVED", servedAt: new Date() },
    });
    await prisma.order.update({
      where: { id: o2.id },
      data: { status: "SERVED", servedAt: new Date() },
    });
    await prisma.order.update({
      where: { id: o3.id },
      data: { status: "CANCELLED", cancelledAt: new Date() },
    });

    assert.equal(
      (
        await closeSessionPost(
          makeRequest(`/api/admin/table-sessions/${s1.id}/close`, {
            method: "POST",
            token: staffToken,
          }),
          { params: Promise.resolve({ id: s1.id }) },
        )
      ).status,
      409,
    );

    // Record PAID payment -> close succeeds (200) with closedBy = adminId
    await prisma.payment.create({
      data: {
        tableSessionId: s1.id,
        amount: "35.00",
        method: "CARD",
        status: "PAID",
        recordedById: adminId,
        paidAt: new Date(),
      },
    });

    const closeRes = await closeSessionPost(
      makeRequest(`/api/admin/table-sessions/${s1.id}/close`, {
        method: "POST",
        token: adminToken,
      }),
      { params: Promise.resolve({ id: s1.id }) },
    );
    assert.equal(closeRes.status, 200);
    const closed = (await closeRes.json()).data.session;
    assert.equal(closed.status, "CLOSED");
    assert.equal(closed.closedBy.id, adminId);
    assert.ok(closed.closedAt);
    assert.equal(closed.orders.length, 3);
    assert.equal("trackingTokenHash" in closed.orders[0], false);

    // 6. Reject closing already closed session (409)
    assert.equal(
      (
        await closeSessionPost(
          makeRequest(`/api/admin/table-sessions/${s1.id}/close`, {
            method: "POST",
            token: adminToken,
          }),
          { params: Promise.resolve({ id: s1.id }) },
        )
      ).status,
      409,
    );

    // 7. Allow opening a new session after previous is closed (historical preserved)
    const openRes2 = await openSessionPost(
      makeRequest("/api/admin/table-sessions", {
        method: "POST",
        token: staffToken,
        body: { tableId: activeTable.id },
      }),
    );
    assert.equal(openRes2.status, 201);
    const s2 = (await openRes2.json()).data.session;
    createdSessionIds.push(s2.id);

    // 8. List with filters/pagination & Get details (including 404 on unknown ID)
    const listRes = await listSessionsGet(
      makeRequest(
        `/api/admin/table-sessions?tableId=${activeTable.id}&sortOrder=desc&page=1&pageSize=10`,
        { token: staffToken },
      ),
    );
    assert.equal(listRes.status, 200);
    const listJson = await listRes.json();
    assert.equal(listJson.data.items.length, 2);

    const detailRes = await getSessionGet(
      makeRequest(`/api/admin/table-sessions/${s1.id}`, { token: staffToken }),
      { params: Promise.resolve({ id: s1.id }) },
    );
    assert.equal(detailRes.status, 200);

    const missingDetail = await getSessionGet(
      makeRequest(`/api/admin/table-sessions/missing_${suffix}`, {
        token: staffToken,
      }),
      { params: Promise.resolve({ id: `missing_${suffix}` }) },
    );
    assert.equal(missingDetail.status, 404);
  });

  it("prevents concurrent double-open and concurrent double-close races", async () => {
    const raceTable = await prisma.restaurantTable.create({
      data: {
        tableNumber: `ST-RACE-${suffix}`,
        qrToken: `sqr-race-${suffix}`,
        isActive: true,
      },
    });
    createdTableIds.push(raceTable.id);

    // Concurrent open requests
    const openResults = await Promise.all([
      openSessionPost(
        makeRequest("/api/admin/table-sessions", {
          method: "POST",
          token: adminToken,
          body: { tableId: raceTable.id },
        }),
      ),
      openSessionPost(
        makeRequest("/api/admin/table-sessions", {
          method: "POST",
          token: staffToken,
          body: { tableId: raceTable.id },
        }),
      ),
    ]);

    const openStatuses = openResults.map((r) => r.status).sort();
    assert.deepEqual(openStatuses, [201, 409]);

    const winner = openResults.find((r) => r.status === 201)!;
    const raceSessionId = (await winner.json()).data.session.id as string;
    createdSessionIds.push(raceSessionId);

    // Record PAID payment so session is eligible for closing
    await prisma.payment.create({
      data: {
        tableSessionId: raceSessionId,
        amount: "10.00",
        method: "CASH",
        status: "PAID",
        recordedById: staffId,
        paidAt: new Date(),
      },
    });

    // Concurrent close requests
    const closeResults = await Promise.all([
      closeSessionPost(
        makeRequest(`/api/admin/table-sessions/${raceSessionId}/close`, {
          method: "POST",
          token: adminToken,
        }),
        { params: Promise.resolve({ id: raceSessionId }) },
      ),
      closeSessionPost(
        makeRequest(`/api/admin/table-sessions/${raceSessionId}/close`, {
          method: "POST",
          token: staffToken,
        }),
        { params: Promise.resolve({ id: raceSessionId }) },
      ),
    ]);

    const closeStatuses = closeResults.map((r) => r.status).sort();
    assert.deepEqual(closeStatuses, [200, 409]);
  });

  it("enforces TABLES_AND_SESSIONS RBAC and CSRF protection", async () => {
    // Unauthenticated -> 401
    assert.equal(
      (await listSessionsGet(makeRequest("/api/admin/table-sessions"))).status,
      401,
    );

    // KITCHEN -> 403 even with spoofed role header
    assert.equal(
      (
        await listSessionsGet(
          makeRequest("/api/admin/table-sessions", {
            token: kitchenToken,
            extraHeaders: { "x-user-role": "ADMIN" },
          }),
        )
      ).status,
      403,
    );
    assert.equal(
      (
        await openSessionPost(
          makeRequest("/api/admin/table-sessions", {
            method: "POST",
            token: kitchenToken,
            body: { tableId: "any" },
            extraHeaders: { "x-user-role": "STAFF" },
          }),
        )
      ).status,
      403,
    );

    // Cross-origin state-changing request -> 403
    assert.equal(
      (
        await openSessionPost(
          makeRequest("/api/admin/table-sessions", {
            method: "POST",
            token: adminToken,
            origin: "https://evil.example",
            body: { tableId: "any" },
          }),
        )
      ).status,
      403,
    );
  });
});
