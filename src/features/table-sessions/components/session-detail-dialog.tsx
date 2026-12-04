"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  OrderStatusBadge,
  SessionStatusBadge,
} from "@/features/table-sessions/components/session-status-badge";
import {
  fetchAdminTableSessionDetail,
  formatSessionDateTime,
  getSessionClosureEligibility,
} from "@/features/table-sessions/session-client";
import type { AdminTableSessionDetailDto } from "@/features/table-sessions/types";

interface SessionDetailDialogProps {
  sessionId: string | null;
  open: boolean;
  reloadTrigger?: number;
  onClose: () => void;
  onRequestCloseSession: (session: AdminTableSessionDetailDto) => void;
  onOpenBill?: (sessionId: string) => void;
}

export function SessionDetailDialog({
  sessionId,
  open,
  reloadTrigger = 0,
  onClose,
  onRequestCloseSession,
  onOpenBill,
}: SessionDetailDialogProps) {
  const [detail, setDetail] = useState<AdminTableSessionDetailDto | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !sessionId) return;

    let cancelled = false;

    void (async () => {
      await Promise.resolve();
      if (cancelled) return;
      setIsLoading(true);
      setErrorMessage(null);

      const result = await fetchAdminTableSessionDetail(sessionId);
      if (cancelled) return;

      if (!result.ok) {
        setErrorMessage(result.message);
        setDetail(null);
        setIsLoading(false);
        return;
      }

      setDetail(result.data);
      setIsLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [open, sessionId, reloadTrigger]);

  if (!open || !sessionId) return null;

  const eligibility = detail ? getSessionClosureEligibility(detail) : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="session-detail-title"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#E5E7EB] bg-white shadow-lg">
        <div aria-hidden="true" className="h-1.5 w-full bg-[#D80621]" />
        <div className="space-y-5 p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h2
                  id="session-detail-title"
                  className="text-xl font-bold text-[#222222]"
                >
                  {detail ? `Session — ${detail.tableNumber}` : "Session Details"}
                </h2>
                {detail ? <SessionStatusBadge status={detail.status} /> : null}
              </div>
              <p className="mt-1 text-xs text-[#6B7280]">
                Session ID: <span className="font-mono">{sessionId}</span>
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close session details"
              className="rounded-lg px-2 py-1 text-sm font-medium text-[#6B7280] hover:bg-[#F5F5F5] hover:text-[#222222] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D80621]"
            >
              ✕
            </button>
          </div>

          {isLoading ? (
            <div className="rounded-xl border border-[#E5E7EB] bg-[#F5F5F5] p-6 text-center text-sm text-[#6B7280]">
              Loading session details...
            </div>
          ) : errorMessage ? (
            <div
              role="alert"
              className="rounded-lg border border-[#D80621]/30 bg-[#D80621]/5 px-4 py-3 text-sm font-medium text-[#D80621]"
            >
              {errorMessage}
            </div>
          ) : detail ? (
            <>
              <dl className="grid grid-cols-1 gap-3 rounded-xl border border-[#E5E7EB] bg-[#F5F5F5] p-4 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-[#6B7280]">
                    Opened At
                  </dt>
                  <dd className="mt-0.5 font-medium text-[#222222]">
                    {formatSessionDateTime(detail.openedAt)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-[#6B7280]">
                    Opened By
                  </dt>
                  <dd className="mt-0.5 font-medium text-[#222222]">
                    {detail.openedBy?.name ?? "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-[#6B7280]">
                    Closed At
                  </dt>
                  <dd className="mt-0.5 font-medium text-[#222222]">
                    {detail.closedAt
                      ? formatSessionDateTime(detail.closedAt)
                      : "Still open"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-[#6B7280]">
                    Closed By
                  </dt>
                  <dd className="mt-0.5 font-medium text-[#222222]">
                    {detail.closedBy?.name ?? "—"}
                  </dd>
                </div>
              </dl>

              {/* Payment Summary */}
              <section className="space-y-2 rounded-xl border border-[#E5E7EB] bg-white p-4">
                <h3 className="text-sm font-semibold text-[#222222]">
                  Payment Summary
                </h3>
                {detail.payment ? (
                  <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                    <div>
                      <p className="text-xs text-[#6B7280]">Status</p>
                      <p className="font-semibold text-[#222222]">
                        {detail.payment.status}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-[#6B7280]">Amount</p>
                      <p className="font-semibold text-[#222222]">
                        ${detail.payment.amount}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-[#6B7280]">Method</p>
                      <p className="font-medium text-[#222222]">
                        {detail.payment.method}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-[#6B7280]">Paid At</p>
                      <p className="font-medium text-[#222222]">
                        {formatSessionDateTime(detail.payment.paidAt)}
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-[#6B7280]">
                    No payment recorded yet. Payment creation is deferred to
                    Phase 9.1, so session closure remains blocked by the backend
                    until a real <strong>PAID</strong> payment exists.
                  </p>
                )}
              </section>

              {/* Orders */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#222222]">
                    Associated Orders ({detail.orderCount})
                  </h3>
                </div>

                {detail.orders.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#D1D5DB] bg-[#F5F5F5] p-5 text-center text-sm text-[#6B7280]">
                    No orders have been placed in this session yet.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {detail.orders.map((order) => (
                      <div
                        key={order.id}
                        className="flex flex-col justify-between gap-2 rounded-xl border border-[#E5E7EB] bg-white p-3.5 sm:flex-row sm:items-center"
                      >
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-[#222222]">
                              {order.orderNumber}
                            </span>
                            <OrderStatusBadge status={order.status} />
                          </div>
                          <p className="text-xs text-[#6B7280]">
                            {order.itemCount} item(s) • Placed{" "}
                            {formatSessionDateTime(order.createdAt)}
                          </p>
                          {order.notes ? (
                            <p className="text-xs text-[#4B5563]">
                              Note: {order.notes}
                            </p>
                          ) : null}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {detail.status === "OPEN" && eligibility && !eligibility.canClose ? (
                <div className="rounded-xl border border-[#92400E]/25 bg-[#FEF3C7] px-4 py-3 text-xs text-[#92400E]">
                  <strong>Closure status:</strong> {eligibility.reasons.join(" ")}
                </div>
              ) : null}
            </>
          ) : null}

          <div className="flex flex-col-reverse gap-2 border-t border-[#E5E7EB] pt-4 sm:flex-row sm:justify-end">
            <Button type="button" variant="secondary" onClick={onClose}>
              Close Window
            </Button>
            {detail && onOpenBill ? (
              <Button
                type="button"
                variant="secondary"
                onClick={() => onOpenBill(detail.id)}
              >
                {detail.status === "OPEN" ? "Bill & Payment" : "View Bill"}
              </Button>
            ) : null}
            {detail && detail.status === "OPEN" ? (
              <Button
                type="button"
                variant="primary"
                onClick={() => onRequestCloseSession(detail)}
              >
                Close Session
              </Button>
            ) : (
              <Button type="button" variant="secondary" disabled>
                Session Closed
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
