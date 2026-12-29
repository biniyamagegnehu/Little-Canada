import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { getNavItemsForRole } from "@/features/auth/navigation";
import { ROLE_POLICIES } from "@/features/auth/permissions";
import { PaymentStatusBadge } from "@/features/payments/components/payment-status-badge";
import { SessionBillDialog } from "@/features/payments/components/session-bill-dialog";
import {
  fetchSessionBill,
  formatPaymentMethodLabel,
  generatePaymentIdempotencyKey,
  PAYMENT_METHOD_OPTIONS,
  recordSessionPaymentClient,
  validatePaymentForm,
} from "@/features/payments/payment-client";
import type {
  RecordedPaymentDto,
  SessionBillSummaryDto,
} from "@/features/payments/types";
import { CloseSessionDialog } from "@/features/table-sessions/components/close-session-dialog";
import { closeAdminTableSession } from "@/features/table-sessions/session-client";
import type { AdminTableSessionDetailDto } from "@/features/table-sessions/types";

const SAMPLE_UNPAID_BILL: SessionBillSummaryDto = {
  tableSessionId: "sess_bill_1",
  tableId: "tbl_4",
  tableNumber: "Table 04",
  tableIsActive: true,
  sessionStatus: "OPEN",
  openedAt: "2026-12-04T10:00:00.000Z",
  closedAt: null,
  orders: [
    {
      id: "ord_1",
      orderNumber: "ORD-20261204-AA11BB",
      status: "SERVED",
      notes: "Extra gravy",
      itemCount: 1,
      totalAmount: "25.00",
      includedInBill: true,
      items: [
        {
          id: "item_1",
          productName: "Classic Poutine",
          quantity: 2,
          unitPrice: "12.50",
          lineTotal: "25.00",
        },
      ],
      createdAt: "2026-12-04T10:05:00.000Z",
      servedAt: "2026-12-04T10:15:00.000Z",
      cancelledAt: null,
    },
    {
      id: "ord_2",
      orderNumber: "ORD-20261204-CC22DD",
      status: "CANCELLED",
      notes: null,
      itemCount: 1,
      totalAmount: "5.50",
      includedInBill: false,
      items: [
        {
          id: "item_2",
          productName: "Maple Latte",
          quantity: 1,
          unitPrice: "5.50",
          lineTotal: "5.50",
        },
      ],
      createdAt: "2026-12-04T10:08:00.000Z",
      servedAt: null,
      cancelledAt: "2026-12-04T10:09:00.000Z",
    },
  ],
  payableOrderCount: 1,
  cancelledOrderCount: 1,
  unfinishedOrderCount: 0,
  totalAmountDue: "25.00",
  paymentStatus: "UNPAID",
  canRecordPayment: true,
  canCloseSession: false,
  payment: null,
};

const SAMPLE_RECORDED_PAYMENT: RecordedPaymentDto = {
  id: "pay_101",
  tableSessionId: "sess_bill_1",
  amount: "25.00",
  method: "CARD",
  status: "PAID",
  reference: "POS-TERM-01",
  recordedBy: { id: "usr_staff", name: "Alex Staff" },
  paidAt: "2026-12-04T10:25:00.000Z",
  createdAt: "2026-12-04T10:25:00.000Z",
};

const SAMPLE_PAID_BILL: SessionBillSummaryDto = {
  ...SAMPLE_UNPAID_BILL,
  paymentStatus: "PAID",
  canRecordPayment: false,
  canCloseSession: true,
  payment: SAMPLE_RECORDED_PAYMENT,
};

const SAMPLE_SESSION_DETAIL: AdminTableSessionDetailDto = {
  id: "sess_bill_1",
  tableId: "tbl_4",
  tableNumber: "Table 04",
  tableIsActive: true,
  status: "OPEN",
  openedAt: "2026-12-04T10:00:00.000Z",
  closedAt: null,
  openedBy: { id: "usr_staff", name: "Alex Staff" },
  closedBy: null,
  orderCount: 2,
  payment: {
    id: SAMPLE_RECORDED_PAYMENT.id,
    amount: SAMPLE_RECORDED_PAYMENT.amount,
    method: SAMPLE_RECORDED_PAYMENT.method,
    status: SAMPLE_RECORDED_PAYMENT.status,
    reference: SAMPLE_RECORDED_PAYMENT.reference,
    paidAt: SAMPLE_RECORDED_PAYMENT.paidAt,
    createdAt: SAMPLE_RECORDED_PAYMENT.createdAt,
  },
  createdAt: "2026-12-04T10:00:00.000Z",
  updatedAt: "2026-12-04T10:25:00.000Z",
  orders: [
    {
      id: "ord_1",
      orderNumber: "ORD-20261204-AA11BB",
      status: "SERVED",
      notes: "Extra gravy",
      itemCount: 1,
      createdAt: "2026-12-04T10:05:00.000Z",
      servedAt: "2026-12-04T10:15:00.000Z",
      cancelledAt: null,
    },
  ],
};

describe("Phase 9.2 — Payment & Table Session Closure Frontend", () => {
  it("renders itemized bill details, excludes cancelled orders, and displays payment methods", () => {
    const html = renderToStaticMarkup(
      createElement(SessionBillDialog, {
        sessionId: SAMPLE_UNPAID_BILL.tableSessionId,
        open: true,
        initialBill: SAMPLE_UNPAID_BILL,
        onClose: () => {},
        onRequestCloseSession: () => {},
      }),
    );

    assert.ok(html.includes("Bill &amp; Payment — Table 04"));
    assert.ok(html.includes("ORD-20261204-AA11BB"));
    assert.ok(html.includes("Classic Poutine"));
    assert.ok(html.includes("ETB 12.50"));
    assert.ok(html.includes("ETB 25.00"));
    assert.ok(html.includes("ORD-20261204-CC22DD"));
    assert.ok(html.includes("Excluded from amount due"));
    assert.ok(html.includes("1 cancelled excluded"));
    assert.ok(html.includes("Record In-Person Payment"));
    assert.ok(html.includes("does not charge a card or online gateway"));

    for (const opt of PAYMENT_METHOD_OPTIONS) {
      assert.ok(html.includes(opt.label), `Missing method label ${opt.label}`);
      assert.ok(
        html.includes(`value="${opt.value}"`),
        `Missing method value ${opt.value}`,
      );
    }

    assert.equal(formatPaymentMethodLabel("MOBILE_TRANSFER"), "Mobile Transfer");
  });

  it("renders recorded payment details, accessible status badges, and closure readiness when PAID", () => {
    const paidHtml = renderToStaticMarkup(
      createElement(SessionBillDialog, {
        sessionId: SAMPLE_PAID_BILL.tableSessionId,
        open: true,
        initialBill: SAMPLE_PAID_BILL,
        onClose: () => {},
        onRequestCloseSession: () => {},
      }),
    );

    assert.ok(paidHtml.includes("Recorded Payment"));
    assert.ok(paidHtml.includes("Alex Staff"));
    assert.ok(paidHtml.includes("POS-TERM-01"));
    assert.ok(paidHtml.includes("Ready to close session"));
    assert.ok(paidHtml.includes("Close Table Session"));
    assert.equal(paidHtml.includes("Record In-Person Payment"), false);

    const unpaidBadge = renderToStaticMarkup(
      createElement(PaymentStatusBadge, { status: "UNPAID" }),
    );
    const paidBadge = renderToStaticMarkup(
      createElement(PaymentStatusBadge, { status: "PAID" }),
    );
    assert.ok(unpaidBadge.includes("UNPAID"));
    assert.ok(unpaidBadge.includes("○"));
    assert.ok(paidBadge.includes("PAID"));
    assert.ok(paidBadge.includes("✓"));
  });

  it("validates payment form inputs and generates valid idempotency keys", () => {
    const valid = validatePaymentForm({
      method: "CARD",
      reference: "  POS-123  ",
    });
    assert.equal(valid.valid, true);
    if (valid.valid) {
      assert.equal(valid.data.method, "CARD");
      assert.equal(valid.data.reference, "POS-123");
    }

    const badMethod = validatePaymentForm({ method: "BITCOIN" });
    assert.equal(badMethod.valid, false);
    if (!badMethod.valid) {
      assert.ok(badMethod.fieldErrors.method);
    }

    const longRef = validatePaymentForm({
      method: "CASH",
      reference: "x".repeat(121),
    });
    assert.equal(longRef.valid, false);
    if (!longRef.valid) {
      assert.ok(longRef.fieldErrors.reference);
    }

    const key1 = generatePaymentIdempotencyKey();
    const key2 = generatePaymentIdempotencyKey();
    assert.notEqual(key1, key2);
    assert.ok(key1.length >= 8 && key1.length <= 128);
    assert.match(key1, /^[A-Za-z0-9._:-]+$/);
  });

  it("sends correct payment payload and Idempotency-Key header, refreshes bill, and handles validation/conflict errors", async () => {
    const calls: Array<{
      url: string;
      method: string;
      credentials?: string;
      headers?: Record<string, string>;
      body?: string;
    }> = [];

    const mockFetch: typeof fetch = async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      const method = init?.method ?? "GET";
      const headers = (init?.headers ?? {}) as Record<string, string>;
      calls.push({
        url,
        method,
        credentials: init?.credentials,
        headers,
        body: init?.body ? String(init.body) : undefined,
      });

      if (
        url === "/api/admin/table-sessions/sess_bill_1/payments" &&
        method === "GET"
      ) {
        return new Response(
          JSON.stringify({ success: true, data: { bill: SAMPLE_UNPAID_BILL } }),
          { status: 200 },
        );
      }

      if (
        url === "/api/admin/table-sessions/sess_bill_1/payments" &&
        method === "POST"
      ) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              payment: SAMPLE_RECORDED_PAYMENT,
              bill: SAMPLE_PAID_BILL,
            },
          }),
          { status: 201 },
        );
      }

      if (
        url === "/api/admin/table-sessions/sess_conflict/payments" &&
        method === "POST"
      ) {
        return new Response(
          JSON.stringify({
            success: false,
            error: {
              code: "CONFLICT",
              message:
                "A payment has already been recorded for this table session.",
            },
          }),
          { status: 409 },
        );
      }

      if (
        url === "/api/admin/table-sessions/sess_bad/payments" &&
        method === "POST"
      ) {
        return new Response(
          JSON.stringify({
            success: false,
            error: {
              code: "VALIDATION_ERROR",
              message: "Request validation failed.",
              details: [
                {
                  field: "reference",
                  message: "Payment reference cannot exceed 120 characters.",
                },
              ],
            },
          }),
          { status: 400 },
        );
      }

      return new Response(null, { status: 500 });
    };

    const billRes = await fetchSessionBill("sess_bill_1", mockFetch);
    assert.equal(billRes.ok, true);
    if (billRes.ok) {
      assert.equal(billRes.data.totalAmountDue, "25.00");
    }

    const idemKey = generatePaymentIdempotencyKey();
    const payRes = await recordSessionPaymentClient(
      "sess_bill_1",
      { method: "CARD", reference: "POS-TERM-01" },
      idemKey,
      mockFetch,
    );
    assert.equal(payRes.ok, true);
    if (payRes.ok) {
      assert.equal(payRes.data.payment.status, "PAID");
      assert.equal(payRes.data.bill.canCloseSession, true);
    }

    const postCall = calls[1]!;
    assert.equal(postCall.credentials, "same-origin");
    assert.equal(postCall.headers?.["Idempotency-Key"], idemKey);
    const parsedBody = JSON.parse(postCall.body ?? "{}") as Record<
      string,
      unknown
    >;
    assert.deepEqual(parsedBody, { method: "CARD", reference: "POS-TERM-01" });
    assert.equal("amount" in parsedBody, false);
    assert.equal("status" in parsedBody, false);
    assert.equal("recordedById" in parsedBody, false);

    const conflictRes = await recordSessionPaymentClient(
      "sess_conflict",
      { method: "CASH" },
      generatePaymentIdempotencyKey(),
      mockFetch,
    );
    assert.equal(conflictRes.ok, false);
    if (!conflictRes.ok) {
      assert.equal(conflictRes.status, 409);
      assert.ok(conflictRes.message.includes("already been recorded"));
    }

    const validationRes = await recordSessionPaymentClient(
      "sess_bad",
      { method: "CASH" },
      generatePaymentIdempotencyKey(),
      mockFetch,
    );
    assert.equal(validationRes.ok, false);
    if (!validationRes.ok) {
      assert.equal(validationRes.status, 400);
      assert.ok(validationRes.fieldErrors?.reference);
    }
  });

  it("prevents duplicate submissions in SessionBillDialog and refreshes UI on closure & already-closed conflicts", async () => {
    const dialogSource = readFileSync(
      join(
        process.cwd(),
        "src",
        "features",
        "payments",
        "components",
        "session-bill-dialog.tsx",
      ),
      "utf8",
    );
    assert.ok(dialogSource.includes("submittingRef.current || isSubmitting"));
    assert.ok(dialogSource.includes("disabled={isSubmitting}"));
    assert.equal(dialogSource.includes("localStorage"), false);
    assert.equal(dialogSource.includes("sessionStorage"), false);

    const closeDialogHtml = renderToStaticMarkup(
      createElement(CloseSessionDialog, {
        session: SAMPLE_SESSION_DETAIL,
        open: true,
        onCancel: () => {},
        onClosed: () => {},
        onAlreadyClosed: () => {},
      }),
    );
    assert.ok(closeDialogHtml.includes("Closing a table session is final"));
    assert.ok(closeDialogHtml.includes("Confirm Close Session"));

    const mockCloseFetch: typeof fetch = async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("sess_already_closed")) {
        return new Response(
          JSON.stringify({
            success: false,
            error: {
              code: "CONFLICT",
              message: "Table session is already closed.",
            },
          }),
          { status: 409 },
        );
      }
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            session: {
              ...SAMPLE_SESSION_DETAIL,
              status: "CLOSED",
              closedAt: "2026-12-04T10:30:00.000Z",
            },
          },
        }),
        { status: 200 },
      );
    };

    const alreadyClosed = await closeAdminTableSession(
      "sess_already_closed",
      mockCloseFetch,
    );
    assert.equal(alreadyClosed.ok, false);
    if (!alreadyClosed.ok) {
      assert.equal(alreadyClosed.status, 409);
      assert.ok(alreadyClosed.message.includes("already closed"));
    }

    const closedOk = await closeAdminTableSession(
      "sess_bill_1",
      mockCloseFetch,
    );
    assert.equal(closedOk.ok, true);
    if (closedOk.ok) {
      assert.equal(closedOk.data.status, "CLOSED");
    }

    const managerSource = readFileSync(
      join(
        process.cwd(),
        "src",
        "features",
        "table-sessions",
        "components",
        "table-session-manager.tsx",
      ),
      "utf8",
    );
    assert.ok(managerSource.includes("SessionBillDialog"));
    assert.ok(managerSource.includes("onAlreadyClosed"));
    assert.ok(managerSource.includes("triggerRefresh()"));
  });

  it("denies KITCHEN access to table-session/payment navigation and layout", () => {
    const kitchenNav = getNavItemsForRole("KITCHEN").filter(
      (item) =>
        item.href.includes("table-sessions") || item.href.includes("payments"),
    );
    assert.equal(kitchenNav.length, 0);

    const layoutSource = readFileSync(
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
    assert.ok(layoutSource.includes("ROLE_POLICIES.TABLES_AND_SESSIONS"));
    assert.deepEqual(ROLE_POLICIES.TABLES_AND_SESSIONS, ["ADMIN", "STAFF"]);
    assert.deepEqual(ROLE_POLICIES.PAYMENTS_AND_CLOSING, ["ADMIN", "STAFF"]);
  });
});
