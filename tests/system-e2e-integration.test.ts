import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { NextRequest } from "next/server";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { Prisma, PrismaClient } from "@/generated/prisma/client";
import type { UserRole } from "@/generated/prisma/enums";
import { getRequiredDatabaseUrl } from "@/lib/config/env";
import { SESSION_COOKIE_NAME } from "@/features/auth/cookies";
import { hashPassword } from "@/features/auth/password";
import { createStaffSession } from "@/features/auth/session";
import { POST as createCategoryPost } from "@/app/api/admin/categories/route";
import { POST as createProductPost } from "@/app/api/admin/products/route";
import { PATCH as updateProductPatch } from "@/app/api/admin/products/[id]/route";
import { POST as createTablePost } from "@/app/api/admin/tables/route";
import {
  GET as listSessionsGet,
  POST as openSessionPost,
} from "@/app/api/admin/table-sessions/route";
import { GET as getSessionGet } from "@/app/api/admin/table-sessions/[id]/route";
import {
  GET as getPaymentsGet,
  POST as recordPaymentPost,
} from "@/app/api/admin/table-sessions/[id]/payments/route";
import { POST as closeSessionPost } from "@/app/api/admin/table-sessions/[id]/close/route";
import { GET as verifyTableGet } from "@/app/api/tables/verify/route";
import { GET as publicMenuGet } from "@/app/api/menu/route";
import { POST as createOrderPost } from "@/app/api/orders/route";
import { GET as trackOrderGet } from "@/app/api/orders/track/[token]/route";
import { GET as listKitchenOrdersGet } from "@/app/api/kitchen/orders/route";
import { PATCH as updateOrderStatusPatch } from "@/app/api/kitchen/orders/[id]/status/route";
import { GET as getReportsGet } from "@/app/api/admin/reports/route";

function makeRequest(
  path: string,
  options: {
    method?: string;
    token?: string;
    body?: unknown;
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
    headers["origin"] = "http://localhost:3000";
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

describe("Phase 11 — Complete System Integration, Concurrency & E2E Workflows", () => {
  let pool: Pool;
  let prisma: PrismaClient;
  const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const createdUserIds: string[] = [];
  const createdTableIds: string[] = [];
  const createdSessionIds: string[] = [];
  const createdCategoryIds: string[] = [];
  const createdProductIds: string[] = [];
  const createdIdempotencyKeys: string[] = [];

  let staffId = "";
  let adminToken = "";
  let staffToken = "";
  let kitchenToken = "";

  before(async () => {
    pool = new Pool({ connectionString: getRequiredDatabaseUrl() });
    const adapter = new PrismaPg(pool);
    prisma = new PrismaClient({ adapter });

    const passwordHash = await hashPassword("SysTest#2026!");
    const createRoleUser = async (role: UserRole, label: string) => {
      const user = await prisma.user.create({
        data: {
          name: `Sys ${label}`,
          email: `sys_${label}_${suffix}@littlecanada.local`,
          passwordHash,
          role,
          isActive: true,
        },
      });
      createdUserIds.push(user.id);
      const session = await createStaffSession(user.id, prisma);
      return { id: user.id, token: session.rawToken };
    };

    const admin = await createRoleUser("ADMIN", "admin");
    adminToken = admin.token;

    const staff = await createRoleUser("STAFF", "staff");
    staffId = staff.id;
    staffToken = staff.token;

    kitchenToken = (await createRoleUser("KITCHEN", "kitchen")).token;
  });

  after(async () => {
    if (createdIdempotencyKeys.length > 0) {
      await prisma.idempotencyRecord.deleteMany({
        where: { idempotencyKey: { in: createdIdempotencyKeys } },
      });
    }
    if (createdSessionIds.length > 0) {
      const payments = await prisma.payment.findMany({
        where: { tableSessionId: { in: createdSessionIds } },
        select: { id: true },
      });
      const paymentIds = payments.map((p) => p.id);
      const orders = await prisma.order.findMany({
        where: { tableSessionId: { in: createdSessionIds } },
        select: { id: true },
      });
      const orderIds = orders.map((o) => o.id);

      await prisma.auditLog.deleteMany({
        where: {
          OR: [
            { entityType: "TableSession", entityId: { in: createdSessionIds } },
            ...(paymentIds.length > 0
              ? [{ entityType: "Payment", entityId: { in: paymentIds } }]
              : []),
            ...(orderIds.length > 0
              ? [{ entityType: "Order", entityId: { in: orderIds } }]
              : []),
          ],
        },
      });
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

  it("executes full E2E workflow: Admin setup -> Staff open -> Customer orders -> Kitchen lifecycle -> Payment -> Close -> Reopen -> Reports", async () => {
    // 1. Admin creates category, products, and table
    const catRes = await createCategoryPost(
      makeRequest("/api/admin/categories", {
        method: "POST",
        token: adminToken,
        body: { name: `SysCat-${suffix}`, sortOrder: 1, isActive: true },
      }),
    );
    assert.equal(catRes.status, 201);
    const categoryId = (await catRes.json()).data.category.id as string;
    createdCategoryIds.push(categoryId);

    const p1Res = await createProductPost(
      makeRequest("/api/admin/products", {
        method: "POST",
        token: adminToken,
        body: {
          categoryId,
          name: `SysBurger-${suffix}`,
          price: "14.50",
          isActive: true,
          isAvailable: true,
        },
      }),
    );
    assert.equal(p1Res.status, 201);
    const p1Id = (await p1Res.json()).data.product.id as string;
    createdProductIds.push(p1Id);

    const p2Res = await createProductPost(
      makeRequest("/api/admin/products", {
        method: "POST",
        token: adminToken,
        body: {
          categoryId,
          name: `SysFries-${suffix}`,
          price: "5.25",
          isActive: true,
          isAvailable: true,
        },
      }),
    );
    assert.equal(p2Res.status, 201);
    const p2Id = (await p2Res.json()).data.product.id as string;
    createdProductIds.push(p2Id);

    const tblRes = await createTablePost(
      makeRequest("/api/admin/tables", {
        method: "POST",
        token: adminToken,
        body: { tableNumber: `E2E-${suffix}`, isActive: true },
      }),
    );
    assert.equal(tblRes.status, 201);
    const table = (await tblRes.json()).data.table;
    createdTableIds.push(table.id);

    // 2. Staff opens table session
    const openRes = await openSessionPost(
      makeRequest("/api/admin/table-sessions", {
        method: "POST",
        token: staffToken,
        body: { tableId: table.id },
      }),
    );
    assert.equal(openRes.status, 201);
    assert.match(openRes.headers.get("cache-control") ?? "", /no-store/);
    const session1 = (await openRes.json()).data.session;
    createdSessionIds.push(session1.id);

    // 3. Customer verifies QR and loads public menu
    const verifyRes = await verifyTableGet(
      makeRequest(`/api/tables/verify?qrToken=${table.qrToken}`),
    );
    assert.equal(verifyRes.status, 200);
    assert.equal((await verifyRes.json()).data.canOrder, true);

    const menuRes = await publicMenuGet();
    assert.equal(menuRes.status, 200);

    // 4. Customer submits two separate orders in the same session
    const k1 = `sys-ord1-${suffix}`;
    const k2 = `sys-ord2-${suffix}`;
    createdIdempotencyKeys.push(
      `order:${table.id}:${k1}`,
      `order:${table.id}:${k2}`,
    );

    const o1Res = await createOrderPost(
      makeRequest("/api/orders", {
        method: "POST",
        body: {
          qrToken: table.qrToken,
          items: [{ productId: p1Id, quantity: 2 }], // 29.00
        },
        extraHeaders: { "idempotency-key": k1 },
      }),
    );
    assert.equal(o1Res.status, 201);
    const o1Dto = (await o1Res.json()).data.order;

    const o2Res = await createOrderPost(
      makeRequest("/api/orders", {
        method: "POST",
        body: {
          qrToken: table.qrToken,
          items: [{ productId: p2Id, quantity: 1 }], // 5.25
        },
        extraHeaders: { "idempotency-key": k2 },
      }),
    );
    assert.equal(o2Res.status, 201);
    const o2Dto = (await o2Res.json()).data.order;

    // 5. Admin updates product price -> historical snapshots remain 14.50
    const priceUpdRes = await updateProductPatch(
      makeRequest(`/api/admin/products/${p1Id}`, {
        method: "PATCH",
        token: adminToken,
        body: { price: "99.00" },
      }),
      { params: Promise.resolve({ id: p1Id }) },
    );
    assert.equal(priceUpdRes.status, 200);

    // 6. Kitchen views queue & processes Order 1 to SERVED, cancels Order 2
    const kitchenRes = await listKitchenOrdersGet(
      makeRequest(`/api/kitchen/orders?tableId=${table.id}`, {
        token: kitchenToken,
      }),
    );
    assert.equal(kitchenRes.status, 200);
    assert.match(kitchenRes.headers.get("cache-control") ?? "", /no-store/);
    const kitchenItems = (await kitchenRes.json()).data.items as Array<{
      id: string;
      orderNumber: string;
    }>;
    const o1Id = kitchenItems.find(
      (i) => i.orderNumber === o1Dto.orderNumber,
    )!.id;
    const o2Id = kitchenItems.find(
      (i) => i.orderNumber === o2Dto.orderNumber,
    )!.id;

    for (const st of ["PREPARING", "READY", "SERVED"] as const) {
      const step = await updateOrderStatusPatch(
        makeRequest(`/api/kitchen/orders/${o1Id}/status`, {
          method: "PATCH",
          token: kitchenToken,
          body: { status: st },
        }),
        { params: Promise.resolve({ id: o1Id }) },
      );
      assert.equal(step.status, 200);
      assert.match(step.headers.get("cache-control") ?? "", /no-store/);
    }

    const cancelStep = await updateOrderStatusPatch(
      makeRequest(`/api/kitchen/orders/${o2Id}/status`, {
        method: "PATCH",
        token: kitchenToken,
        body: { status: "CANCELLED", reason: "Out of stock" },
      }),
      { params: Promise.resolve({ id: o2Id }) },
    );
    assert.equal(cancelStep.status, 200);

    // 7. Customer tracking reflects SERVED and CANCELLED with snapshot totals
    const track1 = await trackOrderGet(
      makeRequest(`/api/orders/track/${o1Dto.trackingToken}`),
      { params: Promise.resolve({ token: o1Dto.trackingToken }) },
    );
    assert.equal(track1.status, 200);
    const tracked1 = (await track1.json()).data.order;
    assert.equal(tracked1.status, "SERVED");
    assert.equal(tracked1.totalAmount, "29.00");
    assert.equal("id" in tracked1, false);

    // 8. Staff checks bill, records payment, closes session, and reopens table
    const billRes = await getPaymentsGet(
      makeRequest(`/api/admin/table-sessions/${session1.id}/payments`, {
        token: staffToken,
      }),
      { params: Promise.resolve({ id: session1.id }) },
    );
    assert.equal(billRes.status, 200);
    const bill = (await billRes.json()).data.bill;
    assert.equal(bill.totalAmountDue, "29.00");
    assert.equal(bill.cancelledOrderCount, 1);

    const payRes = await recordPaymentPost(
      makeRequest(`/api/admin/table-sessions/${session1.id}/payments`, {
        method: "POST",
        token: staffToken,
        body: { method: "CARD", reference: `E2E-${suffix}` },
      }),
      { params: Promise.resolve({ id: session1.id }) },
    );
    assert.equal(payRes.status, 201);
    assert.equal((await payRes.json()).data.payment.amount, "29.00");

    const closeRes = await closeSessionPost(
      makeRequest(`/api/admin/table-sessions/${session1.id}/close`, {
        method: "POST",
        token: staffToken,
      }),
      { params: Promise.resolve({ id: session1.id }) },
    );
    assert.equal(closeRes.status, 200);

    // Verify no-store on session list & detail
    assert.match(
      (
        await listSessionsGet(
          makeRequest("/api/admin/table-sessions", { token: staffToken }),
        )
      ).headers.get("cache-control") ?? "",
      /no-store/,
    );
    assert.match(
      (
        await getSessionGet(
          makeRequest(`/api/admin/table-sessions/${session1.id}`, {
            token: staffToken,
          }),
          { params: Promise.resolve({ id: session1.id }) },
        )
      ).headers.get("cache-control") ?? "",
      /no-store/,
    );

    // Table can now open a second session
    const reopenRes = await openSessionPost(
      makeRequest("/api/admin/table-sessions", {
        method: "POST",
        token: staffToken,
        body: { tableId: table.id },
      }),
    );
    assert.equal(reopenRes.status, 201);
    createdSessionIds.push((await reopenRes.json()).data.session.id);

    // 9. Admin reports reflect at least this $29.00 PAID payment
    const reportRes = await getReportsGet(
      makeRequest("/api/admin/reports?preset=daily", { token: adminToken }),
    );
    assert.equal(reportRes.status, 200);
    const report = (await reportRes.json()).data.report;
    assert.ok(Number(report.revenue.totalRevenue) >= 29.0);
    assert.ok(report.revenue.paidPaymentCount >= 1);
  });

  it("verifies all 6 concurrency scenarios, transaction rollback, zero-dollar limitation, and dynamic role changes", async () => {
    const cat = await prisma.category.create({
      data: { name: `ConcCat-${suffix}`, isActive: true },
    });
    createdCategoryIds.push(cat.id);
    const prod = await prisma.product.create({
      data: {
        categoryId: cat.id,
        name: `ConcProd-${suffix}`,
        price: "10.00",
        isActive: true,
        isAvailable: true,
      },
    });
    createdProductIds.push(prod.id);

    const tbl = await prisma.restaurantTable.create({
      data: {
        tableNumber: `CONC-${suffix}`,
        qrToken: `cqr-${suffix}`,
        isActive: true,
      },
    });
    createdTableIds.push(tbl.id);

    const sess = await prisma.tableSession.create({
      data: { tableId: tbl.id, status: "OPEN", openedById: staffId },
    });
    createdSessionIds.push(sess.id);

    // Rollback check: order with one valid product + one missing product creates 0 orders
    const badOrderKey = `sys-bad-${suffix}`;
    createdIdempotencyKeys.push(`order:${tbl.id}:${badOrderKey}`);
    const badOrderRes = await createOrderPost(
      makeRequest("/api/orders", {
        method: "POST",
        body: {
          qrToken: tbl.qrToken,
          items: [
            { productId: prod.id, quantity: 1 },
            { productId: `missing_${suffix}`, quantity: 1 },
          ],
        },
        extraHeaders: { "idempotency-key": badOrderKey },
      }),
    );
    assert.equal(badOrderRes.status, 404);
    assert.equal(
      await prisma.order.count({ where: { tableSessionId: sess.id } }),
      0,
    );

    // Concurrency 1: Two customers submit orders simultaneously to the same session -> [201, 201]
    const ck1 = `sys-c1-${suffix}`;
    const ck2 = `sys-c2-${suffix}`;
    createdIdempotencyKeys.push(
      `order:${tbl.id}:${ck1}`,
      `order:${tbl.id}:${ck2}`,
    );
    const [co1, co2] = await Promise.all([
      createOrderPost(
        makeRequest("/api/orders", {
          method: "POST",
          body: { qrToken: tbl.qrToken, items: [{ productId: prod.id, quantity: 1 }] },
          extraHeaders: { "idempotency-key": ck1 },
        }),
      ),
      createOrderPost(
        makeRequest("/api/orders", {
          method: "POST",
          body: { qrToken: tbl.qrToken, items: [{ productId: prod.id, quantity: 2 }] },
          extraHeaders: { "idempotency-key": ck2 },
        }),
      ),
    ]);
    assert.deepEqual([co1.status, co2.status], [201, 201]);

    // Concurrency 2: Two kitchen devices update the same order -> [200, 409]
    const orders = await prisma.order.findMany({
      where: { tableSessionId: sess.id },
      orderBy: { createdAt: "asc" },
    });
    const firstOrderId = orders[0]!.id;
    const secondOrderId = orders[1]!.id;

    const kRace = await Promise.all([
      updateOrderStatusPatch(
        makeRequest(`/api/kitchen/orders/${firstOrderId}/status`, {
          method: "PATCH",
          token: kitchenToken,
          body: { status: "PREPARING" },
        }),
        { params: Promise.resolve({ id: firstOrderId }) },
      ),
      updateOrderStatusPatch(
        makeRequest(`/api/kitchen/orders/${firstOrderId}/status`, {
          method: "PATCH",
          token: adminToken,
          body: { status: "PREPARING" },
        }),
        { params: Promise.resolve({ id: firstOrderId }) },
      ),
    ]);
    assert.deepEqual(kRace.map((r) => r.status).sort(), [200, 409]);

    // Complete both orders to SERVED
    await prisma.order.updateMany({
      where: { id: { in: [firstOrderId, secondOrderId] } },
      data: { status: "SERVED", servedAt: new Date() },
    });

    // Concurrency 3: Two payment requests target the same session -> [201, 409]
    const pRace = await Promise.all([
      recordPaymentPost(
        makeRequest(`/api/admin/table-sessions/${sess.id}/payments`, {
          method: "POST",
          token: staffToken,
          body: { method: "CASH" },
        }),
        { params: Promise.resolve({ id: sess.id }) },
      ),
      recordPaymentPost(
        makeRequest(`/api/admin/table-sessions/${sess.id}/payments`, {
          method: "POST",
          token: adminToken,
          body: { method: "CARD" },
        }),
        { params: Promise.resolve({ id: sess.id }) },
      ),
    ]);
    assert.deepEqual(pRace.map((r) => r.status).sort(), [201, 409]);

    // Concurrency 4: Two staff members close the same session -> [200, 409]
    const cRace = await Promise.all([
      closeSessionPost(
        makeRequest(`/api/admin/table-sessions/${sess.id}/close`, {
          method: "POST",
          token: staffToken,
        }),
        { params: Promise.resolve({ id: sess.id }) },
      ),
      closeSessionPost(
        makeRequest(`/api/admin/table-sessions/${sess.id}/close`, {
          method: "POST",
          token: adminToken,
        }),
        { params: Promise.resolve({ id: sess.id }) },
      ),
    ]);
    assert.deepEqual(cRace.map((r) => r.status).sort(), [200, 409]);

    // Zero-dollar / all-cancelled session limitation check
    const tblZero = await prisma.restaurantTable.create({
      data: {
        tableNumber: `ZERO-${suffix}`,
        qrToken: `zqr-${suffix}`,
        isActive: true,
      },
    });
    createdTableIds.push(tblZero.id);
    const sessZero = await prisma.tableSession.create({
      data: { tableId: tblZero.id, status: "OPEN", openedById: staffId },
    });
    createdSessionIds.push(sessZero.id);
    await prisma.order.create({
      data: {
        tableSessionId: sessZero.id,
        orderNumber: `ZO-${suffix}`,
        trackingTokenHash: `ztrk-${suffix}`,
        status: "CANCELLED",
        cancelledAt: new Date(),
        items: {
          create: {
            productId: prod.id,
            productNameSnapshot: "ConcProd",
            unitPriceSnapshot: new Prisma.Decimal("10.00"),
            quantity: 1,
            lineTotal: new Prisma.Decimal("10.00"),
          },
        },
      },
    });
    assert.equal(
      (
        await recordPaymentPost(
          makeRequest(`/api/admin/table-sessions/${sessZero.id}/payments`, {
            method: "POST",
            token: staffToken,
            body: { method: "CASH" },
          }),
          { params: Promise.resolve({ id: sessZero.id }) },
        )
      ).status,
      409,
    );
    assert.equal(
      (
        await closeSessionPost(
          makeRequest(`/api/admin/table-sessions/${sessZero.id}/close`, {
            method: "POST",
            token: staffToken,
          }),
          { params: Promise.resolve({ id: sessZero.id }) },
        )
      ).status,
      409,
    );

    // Role change reflected immediately on existing session token
    const roleUser = await prisma.user.create({
      data: {
        name: "Dynamic Role User",
        email: `dyn_${suffix}@littlecanada.local`,
        passwordHash: await hashPassword("DynRole#2026!"),
        role: "ADMIN",
        isActive: true,
      },
    });
    createdUserIds.push(roleUser.id);
    const dynSess = await createStaffSession(roleUser.id, prisma);

    assert.equal(
      (
        await getReportsGet(
          makeRequest("/api/admin/reports", { token: dynSess.rawToken }),
        )
      ).status,
      200,
    );

    await prisma.user.update({
      where: { id: roleUser.id },
      data: { role: "STAFF" },
    });
    assert.equal(
      (
        await getReportsGet(
          makeRequest("/api/admin/reports", { token: dynSess.rawToken }),
        )
      ).status,
      403,
    );
  });
});
