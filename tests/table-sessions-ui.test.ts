import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { getNavItemsForRole } from "@/features/auth/navigation";
import { ROLE_POLICIES } from "@/features/auth/permissions";
import { CloseSessionDialog } from "@/features/table-sessions/components/close-session-dialog";
import {
  OrderStatusBadge,
  SessionStatusBadge,
} from "@/features/table-sessions/components/session-status-badge";
import { TableSessionManager } from "@/features/table-sessions/components/table-session-manager";
import {
  closeAdminTableSession,
  fetchAdminTableSessionDetail,
  fetchAdminTableSessions,
  filterAvailableTablesForSession,
  formatSessionDateTime,
  getSessionClosureEligibility,
  openAdminTableSession,
  validateOpenSessionForm,
} from "@/features/table-sessions/session-client";
import type {
  AdminTableSessionDetailDto,
  AdminTableSessionSummaryDto,
} from "@/features/table-sessions/types";
import type { AdminTableDto } from "@/features/tables/types";

const BASE_SESSION: AdminTableSessionSummaryDto = {
  id: "sess_1",
  tableId: "tbl_1",
  tableNumber: "Table 01",
  tableIsActive: true,
  status: "OPEN",
  openedAt: "2026-12-03T10:00:00.000Z",
  closedAt: null,
  openedBy: { id: "usr_staff", name: "Alex Staff" },
  closedBy: null,
  orderCount: 1,
  payment: null,
  createdAt: "2026-12-03T10:00:00.000Z",
  updatedAt: "2026-12-03T10:00:00.000Z",
};

const BASE_DETAIL: AdminTableSessionDetailDto = {
  ...BASE_SESSION,
  orders: [
    {
      id: "ord_1",
      orderNumber: "ORD-1001",
      status: "PREPARING",
      notes: "No ice",
      itemCount: 2,
      createdAt: "2026-12-03T10:05:00.000Z",
      servedAt: null,
      cancelledAt: null,
    },
  ],
};

describe("Phase 5.2 — Table Session Management Frontend", () => {
  it("enables /admin/table-sessions navigation for ADMIN and STAFF only, and protects layout with TABLES_AND_SESSIONS", () => {
    const adminNav = getNavItemsForRole("ADMIN").find(
      (i) => i.href === "/admin/table-sessions",
    );
    const staffNav = getNavItemsForRole("STAFF").find(
      (i) => i.href === "/admin/table-sessions",
    );
    const kitchenNav = getNavItemsForRole("KITCHEN").find((i) =>
      i.href.includes("table-sessions"),
    );

    assert.ok(adminNav?.isAvailable);
    assert.ok(staffNav?.isAvailable);
    assert.equal(kitchenNav, undefined);

    const layoutSrc = readFileSync(
      join(
        process.cwd(),
        "src",
        "app",
        "(staff)",
        "admin",
        "table-sessions",
        "layout.tsx",
      ),
      "utf8",
    );
    assert.ok(layoutSrc.includes("ROLE_POLICIES.TABLES_AND_SESSIONS"));
    assert.deepEqual(ROLE_POLICIES.TABLES_AND_SESSIONS, ["ADMIN", "STAFF"]);

    const protectedLayoutSrc = readFileSync(
      join(
        process.cwd(),
        "src",
        "components",
        "shared",
        "protected-role-layout.tsx",
      ),
      "utf8",
    );
    assert.ok(protectedLayoutSrc.includes("requirePageRole(allowedRoles)"));
    assert.ok(protectedLayoutSrc.includes("AccessDeniedCard"));
  });

  it("renders session management header, filters defaulting to OPEN, and loading state", () => {
    const html = renderToStaticMarkup(createElement(TableSessionManager));
    assert.ok(html.includes("Table Sessions"));
    assert.ok(html.includes("Open Table Session"));
    assert.ok(html.includes("Search by Table Number"));
    assert.ok(html.includes("Open Sessions"));
    assert.ok(html.includes("Loading table sessions..."));
  });

  it("renders OPEN/CLOSED and order status badges with accessible non-color-only indicators", () => {
    const openHtml = renderToStaticMarkup(
      createElement(SessionStatusBadge, { status: "OPEN" }),
    );
    const closedHtml = renderToStaticMarkup(
      createElement(SessionStatusBadge, { status: "CLOSED" }),
    );
    const preparingHtml = renderToStaticMarkup(
      createElement(OrderStatusBadge, { status: "PREPARING" }),
    );
    const servedHtml = renderToStaticMarkup(
      createElement(OrderStatusBadge, { status: "SERVED" }),
    );

    assert.ok(openHtml.includes("OPEN"));
    assert.ok(openHtml.includes("●"));
    assert.ok(closedHtml.includes("CLOSED"));
    assert.ok(closedHtml.includes("■"));
    assert.ok(preparingHtml.includes("PREPARING"));
    assert.ok(servedHtml.includes("SERVED"));
  });

  it("validates open-session form and excludes inactive or already-open tables", () => {
    const invalid = validateOpenSessionForm({ tableId: "   " });
    assert.equal(invalid.valid, false);

    const valid = validateOpenSessionForm({ tableId: " tbl_2 " });
    assert.equal(valid.valid, true);
    if (valid.valid) {
      assert.equal(valid.data.tableId, "tbl_2");
    }

    const tables: AdminTableDto[] = [
      {
        id: "tbl_1",
        tableNumber: "Table 01",
        qrToken: "tok1",
        qrUrl: "http://localhost:3000/t/tok1",
        isActive: true,
        sessionCount: 1,
        createdAt: "2026-12-01T00:00:00.000Z",
        updatedAt: "2026-12-01T00:00:00.000Z",
      },
      {
        id: "tbl_2",
        tableNumber: "Table 02",
        qrToken: "tok2",
        qrUrl: "http://localhost:3000/t/tok2",
        isActive: true,
        sessionCount: 1,
        createdAt: "2026-12-01T00:00:00.000Z",
        updatedAt: "2026-12-01T00:00:00.000Z",
      },
      {
        id: "tbl_3",
        tableNumber: "Table 03",
        qrToken: "tok3",
        qrUrl: "http://localhost:3000/t/tok3",
        isActive: false,
        sessionCount: 0,
        createdAt: "2026-12-01T00:00:00.000Z",
        updatedAt: "2026-12-01T00:00:00.000Z",
      },
    ];

    const available = filterAvailableTablesForSession(tables, [BASE_SESSION]);
    assert.deepEqual(
      available.map((t) => t.id),
      ["tbl_2"],
    );
  });

  it("computes closure eligibility guidance for unfinished orders, missing payment, and paid/served sessions", () => {
    const blockedBoth = getSessionClosureEligibility(BASE_DETAIL);
    assert.equal(blockedBoth.canClose, false);
    assert.equal(blockedBoth.unfinishedOrders.length, 1);
    assert.equal(blockedBoth.hasPaidPayment, false);
    assert.equal(blockedBoth.reasons.length, 2);

    const blockedPaymentOnly = getSessionClosureEligibility({
      ...BASE_DETAIL,
      orders: [
        {
          ...BASE_DETAIL.orders[0]!,
          status: "SERVED",
          servedAt: "2026-12-03T10:15:00.000Z",
        },
      ],
    });
    assert.equal(blockedPaymentOnly.canClose, false);
    assert.equal(blockedPaymentOnly.unfinishedOrders.length, 0);
    assert.equal(blockedPaymentOnly.hasPaidPayment, false);
    assert.ok(blockedPaymentOnly.reasons[0]?.includes("Phase 9.1"));

    const eligible = getSessionClosureEligibility({
      ...BASE_DETAIL,
      orders: [
        {
          ...BASE_DETAIL.orders[0]!,
          status: "SERVED",
          servedAt: "2026-12-03T10:15:00.000Z",
        },
      ],
      payment: {
        id: "pay_1",
        amount: "18.50",
        method: "CARD",
        status: "PAID",
        reference: "CH-123",
        paidAt: "2026-12-03T10:20:00.000Z",
        createdAt: "2026-12-03T10:20:00.000Z",
      },
    });
    assert.equal(eligible.canClose, true);
    assert.equal(eligible.reasons.length, 0);
  });

  it("renders CloseSessionDialog with finality warning and payment limitation guidance", () => {
    const dialogHtml = renderToStaticMarkup(
      createElement(CloseSessionDialog, {
        session: BASE_DETAIL,
        open: true,
        onCancel: () => {},
        onClosed: () => {},
      }),
    );

    assert.ok(dialogHtml.includes("Close Session — Table 01"));
    assert.ok(dialogHtml.includes("Closing a table session is final"));
    assert.ok(dialogHtml.includes("SERVED"));
    assert.ok(dialogHtml.includes("PAID"));
    assert.ok(dialogHtml.includes("Phase 9.1"));
    assert.ok(dialogHtml.includes("Confirm Close Session"));
  });

  it("handles list search/filter/pagination, detail fetch, open 201/409, close 409/200, and network errors", async () => {
    const calls: Array<{ url: string; method: string; credentials?: string }> =
      [];

    const mockFetch: typeof fetch = async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      const method = init?.method ?? "GET";
      calls.push({ url, method, credentials: init?.credentials });

      if (url.startsWith("/api/admin/table-sessions?") && method === "GET") {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              items: [BASE_SESSION],
              pagination: { page: 2, pageSize: 10, total: 15, totalPages: 2 },
            },
          }),
          { status: 200 },
        );
      }

      if (url === "/api/admin/table-sessions" && method === "POST") {
        const body = JSON.parse(String(init?.body ?? "{}")) as {
          tableId?: string;
        };
        if (body.tableId === "tbl_conflict") {
          return new Response(
            JSON.stringify({
              success: false,
              error: {
                code: "CONFLICT",
                message: "This table already has an open session.",
              },
            }),
            { status: 409 },
          );
        }
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              session: { ...BASE_SESSION, id: "sess_new", tableId: body.tableId },
            },
          }),
          { status: 201 },
        );
      }

      if (url === "/api/admin/table-sessions/sess_1" && method === "GET") {
        return new Response(
          JSON.stringify({ success: true, data: { session: BASE_DETAIL } }),
          { status: 200 },
        );
      }

      if (
        url === "/api/admin/table-sessions/sess_unpaid/close" &&
        method === "POST"
      ) {
        return new Response(
          JSON.stringify({
            success: false,
            error: {
              code: "CONFLICT",
              message:
                "Session cannot be closed until a PAID payment is recorded.",
            },
          }),
          { status: 409 },
        );
      }

      if (
        url === "/api/admin/table-sessions/sess_paid/close" &&
        method === "POST"
      ) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              session: {
                ...BASE_DETAIL,
                id: "sess_paid",
                status: "CLOSED",
                closedAt: "2026-12-03T10:30:00.000Z",
                closedBy: { id: "usr_staff", name: "Alex Staff" },
              },
            },
          }),
          { status: 200 },
        );
      }

      throw new Error("Network failure");
    };

    const listRes = await fetchAdminTableSessions(
      {
        status: "OPEN",
        search: "Table 01",
        sortOrder: "asc",
        page: 2,
        pageSize: 10,
      },
      mockFetch,
    );
    assert.equal(listRes.ok, true);
    assert.ok(calls[0]?.url.includes("status=OPEN"));
    assert.ok(calls[0]?.url.includes("search=Table+01"));
    assert.ok(calls[0]?.url.includes("sortOrder=asc"));
    assert.ok(calls[0]?.url.includes("page=2"));
    assert.equal(calls[0]?.credentials, "same-origin");

    const openOk = await openAdminTableSession({ tableId: "tbl_2" }, mockFetch);
    assert.equal(openOk.ok, true);
    if (openOk.ok) {
      assert.equal(openOk.data.id, "sess_new");
    }

    const openConflict = await openAdminTableSession(
      { tableId: "tbl_conflict" },
      mockFetch,
    );
    assert.equal(openConflict.ok, false);
    if (!openConflict.ok) {
      assert.equal(openConflict.status, 409);
      assert.ok(openConflict.message.includes("already has an open session"));
    }

    const detailRes = await fetchAdminTableSessionDetail("sess_1", mockFetch);
    assert.equal(detailRes.ok, true);
    if (detailRes.ok) {
      assert.equal(detailRes.data.orders.length, 1);
      assert.equal(
        "trackingTokenHash" in (detailRes.data.orders[0] ?? {}),
        false,
      );
    }

    const closeBlocked = await closeAdminTableSession("sess_unpaid", mockFetch);
    assert.equal(closeBlocked.ok, false);
    if (!closeBlocked.ok) {
      assert.equal(closeBlocked.status, 409);
      assert.ok(closeBlocked.message.includes("PAID payment"));
    }

    const closeOk = await closeAdminTableSession("sess_paid", mockFetch);
    assert.equal(closeOk.ok, true);
    if (closeOk.ok) {
      assert.equal(closeOk.data.status, "CLOSED");
      assert.ok(closeOk.data.closedAt);
    }

    const netErr = await fetchAdminTableSessionDetail("sess_missing", mockFetch);
    assert.equal(netErr.ok, false);
    if (!netErr.ok) {
      assert.equal(netErr.status, 0);
    }

    assert.equal(formatSessionDateTime(null), "—");
  });
});
