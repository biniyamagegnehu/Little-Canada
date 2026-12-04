import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ROLE_POLICIES } from "@/features/auth/permissions";
import { CancelOrderDialog } from "@/features/orders/components/cancel-order-dialog";
import { CustomerOrderTracker } from "@/features/orders/components/customer-order-tracker";
import { KitchenDashboard } from "@/features/orders/components/kitchen-dashboard";
import {
  fetchCustomerOrderTracking,
  fetchKitchenOrders,
  formatElapsedSince,
  getAvailableKitchenActions,
  getTrackingStepIndex,
  isTerminalOrderStatus,
  mergeIncrementalKitchenOrders,
  ORDER_STATUS_DISPLAY,
  shouldPollNow,
  updateKitchenOrderStatusClient,
} from "@/features/orders/tracking-kitchen-client";
import type {
  CustomerOrderTrackingDto,
  KitchenOrderDto,
} from "@/features/orders/types";

const SAMPLE_TRACKING: CustomerOrderTrackingDto = {
  orderNumber: "ORD-20261204-T100",
  tableNumber: "Table 04",
  status: "PREPARING",
  items: [{ productName: "Maple Latte", quantity: 2 }],
  totalAmount: "11.00",
  createdAt: "2026-12-04T12:00:00.000Z",
  updatedAt: "2026-12-04T12:05:00.000Z",
  servedAt: null,
  cancelledAt: null,
};

const SAMPLE_KITCHEN_ORDER: KitchenOrderDto = {
  id: "ord_k1",
  orderNumber: "ORD-20261204-K100",
  tableNumber: "Table 04",
  status: "RECEIVED",
  notes: "Extra hot",
  items: [{ productName: "Maple Latte", quantity: 2 }],
  createdAt: "2026-12-04T12:00:00.000Z",
  updatedAt: "2026-12-04T12:00:00.000Z",
  servedAt: null,
  cancelledAt: null,
};

describe("Phase 7.2 — Customer Order Tracking & Kitchen Dashboard Frontend", () => {
  it("protects /kitchen and /kitchen/orders with KITCHEN_OPERATIONS and keeps /track/[token] public without storage", () => {
    const kitchenLayoutSrc = readFileSync(
      join(process.cwd(), "src", "app", "(staff)", "kitchen", "layout.tsx"),
      "utf8",
    );
    assert.ok(kitchenLayoutSrc.includes("ROLE_POLICIES.KITCHEN_OPERATIONS"));
    assert.deepEqual(ROLE_POLICIES.KITCHEN_OPERATIONS, ["ADMIN", "KITCHEN"]);

    const trackPageSrc = readFileSync(
      join(process.cwd(), "src", "app", "track", "[token]", "page.tsx"),
      "utf8",
    );
    assert.ok(trackPageSrc.includes("CustomerOrderTracker"));
    assert.equal(trackPageSrc.includes("requirePageRole"), false);

    const trackerSrc = readFileSync(
      join(
        process.cwd(),
        "src",
        "features",
        "orders",
        "components",
        "customer-order-tracker.tsx",
      ),
      "utf8",
    );
    assert.equal(trackerSrc.includes("localStorage"), false);
    assert.equal(trackerSrc.includes("sessionStorage"), false);
    assert.equal(trackerSrc.includes("console.log"), false);
  });

  it("handles customer tracking fetch, status labels, progress steps, terminal states, and polling guards", async () => {
    assert.equal(ORDER_STATUS_DISPLAY.RECEIVED.label, "Order received");
    assert.equal(ORDER_STATUS_DISPLAY.PREPARING.label, "Being prepared");
    assert.equal(ORDER_STATUS_DISPLAY.READY.label, "Ready for serving");
    assert.equal(ORDER_STATUS_DISPLAY.SERVED.label, "Served");
    assert.equal(ORDER_STATUS_DISPLAY.CANCELLED.label, "Cancelled");

    assert.equal(getTrackingStepIndex("RECEIVED"), 0);
    assert.equal(getTrackingStepIndex("PREPARING"), 1);
    assert.equal(getTrackingStepIndex("READY"), 2);
    assert.equal(getTrackingStepIndex("SERVED"), 3);
    assert.equal(getTrackingStepIndex("CANCELLED"), -1);

    assert.equal(isTerminalOrderStatus("RECEIVED"), false);
    assert.equal(isTerminalOrderStatus("PREPARING"), false);
    assert.equal(isTerminalOrderStatus("READY"), false);
    assert.equal(isTerminalOrderStatus("SERVED"), true);
    assert.equal(isTerminalOrderStatus("CANCELLED"), true);

    // Polling guards: pause when tab hidden, stop when terminal, prevent overlap
    assert.equal(
      shouldPollNow({ isTabVisible: true, isTerminal: false, isInFlight: false }),
      true,
    );
    assert.equal(
      shouldPollNow({ isTabVisible: false, isTerminal: false, isInFlight: false }),
      false,
    );
    assert.equal(
      shouldPollNow({ isTabVisible: true, isTerminal: true, isInFlight: false }),
      false,
    );
    assert.equal(
      shouldPollNow({ isTabVisible: true, isTerminal: false, isInFlight: true }),
      false,
    );

    const mockFetch: typeof fetch = async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.endsWith("/valid_token_1234567890")) {
        return new Response(
          JSON.stringify({ success: true, data: { order: SAMPLE_TRACKING } }),
          { status: 200 },
        );
      }
      if (url.endsWith("/unknown_token_123456")) {
        return new Response(
          JSON.stringify({
            success: false,
            error: { code: "NOT_FOUND", message: "Order not found." },
          }),
          { status: 404 },
        );
      }
      throw new Error("Network failure");
    };

    const okRes = await fetchCustomerOrderTracking(
      "valid_token_1234567890",
      mockFetch,
    );
    assert.equal(okRes.ok, true);
    if (okRes.ok) {
      assert.equal(okRes.data.orderNumber, "ORD-20261204-T100");
      assert.equal(okRes.data.status, "PREPARING");
    }

    const notFoundRes = await fetchCustomerOrderTracking(
      "unknown_token_123456",
      mockFetch,
    );
    assert.equal(notFoundRes.ok, false);
    if (!notFoundRes.ok) {
      assert.equal(notFoundRes.status, 404);
    }

    const netRes = await fetchCustomerOrderTracking("net_err_token", mockFetch);
    assert.equal(netRes.ok, false);
    if (!netRes.ok) {
      assert.equal(netRes.status, 0);
    }
  });

  it("enforces valid kitchen status actions, incremental merge, 409 conflicts, and RBAC UI controls", async () => {
    assert.deepEqual(
      getAvailableKitchenActions("RECEIVED").map((a) => a.nextStatus),
      ["PREPARING", "CANCELLED"],
    );
    assert.deepEqual(
      getAvailableKitchenActions("PREPARING").map((a) => a.nextStatus),
      ["READY", "CANCELLED"],
    );
    assert.deepEqual(
      getAvailableKitchenActions("READY").map((a) => a.nextStatus),
      ["SERVED"],
    );
    assert.deepEqual(getAvailableKitchenActions("SERVED"), []);
    assert.deepEqual(getAvailableKitchenActions("CANCELLED"), []);

    // Incremental merge: updates existing, drops SERVED from ACTIVE queue
    const servedUpdate: KitchenOrderDto = {
      ...SAMPLE_KITCHEN_ORDER,
      status: "SERVED",
      servedAt: "2026-12-04T12:10:00.000Z",
    };
    const mergedActive = mergeIncrementalKitchenOrders(
      [SAMPLE_KITCHEN_ORDER],
      [servedUpdate],
      "ACTIVE",
      "asc",
    );
    assert.equal(mergedActive.length, 0);

    const mergedAll = mergeIncrementalKitchenOrders(
      [SAMPLE_KITCHEN_ORDER],
      [servedUpdate],
      "ALL",
      "asc",
    );
    assert.equal(mergedAll.length, 1);
    assert.equal(mergedAll[0]?.status, "SERVED");

    // API client: list + PATCH 200 + PATCH 409
    const mockFetch: typeof fetch = async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      const method = init?.method ?? "GET";

      if (url.startsWith("/api/kitchen/orders?") && method === "GET") {
        assert.ok(url.includes("updatedAfter="));
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              items: [SAMPLE_KITCHEN_ORDER],
              pagination: { page: 1, limit: 50, total: 1, totalPages: 1 },
              serverTime: "2026-12-04T12:01:00.000Z",
            },
          }),
          { status: 200 },
        );
      }

      if (url === "/api/kitchen/orders/ord_k1/status" && method === "PATCH") {
        const body = JSON.parse(String(init?.body ?? "{}")) as {
          status?: string;
        };
        if (body.status === "READY") {
          return new Response(
            JSON.stringify({
              success: false,
              error: {
                code: "CONFLICT",
                message:
                  "Order status was updated by another device. Please refresh and try again.",
              },
            }),
            { status: 409 },
          );
        }
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              order: { ...SAMPLE_KITCHEN_ORDER, status: body.status },
            },
          }),
          { status: 200 },
        );
      }

      throw new Error("Network failure");
    };

    const listRes = await fetchKitchenOrders(
      { status: "ACTIVE", updatedAfter: "2026-12-04T12:00:00.000Z" },
      mockFetch,
    );
    assert.equal(listRes.ok, true);

    const okPatch = await updateKitchenOrderStatusClient(
      "ord_k1",
      { status: "PREPARING" },
      mockFetch,
    );
    assert.equal(okPatch.ok, true);
    if (okPatch.ok) {
      assert.equal(okPatch.data.status, "PREPARING");
    }

    const conflictPatch = await updateKitchenOrderStatusClient(
      "ord_k1",
      { status: "READY" },
      mockFetch,
    );
    assert.equal(conflictPatch.ok, false);
    if (!conflictPatch.ok) {
      assert.equal(conflictPatch.status, 409);
      assert.ok(conflictPatch.message.includes("another device"));
    }

    assert.equal(
      formatElapsedSince(
        "2026-12-04T12:00:00.000Z",
        new Date("2026-12-04T12:05:00.000Z").getTime(),
      ),
      "5m ago",
    );
  });

  it("renders CustomerOrderTracker, KitchenDashboard, and CancelOrderDialog without leaking tracking credentials", () => {
    const trackerHtml = renderToStaticMarkup(
      createElement(CustomerOrderTracker, { token: "priv_tok_1234567890" }),
    );
    assert.ok(trackerHtml.includes("Little Canada"));
    assert.ok(trackerHtml.includes("Loading your order status..."));
    assert.equal(trackerHtml.includes("priv_tok_1234567890"), false);

    const kitchenHtml = renderToStaticMarkup(
      createElement(KitchenDashboard, {
        canManageStatus: true,
        staffName: "Chef Sam",
        staffRole: "KITCHEN",
      }),
    );
    assert.ok(kitchenHtml.includes("Kitchen Orders"));
    assert.ok(kitchenHtml.includes("Auto-refreshing every 10 seconds"));
    assert.ok(kitchenHtml.includes("Active Queue"));

    const staffReadOnlyHtml = renderToStaticMarkup(
      createElement(KitchenDashboard, {
        canManageStatus: false,
        staffName: "Alex Staff",
        staffRole: "STAFF",
      }),
    );
    assert.equal(staffReadOnlyHtml.includes("Start Preparing"), false);
    assert.equal(staffReadOnlyHtml.includes("Cancel Order"), false);

    const cancelHtml = renderToStaticMarkup(
      createElement(CancelOrderDialog, {
        order: SAMPLE_KITCHEN_ORDER,
        open: true,
        isSubmitting: false,
        onCancel: () => {},
        onConfirm: () => {},
      }),
    );
    assert.ok(cancelHtml.includes("Cancel Order ORD-20261204-K100?"));
    assert.ok(cancelHtml.includes("Cancellation Reason (Optional)"));
    assert.ok(cancelHtml.includes("Confirm Cancel Order"));
  });
});
