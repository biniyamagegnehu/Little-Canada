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
import { generatePublicQrToken } from "@/features/tables/qr";
import {
  GET as getSessionBillGet,
  POST as recordPaymentPost,
} from "@/app/api/admin/table-sessions/[id]/payments/route";
import { POST as closeSessionPost } from "@/app/api/admin/table-sessions/[id]/close/route";
import { POST as createOrderPost } from "@/app/api/orders/route";
import { PATCH as updateOrderStatusPatch } from "@/app/api/kitchen/orders/[id]/status/route";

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

describe("Phase 9.1 — Payment and Table Session Closure Backend", () => {
  let pool: Pool;
  let prisma: PrismaClient;
  const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const createdUserIds: string[] = [];
  const createdTableIds: string[] = [];
  const createdSessionIds: string[] = [];
  const createdCategoryIds: string[] = [];
  const createdProductIds: string[] = [];
  const createdIdempotencyKeys: string[] = [];

  let adminId = "";
  let staffId = "";
  let adminToken = "";
  let staffToken = "";
  let kitchenToken = "";

  let categoryId = "";
  let pDecimalAId = "";
  let pDecimalBId = "";
  let pBurgerId = "";

  before(async () => {
    pool = new Pool({ connectionString: getRequiredDatabaseUrl() });
    const adapter = new PrismaPg(pool);
    prisma = new PrismaClient({ adapter });

    const passwordHash = await hashPassword("PayTest#2026!");
    const createRoleUser = async (role: UserRole) => {
      const user = await prisma.user.create({
        data: {
          name: `Pay ${role}`,
          email: `pay_${role.toLowerCase()}_${suffix}@littlecanada.local`,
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

    const category = await prisma.category.create({
      data: {
        name: `PayCat-${suffix}`,
        sortOrder: 1,
        isActive: true,
      },
    });
    categoryId = category.id;
    createdCategoryIds.push(category.id);

    const pDecimalA = await prisma.product.create({
      data: {
        categoryId,
        name: `Decimal Item A ${suffix}`,
        price: "0.10",
        isActive: true,
        isAvailable: true,
        sortOrder: 1,
      },
    });
    const pDecimalB = await prisma.product.create({
      data: {
        categoryId,
        name: `Decimal Item B ${suffix}`,
        price: "0.20",
        isActive: true,
        isAvailable: true,
        sortOrder: 2,
      },
    });
    const pBurger = await prisma.product.create({
      data: {
        categoryId,
        name: `Maple Burger ${suffix}`,
        price: "12.35",
        isActive: true,
        isAvailable: true,
        sortOrder: 3,
      },
    });

    pDecimalAId = pDecimalA.id;
    pDecimalBId = pDecimalB.id;
    pBurgerId = pBurger.id;
    createdProductIds.push(pDecimalA.id, pDecimalB.id, pBurger.id);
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

  async function createTableWithOpenSession(tag: string) {
    const qrToken = generatePublicQrToken();
    const table = await prisma.restaurantTable.create({
      data: {
        tableNumber: `PT-${tag}-${suffix}`,
        qrToken,
        isActive: true,
      },
    });
    createdTableIds.push(table.id);

    const session = await prisma.tableSession.create({
      data: {
        tableId: table.id,
        status: "OPEN",
        openedById: staffId,
      },
    });
    createdSessionIds.push(session.id);

    return { table, qrToken, session };
  }

  it("calculates authoritative session bills with decimal precision, snapshots, and cancelled order exclusion", async () => {
    const { table, qrToken, session } = await createTableWithOpenSession("BILL");

    // Empty session bill check
    const emptyBillRes = await getSessionBillGet(
      makeRequest(`/api/admin/table-sessions/${session.id}/payments`, {
        token: staffToken,
      }),
      { params: Promise.resolve({ id: session.id }) },
    );
    assert.equal(emptyBillRes.status, 200);
    assert.match(
      emptyBillRes.headers.get("cache-control") ?? "",
      /no-store/,
    );
    const emptyBill = (await emptyBillRes.json()).data.bill;
    assert.equal(emptyBill.tableNumber, table.tableNumber);
    assert.equal(emptyBill.totalAmountDue, "0.00");
    assert.equal(emptyBill.paymentStatus, "UNPAID");
    assert.equal(emptyBill.canRecordPayment, false);
    assert.equal(emptyBill.canCloseSession, false);
    assert.equal(emptyBill.orders.length, 0);

    // Missing session -> 404
    const missingRes = await getSessionBillGet(
      makeRequest(`/api/admin/table-sessions/missing_${suffix}/payments`, {
        token: staffToken,
      }),
      { params: Promise.resolve({ id: `missing_${suffix}` }) },
    );
    assert.equal(missingRes.status, 404);

    // Place two orders via real order endpoint
    const key1 = `pay-ord-1-${suffix}`;
    const key2 = `pay-ord-2-${suffix}`;
    createdIdempotencyKeys.push(
      `order:${table.id}:${key1}`,
      `order:${table.id}:${key2}`,
    );

    const ord1Res = await createOrderPost(
      makeRequest("/api/orders", {
        method: "POST",
        body: {
          qrToken,
          items: [
            { productId: pDecimalAId, quantity: 1 }, // 0.10
            { productId: pDecimalBId, quantity: 1 }, // 0.20
          ],
        },
        extraHeaders: { "idempotency-key": key1 },
      }),
    );
    assert.equal(ord1Res.status, 201);

    const ord2Res = await createOrderPost(
      makeRequest("/api/orders", {
        method: "POST",
        body: {
          qrToken,
          items: [{ productId: pBurgerId, quantity: 3 }], // 3 * 12.35 = 37.05
        },
        extraHeaders: { "idempotency-key": key2 },
      }),
    );
    assert.equal(ord2Res.status, 201);

    // Place a 3rd order and cancel it via kitchen API -> must be excluded from total
    const key3 = `pay-ord-3-${suffix}`;
    createdIdempotencyKeys.push(`order:${table.id}:${key3}`);
    const ord3Res = await createOrderPost(
      makeRequest("/api/orders", {
        method: "POST",
        body: {
          qrToken,
          items: [{ productId: pBurgerId, quantity: 2 }], // 24.70 cancelled
        },
        extraHeaders: { "idempotency-key": key3 },
      }),
    );
    assert.equal(ord3Res.status, 201);
    const ord3Number = (await ord3Res.json()).data.order.orderNumber as string;
    const ord3Row = await prisma.order.findUniqueOrThrow({
      where: { orderNumber: ord3Number },
    });

    const cancelRes = await updateOrderStatusPatch(
      makeRequest(`/api/kitchen/orders/${ord3Row.id}/status`, {
        method: "PATCH",
        token: kitchenToken,
        body: { status: "CANCELLED", reason: "Customer changed mind" },
      }),
      { params: Promise.resolve({ id: ord3Row.id }) },
    );
    assert.equal(cancelRes.status, 200);

    // Mutate live Product prices AFTER orders were placed -> bill must keep snapshots!
    await prisma.product.update({
      where: { id: pBurgerId },
      data: { price: "99.99" },
    });

    const billRes = await getSessionBillGet(
      makeRequest(`/api/admin/table-sessions/${session.id}/payments`, {
        token: adminToken,
      }),
      { params: Promise.resolve({ id: session.id }) },
    );
    assert.equal(billRes.status, 200);
    const bill = (await billRes.json()).data.bill;

    // 0.10 + 0.20 + 37.05 = 37.35 (not 0.30000000000000004 and not 99.99 * 3)
    assert.equal(bill.totalAmountDue, "37.35");
    assert.equal(bill.payableOrderCount, 2);
    assert.equal(bill.cancelledOrderCount, 1);
    assert.equal(bill.unfinishedOrderCount, 2);
    assert.equal(bill.canRecordPayment, true);
    assert.equal(bill.canCloseSession, false);
    assert.equal(bill.orders.length, 3);
    assert.equal(bill.orders[0].totalAmount, "0.30");
    assert.equal(bill.orders[0].includedInBill, true);
    assert.equal(bill.orders[1].totalAmount, "37.05");
    assert.equal(bill.orders[1].items[0].unitPrice, "12.35");
    assert.equal(bill.orders[2].includedInBill, false);
    assert.equal(bill.orders[2].totalAmount, "24.70");

    // Restore product price for subsequent tests
    await prisma.product.update({
      where: { id: pBurgerId },
      data: { price: "12.35" },
    });
  });

  it("records one full server-calculated payment, rejects overrides/duplicates/zero-dollar/closed sessions, and supports idempotent retry", async () => {
    const { table, qrToken, session } = await createTableWithOpenSession("PAY");
    const unrelated = await createTableWithOpenSession("UNREL");

    // Zero-dollar / cancelled-only session rejects payment recording (409)
    const zeroPayRes = await recordPaymentPost(
      makeRequest(`/api/admin/table-sessions/${session.id}/payments`, {
        method: "POST",
        token: staffToken,
        body: { method: "CASH" },
      }),
      { params: Promise.resolve({ id: session.id }) },
    );
    assert.equal(zeroPayRes.status, 409);

    // Add real orders
    const ordKey = `pay-full-${suffix}`;
    createdIdempotencyKeys.push(`order:${table.id}:${ordKey}`);
    const ordRes = await createOrderPost(
      makeRequest("/api/orders", {
        method: "POST",
        body: {
          qrToken,
          items: [{ productId: pBurgerId, quantity: 2 }], // 24.70
        },
        extraHeaders: { "idempotency-key": ordKey },
      }),
    );
    assert.equal(ordRes.status, 201);

    // Unrelated session order
    const unrelKey = `pay-unrel-${suffix}`;
    createdIdempotencyKeys.push(`order:${unrelated.table.id}:${unrelKey}`);
    await createOrderPost(
      makeRequest("/api/orders", {
        method: "POST",
        body: {
          qrToken: unrelated.qrToken,
          items: [{ productId: pBurgerId, quantity: 1 }],
        },
        extraHeaders: { "idempotency-key": unrelKey },
      }),
    );

    // Reject invalid method (400)
    assert.equal(
      (
        await recordPaymentPost(
          makeRequest(`/api/admin/table-sessions/${session.id}/payments`, {
            method: "POST",
            token: staffToken,
            body: { method: "CRYPTO" },
          }),
          { params: Promise.resolve({ id: session.id }) },
        )
      ).status,
      400,
    );

    // Reject client-supplied amount / status / recordedById (400 strict schema)
    for (const badBody of [
      { method: "CARD", amount: "1.00" },
      { method: "CARD", status: "PENDING" },
      { method: "CARD", recordedById: adminId },
    ]) {
      const badRes = await recordPaymentPost(
        makeRequest(`/api/admin/table-sessions/${session.id}/payments`, {
          method: "POST",
          token: staffToken,
          body: badBody,
        }),
        { params: Promise.resolve({ id: session.id }) },
      );
      assert.equal(badRes.status, 400);
    }

    // Record valid full payment with Idempotency-Key -> 201
    const payIdemKey = `pay-idem-${suffix}`;
    createdIdempotencyKeys.push(`payment:${session.id}:${payIdemKey}`);
    const payRes = await recordPaymentPost(
      makeRequest(`/api/admin/table-sessions/${session.id}/payments`, {
        method: "POST",
        token: staffToken,
        body: { method: "CARD", reference: "TERM-901" },
        extraHeaders: { "idempotency-key": payIdemKey },
      }),
      { params: Promise.resolve({ id: session.id }) },
    );
    assert.equal(payRes.status, 201);
    assert.match(payRes.headers.get("cache-control") ?? "", /no-store/);
    const payData = (await payRes.json()).data;
    assert.equal(payData.payment.amount, "24.70");
    assert.equal(payData.payment.method, "CARD");
    assert.equal(payData.payment.status, "PAID");
    assert.equal(payData.payment.reference, "TERM-901");
    assert.equal(payData.payment.tableSessionId, session.id);
    assert.equal(payData.payment.recordedBy.id, staffId);
    assert.ok(payData.payment.paidAt);

    // Order status remains RECEIVED (unchanged by payment)
    const sessionOrders = await prisma.order.findMany({
      where: { tableSessionId: session.id },
    });
    assert.equal(sessionOrders[0]?.status, "RECEIVED");

    // Unrelated session has no payment
    const unrelPayment = await prisma.payment.findUnique({
      where: { tableSessionId: unrelated.session.id },
    });
    assert.equal(unrelPayment, null);

    // Safe retry with identical Idempotency-Key & payload -> 200 replay, same payment ID
    const replayRes = await recordPaymentPost(
      makeRequest(`/api/admin/table-sessions/${session.id}/payments`, {
        method: "POST",
        token: staffToken,
        body: { method: "CARD", reference: "TERM-901" },
        extraHeaders: { "idempotency-key": payIdemKey },
      }),
      { params: Promise.resolve({ id: session.id }) },
    );
    assert.equal(replayRes.status, 200);
    assert.equal((await replayRes.json()).data.payment.id, payData.payment.id);

    // Idempotency-Key reused with different payload -> 409 Conflict
    const mismatchRes = await recordPaymentPost(
      makeRequest(`/api/admin/table-sessions/${session.id}/payments`, {
        method: "POST",
        token: staffToken,
        body: { method: "CASH" },
        extraHeaders: { "idempotency-key": payIdemKey },
      }),
      { params: Promise.resolve({ id: session.id }) },
    );
    assert.equal(mismatchRes.status, 409);

    // Duplicate payment attempt without matching Idempotency-Key -> 409 Conflict, no overwrite
    const dupRes = await recordPaymentPost(
      makeRequest(`/api/admin/table-sessions/${session.id}/payments`, {
        method: "POST",
        token: adminToken,
        body: { method: "CASH" },
      }),
      { params: Promise.resolve({ id: session.id }) },
    );
    assert.equal(dupRes.status, 409);

    const persistedPayment = await prisma.payment.findUniqueOrThrow({
      where: { tableSessionId: session.id },
    });
    assert.equal(persistedPayment.method, "CARD");
    assert.equal(persistedPayment.amount.toFixed(2), "24.70");

    // AuditLog recorded PAYMENT_RECORDED
    const payAudits = await prisma.auditLog.findMany({
      where: { entityType: "Payment", entityId: persistedPayment.id },
    });
    assert.equal(payAudits.length, 1);
    assert.equal(payAudits[0]?.action, "PAYMENT_RECORDED");
    assert.equal(payAudits[0]?.userId, staffId);

    // Cannot close while order is still RECEIVED (even though payment is PAID) -> 409
    assert.equal(
      (
        await closeSessionPost(
          makeRequest(`/api/admin/table-sessions/${session.id}/close`, {
            method: "POST",
            token: adminToken,
          }),
          { params: Promise.resolve({ id: session.id }) },
        )
      ).status,
      409,
    );

    // Progress order through kitchen lifecycle: RECEIVED -> PREPARING -> READY -> SERVED
    const orderId = sessionOrders[0]!.id;
    for (const nextStatus of ["PREPARING", "READY", "SERVED"] as const) {
      const stepRes = await updateOrderStatusPatch(
        makeRequest(`/api/kitchen/orders/${orderId}/status`, {
          method: "PATCH",
          token: kitchenToken,
          body: { status: nextStatus },
        }),
        { params: Promise.resolve({ id: orderId }) },
      );
      assert.equal(stepRes.status, 200);
    }

    // Now close succeeds -> 200 with closedBy = adminId and AuditLog
    const closeRes = await closeSessionPost(
      makeRequest(`/api/admin/table-sessions/${session.id}/close`, {
        method: "POST",
        token: adminToken,
      }),
      { params: Promise.resolve({ id: session.id }) },
    );
    assert.equal(closeRes.status, 200);
    assert.match(closeRes.headers.get("cache-control") ?? "", /no-store/);
    const closedSession = (await closeRes.json()).data.session;
    assert.equal(closedSession.status, "CLOSED");
    assert.equal(closedSession.closedBy.id, adminId);
    assert.ok(closedSession.closedAt);

    const closeAudits = await prisma.auditLog.findMany({
      where: { entityType: "TableSession", entityId: session.id },
    });
    assert.equal(closeAudits.length, 1);
    assert.equal(closeAudits[0]?.action, "TABLE_SESSION_CLOSED");
    assert.equal(closeAudits[0]?.userId, adminId);

    // Cannot close already closed session -> 409
    assert.equal(
      (
        await closeSessionPost(
          makeRequest(`/api/admin/table-sessions/${session.id}/close`, {
            method: "POST",
            token: staffToken,
          }),
          { params: Promise.resolve({ id: session.id }) },
        )
      ).status,
      409,
    );

    // Cannot record new payment on closed session -> 409
    assert.equal(
      (
        await recordPaymentPost(
          makeRequest(`/api/admin/table-sessions/${session.id}/payments`, {
            method: "POST",
            token: staffToken,
            body: { method: "CASH" },
          }),
          { params: Promise.resolve({ id: session.id }) },
        )
      ).status,
      409,
    );

    // Cannot place new order on closed session -> 409
    const closedOrdKey = `pay-closed-ord-${suffix}`;
    createdIdempotencyKeys.push(`order:${table.id}:${closedOrdKey}`);
    assert.equal(
      (
        await createOrderPost(
          makeRequest("/api/orders", {
            method: "POST",
            body: {
              qrToken,
              items: [{ productId: pBurgerId, quantity: 1 }],
            },
            extraHeaders: { "idempotency-key": closedOrdKey },
          }),
        )
      ).status,
      409,
    );
  });

  it("handles concurrent payment requests, concurrent closures, unsuccessful payment closure block, and order-vs-payment race", async () => {
    // 1. Concurrent payment requests -> exactly one 201 and one 409
    const race1 = await createTableWithOpenSession("RACE1");
    await prisma.order.create({
      data: {
        tableSessionId: race1.session.id,
        orderNumber: `PO-R1-${suffix}`,
        trackingTokenHash: `ptrk-r1-${suffix}`,
        status: "SERVED",
        servedAt: new Date(),
        items: {
          create: {
            productId: pBurgerId,
            productNameSnapshot: "Maple Burger",
            unitPriceSnapshot: new Prisma.Decimal("12.35"),
            quantity: 1,
            lineTotal: new Prisma.Decimal("12.35"),
          },
        },
      },
    });

    const concurrentPayments = await Promise.all([
      recordPaymentPost(
        makeRequest(`/api/admin/table-sessions/${race1.session.id}/payments`, {
          method: "POST",
          token: adminToken,
          body: { method: "CARD" },
        }),
        { params: Promise.resolve({ id: race1.session.id }) },
      ),
      recordPaymentPost(
        makeRequest(`/api/admin/table-sessions/${race1.session.id}/payments`, {
          method: "POST",
          token: staffToken,
          body: { method: "CASH" },
        }),
        { params: Promise.resolve({ id: race1.session.id }) },
      ),
    ]);
    assert.deepEqual(
      concurrentPayments.map((r) => r.status).sort(),
      [201, 409],
    );

    // Concurrent close requests -> [200, 409]
    const concurrentCloses = await Promise.all([
      closeSessionPost(
        makeRequest(`/api/admin/table-sessions/${race1.session.id}/close`, {
          method: "POST",
          token: adminToken,
        }),
        { params: Promise.resolve({ id: race1.session.id }) },
      ),
      closeSessionPost(
        makeRequest(`/api/admin/table-sessions/${race1.session.id}/close`, {
          method: "POST",
          token: staffToken,
        }),
        { params: Promise.resolve({ id: race1.session.id }) },
      ),
    ]);
    assert.deepEqual(
      concurrentCloses.map((r) => r.status).sort(),
      [200, 409],
    );

    // 2. Reject closure with PENDING or FAILED payment
    const pendingSess = await createTableWithOpenSession("PEND");
    await prisma.payment.create({
      data: {
        tableSessionId: pendingSess.session.id,
        amount: "10.00",
        method: "CARD",
        status: "PENDING",
        recordedById: staffId,
      },
    });
    assert.equal(
      (
        await closeSessionPost(
          makeRequest(`/api/admin/table-sessions/${pendingSess.session.id}/close`, {
            method: "POST",
            token: staffToken,
          }),
          { params: Promise.resolve({ id: pendingSess.session.id }) },
        )
      ).status,
      409,
    );

    const failedSess = await createTableWithOpenSession("FAIL");
    await prisma.payment.create({
      data: {
        tableSessionId: failedSess.session.id,
        amount: "10.00",
        method: "CARD",
        status: "FAILED",
        recordedById: staffId,
      },
    });
    assert.equal(
      (
        await closeSessionPost(
          makeRequest(`/api/admin/table-sessions/${failedSess.session.id}/close`, {
            method: "POST",
            token: staffToken,
          }),
          { params: Promise.resolve({ id: failedSess.session.id }) },
        )
      ).status,
      409,
    );

    // 3. Order submission racing with payment recording -> serialized cleanly without deadlock/500
    const race2 = await createTableWithOpenSession("RACE2");
    await prisma.order.create({
      data: {
        tableSessionId: race2.session.id,
        orderNumber: `PO-R2-${suffix}`,
        trackingTokenHash: `ptrk-r2-${suffix}`,
        status: "SERVED",
        servedAt: new Date(),
        items: {
          create: {
            productId: pBurgerId,
            productNameSnapshot: "Maple Burger",
            unitPriceSnapshot: new Prisma.Decimal("12.35"),
            quantity: 1,
            lineTotal: new Prisma.Decimal("12.35"),
          },
        },
      },
    });

    const raceOrderKey = `pay-race-ord-${suffix}`;
    createdIdempotencyKeys.push(`order:${race2.table.id}:${raceOrderKey}`);

    const [orderRaceRes, payRaceRes] = await Promise.all([
      createOrderPost(
        makeRequest("/api/orders", {
          method: "POST",
          body: {
            qrToken: race2.qrToken,
            items: [{ productId: pDecimalBId, quantity: 1 }], // 0.20
          },
          extraHeaders: { "idempotency-key": raceOrderKey },
        }),
      ),
      recordPaymentPost(
        makeRequest(`/api/admin/table-sessions/${race2.session.id}/payments`, {
          method: "POST",
          token: staffToken,
          body: { method: "MOBILE_TRANSFER" },
        }),
        { params: Promise.resolve({ id: race2.session.id }) },
      ),
    ]);

    assert.equal(orderRaceRes.status, 201);
    assert.equal(payRaceRes.status, 201);
    const racedPaymentAmount = (await payRaceRes.json()).data.payment.amount;
    assert.ok(
      racedPaymentAmount === "12.35" || racedPaymentAmount === "12.55",
      `Expected serialized total 12.35 or 12.55, got ${racedPaymentAmount}`,
    );
  });

  it("enforces PAYMENTS_AND_CLOSING RBAC, unauthenticated rejection, and CSRF protection", async () => {
    const { session } = await createTableWithOpenSession("SEC");

    // Unauthenticated -> 401
    assert.equal(
      (
        await getSessionBillGet(
          makeRequest(`/api/admin/table-sessions/${session.id}/payments`),
          { params: Promise.resolve({ id: session.id }) },
        )
      ).status,
      401,
    );
    assert.equal(
      (
        await recordPaymentPost(
          makeRequest(`/api/admin/table-sessions/${session.id}/payments`, {
            method: "POST",
            body: { method: "CASH" },
          }),
          { params: Promise.resolve({ id: session.id }) },
        )
      ).status,
      401,
    );
    assert.equal(
      (
        await closeSessionPost(
          makeRequest(`/api/admin/table-sessions/${session.id}/close`, {
            method: "POST",
          }),
          { params: Promise.resolve({ id: session.id }) },
        )
      ).status,
      401,
    );

    // KITCHEN forbidden -> 403 even with spoofed headers
    assert.equal(
      (
        await getSessionBillGet(
          makeRequest(`/api/admin/table-sessions/${session.id}/payments`, {
            token: kitchenToken,
            extraHeaders: { "x-user-role": "ADMIN" },
          }),
          { params: Promise.resolve({ id: session.id }) },
        )
      ).status,
      403,
    );
    assert.equal(
      (
        await recordPaymentPost(
          makeRequest(`/api/admin/table-sessions/${session.id}/payments`, {
            method: "POST",
            token: kitchenToken,
            body: { method: "CASH" },
            extraHeaders: { "x-user-role": "STAFF" },
          }),
          { params: Promise.resolve({ id: session.id }) },
        )
      ).status,
      403,
    );
    assert.equal(
      (
        await closeSessionPost(
          makeRequest(`/api/admin/table-sessions/${session.id}/close`, {
            method: "POST",
            token: kitchenToken,
            extraHeaders: { "x-user-role": "ADMIN" },
          }),
          { params: Promise.resolve({ id: session.id }) },
        )
      ).status,
      403,
    );

    // Cross-origin CSRF rejection -> 403
    assert.equal(
      (
        await recordPaymentPost(
          makeRequest(`/api/admin/table-sessions/${session.id}/payments`, {
            method: "POST",
            token: adminToken,
            origin: "https://evil.example",
            body: { method: "CASH" },
          }),
          { params: Promise.resolve({ id: session.id }) },
        )
      ).status,
      403,
    );
    assert.equal(
      (
        await closeSessionPost(
          makeRequest(`/api/admin/table-sessions/${session.id}/close`, {
            method: "POST",
            token: staffToken,
            origin: "https://evil.example",
          }),
          { params: Promise.resolve({ id: session.id }) },
        )
      ).status,
      403,
    );
  });
});
