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
import { GET as getReportsGet } from "@/app/api/admin/reports/route";

function makeRequest(
  path: string,
  options: {
    token?: string;
    extraHeaders?: Record<string, string>;
  } = {},
): NextRequest {
  const headers: Record<string, string> = {
    host: "localhost:3000",
    ...(options.token ? { cookie: `${SESSION_COOKIE_NAME}=${options.token}` } : {}),
    ...options.extraHeaders,
  };

  return new NextRequest(`http://localhost:3000${path}`, {
    method: "GET",
    headers,
  });
}

describe("Phase 10.1 — Admin Reports Backend", () => {
  let pool: Pool;
  let prisma: PrismaClient;
  const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const createdUserIds: string[] = [];
  const createdTableIds: string[] = [];
  const createdSessionIds: string[] = [];
  const createdCategoryIds: string[] = [];
  const createdProductIds: string[] = [];

  let adminId = "";
  let adminToken = "";
  let staffToken = "";
  let kitchenToken = "";
  let productId = "";

  before(async () => {
    pool = new Pool({ connectionString: getRequiredDatabaseUrl() });
    const adapter = new PrismaPg(pool);
    prisma = new PrismaClient({ adapter });

    const passwordHash = await hashPassword("ReportTest#2026!");
    const createRoleUser = async (role: UserRole) => {
      const user = await prisma.user.create({
        data: {
          name: `Rep ${role}`,
          email: `rep_${role.toLowerCase()}_${suffix}@littlecanada.local`,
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
    staffToken = (await createRoleUser("STAFF")).token;
    kitchenToken = (await createRoleUser("KITCHEN")).token;

    const category = await prisma.category.create({
      data: {
        name: `RepCat-${suffix}`,
        sortOrder: 1,
        isActive: true,
      },
    });
    createdCategoryIds.push(category.id);

    const product = await prisma.product.create({
      data: {
        categoryId: category.id,
        name: `RepItem-${suffix}`,
        price: "10.00",
        isActive: true,
        isAvailable: true,
      },
    });
    productId = product.id;
    createdProductIds.push(product.id);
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

  async function createIsolatedTable(tag: string) {
    const table = await prisma.restaurantTable.create({
      data: {
        tableNumber: `RT-${tag}-${suffix}`,
        qrToken: `rqr-${tag}-${suffix}`,
        isActive: true,
      },
    });
    createdTableIds.push(table.id);
    return table;
  }

  it("enforces ADMIN-only REPORTS_VIEW RBAC and unauthenticated rejection", async () => {
    // Unauthenticated -> 401
    assert.equal(
      (await getReportsGet(makeRequest("/api/admin/reports"))).status,
      401,
    );

    // STAFF -> 403 even with spoofed role header
    assert.equal(
      (
        await getReportsGet(
          makeRequest("/api/admin/reports", {
            token: staffToken,
            extraHeaders: { "x-user-role": "ADMIN" },
          }),
        )
      ).status,
      403,
    );

    // KITCHEN -> 403
    assert.equal(
      (
        await getReportsGet(
          makeRequest("/api/admin/reports", {
            token: kitchenToken,
            extraHeaders: { "x-user-role": "ADMIN" },
          }),
        )
      ).status,
      403,
    );

    // ADMIN -> 200 with no-store header
    const okRes = await getReportsGet(
      makeRequest("/api/admin/reports", { token: adminToken }),
    );
    assert.equal(okRes.status, 200);
    assert.match(okRes.headers.get("cache-control") ?? "", /no-store/);
  });

  it("rejects invalid, unpaired, reversed, and oversized date ranges", async () => {
    const badQueries = [
      "/api/admin/reports?startDate=2025-02-30&endDate=2025-03-01",
      "/api/admin/reports?startDate=2025-01-01",
      "/api/admin/reports?endDate=2025-01-05",
      "/api/admin/reports?preset=custom",
      "/api/admin/reports?startDate=2025-01-10&endDate=2025-01-05",
      "/api/admin/reports?startDate=2024-01-01&endDate=2025-01-15",
    ];

    for (const url of badQueries) {
      const res = await getReportsGet(makeRequest(url, { token: adminToken }));
      assert.equal(res.status, 400, `Expected 400 for ${url}`);
    }
  });

  it("calculates PAID-only decimal revenue, reconciles payment methods, respects timezone/year/month boundaries, and aggregates orders & sessions", async () => {
    const tbl1 = await createIsolatedTable("T1");
    const tbl2 = await createIsolatedTable("T2");
    const tbl3 = await createIsolatedTable("T3");
    const tbl4 = await createIsolatedTable("T4");
    const tbl5 = await createIsolatedTable("T5");

    // 1. Session 1: Closed in 2024-12-31 EST (2025-01-01T04:30:00Z = 2024-12-31 23:30 EST)
    // Duration = 30 minutes; PAID CARD = 0.10
    const s1 = await prisma.tableSession.create({
      data: {
        tableId: tbl1.id,
        status: "OPEN",
        openedAt: new Date("2025-01-01T04:00:00.000Z"),
        openedById: adminId,
      },
    });
    createdSessionIds.push(s1.id);

    await prisma.payment.create({
      data: {
        tableSessionId: s1.id,
        amount: new Prisma.Decimal("0.10"),
        method: "CARD",
        status: "PAID",
        recordedById: adminId,
        paidAt: new Date("2025-01-01T04:30:00.000Z"), // 2024-12-31 23:30 EST
      },
    });

    await prisma.order.create({
      data: {
        tableSessionId: s1.id,
        orderNumber: `RO-1-${suffix}`,
        trackingTokenHash: `rtrk-1-${suffix}`,
        status: "SERVED",
        createdAt: new Date("2025-01-01T04:05:00.000Z"), // 2024-12-31 23:05 EST
        servedAt: new Date("2025-01-01T04:20:00.000Z"),
        items: {
          create: {
            productId,
            productNameSnapshot: "RepItem",
            unitPriceSnapshot: new Prisma.Decimal("0.10"),
            quantity: 1,
            lineTotal: new Prisma.Decimal("0.10"),
          },
        },
      },
    });

    await prisma.tableSession.update({
      where: { id: s1.id },
      data: {
        status: "CLOSED",
        closedAt: new Date("2025-01-01T04:30:00.000Z"),
        closedById: adminId,
      },
    });

    // 2. Session 2: Closed in 2025-01-01 EST (2025-01-01T15:00:00Z = 2025-01-01 10:00 EST)
    // Duration = 60 minutes; PAID CASH = 0.20; plus a CANCELLED order
    const s2 = await prisma.tableSession.create({
      data: {
        tableId: tbl2.id,
        status: "OPEN",
        openedAt: new Date("2025-01-01T14:00:00.000Z"),
        openedById: adminId,
      },
    });
    createdSessionIds.push(s2.id);

    await prisma.payment.create({
      data: {
        tableSessionId: s2.id,
        amount: new Prisma.Decimal("0.20"),
        method: "CASH",
        status: "PAID",
        recordedById: adminId,
        paidAt: new Date("2025-01-01T15:00:00.000Z"), // 2025-01-01 10:00 EST
      },
    });

    await prisma.order.create({
      data: {
        tableSessionId: s2.id,
        orderNumber: `RO-2-${suffix}`,
        trackingTokenHash: `rtrk-2-${suffix}`,
        status: "CANCELLED",
        createdAt: new Date("2025-01-01T14:10:00.000Z"),
        cancelledAt: new Date("2025-01-01T14:12:00.000Z"),
        items: {
          create: {
            productId,
            productNameSnapshot: "RepItem",
            unitPriceSnapshot: new Prisma.Decimal("99.00"),
            quantity: 1,
            lineTotal: new Prisma.Decimal("99.00"),
          },
        },
      },
    });

    await prisma.tableSession.update({
      where: { id: s2.id },
      data: {
        status: "CLOSED",
        closedAt: new Date("2025-01-01T15:00:00.000Z"),
        closedById: adminId,
      },
    });

    // 3. Session 3: Closed in 2025-01-02 EST with PENDING payment (must NOT count in revenue!)
    // Duration = 90 minutes -> avg duration = (30 + 60 + 90) / 3 = 60 minutes
    const s3 = await prisma.tableSession.create({
      data: {
        tableId: tbl3.id,
        status: "CLOSED",
        openedAt: new Date("2025-01-02T14:00:00.000Z"),
        closedAt: new Date("2025-01-02T15:30:00.000Z"),
        openedById: adminId,
        closedById: adminId,
      },
    });
    createdSessionIds.push(s3.id);

    await prisma.payment.create({
      data: {
        tableSessionId: s3.id,
        amount: new Prisma.Decimal("50.00"),
        method: "MOBILE_TRANSFER",
        status: "PENDING",
        recordedById: adminId,
        paidAt: new Date("2025-01-02T15:30:00.000Z"),
      },
    });

    // 4. Session 4: Unpaid CLOSED/OPEN session with SERVED order (must NOT count in revenue)
    const s4 = await prisma.tableSession.create({
      data: {
        tableId: tbl4.id,
        status: "OPEN",
        openedAt: new Date("2025-01-02T16:00:00.000Z"),
        openedById: adminId,
      },
    });
    createdSessionIds.push(s4.id);

    await prisma.order.create({
      data: {
        tableSessionId: s4.id,
        orderNumber: `RO-3-${suffix}`,
        trackingTokenHash: `rtrk-3-${suffix}`,
        status: "PREPARING",
        createdAt: new Date("2025-01-02T16:05:00.000Z"),
        items: {
          create: {
            productId,
            productNameSnapshot: "RepItem",
            unitPriceSnapshot: new Prisma.Decimal("12.35"),
            quantity: 1,
            lineTotal: new Prisma.Decimal("12.35"),
          },
        },
      },
    });

    // 5. Session 5: Outside range (2025-01-03 EST) -> must be excluded from 2024-12-31..2025-01-02
    const s5 = await prisma.tableSession.create({
      data: {
        tableId: tbl5.id,
        status: "CLOSED",
        openedAt: new Date("2025-01-03T14:00:00.000Z"),
        closedAt: new Date("2025-01-03T14:15:00.000Z"),
        openedById: adminId,
        closedById: adminId,
      },
    });
    createdSessionIds.push(s5.id);

    await prisma.payment.create({
      data: {
        tableSessionId: s5.id,
        amount: new Prisma.Decimal("77.77"),
        method: "OTHER",
        status: "PAID",
        recordedById: adminId,
        paidAt: new Date("2025-01-03T14:15:00.000Z"),
      },
    });

    // Query cross-year range 2024-12-31 .. 2025-01-02
    const res = await getReportsGet(
      makeRequest(
        "/api/admin/reports?startDate=2024-12-31&endDate=2025-01-02",
        { token: adminToken },
      ),
    );
    assert.equal(res.status, 200);
    const report = (await res.json()).data.report;

    assert.equal(report.period.startDate, "2024-12-31");
    assert.equal(report.period.endDate, "2025-01-02");
    assert.equal(report.period.endDateInclusive, true);
    assert.equal(report.period.dayCount, 3);

    // Revenue: 0.10 + 0.20 = 0.30 (PENDING 50.00, CANCELLED 99.00, unpaid 12.35, out-of-range 77.77 excluded)
    assert.equal(report.revenue.totalRevenue, "0.30");
    assert.equal(report.revenue.paidPaymentCount, 2);
    assert.equal(report.revenue.averagePaymentAmount, "0.15");

    // Daily revenue timezone placement
    assert.deepEqual(report.dailyRevenue, [
      { date: "2024-12-31", paymentCount: 1, revenue: "0.10" },
      { date: "2025-01-01", paymentCount: 1, revenue: "0.20" },
      { date: "2025-01-02", paymentCount: 0, revenue: "0.00" },
    ]);

    // Payment methods reconcile with totalRevenue
    const card = report.paymentMethods.find(
      (m: { method: string }) => m.method === "CARD",
    );
    const cash = report.paymentMethods.find(
      (m: { method: string }) => m.method === "CASH",
    );
    const mobile = report.paymentMethods.find(
      (m: { method: string }) => m.method === "MOBILE_TRANSFER",
    );
    const other = report.paymentMethods.find(
      (m: { method: string }) => m.method === "OTHER",
    );
    assert.equal(card.totalAmount, "0.10");
    assert.equal(card.paymentCount, 1);
    assert.equal(card.percentageOfRevenue, "33.33");
    assert.equal(cash.totalAmount, "0.20");
    assert.equal(cash.paymentCount, 1);
    assert.equal(cash.percentageOfRevenue, "66.67");
    assert.equal(mobile.totalAmount, "0.00");
    assert.equal(other.totalAmount, "0.00");

    // Order stats: 1 SERVED, 1 CANCELLED, 1 PREPARING = 3 total
    assert.equal(report.orders.totalOrders, 3);
    assert.equal(report.orders.servedOrders, 1);
    assert.equal(report.orders.cancelledOrders, 1);
    assert.equal(report.orders.byStatus.PREPARING, 1);

    // Session stats: 4 opened in period, 3 closed in period, avg duration = 60 min, currentlyOpenCount >= 1
    assert.equal(report.sessions.openedCount, 4);
    assert.equal(report.sessions.closedCount, 3);
    assert.ok(report.sessions.currentlyOpenCount >= 1);
    assert.equal(report.sessions.averageDurationMinutes, 60);

    // Month-boundary & empty-period check (2024-02-28 .. 2024-03-02, leap year)
    const emptyRes = await getReportsGet(
      makeRequest(
        "/api/admin/reports?startDate=2024-02-28&endDate=2024-03-02",
        { token: adminToken },
      ),
    );
    assert.equal(emptyRes.status, 200);
    const emptyReport = (await emptyRes.json()).data.report;
    assert.equal(emptyReport.period.dayCount, 4); // 2024-02-28, 29, 03-01, 02
    assert.equal(emptyReport.revenue.totalRevenue, "0.00");
    assert.equal(emptyReport.revenue.paidPaymentCount, 0);
    assert.equal(emptyReport.revenue.averagePaymentAmount, null);
    assert.equal(emptyReport.orders.totalOrders, 0);
    assert.equal(emptyReport.sessions.closedCount, 0);
    assert.equal(emptyReport.sessions.averageDurationMinutes, null);
  });
});
