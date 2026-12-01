import assert from "node:assert/strict";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { PrismaClient } from "@/generated/prisma/client";
import { getRequiredDatabaseUrl } from "@/lib/config/env";

async function expectFailure(
  label: string,
  fn: () => Promise<unknown>,
): Promise<void> {
  let failed = false;
  try {
    await fn();
  } catch {
    failed = true;
  }
  assert.equal(failed, true, `Expected failure for: ${label}`);
  console.log(`PASS [rejected as expected]: ${label}`);
}

async function main() {
  const connectionString = getRequiredDatabaseUrl();
  const pool = new Pool({ connectionString });
  const adapter = new PrismaPg(pool);
  const prisma = new PrismaClient({ adapter });

  const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  // Track created IDs for safe, isolated cleanup
  let userId: string | null = null;
  let tableId: string | null = null;
  let sessionId: string | null = null;
  let categoryId: string | null = null;
  let productId: string | null = null;
  const orderIds: string[] = [];
  let paymentId: string | null = null;
  let idempotencyId: string | null = null;
  let auditLogId: string | null = null;

  try {
    // 1. Connectivity check
    const ping = await prisma.$queryRaw<Array<{ ok: number }>>`SELECT 1 AS ok`;
    assert.equal(ping[0]?.ok, 1);
    console.log("PASS: Database connectivity (SELECT 1)");

    // 2. Create staff user
    const user = await prisma.user.create({
      data: {
        name: "Test Staff",
        email: `verify_${suffix}@littlecanada.local`,
        passwordHash: "hashed_placeholder_only",
        role: "STAFF",
      },
    });
    userId = user.id;
    console.log("PASS: Created staff user");

    // 3. Duplicate staff email rejection
    await expectFailure("duplicate staff email", () =>
      prisma.user.create({
        data: {
          name: "Duplicate Staff",
          email: user.email,
          passwordHash: "hashed_placeholder_only",
          role: "STAFF",
        },
      }),
    );

    // 4. Create restaurant table
    const table = await prisma.restaurantTable.create({
      data: {
        tableNumber: `T-${suffix}`,
        qrToken: `qr-${suffix}`,
      },
    });
    tableId = table.id;
    console.log("PASS: Created restaurant table");

    // 5. Open table session
    const session = await prisma.tableSession.create({
      data: {
        tableId: table.id,
        status: "OPEN",
        openedById: user.id,
      },
    });
    sessionId = session.id;
    console.log("PASS: Opened table session");

    // 6. Reject second OPEN session for the same table (partial unique index)
    await expectFailure("second OPEN session on same table", () =>
      prisma.tableSession.create({
        data: {
          tableId: table.id,
          status: "OPEN",
          openedById: user.id,
        },
      }),
    );

    // 7. Create category & product, then multiple orders for one session
    const category = await prisma.category.create({
      data: { name: `Cat-${suffix}`, sortOrder: 1 },
    });
    categoryId = category.id;

    const product = await prisma.product.create({
      data: {
        categoryId: category.id,
        name: `Test Item ${suffix}`,
        price: "12.50",
      },
    });
    productId = product.id;

    const order1 = await prisma.$transaction(async (tx) => {
      const created = await tx.order.create({
        data: {
          tableSessionId: session.id,
          orderNumber: `ORD-1-${suffix}`,
          trackingTokenHash: `trk-1-${suffix}`,
          status: "RECEIVED",
        },
      });
      await tx.orderItem.create({
        data: {
          orderId: created.id,
          productId: product.id,
          productNameSnapshot: product.name,
          unitPriceSnapshot: "12.50",
          quantity: 2,
          lineTotal: "25.00",
        },
      });
      return created;
    });
    orderIds.push(order1.id);

    const order2 = await prisma.order.create({
      data: {
        tableSessionId: session.id,
        orderNumber: `ORD-2-${suffix}`,
        trackingTokenHash: `trk-2-${suffix}`,
        status: "SERVED",
        servedAt: new Date(),
      },
    });
    orderIds.push(order2.id);
    console.log("PASS: Created multiple orders for one table session");

    // 8. Reject non-positive quantity on OrderItem
    await expectFailure("non-positive OrderItem quantity", () =>
      prisma.orderItem.create({
        data: {
          orderId: order1.id,
          productId: product.id,
          productNameSnapshot: product.name,
          unitPriceSnapshot: "12.50",
          quantity: 0,
          lineTotal: "0.00",
        },
      }),
    );

    // 9. Preserve OrderItem snapshot after updating Product.price
    await prisma.product.update({
      where: { id: product.id },
      data: { price: "19.99" },
    });
    const savedItem = await prisma.orderItem.findFirstOrThrow({
      where: { orderId: order1.id },
    });
    assert.equal(savedItem.unitPriceSnapshot.toString(), "12.5");
    assert.equal(savedItem.lineTotal.toString(), "25");
    console.log("PASS: Preserved historical OrderItem price snapshot");

    // 10. Duplicate idempotency key rejection
    const idem = await prisma.idempotencyRecord.create({
      data: {
        idempotencyKey: `idem-${suffix}`,
        requestHash: `req-${suffix}`,
        responseData: { orderId: order1.id },
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    idempotencyId = idem.id;
    await expectFailure("duplicate idempotencyKey", () =>
      prisma.idempotencyRecord.create({
        data: {
          idempotencyKey: `idem-${suffix}`,
          requestHash: `req-${suffix}`,
          responseData: { orderId: order1.id },
          expiresAt: new Date(Date.now() + 60_000),
        },
      }),
    );

    // 11. Invalid foreign-key reference rejection
    await expectFailure("invalid foreign-key reference on Order", () =>
      prisma.order.create({
        data: {
          tableSessionId: `nonexistent_${suffix}`,
          orderNumber: `ORD-BAD-${suffix}`,
          trackingTokenHash: `trk-bad-${suffix}`,
        },
      }),
    );

    // 12. Session closure blocked while order1 is still RECEIVED
    await expectFailure("closing session with unfinished orders", () =>
      prisma.tableSession.update({
        where: { id: session.id },
        data: { status: "CLOSED", closedAt: new Date(), closedById: user.id },
      }),
    );

    // Mark order1 as SERVED, then verify closure still blocked without PAID payment
    await prisma.order.update({
      where: { id: order1.id },
      data: { status: "SERVED", servedAt: new Date() },
    });
    await expectFailure("closing session without PAID payment", () =>
      prisma.tableSession.update({
        where: { id: session.id },
        data: { status: "CLOSED", closedAt: new Date(), closedById: user.id },
      }),
    );

    // 13. One-payment-per-session enforcement
    const payment = await prisma.payment.create({
      data: {
        tableSessionId: session.id,
        amount: "25.00",
        method: "CARD",
        status: "PAID",
        recordedById: user.id,
        paidAt: new Date(),
      },
    });
    paymentId = payment.id;

    await expectFailure("second payment for same table session", () =>
      prisma.payment.create({
        data: {
          tableSessionId: session.id,
          amount: "25.00",
          method: "CASH",
          status: "PAID",
          recordedById: user.id,
        },
      }),
    );

    // 14. Close session now that all orders are SERVED and payment is PAID
    const closedSession = await prisma.tableSession.update({
      where: { id: session.id },
      data: { status: "CLOSED", closedAt: new Date(), closedById: user.id },
    });
    assert.equal(closedSession.status, "CLOSED");
    console.log("PASS: Closed table session after orders served and payment PAID");

    // 15. Reject new order on CLOSED session
    await expectFailure("creating order on CLOSED session", () =>
      prisma.order.create({
        data: {
          tableSessionId: session.id,
          orderNumber: `ORD-CLOSED-${suffix}`,
          trackingTokenHash: `trk-closed-${suffix}`,
        },
      }),
    );

    // 16. AuditLog creation (including nullable userId support)
    const audit = await prisma.auditLog.create({
      data: {
        userId: null,
        action: "VERIFY_SCHEMA_INTEGRITY",
        entityType: "TableSession",
        entityId: session.id,
        metadata: { verified: true },
      },
    });
    auditLogId = audit.id;
    console.log("PASS: Created AuditLog entry");

    console.log("\nAll 16 database integrity checks passed.");
  } finally {
    // Clean up only the isolated test records created in this run
    if (auditLogId) {
      await prisma.auditLog.deleteMany({ where: { id: auditLogId } });
    }
    if (idempotencyId) {
      await prisma.idempotencyRecord.deleteMany({ where: { id: idempotencyId } });
    }
    if (paymentId) {
      await prisma.payment.deleteMany({ where: { id: paymentId } });
    }
    if (orderIds.length > 0) {
      await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
    }
    if (productId) {
      await prisma.product.deleteMany({ where: { id: productId } });
    }
    if (categoryId) {
      await prisma.category.deleteMany({ where: { id: categoryId } });
    }
    if (sessionId) {
      await prisma.tableSession.deleteMany({ where: { id: sessionId } });
    }
    if (tableId) {
      await prisma.restaurantTable.deleteMany({ where: { id: tableId } });
    }
    if (userId) {
      await prisma.user.deleteMany({ where: { id: userId } });
    }
    await prisma.$disconnect();
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error("Database integrity verification failed:", error);
  process.exit(1);
});
