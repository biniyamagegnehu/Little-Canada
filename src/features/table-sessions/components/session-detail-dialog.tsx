"use client";

import { formatEtb } from "@/lib/utils/currency";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/spinner";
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

  const eligibility = detail ? getSessionClosureEligibility(detail) : null;

  return (
    <Dialog
      open={open && Boolean(sessionId)}
      onClose={onClose}
      titleId="session-detail-title"
      maxWidth="xl"
    >
      <div className="space-y-5 p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2
                id="session-detail-title"
                className="text-xl font-bold text-lc-text"
              >
                {detail ? `Session — ${detail.tableNumber}` : "Session Details"}
              </h2>
              {detail ? <SessionStatusBadge status={detail.status} /> : null}
            </div>
            <p className="mt-1 truncate text-xs text-lc-text-secondary">
              Session ID: <span className="font-mono">{sessionId}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close session details"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-sm font-medium text-lc-text-secondary hover:bg-lc-surface-muted hover:text-lc-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary"
          >
            ✕
          </button>
        </div>

        {isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-24 w-full rounded-xl" />
            <Skeleton className="h-20 w-full rounded-xl" />
          </div>
        ) : errorMessage ? (
          <div
            role="alert"
            className="rounded-lg border border-lc-danger-border bg-lc-danger-bg px-4 py-3 text-sm font-medium text-lc-danger"
          >
            {errorMessage}
          </div>
        ) : detail ? (
          <>
            <dl className="grid grid-cols-1 gap-3 rounded-xl border border-lc-border bg-lc-surface-muted p-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-lc-text-secondary">
                  Opened At
                </dt>
                <dd className="mt-0.5 font-medium text-lc-text">
                  {formatSessionDateTime(detail.openedAt)}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-lc-text-secondary">
                  Opened By
                </dt>
                <dd className="mt-0.5 font-medium text-lc-text">
                  {detail.openedBy?.name ?? "—"}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-lc-text-secondary">
                  Closed At
                </dt>
                <dd className="mt-0.5 font-medium text-lc-text">
                  {detail.closedAt
                    ? formatSessionDateTime(detail.closedAt)
                    : "Still open"}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-lc-text-secondary">
                  Closed By
                </dt>
                <dd className="mt-0.5 font-medium text-lc-text">
                  {detail.closedBy?.name ?? "—"}
                </dd>
              </div>
            </dl>

            {/* Payment Summary */}
            <section className="space-y-2 rounded-xl border border-lc-border bg-lc-surface p-4">
              <h3 className="text-sm font-semibold text-lc-text">
                Payment Summary
              </h3>
              {detail.payment ? (
                <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                  <div>
                    <p className="text-xs text-lc-text-secondary">Status</p>
                    <p className="font-semibold text-lc-text">
                      {detail.payment.status}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-lc-text-secondary">Amount</p>
                    <p className="font-semibold text-lc-text">
                      {formatEtb(detail.payment.amount)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-lc-text-secondary">Method</p>
                    <p className="font-medium text-lc-text">
                      {detail.payment.method}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-lc-text-secondary">Paid At</p>
                    <p className="font-medium text-lc-text">
                      {formatSessionDateTime(detail.payment.paidAt)}
                    </p>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-lc-text-secondary">
                  No payment recorded yet. Record a full{" "}
                  <strong className="text-lc-text">PAID</strong> payment via
                  Bill &amp; Payment before closing this session.
                </p>
              )}
            </section>

            {/* Orders */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-lc-text">
                  Associated Orders ({detail.orderCount})
                </h3>
              </div>

              {detail.orders.length === 0 ? (
                <div className="rounded-xl border border-dashed border-lc-border bg-lc-surface-muted p-5 text-center text-sm text-lc-text-secondary">
                  No orders have been placed in this session yet.
                </div>
              ) : (
                <div className="space-y-2">
                  {detail.orders.map((order) => (
                    <div
                      key={order.id}
                      className="flex flex-col justify-between gap-2 rounded-xl border border-lc-border bg-lc-surface p-3.5 sm:flex-row sm:items-center"
                    >
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-lc-text">
                            {order.orderNumber}
                          </span>
                          <OrderStatusBadge status={order.status} />
                        </div>
                        <p className="text-xs text-lc-text-secondary">
                          {order.itemCount} item(s) • Placed{" "}
                          {formatSessionDateTime(order.createdAt)}
                        </p>
                        {order.notes ? (
                          <p className="text-xs text-lc-text-secondary">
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
              <div className="rounded-xl border border-lc-warning-border bg-lc-warning-bg px-4 py-3 text-xs text-lc-warning">
                <strong>Closure status:</strong> {eligibility.reasons.join(" ")}
              </div>
            ) : null}
          </>
        ) : null}

        <div className="flex flex-col-reverse gap-2 border-t border-lc-border pt-4 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="secondary"
            onClick={onClose}
            className="h-11 sm:h-10"
          >
            Close Window
          </Button>
          {detail && onOpenBill ? (
            <Button
              type="button"
              variant="secondary"
              onClick={() => onOpenBill(detail.id)}
              className="h-11 sm:h-10"
            >
              {detail.status === "OPEN" ? "Bill & Payment" : "View Bill"}
            </Button>
          ) : null}
          {detail && detail.status === "OPEN" ? (
            <Button
              type="button"
              variant="primary"
              onClick={() => onRequestCloseSession(detail)}
              className="h-11 sm:h-10"
            >
              Close Session
            </Button>
          ) : null}
        </div>
      </div>
    </Dialog>
  );
}
