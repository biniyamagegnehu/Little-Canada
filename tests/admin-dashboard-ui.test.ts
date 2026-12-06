import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  AdminDashboardOverview,
  type AdminDashboardData,
} from "@/features/admin/components/admin-dashboard-overview";
import {
  getNavItemsForRole,
  groupStaffNavItems,
} from "@/features/auth/navigation";

const SAMPLE_DASHBOARD_DATA: AdminDashboardData = {
  report: {
    period: {
      preset: "daily",
      startDate: "2026-12-05",
      endDate: "2026-12-05",
      endDateInclusive: true,
      dayCount: 1,
      timezone: "America/Toronto",
      timezoneSource: "default",
      utcStart: "2026-12-05T05:00:00.000Z",
      utcEndExclusive: "2026-12-06T05:00:00.000Z",
    },
    revenue: {
      dateBasis: "Payment.paidAt (PAID payments only)",
      totalRevenue: "184.50",
      paidPaymentCount: 6,
      averagePaymentAmount: "30.75",
    },
    dailyRevenue: [
      { date: "2026-12-05", paymentCount: 6, revenue: "184.50" },
    ],
    paymentMethods: [
      {
        method: "CASH",
        paymentCount: 2,
        totalAmount: "44.50",
        percentageOfRevenue: "24.12",
      },
      {
        method: "CARD",
        paymentCount: 4,
        totalAmount: "140.00",
        percentageOfRevenue: "75.88",
      },
      {
        method: "MOBILE_TRANSFER",
        paymentCount: 0,
        totalAmount: "0.00",
        percentageOfRevenue: "0.00",
      },
      {
        method: "OTHER",
        paymentCount: 0,
        totalAmount: "0.00",
        percentageOfRevenue: "0.00",
      },
    ],
    orders: {
      dateBasis:
        "Order.createdAt (order volume only; does not represent paid revenue)",
      totalOrders: 9,
      servedOrders: 6,
      cancelledOrders: 1,
      byStatus: {
        RECEIVED: 1,
        PREPARING: 1,
        READY: 0,
        SERVED: 6,
        CANCELLED: 1,
      },
      daily: [
        {
          date: "2026-12-05",
          orderCount: 9,
          servedCount: 6,
          cancelledCount: 1,
        },
      ],
    },
    sessions: {
      periodDateBasis:
        "TableSession.openedAt (openedCount) and TableSession.closedAt (closedCount, averageDurationMinutes); currentlyOpenCount is a live current-state metric",
      openedCount: 7,
      closedCount: 5,
      currentlyOpenCount: 2,
      averageDurationMinutes: 38.4,
      daily: [{ date: "2026-12-05", openedCount: 7, closedCount: 5 }],
    },
  },
  activeOrders: {
    items: [
      {
        id: "ord_1",
        orderNumber: "ORD-20261205-A1B2C3",
        tableNumber: "Table 03",
        status: "PREPARING",
        notes: null,
        items: [{ productName: "Classic Burger", quantity: 2 }],
        createdAt: "2026-12-05T15:10:00.000Z",
        updatedAt: "2026-12-05T15:12:00.000Z",
        servedAt: null,
        cancelledAt: null,
      },
    ],
    pagination: { page: 1, limit: 5, total: 2, totalPages: 1 },
    serverTime: "2026-12-05T15:15:00.000Z",
  },
  openSessions: {
    items: [
      {
        id: "sess_1",
        tableId: "tbl_3",
        tableNumber: "Table 03",
        tableIsActive: true,
        status: "OPEN",
        openedAt: "2026-12-05T15:00:00.000Z",
        closedAt: null,
        openedBy: { id: "u1", name: "Alex Staff" },
        closedBy: null,
        orderCount: 1,
        payment: null,
        createdAt: "2026-12-05T15:00:00.000Z",
        updatedAt: "2026-12-05T15:00:00.000Z",
      },
    ],
    pagination: { page: 1, pageSize: 5, total: 2, totalPages: 1 },
  },
};

describe("UI/UX Stage 2 — Admin Layout & Dashboard Redesign", () => {
  it("groups ADMIN, STAFF, and KITCHEN navigation without exposing ADMIN-only links to lower roles", () => {
    const adminGroups = groupStaffNavItems(getNavItemsForRole("ADMIN"));
    assert.deepEqual(
      adminGroups.map((g) => g.group),
      ["Main", "Business", "Administration"],
    );
    assert.deepEqual(
      adminGroups[0]?.items.map((i) => i.label),
      ["Overview", "Menu Management", "Tables", "Table Sessions"],
    );
    assert.deepEqual(
      adminGroups[1]?.items.map((i) => i.label),
      ["Payments", "Reports"],
    );
    assert.deepEqual(
      adminGroups[2]?.items.map((i) => i.label),
      ["Staff Management"],
    );

    const staffItems = getNavItemsForRole("STAFF");
    assert.equal(
      staffItems.some(
        (i) => i.href.includes("/reports") || i.href.includes("/menu"),
      ),
      false,
    );

    const kitchenItems = getNavItemsForRole("KITCHEN");
    assert.equal(kitchenItems.length, 1);
    assert.equal(kitchenItems[0]?.href, "/kitchen");
  });

  it("upgrades StaffShell with sticky collapsible sidebar, tooltips, header breadcrumb, and mobile drawer", () => {
    const shellSource = readFileSync(
      join(process.cwd(), "src", "components", "shared", "staff-shell.tsx"),
      "utf8",
    );

    assert.ok(shellSource.includes("sidebarCollapsed"));
    assert.ok(shellSource.includes("Collapse sidebar"));
    assert.ok(shellSource.includes("Expand sidebar"));
    assert.ok(shellSource.includes("groupStaffNavItems"));
    assert.ok(shellSource.includes("getPageBreadcrumb"));
    assert.ok(shellSource.includes("lg:sticky lg:top-0 lg:flex lg:h-screen"));
    assert.ok(shellSource.includes("mobile-staff-nav"));
  });

  it("renders AdminDashboardOverview KPI cards, quick actions, active orders, open sessions, and payment summary", () => {
    const html = renderToStaticMarkup(
      createElement(AdminDashboardOverview, {
        staffName: "Alex Admin",
        initialData: SAMPLE_DASHBOARD_DATA,
      }),
    );

    assert.ok(html.includes("Admin Overview"));
    assert.ok(html.includes("Alex Admin"));
    assert.ok(html.includes("America/Toronto"));

    // KPI cards
    assert.ok(html.includes("$184.50"));
    assert.ok(html.includes("6 PAID payment(s)"));
    assert.ok(html.includes("6 served • 1 cancelled"));
    assert.ok(html.includes("Active Table Sessions"));
    assert.ok(html.includes("Orders in Kitchen"));

    // Quick actions
    assert.ok(html.includes('href="/admin/table-sessions"'));
    assert.ok(html.includes('href="/admin/menu"'));
    assert.ok(html.includes('href="/admin/tables"'));
    assert.ok(html.includes('href="/admin/reports"'));
    assert.ok(html.includes('href="/kitchen"'));

    // Live lists & payment breakdown
    assert.ok(html.includes("ORD-20261205-A1B2C3"));
    assert.ok(html.includes("Table 03"));
    assert.ok(html.includes("PREPARING"));
    assert.ok(html.includes("UNPAID"));
    assert.ok(html.includes("Cash"));
    assert.ok(html.includes("$44.50"));
    assert.ok(html.includes("Card"));
    assert.ok(html.includes("$140.00"));
  });

  it("renders empty, loading, and error states cleanly in AdminDashboardOverview", () => {
    const emptyHtml = renderToStaticMarkup(
      createElement(AdminDashboardOverview, {
        staffName: "Alex Admin",
        initialData: {
          ...SAMPLE_DASHBOARD_DATA,
          activeOrders: {
            items: [],
            pagination: { page: 1, limit: 5, total: 0, totalPages: 1 },
            serverTime: "2026-12-05T15:15:00.000Z",
          },
          openSessions: {
            items: [],
            pagination: { page: 1, pageSize: 5, total: 0, totalPages: 1 },
          },
        },
      }),
    );
    assert.ok(emptyHtml.includes("No active kitchen orders"));
    assert.ok(emptyHtml.includes("No active table sessions"));

    const loadingHtml = renderToStaticMarkup(
      createElement(AdminDashboardOverview, { staffName: "Alex Admin" }),
    );
    assert.ok(loadingHtml.includes('aria-busy="true"'));

    const errorHtml = renderToStaticMarkup(
      createElement(AdminDashboardOverview, {
        staffName: "Alex Admin",
        initialError: "Unable to load dashboard.",
      }),
    );
    assert.ok(errorHtml.includes('role="alert"'));
    assert.ok(errorHtml.includes("Unable to load dashboard."));
    assert.ok(errorHtml.includes("Retry"));
  });
});
