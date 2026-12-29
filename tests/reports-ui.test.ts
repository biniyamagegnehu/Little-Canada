import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { getNavItemsForRole } from "@/features/auth/navigation";
import { ROLE_POLICIES } from "@/features/auth/permissions";
import { DailyRevenueChart } from "@/features/reports/components/daily-revenue-chart";
import { ReportsDashboard } from "@/features/reports/components/reports-dashboard";
import {
  buildReportsQueryUrl,
  fetchAdminReport,
  formatReportCalendarDate,
  validateCustomDateRange,
} from "@/features/reports/reports-client";
import type { AdminReportDto } from "@/features/reports/types";

const SAMPLE_REPORT: AdminReportDto = {
  period: {
    preset: "weekly",
    startDate: "2026-12-01",
    endDate: "2026-12-03",
    endDateInclusive: true,
    dayCount: 3,
    timezone: "America/Toronto",
    timezoneSource: "default",
    utcStart: "2026-12-01T05:00:00.000Z",
    utcEndExclusive: "2026-12-04T05:00:00.000Z",
  },
  revenue: {
    dateBasis: "Payment.paidAt (PAID payments only)",
    totalRevenue: "125.50",
    paidPaymentCount: 4,
    averagePaymentAmount: "31.38",
  },
  dailyRevenue: [
    { date: "2026-12-01", paymentCount: 2, revenue: "60.00" },
    { date: "2026-12-02", paymentCount: 0, revenue: "0.00" },
    { date: "2026-12-03", paymentCount: 2, revenue: "65.50" },
  ],
  paymentMethods: [
    {
      method: "CASH",
      paymentCount: 1,
      totalAmount: "25.50",
      percentageOfRevenue: "20.32",
    },
    {
      method: "CARD",
      paymentCount: 3,
      totalAmount: "100.00",
      percentageOfRevenue: "79.68",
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
    totalOrders: 6,
    servedOrders: 4,
    cancelledOrders: 1,
    byStatus: {
      RECEIVED: 0,
      PREPARING: 1,
      READY: 0,
      SERVED: 4,
      CANCELLED: 1,
    },
    daily: [
      {
        date: "2026-12-01",
        orderCount: 2,
        servedCount: 2,
        cancelledCount: 0,
      },
      {
        date: "2026-12-02",
        orderCount: 2,
        servedCount: 1,
        cancelledCount: 1,
      },
      {
        date: "2026-12-03",
        orderCount: 2,
        servedCount: 1,
        cancelledCount: 0,
      },
    ],
  },
  sessions: {
    periodDateBasis:
      "TableSession.openedAt (openedCount) and TableSession.closedAt (closedCount, averageDurationMinutes); currentlyOpenCount is a live current-state metric",
    openedCount: 5,
    closedCount: 4,
    currentlyOpenCount: 2,
    averageDurationMinutes: 42.5,
    daily: [
      { date: "2026-12-01", openedCount: 2, closedCount: 2 },
      { date: "2026-12-02", openedCount: 1, closedCount: 1 },
      { date: "2026-12-03", openedCount: 2, closedCount: 1 },
    ],
  },
};

const EMPTY_REPORT: AdminReportDto = {
  ...SAMPLE_REPORT,
  revenue: {
    dateBasis: "Payment.paidAt (PAID payments only)",
    totalRevenue: "0.00",
    paidPaymentCount: 0,
    averagePaymentAmount: null,
  },
  dailyRevenue: [
    { date: "2026-12-01", paymentCount: 0, revenue: "0.00" },
    { date: "2026-12-02", paymentCount: 0, revenue: "0.00" },
  ],
  paymentMethods: SAMPLE_REPORT.paymentMethods.map((m) => ({
    ...m,
    paymentCount: 0,
    totalAmount: "0.00",
    percentageOfRevenue: "0.00",
  })),
  orders: {
    ...SAMPLE_REPORT.orders,
    totalOrders: 0,
    servedOrders: 0,
    cancelledOrders: 0,
    byStatus: {
      RECEIVED: 0,
      PREPARING: 0,
      READY: 0,
      SERVED: 0,
      CANCELLED: 0,
    },
  },
  sessions: {
    ...SAMPLE_REPORT.sessions,
    openedCount: 0,
    closedCount: 0,
    currentlyOpenCount: 1,
    averageDurationMinutes: null,
  },
};

describe("Phase 10.2 — Reports Dashboard Frontend", () => {
  it("enables /admin/reports navigation for ADMIN only and protects it with ADMIN-only layout", () => {
    const adminReports = getNavItemsForRole("ADMIN").find(
      (item) => item.href === "/admin/reports",
    );
    const staffReports = getNavItemsForRole("STAFF").find((item) =>
      item.href.includes("reports"),
    );
    const kitchenReports = getNavItemsForRole("KITCHEN").find((item) =>
      item.href.includes("reports"),
    );

    assert.ok(adminReports?.isAvailable);
    assert.equal(staffReports, undefined);
    assert.equal(kitchenReports, undefined);

    const adminLayoutSrc = readFileSync(
      join(
        process.cwd(),
        "src",
        "app",
        "(staff)",
        "admin",
        "(admin-only)",
        "layout.tsx",
      ),
      "utf8",
    );
    assert.ok(adminLayoutSrc.includes("ROLE_POLICIES.SYSTEM_ADMIN"));
    assert.deepEqual(ROLE_POLICIES.SYSTEM_ADMIN, ["ADMIN"]);
    assert.deepEqual(ROLE_POLICIES.REPORTS_VIEW, ["ADMIN"]);
  });

  it("validates custom date ranges and builds exact API query parameters", () => {
    assert.equal(
      buildReportsQueryUrl({ preset: "daily" }),
      "/api/admin/reports?preset=daily",
    );
    assert.equal(
      buildReportsQueryUrl({ preset: "weekly" }),
      "/api/admin/reports?preset=weekly",
    );
    assert.equal(
      buildReportsQueryUrl({ preset: "monthly" }),
      "/api/admin/reports?preset=monthly",
    );
    assert.equal(
      buildReportsQueryUrl({
        preset: "custom",
        startDate: "2026-12-01",
        endDate: "2026-12-04",
      }),
      "/api/admin/reports?preset=custom&startDate=2026-12-01&endDate=2026-12-04",
    );

    assert.equal(validateCustomDateRange("", "2026-12-04").valid, false);
    assert.equal(
      validateCustomDateRange("2025-02-30", "2025-03-01").valid,
      false,
    );
    assert.equal(
      validateCustomDateRange("2026-12-10", "2026-12-01").valid,
      false,
    );
    assert.equal(
      validateCustomDateRange("2025-01-01", "2026-01-15").valid,
      false,
    );
    assert.equal(
      validateCustomDateRange("2026-12-01", "2026-12-04").valid,
      true,
    );

    // Formatting does not shift calendar date in browser timezone
    assert.ok(formatReportCalendarDate("2026-12-01").includes("Dec 1, 2026"));
  });

  it("renders sales overview, daily revenue chart, payment methods, orders, and session statistics accurately", () => {
    const html = renderToStaticMarkup(
      createElement(ReportsDashboard, { initialReport: SAMPLE_REPORT }),
    );

    assert.ok(html.includes("Reports Dashboard"));
    assert.ok(html.includes("America/Toronto"));
    assert.ok(html.includes("ETB 125.50"));
    assert.ok(html.includes("4"));
    assert.ok(html.includes("ETB 31.38"));
    assert.ok(html.includes("Recorded PAID payments only"));

    // Payment methods
    assert.ok(html.includes("Cash"));
    assert.ok(html.includes("ETB 25.50"));
    assert.ok(html.includes("20.32%"));
    assert.ok(html.includes("Card"));
    assert.ok(html.includes("ETB 100.00"));
    assert.ok(html.includes("79.68%"));
    assert.ok(html.includes("Mobile Transfer"));
    assert.ok(html.includes("Other"));

    // Chart bars
    assert.ok(
      html.includes('aria-label="2026-12-01: ETB 60.00 from 2 payment(s)"'),
    );
    assert.ok(
      html.includes('aria-label="2026-12-03: ETB 65.50 from 2 payment(s)"'),
    );

    // Order stats & volume vs revenue distinction
    assert.ok(html.includes("does not represent paid revenue"));
    assert.ok(html.includes("RECEIVED"));
    assert.ok(html.includes("PREPARING"));
    assert.ok(html.includes("READY"));
    assert.ok(html.includes("SERVED"));
    assert.ok(html.includes("CANCELLED"));

    // Session stats
    assert.ok(html.includes("Opened in Period"));
    assert.ok(html.includes("Closed in Period"));
    assert.ok(html.includes("42.5 min"));
    assert.ok(html.includes("Currently Open (Live)"));
  });

  it("renders empty revenue periods, loading skeletons, and error states cleanly", () => {
    const emptyHtml = renderToStaticMarkup(
      createElement(ReportsDashboard, { initialReport: EMPTY_REPORT }),
    );
    assert.ok(emptyHtml.includes("ETB 0.00"));
    assert.ok(emptyHtml.includes("No recorded PAID revenue in this period"));
    assert.ok(emptyHtml.includes("No PAID payments in period"));

    const chartEmpty = renderToStaticMarkup(
      createElement(DailyRevenueChart, {
        dailyRevenue: EMPTY_REPORT.dailyRevenue,
        totalRevenue: "0.00",
      }),
    );
    assert.ok(chartEmpty.includes("No recorded PAID revenue in this period"));

    const loadingHtml = renderToStaticMarkup(
      createElement(ReportsDashboard),
    );
    assert.ok(loadingHtml.includes('aria-busy="true"'));

    const errorHtml = renderToStaticMarkup(
      createElement(ReportsDashboard, {
        initialError: "Unable to load report data.",
      }),
    );
    assert.ok(errorHtml.includes('role="alert"'));
    assert.ok(errorHtml.includes("Unable to load report data."));
    assert.ok(errorHtml.includes("Retry"));
  });

  it("fetches reports with no-store/same-origin, handles abort/errors, and guards against stale responses", async () => {
    const calls: Array<{
      url: string;
      credentials?: string;
      cache?: string;
    }> = [];

    const mockFetch: typeof fetch = async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      calls.push({
        url,
        credentials: init?.credentials,
        cache: init?.cache,
      });

      if (url.includes("preset=weekly")) {
        return new Response(
          JSON.stringify({ success: true, data: { report: SAMPLE_REPORT } }),
          { status: 200 },
        );
      }

      return new Response(
        JSON.stringify({
          success: false,
          error: { code: "FORBIDDEN", message: "Forbidden." },
        }),
        { status: 403 },
      );
    };

    const okRes = await fetchAdminReport({ preset: "weekly" }, mockFetch);
    assert.equal(okRes.ok, true);
    assert.equal(calls[0]?.url, "/api/admin/reports?preset=weekly");
    assert.equal(calls[0]?.credentials, "same-origin");
    assert.equal(calls[0]?.cache, "no-store");

    const forbiddenRes = await fetchAdminReport({ preset: "daily" }, mockFetch);
    assert.equal(forbiddenRes.ok, false);
    if (!forbiddenRes.ok) {
      assert.equal(forbiddenRes.status, 403);
    }

    const abortController = new AbortController();
    abortController.abort();
    const abortFetch: typeof fetch = async (_input, init) => {
      if (init?.signal?.aborted) {
        throw new DOMException("Aborted", "AbortError");
      }
      return new Response(null, { status: 200 });
    };
    const abortedRes = await fetchAdminReport(
      { preset: "monthly" },
      abortFetch,
      abortController.signal,
    );
    assert.equal(abortedRes.ok, false);
    if (!abortedRes.ok) {
      assert.equal(abortedRes.aborted, true);
    }

    const dashboardSrc = readFileSync(
      join(
        process.cwd(),
        "src",
        "features",
        "reports",
        "components",
        "reports-dashboard.tsx",
      ),
      "utf8",
    );
    assert.ok(dashboardSrc.includes("requestIdRef.current"));
    assert.ok(dashboardSrc.includes("abortControllerRef.current?.abort()"));
    assert.equal(dashboardSrc.includes("localStorage"), false);
    assert.equal(dashboardSrc.includes("sessionStorage"), false);
  });
});
