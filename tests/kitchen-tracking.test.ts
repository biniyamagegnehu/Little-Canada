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
import { generatePublicQrToken } from "@/features/tables/qr";
import { submitCustomerOrder } from "@/features/orders/service";
import { GET as trackOrderGet } from "@/app/api/orders/track/[token]/route";
import { GET as kitchenOrdersGet } from "@/app/api/kitchen/orders/route";
import { PATCH as kitchenStatusPatch } from "@/app/api/kitchen/orders/[id]/status/route";

function makeStaffRequest(
  path: string,
  options: {
    method?: string;
    token?: string;
    body?: unknown;
    origin?: string;
  } = {},
): NextRequest {
  const method = options.method ?? "GET";
  const headers: Record<string, string> = {
    host: "localhost:3000",
    ...(options.token ? { cookie: `${SESSION_COOKIE_NAME}=${options.token}` } : {}),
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

describe("Phase 7.1 — Order Processing and Tracking Backend", () => {
  let pool: Pool;
  let prisma: PrismaClient;
  const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const createdUserIds: string[] = [];
  const createdTableIds: string[] = [];
  const createdSessionIds: string[] = [];
  const createdCategoryIds: string[] = [];
  const createdProductIds: string[] = [];
  const createdOrderIds: string[] = [];

  let adminToken = "";
  let staffToken = "";
  let kitchenToken = "";
  let staffId = "";

  let tableId = "";
  let tableNumber = "";
  let tableQr = "";
  let sessionId = "";
  let productId = "";

  let order1Id = "";
  let order1Number = "";
  let order1TrackingToken = "";

  let order2Id = "";
  let order2TrackingToken = "";

  before(async () => {
    pool = new Pool({ connectionString: getRequiredDatabaseUrl() });
    const adapter = new PrismaPg(pool);
    prisma = new PrismaClient({ adapter });

    const passwordHash = await hashPassword("KitchenTest#2026!");
    const createRoleUser = async (role: UserRole) => {
      const user = await prisma.user.create({
        data: {
          name: `Kit ${role}`,
          email: `kit_${role.toLowerCase()}_${suffix}@littlecanada.local`,
          passwordHash,
          role,
          isActive: true,
        },
      });
      createdUserIds.push(user.id);
      const session = await createStaffSession(user.id, prisma);
      return { id: user.id, token: session.rawToken };
    };

    adminToken = (await createRoleUser("ADMIN")).token;
    const staff = await createRoleUser("STAFF");
    staffId = staff.id;
    staffToken = staff.token;
    kitchenToken = (await createRoleUser("KITCHEN")).token;

    tableQr = generatePublicQrToken();
    tableNumber = `KitTbl-${suffix}`;
    const table = await prisma.restaurantTable.create({
      data: {
        tableNumber,
        qrToken: tableQr,
        isActive: true,
      },
    });
    tableId = table.id;
    createdTableIds.push(table.id);

    const session = await prisma.tableSession.create({
      data: {
        tableId: table.id,
        status: "OPEN",
        openedById: staffId,
      },
    });
    sessionId = session.id;
    createdSessionIds.push(session.id);

    await prisma.payment.create({
      data: {
        tableSessionId: session.id,
        amount: "25.00",
        method: "CARD",
        status: "PENDING",
        recordedById: staffId,
      },
    });

    const cat = await prisma.category.create({
      data: { name: `KitCat-${suffix}`, sortOrder: 1, isActive: true },
    });
    createdCategoryIds.push(cat.id);

    const prod = await prisma.product.create({
      data: {
        categoryId: cat.id,
        name: `KitBurger-${suffix}`,
        price: "12.50",
        isActive: true,
        isAvailable: true,
        sortOrder: 1,
      },
    });
    productId = prod.id;
    createdProductIds.push(prod.id);

    const res1 = await submitCustomerOrder(
      {
        qrToken: tableQr,
        items: [{ productId, quantity: 2 }],
        notes: "No pickles",
      },
      `kit_ord1_${suffix}`,
      prisma,
    );
    order1Number = res1.order.orderNumber;
    order1TrackingToken = res1.order.trackingToken;
    const db1 = await prisma.order.findUniqueOrThrow({
      where: { orderNumber: order1Number },
    });
    order1Id = db1.id;
    createdOrderIds.push(db1.id);

    const res2 = await submitCustomerOrder(
      {
        qrToken: tableQr,
        items: [{ productId, quantity: 1 }],
      },
      `kit_ord2_${suffix}`,
      prisma,
    );
    order2TrackingToken = res2.order.trackingToken;
    const db2 = await prisma.order.findUniqueOrThrow({
      where: { orderNumber: res2.order.orderNumber },
    });
    order2Id = db2.id;
    createdOrderIds.push(db2.id);
  });

  after(async () => {
    if (createdOrderIds.length > 0) {
      await prisma.auditLog.deleteMany({
        where: { entityType: "Order", entityId: { in: createdOrderIds } },
      });
    }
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
      for (const tid of createdTableIds) {
        await prisma.idempotencyRecord.deleteMany({
          where: { idempotencyKey: { startsWith: `order:${tid}:` } },
        });
      }
      await prisma.restaurantTable.deleteMany({
        where: { id: { in: createdTableIds } },
      });
    }
    if (createdProductIds.length > 0) {
      await prisma.product.deleteMany({
        where: { id: { in: createdProductIds } },
      });
    }
    if (createdCategoryIds.length > 0) {
      await prisma.category.deleteMany({
        where: { id: { in: createdCategoryIds } },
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

  it("tracks customer orders publicly by token without exposing DB IDs or tracking hashes", async () => {
    const validRes = await trackOrderGet(
      new NextRequest(
        `http://localhost:3000/api/orders/track/${encodeURIComponent(order1TrackingToken)}`,
      ),
      { params: Promise.resolve({ token: order1TrackingToken }) },
    );
    assert.equal(validRes.status, 200);
    const validJson = await validRes.json();
    const tracked = validJson.data.order;

    assert.equal(tracked.orderNumber, order1Number);
    assert.equal(tracked.tableNumber, tableNumber);
    assert.equal(tracked.status, "RECEIVED");
    assert.equal(tracked.totalAmount, "25.00");
    assert.equal(tracked.items.length, 1);
    assert.equal(tracked.items[0].productName, `KitBurger-${suffix}`);
    assert.equal(tracked.items[0].quantity, 2);

    assert.equal("id" in tracked, false);
    assert.equal("tableId" in tracked, false);
    assert.equal("tableSessionId" in tracked, false);
    assert.equal("trackingToken" in tracked, false);
    assert.equal("trackingTokenHash" in tracked, false);

    // Invalid token -> 400
    const invalidRes = await trackOrderGet(
      new NextRequest("http://localhost:3000/api/orders/track/short"),
      { params: Promise.resolve({ token: "short" }) },
    );
    assert.equal(invalidRes.status, 400);

    // Unknown token -> 404 (token not echoed in error)
    const unknownToken = "unknown_valid_format_token_1234567890";
    const unknownRes = await trackOrderGet(
      new NextRequest(
        `http://localhost:3000/api/orders/track/${unknownToken}`,
      ),
      { params: Promise.resolve({ token: unknownToken }) },
    );
    assert.equal(unknownRes.status, 404);
    const unknownBody = await unknownRes.text();
    assert.equal(unknownBody.includes(unknownToken), false);
  });

  it("enforces ORDERS_VIEW on GET /api/kitchen/orders with filtering, pagination, and no tracking credentials", async () => {
    const unauth = await kitchenOrdersGet(
      makeStaffRequest("/api/kitchen/orders"),
    );
    assert.equal(unauth.status, 401);

    for (const token of [adminToken, kitchenToken, staffToken]) {
      const res = await kitchenOrdersGet(
        makeStaffRequest(
          `/api/kitchen/orders?tableId=${encodeURIComponent(tableId)}&page=1&limit=10`,
          { token },
        ),
      );
      assert.equal(res.status, 200);
      const json = await res.json();
      assert.equal(json.data.items.length, 2);
      assert.equal(json.data.pagination.total, 2);
      assert.ok(typeof json.data.serverTime === "string");
      assert.equal("trackingToken" in json.data.items[0], false);
      assert.equal("trackingTokenHash" in json.data.items[0], false);
      assert.equal(json.data.items[0].tableNumber, tableNumber);
    }

    // Pagination limit=1
    const page1 = await kitchenOrdersGet(
      makeStaffRequest(
        `/api/kitchen/orders?tableId=${encodeURIComponent(tableId)}&page=1&limit=1`,
        { token: kitchenToken },
      ),
    );
    assert.equal(page1.status, 200);
    const page1Json = await page1.json();
    assert.equal(page1Json.data.items.length, 1);
    assert.equal(page1Json.data.pagination.totalPages, 2);
  });

  it("enforces status transitions, RBAC, CSRF, audit logs, and leaves payment/session untouched", async () => {
    // Unauth & STAFF denied on PATCH
    const unauthPatch = await kitchenStatusPatch(
      makeStaffRequest(`/api/kitchen/orders/${order1Id}/status`, {
        method: "PATCH",
        body: { status: "PREPARING" },
      }),
      { params: Promise.resolve({ id: order1Id }) },
    );
    assert.equal(unauthPatch.status, 401);

    const staffPatch = await kitchenStatusPatch(
      makeStaffRequest(`/api/kitchen/orders/${order1Id}/status`, {
        method: "PATCH",
        token: staffToken,
        body: { status: "PREPARING" },
      }),
      { params: Promise.resolve({ id: order1Id }) },
    );
    assert.equal(staffPatch.status, 403);

    // CSRF rejection
    const csrfPatch = await kitchenStatusPatch(
      makeStaffRequest(`/api/kitchen/orders/${order1Id}/status`, {
        method: "PATCH",
        token: kitchenToken,
        origin: "https://evil.example.com",
        body: { status: "PREPARING" },
      }),
      { params: Promise.resolve({ id: order1Id }) },
    );
    assert.equal(csrfPatch.status, 403);

    // Reject extra client-supplied fields
    const strictFail = await kitchenStatusPatch(
      makeStaffRequest(`/api/kitchen/orders/${order1Id}/status`, {
        method: "PATCH",
        token: kitchenToken,
        body: { status: "PREPARING", staffId: "fake_id" },
      }),
      { params: Promise.resolve({ id: order1Id }) },
    );
    assert.equal(strictFail.status, 400);

    // Reject skipping RECEIVED -> READY or RECEIVED -> SERVED
    const skipReady = await kitchenStatusPatch(
      makeStaffRequest(`/api/kitchen/orders/${order1Id}/status`, {
        method: "PATCH",
        token: kitchenToken,
        body: { status: "READY" },
      }),
      { params: Promise.resolve({ id: order1Id }) },
    );
    assert.equal(skipReady.status, 409);

    // RECEIVED -> PREPARING (KITCHEN)
    const toPrep = await kitchenStatusPatch(
      makeStaffRequest(`/api/kitchen/orders/${order1Id}/status`, {
        method: "PATCH",
        token: kitchenToken,
        body: { status: "PREPARING" },
      }),
      { params: Promise.resolve({ id: order1Id }) },
    );
    assert.equal(toPrep.status, 200);
    assert.equal((await toPrep.json()).data.order.status, "PREPARING");

    // Reject backward PREPARING -> RECEIVED
    const backward = await kitchenStatusPatch(
      makeStaffRequest(`/api/kitchen/orders/${order1Id}/status`, {
        method: "PATCH",
        token: kitchenToken,
        body: { status: "RECEIVED" },
      }),
      { params: Promise.resolve({ id: order1Id }) },
    );
    assert.equal(backward.status, 409);

    // PREPARING -> READY (ADMIN)
    const toReady = await kitchenStatusPatch(
      makeStaffRequest(`/api/kitchen/orders/${order1Id}/status`, {
        method: "PATCH",
        token: adminToken,
        body: { status: "READY" },
      }),
      { params: Promise.resolve({ id: order1Id }) },
    );
    assert.equal(toReady.status, 200);
    assert.equal((await toReady.json()).data.order.status, "READY");

    // Cannot cancel READY order
    const cancelReady = await kitchenStatusPatch(
      makeStaffRequest(`/api/kitchen/orders/${order1Id}/status`, {
        method: "PATCH",
        token: kitchenToken,
        body: { status: "CANCELLED" },
      }),
      { params: Promise.resolve({ id: order1Id }) },
    );
    assert.equal(cancelReady.status, 409);

    // READY -> SERVED
    const toServed = await kitchenStatusPatch(
      makeStaffRequest(`/api/kitchen/orders/${order1Id}/status`, {
        method: "PATCH",
        token: kitchenToken,
        body: { status: "SERVED" },
      }),
      { params: Promise.resolve({ id: order1Id }) },
    );
    assert.equal(toServed.status, 200);
    const servedOrder = (await toServed.json()).data.order;
    assert.equal(servedOrder.status, "SERVED");
    assert.ok(servedOrder.servedAt);

    // SERVED cannot be reopened
    const reopenServed = await kitchenStatusPatch(
      makeStaffRequest(`/api/kitchen/orders/${order1Id}/status`, {
        method: "PATCH",
        token: adminToken,
        body: { status: "PREPARING" },
      }),
      { params: Promise.resolve({ id: order1Id }) },
    );
    assert.equal(reopenServed.status, 409);

    // Default ACTIVE kitchen query now excludes SERVED order1 and shows only order2
    const activeAfterServe = await kitchenOrdersGet(
      makeStaffRequest(
        `/api/kitchen/orders?tableId=${encodeURIComponent(tableId)}`,
        { token: kitchenToken },
      ),
    );
    assert.equal(activeAfterServe.status, 200);
    const activeItems = (await activeAfterServe.json()).data.items;
    assert.equal(activeItems.length, 1);
    assert.equal(activeItems[0].id, order2Id);

    // Payment & TableSession remain untouched (PENDING & OPEN)
    const dbSession = await prisma.tableSession.findUniqueOrThrow({
      where: { id: sessionId },
      include: { payment: true },
    });
    assert.equal(dbSession.status, "OPEN");
    assert.equal(dbSession.payment?.status, "PENDING");
  });

  it("handles cancellation, terminal CANCELLED state, and concurrent status update conflicts", async () => {
    // Concurrent transition on order2: both try RECEIVED -> PREPARING (or PREPARING vs CANCELLED)
    const [raceA, raceB] = await Promise.all([
      kitchenStatusPatch(
        makeStaffRequest(`/api/kitchen/orders/${order2Id}/status`, {
          method: "PATCH",
          token: kitchenToken,
          body: { status: "PREPARING" },
        }),
        { params: Promise.resolve({ id: order2Id }) },
      ),
      kitchenStatusPatch(
        makeStaffRequest(`/api/kitchen/orders/${order2Id}/status`, {
          method: "PATCH",
          token: adminToken,
          body: { status: "CANCELLED", reason: "Kitchen out of stock" },
        }),
        { params: Promise.resolve({ id: order2Id }) },
      ),
    ]);

    const raceStatuses = [raceA.status, raceB.status].sort();
    assert.deepEqual(raceStatuses, [200, 409]);

    // Ensure order2 ends up CANCELLED if it wasn't already
    const current2 = await prisma.order.findUniqueOrThrow({
      where: { id: order2Id },
    });
    if (current2.status !== "CANCELLED") {
      const cancelRes = await kitchenStatusPatch(
        makeStaffRequest(`/api/kitchen/orders/${order2Id}/status`, {
          method: "PATCH",
          token: adminToken,
          body: { status: "CANCELLED", reason: "Customer requested cancel" },
        }),
        { params: Promise.resolve({ id: order2Id }) },
      );
      assert.equal(cancelRes.status, 200);
    }

    // CANCELLED cannot be reopened
    const reopenCancelled = await kitchenStatusPatch(
      makeStaffRequest(`/api/kitchen/orders/${order2Id}/status`, {
        method: "PATCH",
        token: kitchenToken,
        body: { status: "PREPARING" },
      }),
      { params: Promise.resolve({ id: order2Id }) },
    );
    assert.equal(reopenCancelled.status, 409);

    // Tracking endpoint reflects CANCELLED status and items remain intact
    const trackCancelled = await trackOrderGet(
      new NextRequest(
        `http://localhost:3000/api/orders/track/${encodeURIComponent(order2TrackingToken)}`,
      ),
      { params: Promise.resolve({ token: order2TrackingToken }) },
    );
    assert.equal(trackCancelled.status, 200);
    const tracked2 = (await trackCancelled.json()).data.order;
    assert.equal(tracked2.status, "CANCELLED");
    assert.ok(tracked2.cancelledAt);
    assert.equal(tracked2.items.length, 1);

    // AuditLog recorded status transitions
    const audits = await prisma.auditLog.findMany({
      where: { entityType: "Order", entityId: { in: [order1Id, order2Id] } },
    });
    assert.ok(audits.length >= 4);
  });
});
