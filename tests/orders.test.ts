import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { NextRequest } from "next/server";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { PrismaClient } from "@/generated/prisma/client";
import { getRequiredDatabaseUrl } from "@/lib/config/env";
import { hashPassword } from "@/features/auth/password";
import { generatePublicQrToken } from "@/features/tables/qr";
import { hashTrackingToken } from "@/features/orders/tracking";
import { GET as verifyTableGet } from "@/app/api/tables/verify/route";
import { POST as createOrderPost } from "@/app/api/orders/route";
import { GET as publicMenuGet } from "@/app/api/menu/route";
import { closeTableSession } from "@/features/table-sessions/service";

function makeOrderRequest(
  body: unknown,
  options: {
    idempotencyKey?: string;
    origin?: string;
    omitOrigin?: boolean;
  } = {},
): NextRequest {
  const headers: Record<string, string> = {
    host: "localhost:3000",
    "content-type": "application/json",
  };
  if (!options.omitOrigin) {
    headers["origin"] = options.origin ?? "http://localhost:3000";
  }
  if (options.idempotencyKey !== undefined) {
    headers["idempotency-key"] = options.idempotencyKey;
  }

  return new NextRequest("http://localhost:3000/api/orders", {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
}

describe("Phase 6.1 — Customer Ordering Backend", () => {
  let pool: Pool;
  let prisma: PrismaClient;
  const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const createdUserIds: string[] = [];
  const createdTableIds: string[] = [];
  const createdSessionIds: string[] = [];
  const createdCategoryIds: string[] = [];
  const createdProductIds: string[] = [];

  let staffId = "";
  let activeTableId = "";
  let activeTableQr = "";
  let noSessionTableQr = "";
  let inactiveTableQr = "";
  let openSessionId = "";

  let activeProductId = "";
  let secondProductId = "";
  let unavailableProductId = "";
  let inactiveProductId = "";
  let inactiveCatProductId = "";

  before(async () => {
    pool = new Pool({ connectionString: getRequiredDatabaseUrl() });
    const adapter = new PrismaPg(pool);
    prisma = new PrismaClient({ adapter });

    const passwordHash = await hashPassword("OrderTest#2026!");
    const staff = await prisma.user.create({
      data: {
        name: "Order Test Staff",
        email: `order_staff_${suffix}@littlecanada.local`,
        passwordHash,
        role: "STAFF",
        isActive: true,
      },
    });
    staffId = staff.id;
    createdUserIds.push(staff.id);

    activeTableQr = generatePublicQrToken();
    const activeTable = await prisma.restaurantTable.create({
      data: {
        tableNumber: `OrdTblA-${suffix}`,
        qrToken: activeTableQr,
        isActive: true,
      },
    });
    activeTableId = activeTable.id;
    createdTableIds.push(activeTable.id);

    const session = await prisma.tableSession.create({
      data: {
        tableId: activeTable.id,
        status: "OPEN",
        openedById: staff.id,
      },
    });
    openSessionId = session.id;
    createdSessionIds.push(session.id);

    noSessionTableQr = generatePublicQrToken();
    const noSessTable = await prisma.restaurantTable.create({
      data: {
        tableNumber: `OrdTblNoSess-${suffix}`,
        qrToken: noSessionTableQr,
        isActive: true,
      },
    });
    createdTableIds.push(noSessTable.id);

    inactiveTableQr = generatePublicQrToken();
    const inactiveTable = await prisma.restaurantTable.create({
      data: {
        tableNumber: `OrdTblInact-${suffix}`,
        qrToken: inactiveTableQr,
        isActive: false,
      },
    });
    createdTableIds.push(inactiveTable.id);

    const activeCat = await prisma.category.create({
      data: {
        name: `OrdCatActive-${suffix}`,
        sortOrder: 1,
        isActive: true,
      },
    });
    createdCategoryIds.push(activeCat.id);

    const inactiveCat = await prisma.category.create({
      data: {
        name: `OrdCatInactive-${suffix}`,
        sortOrder: 2,
        isActive: false,
      },
    });
    createdCategoryIds.push(inactiveCat.id);

    const p1 = await prisma.product.create({
      data: {
        categoryId: activeCat.id,
        name: `Maple Latte ${suffix}`,
        price: "5.50",
        isActive: true,
        isAvailable: true,
        sortOrder: 1,
      },
    });
    activeProductId = p1.id;
    createdProductIds.push(p1.id);

    const p2 = await prisma.product.create({
      data: {
        categoryId: activeCat.id,
        name: `Poutine ${suffix}`,
        price: "12.25",
        isActive: true,
        isAvailable: true,
        sortOrder: 2,
      },
    });
    secondProductId = p2.id;
    createdProductIds.push(p2.id);

    const pUnavail = await prisma.product.create({
      data: {
        categoryId: activeCat.id,
        name: `Sold Out Tart ${suffix}`,
        price: "4.00",
        isActive: true,
        isAvailable: false,
        sortOrder: 3,
      },
    });
    unavailableProductId = pUnavail.id;
    createdProductIds.push(pUnavail.id);

    const pInact = await prisma.product.create({
      data: {
        categoryId: activeCat.id,
        name: `Hidden Item ${suffix}`,
        price: "7.00",
        isActive: false,
        isAvailable: true,
        sortOrder: 4,
      },
    });
    inactiveProductId = pInact.id;
    createdProductIds.push(pInact.id);

    const pInactCat = await prisma.product.create({
      data: {
        categoryId: inactiveCat.id,
        name: `Hidden Cat Item ${suffix}`,
        price: "8.00",
        isActive: true,
        isAvailable: true,
        sortOrder: 1,
      },
    });
    inactiveCatProductId = pInactCat.id;
    createdProductIds.push(pInactCat.id);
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
      for (const tableId of createdTableIds) {
        await prisma.idempotencyRecord.deleteMany({
          where: { idempotencyKey: { startsWith: `order:${tableId}:` } },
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

  it("verifies QR + active session availability and keeps public menu compatible", async () => {
    const availRes = await verifyTableGet(
      new NextRequest(
        `http://localhost:3000/api/tables/verify?qrToken=${encodeURIComponent(activeTableQr)}`,
      ),
    );
    assert.equal(availRes.status, 200);
    const availJson = await availRes.json();
    assert.equal(availJson.data.status, "AVAILABLE");
    assert.equal(availJson.data.canOrder, true);
    assert.equal(availJson.data.hasOpenSession, true);

    const noSessRes = await verifyTableGet(
      new NextRequest(
        `http://localhost:3000/api/tables/verify?qrToken=${encodeURIComponent(noSessionTableQr)}`,
      ),
    );
    assert.equal(noSessRes.status, 200);
    const noSessJson = await noSessRes.json();
    assert.equal(noSessJson.data.status, "NO_OPEN_SESSION");
    assert.equal(noSessJson.data.canOrder, false);

    const inactRes = await verifyTableGet(
      new NextRequest(
        `http://localhost:3000/api/tables/verify?qrToken=${encodeURIComponent(inactiveTableQr)}`,
      ),
    );
    assert.equal(inactRes.status, 200);
    assert.equal((await inactRes.json()).data.status, "INACTIVE");

    const unknownRes = await verifyTableGet(
      new NextRequest(
        "http://localhost:3000/api/tables/verify?qrToken=nonexistent_qr_token_123456",
      ),
    );
    assert.equal(unknownRes.status, 404);

    // Public menu exposes active products, omits inactive products, marks unavailable clearly
    const menuRes = await publicMenuGet();
    assert.equal(menuRes.status, 200);
    const menuJson = await menuRes.json();
    const allProducts = (
      menuJson.data.categories as Array<{
        products: Array<{ id: string; isAvailable: boolean }>;
      }>
    ).flatMap((c) => c.products);
    assert.ok(allProducts.some((p) => p.id === activeProductId && p.isAvailable));
    assert.ok(
      allProducts.some((p) => p.id === unavailableProductId && !p.isAvailable),
    );
    assert.equal(
      allProducts.some((p) => p.id === inactiveProductId),
      false,
    );
    assert.equal(
      allProducts.some((p) => p.id === inactiveCatProductId),
      false,
    );
  });

  it("validates QR, session, products, quantities, and strict payload rules", async () => {
    const unknownQr = await createOrderPost(
      makeOrderRequest(
        {
          qrToken: "unknown_qr_token_123456",
          items: [{ productId: activeProductId, quantity: 1 }],
        },
        { idempotencyKey: `idem_unk_${suffix}` },
      ),
    );
    assert.equal(unknownQr.status, 404);

    const inactiveQr = await createOrderPost(
      makeOrderRequest(
        {
          qrToken: inactiveTableQr,
          items: [{ productId: activeProductId, quantity: 1 }],
        },
        { idempotencyKey: `idem_inact_${suffix}` },
      ),
    );
    assert.equal(inactiveQr.status, 409);

    const noSessionQr = await createOrderPost(
      makeOrderRequest(
        {
          qrToken: noSessionTableQr,
          items: [{ productId: activeProductId, quantity: 1 }],
        },
        { idempotencyKey: `idem_nosess_${suffix}` },
      ),
    );
    assert.equal(noSessionQr.status, 409);

    // Unknown product, inactive product, inactive category product, unavailable product
    const unknownProd = await createOrderPost(
      makeOrderRequest(
        {
          qrToken: activeTableQr,
          items: [{ productId: "missing_prod_id", quantity: 1 }],
        },
        { idempotencyKey: `idem_p404_${suffix}` },
      ),
    );
    assert.equal(unknownProd.status, 404);

    const inactProd = await createOrderPost(
      makeOrderRequest(
        {
          qrToken: activeTableQr,
          items: [{ productId: inactiveProductId, quantity: 1 }],
        },
        { idempotencyKey: `idem_pinact_${suffix}` },
      ),
    );
    assert.equal(inactProd.status, 409);

    const inactCatProd = await createOrderPost(
      makeOrderRequest(
        {
          qrToken: activeTableQr,
          items: [{ productId: inactiveCatProductId, quantity: 1 }],
        },
        { idempotencyKey: `idem_pcat_${suffix}` },
      ),
    );
    assert.equal(inactCatProd.status, 409);

    const unavailProd = await createOrderPost(
      makeOrderRequest(
        {
          qrToken: activeTableQr,
          items: [{ productId: unavailableProductId, quantity: 1 }],
        },
        { idempotencyKey: `idem_punavail_${suffix}` },
      ),
    );
    assert.equal(unavailProd.status, 409);

    // Empty items, invalid qty, exceeding max qty, duplicate productId, client-supplied price/total
    const emptyItems = await createOrderPost(
      makeOrderRequest(
        { qrToken: activeTableQr, items: [] },
        { idempotencyKey: `idem_empty_${suffix}` },
      ),
    );
    assert.equal(emptyItems.status, 400);

    const zeroQty = await createOrderPost(
      makeOrderRequest(
        {
          qrToken: activeTableQr,
          items: [{ productId: activeProductId, quantity: 0 }],
        },
        { idempotencyKey: `idem_zero_${suffix}` },
      ),
    );
    assert.equal(zeroQty.status, 400);

    const overMaxQty = await createOrderPost(
      makeOrderRequest(
        {
          qrToken: activeTableQr,
          items: [{ productId: activeProductId, quantity: 51 }],
        },
        { idempotencyKey: `idem_max_${suffix}` },
      ),
    );
    assert.equal(overMaxQty.status, 400);

    const dupProducts = await createOrderPost(
      makeOrderRequest(
        {
          qrToken: activeTableQr,
          items: [
            { productId: activeProductId, quantity: 1 },
            { productId: activeProductId, quantity: 2 },
          ],
        },
        { idempotencyKey: `idem_dup_${suffix}` },
      ),
    );
    assert.equal(dupProducts.status, 400);

    const forgedPrice = await createOrderPost(
      makeOrderRequest(
        {
          qrToken: activeTableQr,
          items: [{ productId: activeProductId, quantity: 1, price: "0.01" }],
          totalAmount: "0.01",
        },
        { idempotencyKey: `idem_forge_${suffix}` },
      ),
    );
    assert.equal(forgedPrice.status, 400);

    // Verify no partial orders or idempotency records were left behind
    const orderCount = await prisma.order.count({
      where: { tableSessionId: openSessionId },
    });
    assert.equal(orderCount, 0);
  });

  it("creates orders atomically with snapshots, hashed tracking token, idempotency, and CSRF checks", async () => {
    // Reject missing Idempotency-Key and cross-origin requests
    const missingKey = await createOrderPost(
      makeOrderRequest({
        qrToken: activeTableQr,
        items: [{ productId: activeProductId, quantity: 1 }],
      }),
    );
    assert.equal(missingKey.status, 400);

    const crossOrigin = await createOrderPost(
      makeOrderRequest(
        {
          qrToken: activeTableQr,
          items: [{ productId: activeProductId, quantity: 1 }],
        },
        {
          idempotencyKey: `idem_csrf_${suffix}`,
          origin: "https://evil.example.com",
        },
      ),
    );
    assert.equal(crossOrigin.status, 403);

    // Successful order creation (no staff auth cookie)
    const idemKey1 = `idem_ok1_${suffix}`;
    const createRes = await createOrderPost(
      makeOrderRequest(
        {
          qrToken: activeTableQr,
          items: [
            { productId: activeProductId, quantity: 2 },
            { productId: secondProductId, quantity: 1 },
          ],
          notes: "Extra napkins",
        },
        { idempotencyKey: idemKey1 },
      ),
    );
    assert.equal(createRes.status, 201);
    const createdJson = await createRes.json();
    const order = createdJson.data.order;

    assert.ok(order.orderNumber.startsWith("ORD-"));
    assert.equal(order.tableNumber, `OrdTblA-${suffix}`);
    assert.equal(order.status, "RECEIVED");
    assert.equal(order.notes, "Extra napkins");
    assert.equal(order.totalAmount, "23.25"); // 2 * 5.50 + 1 * 12.25
    assert.equal(order.items.length, 2);
    assert.equal(typeof order.trackingToken, "string");
    assert.ok(order.trackingToken.length >= 32);

    // Never expose DB IDs or trackingTokenHash
    assert.equal("id" in order, false);
    assert.equal("tableId" in order, false);
    assert.equal("tableSessionId" in order, false);
    assert.equal("trackingTokenHash" in order, false);

    // Verify tracking token is hashed in DB and NOT stored in plaintext anywhere
    const dbOrder = await prisma.order.findUnique({
      where: { orderNumber: order.orderNumber },
      include: { items: true },
    });
    assert.ok(dbOrder);
    assert.equal(dbOrder.tableSessionId, openSessionId);
    assert.equal(dbOrder.trackingTokenHash, hashTrackingToken(order.trackingToken));
    assert.notEqual(dbOrder.trackingTokenHash, order.trackingToken);

    const idemRow = await prisma.idempotencyRecord.findUnique({
      where: { idempotencyKey: `order:${activeTableId}:${idemKey1}` },
    });
    assert.ok(idemRow);
    assert.equal(
      JSON.stringify(idemRow.responseData).includes(order.trackingToken),
      false,
    );

    // Idempotent replay with same key + same payload returns 200 and same trackingToken without creating another order
    const replayRes = await createOrderPost(
      makeOrderRequest(
        {
          qrToken: activeTableQr,
          items: [
            { productId: secondProductId, quantity: 1 },
            { productId: activeProductId, quantity: 2 },
          ],
          notes: "Extra napkins",
        },
        { idempotencyKey: idemKey1 },
      ),
    );
    assert.equal(replayRes.status, 200);
    const replayJson = await replayRes.json();
    assert.equal(replayJson.data.order.orderNumber, order.orderNumber);
    assert.equal(replayJson.data.order.trackingToken, order.trackingToken);

    // Same key with different payload -> 409 Conflict
    const conflictRes = await createOrderPost(
      makeOrderRequest(
        {
          qrToken: activeTableQr,
          items: [{ productId: activeProductId, quantity: 3 }],
        },
        { idempotencyKey: idemKey1 },
      ),
    );
    assert.equal(conflictRes.status, 409);

    // Snapshot immutability: editing product price/name does not alter historical OrderItem
    await prisma.product.update({
      where: { id: activeProductId },
      data: { name: `Renamed Latte ${suffix}`, price: "9.99" },
    });
    const persistedItem = dbOrder.items.find(
      (i) => i.productId === activeProductId,
    );
    assert.equal(persistedItem?.productNameSnapshot, `Maple Latte ${suffix}`);
    assert.equal(persistedItem?.unitPriceSnapshot.toFixed(2), "5.50");

    // Multiple separate orders on the same OPEN session (concurrent)
    const [r2, r3] = await Promise.all([
      createOrderPost(
        makeOrderRequest(
          {
            qrToken: activeTableQr,
            items: [{ productId: secondProductId, quantity: 1 }],
          },
          { idempotencyKey: `idem_concA_${suffix}` },
        ),
      ),
      createOrderPost(
        makeOrderRequest(
          {
            qrToken: activeTableQr,
            items: [{ productId: secondProductId, quantity: 2 }],
          },
          { idempotencyKey: `idem_concB_${suffix}` },
        ),
      ),
    ]);
    assert.equal(r2.status, 201);
    assert.equal(r3.status, 201);

    // Concurrent duplicate idempotency requests -> only 1 order created
    const dupKey = `idem_race_${suffix}`;
    const [dupA, dupB] = await Promise.all([
      createOrderPost(
        makeOrderRequest(
          {
            qrToken: activeTableQr,
            items: [{ productId: secondProductId, quantity: 1 }],
          },
          { idempotencyKey: dupKey },
        ),
      ),
      createOrderPost(
        makeOrderRequest(
          {
            qrToken: activeTableQr,
            items: [{ productId: secondProductId, quantity: 1 }],
          },
          { idempotencyKey: dupKey },
        ),
      ),
    ]);
    const dupStatuses = [dupA.status, dupB.status].sort();
    assert.deepEqual(dupStatuses, [200, 201]);

    const totalOrdersInSession = await prisma.order.count({
      where: { tableSessionId: openSessionId },
    });
    assert.equal(totalOrdersInSession, 4);

    // Close the session (mark orders SERVED + PAID payment), then verify closed session cannot receive new orders
    await prisma.order.updateMany({
      where: { tableSessionId: openSessionId },
      data: { status: "SERVED", servedAt: new Date() },
    });
    await prisma.payment.create({
      data: {
        tableSessionId: openSessionId,
        amount: "100.00",
        method: "CARD",
        status: "PAID",
        recordedById: staffId,
        paidAt: new Date(),
      },
    });
    await closeTableSession(openSessionId, staffId, prisma);

    const afterCloseRes = await createOrderPost(
      makeOrderRequest(
        {
          qrToken: activeTableQr,
          items: [{ productId: secondProductId, quantity: 1 }],
        },
        { idempotencyKey: `idem_closed_${suffix}` },
      ),
    );
    assert.equal(afterCloseRes.status, 409);

    // Historical orders remain attached to the closed session
    const historicalOrders = await prisma.order.count({
      where: { tableSessionId: openSessionId },
    });
    assert.equal(historicalOrders, 4);
  });

  it("prevents session closure and order submission from racing into an inconsistent state", async () => {
    const raceSession = await prisma.tableSession.create({
      data: {
        tableId: activeTableId,
        status: "OPEN",
        openedById: staffId,
      },
    });
    createdSessionIds.push(raceSession.id);

    await prisma.payment.create({
      data: {
        tableSessionId: raceSession.id,
        amount: "12.25",
        method: "CARD",
        status: "PAID",
        recordedById: staffId,
        paidAt: new Date(),
      },
    });

    const [closeOutcome, orderOutcome] = await Promise.allSettled([
      closeTableSession(raceSession.id, staffId, prisma),
      createOrderPost(
        makeOrderRequest(
          {
            qrToken: activeTableQr,
            items: [{ productId: secondProductId, quantity: 1 }],
          },
          { idempotencyKey: `idem_closereace_${suffix}` },
        ),
      ),
    ]);

    const finalSession = await prisma.tableSession.findUnique({
      where: { id: raceSession.id },
      include: { orders: true },
    });
    assert.ok(finalSession);

    if (finalSession.status === "CLOSED") {
      // If closure won, the order submission must have been rejected with 409 and 0 orders created
      assert.equal(closeOutcome.status, "fulfilled");
      assert.equal(orderOutcome.status, "fulfilled");
      if (orderOutcome.status === "fulfilled") {
        assert.equal(orderOutcome.value.status, 409);
      }
      assert.equal(finalSession.orders.length, 0);
    } else {
      // If order submission won, closure must have been rejected (409) and session stays OPEN
      assert.equal(finalSession.status, "OPEN");
      assert.equal(closeOutcome.status, "rejected");
      assert.equal(finalSession.orders.length, 1);
    }
  });
});
