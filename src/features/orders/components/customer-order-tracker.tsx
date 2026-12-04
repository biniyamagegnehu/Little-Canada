"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BrandWordmark } from "@/components/shared/brand-wordmark";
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
        <section className="rounded-2xl border border-[#E5E7EB] bg-white p-8 text-center shadow-sm">
          <p className="text-sm font-medium text-[#6B7280]">
            Loading your order status...
          </p>
        </section>
      ) : fatalError ? (
        <section
          role="alert"
          className="space-y-4 rounded-2xl border border-[#D80621]/30 bg-white p-6 text-center shadow-sm"
        >
          <h1 className="text-xl font-bold text-[#222222]">
            {fatalError.status === 400 || fatalError.status === 404
              ? "Order Not Found"
              : "Unable to Load Order"}
          </h1>
          <p className="text-sm text-[#6B7280]">{fatalError.message}</p>
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Button
              type="button"
              variant="primary"
              onClick={() => void loadOrder(false)}
            >
              Try Again
            </Button>
            {onStartNewOrder ? (
              <Button
                type="button"
                variant="secondary"
                onClick={onStartNewOrder}
              >
                Back to Ordering
              </Button>
            ) : null}
          </div>
        </section>
      ) : order && statusInfo ? (
        <section className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-sm">
          <div
            aria-hidden="true"
            className={`h-1.5 w-full ${
              order.status === "CANCELLED"
                ? "bg-[#D80621]"
                : order.status === "SERVED"
                  ? "bg-[#166534]"
                  : "bg-[#D80621]"
            }`}
          />
          <div className="space-y-5 p-5 sm:p-6">
            {/* Header */}
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-[#6B7280]">
                  {order.tableNumber}
                </p>
                <h1 className="mt-0.5 font-mono text-xl font-bold text-[#222222]">
                  {order.orderNumber}
                </h1>
              </div>

              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
                  order.status === "CANCELLED"
                    ? "border-[#D80621]/30 bg-[#D80621]/10 text-[#D80621]"
                    : order.status === "SERVED"
                      ? "border-[#166534]/25 bg-[#166534]/10 text-[#166534]"
                      : "border-[#D80621]/25 bg-[#D80621]/5 text-[#D80621]"
                }`}
              >
                <span aria-hidden="true">{statusInfo.symbol}</span>
                <span>{statusInfo.label}</span>
              </span>
            </div>

            <p className="text-sm text-[#4B5563]">{statusInfo.description}</p>

            {/* Progress Indicator (Normal Lifecycle) vs Cancelled Terminal Notice */}
            {order.status === "CANCELLED" ? (
              <div
                role="status"
                className="rounded-xl border border-[#D80621]/30 bg-[#D80621]/5 p-4 text-sm text-[#D80621]"
              >
                <p className="font-semibold">Order Cancelled</p>
                <p className="mt-1 text-xs text-[#4B5563]">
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
                      className={`rounded-xl border p-3 text-center ${
                        completed
                          ? "border-[#166534]/30 bg-[#166534]/10 text-[#166534]"
                          : "border-[#E5E7EB] bg-[#F5F5F5] text-[#6B7280]"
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
                className="rounded-xl border border-[#92400E]/30 bg-[#FEF3C7] px-3.5 py-2.5 text-xs text-[#92400E]"
              >
                {refreshWarning}
              </div>
            ) : null}

            {/* Timestamps */}
            <dl className="grid grid-cols-1 gap-2 rounded-xl border border-[#E5E7EB] bg-[#F5F5F5] p-4 text-xs sm:grid-cols-2">
              <div>
                <dt className="font-medium uppercase tracking-wide text-[#6B7280]">
                  Submitted
                </dt>
                <dd className="mt-0.5 font-medium text-[#222222]">
                  {formatOrderTimestamp(order.createdAt)}
                </dd>
              </div>
              <div>
                <dt className="font-medium uppercase tracking-wide text-[#6B7280]">
                  Last Updated
                </dt>
                <dd className="mt-0.5 font-medium text-[#222222]">
                  {formatOrderTimestamp(order.updatedAt)}
                </dd>
              </div>
              {order.servedAt ? (
                <div>
                  <dt className="font-medium uppercase tracking-wide text-[#6B7280]">
                    Served At
                  </dt>
                  <dd className="mt-0.5 font-medium text-[#166534]">
                    {formatOrderTimestamp(order.servedAt)}
                  </dd>
                </div>
              ) : null}
            </dl>

            {/* Items */}
            <div className="space-y-2">
              <h2 className="text-sm font-semibold text-[#222222]">Items</h2>
              <ul className="divide-y divide-[#E5E7EB] rounded-xl border border-[#E5E7EB]">
                {order.items.map((item, idx) => (
                  <li
                    key={`${item.productName}-${idx}`}
                    className="flex items-center justify-between px-4 py-2.5 text-sm"
                  >
                    <span className="font-medium text-[#222222]">
                      {item.productName}
                    </span>
                    <span className="font-semibold text-[#4B5563]">
                      × {item.quantity}
                    </span>
                  </li>
                ))}
              </ul>
              <div className="flex items-center justify-between pt-2 text-base font-bold text-[#222222]">
                <span>Order Total</span>
                <span>${order.totalAmount}</span>
              </div>
            </div>

            {/* Footer Actions & Polling Status */}
            <div className="flex flex-col gap-2 border-t border-[#E5E7EB] pt-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-[#6B7280]">
                {isTerminal
                  ? "Order complete — automatic updates stopped."
                  : isTabVisible
                    ? "Auto-refreshing every 12 seconds."
                    : "Updates paused while tab is inactive."}
              </p>

              <div className="flex gap-2">
                {!isTerminal ? (
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={isRefreshing}
                    onClick={() => void loadOrder(true)}
                  >
                    {isRefreshing ? "Refreshing..." : "Refresh Now"}
                  </Button>
                ) : null}
                {onStartNewOrder ? (
                  <Button
                    type="button"
                    variant="primary"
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

  return (
    <div className="min-h-screen bg-[#F5F5F5] text-[#222222]">
      <header className="border-b border-[#E5E7EB] bg-white">
        <div aria-hidden="true" className="h-1.5 w-full bg-[#D80621]" />
        <div className="mx-auto flex max-w-3xl items-center justify-center px-4 py-3">
          <BrandWordmark subtitle="Order Tracking" />
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-6">{content}</main>
    </div>
  );
}
