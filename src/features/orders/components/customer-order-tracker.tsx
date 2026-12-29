"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { formatEtb } from "@/lib/utils/currency";
import { BrandWordmark } from "@/components/shared/brand-wordmark";
import {
  MobileBottomNav,
  type MobileBottomNavItem,
} from "@/components/shared/mobile-bottom-nav";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  fetchCustomerOrderTracking,
  formatOrderTimestamp,
  getTrackingStepIndex,
  isTerminalOrderStatus,
  ORDER_STATUS_DISPLAY,
  shouldPollNow,
  TRACKING_PROGRESS_STEPS,
} from "@/features/orders/tracking-kitchen-client";
import type { CustomerOrderTrackingDto } from "@/features/orders/types";

const TRACKING_POLL_INTERVAL_MS = 12_000;

interface CustomerOrderTrackerProps {
  token: string;
  embedded?: boolean;
  onStartNewOrder?: () => void;
}

export function CustomerOrderTracker({
  token,
  embedded = false,
  onStartNewOrder,
}: CustomerOrderTrackerProps) {
  const [order, setOrder] = useState<CustomerOrderTrackingDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [fatalError, setFatalError] = useState<{
    status: number;
    message: string;
  } | null>(null);
  const [refreshWarning, setRefreshWarning] = useState<string | null>(null);
  const [isTabVisible, setIsTabVisible] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const inFlightRef = useRef(false);
  const orderRef = useRef<CustomerOrderTrackingDto | null>(null);

  useEffect(() => {
    orderRef.current = order;
  }, [order]);

  const loadOrder = useCallback(
    async (isBackgroundRefresh: boolean) => {
      if (inFlightRef.current) return;
      inFlightRef.current = true;
      await Promise.resolve();
      if (isBackgroundRefresh) {
        setIsRefreshing(true);
      } else {
        setIsLoading(true);
      }

      try {
        const res = await fetchCustomerOrderTracking(token);
        if (!res.ok) {
          if (res.status === 400 || res.status === 404) {
            setOrder(null);
            setFatalError({
              status: res.status,
              message:
                "We could not find an order matching this tracking link. Please check your link or ask staff for assistance.",
            });
            setRefreshWarning(null);
          } else if (orderRef.current) {
            // Preserve last loaded order on transient network/server errors
            setRefreshWarning(
              "Unable to refresh status right now. Showing last known order status.",
            );
          } else {
            setFatalError({
              status: res.status,
              message: res.message,
            });
          }
          return;
        }

        setOrder(res.data);
        setFatalError(null);
        setRefreshWarning(null);
      } finally {
        inFlightRef.current = false;
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [token],
  );

  // Initial load
  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) {
        void loadOrder(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [loadOrder]);

  // Tab visibility listener & immediate refresh when returning to tab
  useEffect(() => {
    if (typeof document === "undefined") return;

    const handleVisibilityChange = () => {
      const visible = document.visibilityState === "visible";
      setIsTabVisible(visible);
      if (
        visible &&
        orderRef.current &&
        !isTerminalOrderStatus(orderRef.current.status)
      ) {
        void loadOrder(true);
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [loadOrder]);

  // Polling interval (12s) while non-terminal and tab is visible
  const isTerminal = order ? isTerminalOrderStatus(order.status) : false;
  useEffect(() => {
    if (!order || isTerminal || !isTabVisible) return;

    const timer = window.setInterval(() => {
      if (
        shouldPollNow({
          isTabVisible,
          isTerminal,
          isInFlight: inFlightRef.current,
        })
      ) {
        void loadOrder(true);
      }
    }, TRACKING_POLL_INTERVAL_MS);

    return () => {
      window.clearInterval(timer);
    };
  }, [order, isTerminal, isTabVisible, loadOrder]);

  const statusInfo = order ? ORDER_STATUS_DISPLAY[order.status] : null;
  const activeStepIndex = order ? getTrackingStepIndex(order.status) : -1;

  const content = (
    <div className="mx-auto w-full max-w-xl space-y-5">
      {isLoading ? (
        <section className="rounded-2xl border border-lc-border bg-lc-surface p-8 text-center shadow-sm">
          <p className="text-sm font-medium text-lc-text-secondary">
            Loading your order status...
          </p>
        </section>
      ) : fatalError ? (
        <section
          role="alert"
          className="space-y-4 rounded-2xl border border-lc-danger-border bg-lc-surface p-6 text-center shadow-sm"
        >
          <h1 className="text-xl font-bold text-lc-text">
            {fatalError.status === 400 || fatalError.status === 404
              ? "Order Not Found"
              : "Unable to Load Order"}
          </h1>
          <p className="text-sm text-lc-text-secondary">
            {fatalError.message}
          </p>
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Button
              type="button"
              variant="primary"
              className="h-11"
              onClick={() => void loadOrder(false)}
            >
              Try Again
            </Button>
            {onStartNewOrder ? (
              <Button
                type="button"
                variant="secondary"
                className="h-11"
                onClick={onStartNewOrder}
              >
                Back to Ordering
              </Button>
            ) : null}
          </div>
        </section>
      ) : order && statusInfo ? (
        <section className="overflow-hidden rounded-2xl border border-lc-border bg-lc-surface shadow-sm">
          <div
            aria-hidden="true"
            className={`h-1.5 w-full ${
              order.status === "CANCELLED"
                ? "bg-lc-danger"
                : order.status === "SERVED"
                  ? "bg-lc-success"
                  : "bg-lc-primary"
            }`}
          />
          <div className="space-y-5 p-5 sm:p-6">
            {/* Header */}
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-lc-text-secondary">
                  {order.tableNumber}
                </p>
                <h1 className="mt-0.5 font-mono text-xl font-bold text-lc-text">
                  {order.orderNumber}
                </h1>
              </div>

              <Badge
                variant={
                  order.status === "CANCELLED"
                    ? "danger"
                    : order.status === "SERVED"
                      ? "success"
                      : order.status === "READY"
                        ? "info"
                        : "warning"
                }
              >
                <span aria-hidden="true">{statusInfo.symbol}</span>
                <span>{statusInfo.label}</span>
              </Badge>
            </div>

            <p className="text-sm text-lc-text-secondary">
              {statusInfo.description}
            </p>

            {/* Progress Indicator (Normal Lifecycle) vs Cancelled Terminal Notice */}
            {order.status === "CANCELLED" ? (
              <div
                role="status"
                className="rounded-xl border border-lc-danger-border bg-lc-danger-bg p-4 text-sm text-lc-danger"
              >
                <p className="font-semibold">Order Cancelled</p>
                <p className="mt-1 text-xs text-lc-text-secondary">
                  Cancelled at {formatOrderTimestamp(order.cancelledAt)}. Live
                  updates have stopped.
                </p>
              </div>
            ) : (
              <ol
                aria-label="Order progress"
                className="grid grid-cols-2 gap-2 sm:grid-cols-4"
              >
                {TRACKING_PROGRESS_STEPS.map((step, index) => {
                  const completed = index <= activeStepIndex;
                  const current = index === activeStepIndex;
                  const stepMeta = ORDER_STATUS_DISPLAY[step];

                  return (
                    <li
                      key={step}
                      aria-current={current ? "step" : undefined}
                      className={`rounded-xl border p-3 text-center transition-colors ${
                        completed
                          ? "border-lc-success/30 bg-lc-success-bg text-lc-success"
                          : "border-lc-border bg-lc-surface-elevated text-lc-text-secondary"
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className="block text-sm font-bold"
                      >
                        {completed ? "✓" : index + 1}
                      </span>
                      <span className="mt-1 block text-xs font-semibold">
                        {stepMeta.label}
                      </span>
                    </li>
                  );
                })}
              </ol>
            )}

            {refreshWarning ? (
              <div
                role="status"
                className="rounded-xl border border-lc-warning/30 bg-lc-warning-bg px-3.5 py-2.5 text-xs text-lc-warning"
              >
                {refreshWarning}
              </div>
            ) : null}

            {/* Timestamps */}
            <dl className="grid grid-cols-1 gap-2 rounded-xl border border-lc-border bg-lc-surface-elevated p-4 text-xs sm:grid-cols-2">
              <div>
                <dt className="font-medium uppercase tracking-wide text-lc-text-secondary">
                  Submitted
                </dt>
                <dd className="mt-0.5 font-medium text-lc-text">
                  {formatOrderTimestamp(order.createdAt)}
                </dd>
              </div>
              <div>
                <dt className="font-medium uppercase tracking-wide text-lc-text-secondary">
                  Last Updated
                </dt>
                <dd className="mt-0.5 font-medium text-lc-text">
                  {formatOrderTimestamp(order.updatedAt)}
                </dd>
              </div>
              {order.servedAt ? (
                <div>
                  <dt className="font-medium uppercase tracking-wide text-lc-text-secondary">
                    Served At
                  </dt>
                  <dd className="mt-0.5 font-medium text-lc-success">
                    {formatOrderTimestamp(order.servedAt)}
                  </dd>
                </div>
              ) : null}
            </dl>

            {/* Items */}
            <div className="space-y-2">
              <h2 className="text-sm font-semibold text-lc-text">Items</h2>
              <ul className="divide-y divide-lc-border rounded-xl border border-lc-border">
                {order.items.map((item, idx) => (
                  <li
                    key={`${item.productName}-${idx}`}
                    className="flex items-center justify-between px-4 py-2.5 text-sm"
                  >
                    <span className="font-medium text-lc-text">
                      {item.productName}
                    </span>
                    <span className="font-semibold text-lc-text-secondary">
                      × {item.quantity}
                    </span>
                  </li>
                ))}
              </ul>
              <div className="flex items-center justify-between pt-2 text-base font-bold text-lc-text">
                <span>Order Total</span>
                <span>{formatEtb(order.totalAmount)}</span>
              </div>
            </div>

            {/* Footer Actions & Polling Status */}
            <div className="flex flex-col gap-2 border-t border-lc-border pt-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-lc-text-secondary">
                {isTerminal
                  ? "Order complete — automatic updates stopped."
                  : isTabVisible
                    ? "Auto-refreshing every 12 seconds."
                    : "Updates paused while tab is inactive."}
              </p>

              <div className="flex flex-wrap gap-2">
                {!isTerminal ? (
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={isRefreshing}
                    className="h-10"
                    onClick={() => void loadOrder(true)}
                  >
                    {isRefreshing ? "Refreshing..." : "Refresh Now"}
                  </Button>
                ) : null}
                {onStartNewOrder ? (
                  <Button
                    type="button"
                    variant="primary"
                    className="h-10"
                    onClick={onStartNewOrder}
                  >
                    Start Another Order
                  </Button>
                ) : null}
              </div>
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );

  if (embedded) {
    return content;
  }

  const trackerMobileNavItems: MobileBottomNavItem[] = [
    {
      key: "status",
      label: "Status",
      active: true,
      onClick: () => window.scrollTo({ top: 0, behavior: "smooth" }),
      icon: (
        <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" className="h-4 w-4 shrink-0">
          <circle cx="10" cy="10" r="6.5" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M10 6.5V10l2.5 1.5" />
        </svg>
      ),
    },
    {
      key: "menu",
      label: "Menu",
      href: "/menu",
      icon: (
        <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" className="h-4 w-4 shrink-0">
          <path strokeLinecap="round" d="M4 5.5h12M4 10h12M4 14.5h8" />
        </svg>
      ),
    },
    {
      key: "contact",
      label: "Contact",
      href: "/contact",
      icon: (
        <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" className="h-4 w-4 shrink-0">
          <path strokeLinecap="round" strokeLinejoin="round" d="M10 17s5-4.3 5-8.25A5 5 0 0 0 5 8.75C5 12.7 10 17 10 17Z" />
          <circle cx="10" cy="8.75" r="1.75" />
        </svg>
      ),
    },
  ];

  return (
    <div className="min-h-screen bg-lc-bg text-lc-text">
      <header className="sticky top-0 z-30 border-b border-lc-border bg-lc-surface/95 backdrop-blur">
        <div aria-hidden="true" className="h-1.5 w-full bg-lc-primary" />
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3">
          <BrandWordmark subtitle="Order Tracking" />
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-6 pb-24 md:pb-6">
        {content}
      </main>
      <MobileBottomNav
        ariaLabel="Order tracking navigation"
        items={trackerMobileNavItems}
      />
    </div>
  );
}
