"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { OrderStatus } from "@/generated/prisma/enums";
import { CancelOrderDialog } from "@/features/orders/components/cancel-order-dialog";
import {
  fetchKitchenOrders,
  formatElapsedSince,
  formatOrderTimestamp,
  getAvailableKitchenActions,
  mergeIncrementalKitchenOrders,
  ORDER_STATUS_DISPLAY,
  shouldPollNow,
  updateKitchenOrderStatusClient,
  type KitchenStatusFilter,
} from "@/features/orders/tracking-kitchen-client";
import type {
  KitchenOrderDto,
  KitchenOrdersPaginationMeta,
} from "@/features/orders/types";

const KITCHEN_POLL_INTERVAL_MS = 10_000;

interface KitchenDashboardProps {
  canManageStatus: boolean;
  staffName?: string;
  staffRole?: string;
}

const ACTIVE_COLUMNS: readonly { status: OrderStatus; title: string }[] = [
  { status: "RECEIVED", title: "Received" },
  { status: "PREPARING", title: "Preparing" },
  { status: "READY", title: "Ready for Serving" },
] as const;

export function KitchenDashboard({
  canManageStatus,
  staffName,
  staffRole,
}: KitchenDashboardProps) {
  const [orders, setOrders] = useState<KitchenOrderDto[]>([]);
  const [pagination, setPagination] = useState<KitchenOrdersPaginationMeta>({
    page: 1,
    limit: 50,
    total: 0,
    totalPages: 1,
  });
  const [statusFilter, setStatusFilter] =
    useState<KitchenStatusFilter>("ACTIVE");
  const [tableSearch, setTableSearch] = useState("");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);

  const [isLoading, setIsLoading] = useState(true);
  const [isPolling, setIsPolling] = useState(false);
  const [isTabVisible, setIsTabVisible] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<KitchenOrderDto | null>(null);

  const inFlightPollRef = useRef(false);
  const lastServerTimeRef = useRef<string | undefined>(undefined);

  const loadFullQueue = useCallback(
    async (showLoader: boolean) => {
      if (inFlightPollRef.current) return;
      inFlightPollRef.current = true;
      await Promise.resolve();
      if (showLoader) {
        setIsLoading(true);
      } else {
        setIsPolling(true);
      }

      try {
        const res = await fetchKitchenOrders({
          status: statusFilter,
          tableNumber: tableSearch,
          sort: sortOrder,
          page,
          limit: 50,
        });

        if (!res.ok) {
          setErrorMessage(res.message);
          return;
        }

        setOrders(res.data.items);
        setPagination(res.data.pagination);
        lastServerTimeRef.current = res.data.serverTime;
        setErrorMessage(null);
      } finally {
        inFlightPollRef.current = false;
        setIsLoading(false);
        setIsPolling(false);
      }
    },
    [statusFilter, tableSearch, sortOrder, page],
  );

  const pollIncremental = useCallback(async () => {
    if (
      !shouldPollNow({
        isTabVisible,
        isInFlight: inFlightPollRef.current,
      })
    ) {
      return;
    }

    // Incremental `updatedAfter` works best on page 1 in ACTIVE queue mode
    if (statusFilter !== "ACTIVE" || page !== 1 || !lastServerTimeRef.current) {
      await loadFullQueue(false);
      return;
    }

    inFlightPollRef.current = true;
    setIsPolling(true);
    try {
      const res = await fetchKitchenOrders({
        status: "ACTIVE",
        tableNumber: tableSearch,
        updatedAfter: lastServerTimeRef.current,
        sort: sortOrder,
        page: 1,
        limit: 50,
      });

      if (!res.ok) {
        setErrorMessage(res.message);
        return;
      }

      lastServerTimeRef.current = res.data.serverTime;
      if (res.data.items.length > 0) {
        setOrders((prev) =>
          mergeIncrementalKitchenOrders(
            prev,
            res.data.items,
            statusFilter,
            sortOrder,
          ),
        );
      }
      setErrorMessage(null);
    } finally {
      inFlightPollRef.current = false;
      setIsPolling(false);
    }
  }, [isTabVisible, statusFilter, page, tableSearch, sortOrder, loadFullQueue]);

  // Initial & filter-triggered load
  useEffect(() => {
    lastServerTimeRef.current = undefined;
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) {
        void loadFullQueue(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [loadFullQueue]);

  // Tab visibility listener + immediate refresh when returning
  useEffect(() => {
    if (typeof document === "undefined") return;

    const onVisibility = () => {
      const visible = document.visibilityState === "visible";
      setIsTabVisible(visible);
      if (visible) {
        void loadFullQueue(false);
      }
    };

    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [loadFullQueue]);

  // 10-second kitchen polling interval
  useEffect(() => {
    if (!isTabVisible) return;

    const timer = window.setInterval(() => {
      void pollIncremental();
    }, KITCHEN_POLL_INTERVAL_MS);

    return () => {
      window.clearInterval(timer);
    };
  }, [isTabVisible, pollIncremental]);

  // Sync mobile quick-filter bar from StaffShell with KitchenDashboard statusFilter
  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleQuickFilter = (event: Event) => {
      const custom = event as CustomEvent<KitchenStatusFilter>;
      if (custom.detail) {
        setStatusFilter(custom.detail);
        setPage(1);
      }
    };
    window.addEventListener("lc-kitchen-filter", handleQuickFilter);
    return () => {
      window.removeEventListener("lc-kitchen-filter", handleQuickFilter);
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.dispatchEvent(
      new CustomEvent<KitchenStatusFilter>("lc-kitchen-filter-changed", {
        detail: statusFilter,
      }),
    );
  }, [statusFilter]);

  async function handleStatusTransition(
    order: KitchenOrderDto,
    nextStatus: OrderStatus,
    reason?: string,
  ) {
    if (!canManageStatus || updatingOrderId) return;

    setUpdatingOrderId(order.id);
    setErrorMessage(null);
    setFeedback(null);

    try {
      const res = await updateKitchenOrderStatusClient(order.id, {
        status: nextStatus,
        reason,
      });

      if (!res.ok) {
        if (res.status === 409) {
          setErrorMessage(
            `${res.message} Queue refreshed from server.`,
          );
          await loadFullQueue(false);
        } else {
          setErrorMessage(res.message);
        }
        return;
      }

      const updatedOrder = res.data;
      setOrders((prev) =>
        mergeIncrementalKitchenOrders(
          prev,
          [updatedOrder],
          statusFilter,
          sortOrder,
        ),
      );
      setFeedback(
        `Order ${updatedOrder.orderNumber} updated to ${ORDER_STATUS_DISPLAY[updatedOrder.status].label}.`,
      );
      setCancelTarget(null);
    } finally {
      setUpdatingOrderId(null);
    }
  }

  function renderOrderCard(order: KitchenOrderDto) {
    const isBusy = updatingOrderId === order.id;
    const actions = canManageStatus
      ? getAvailableKitchenActions(order.status)
      : [];
    const statusMeta = ORDER_STATUS_DISPLAY[order.status];

    return (
      <article
        key={order.id}
        className="flex flex-col justify-between gap-3 rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-sm"
      >
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-[#D80621]">
                {order.tableNumber}
              </p>
              <h3 className="font-mono text-base font-bold text-[#222222]">
                {order.orderNumber}
              </h3>
            </div>

            <span className="inline-flex items-center gap-1 rounded-full border border-[#E5E7EB] bg-[#F5F5F5] px-2.5 py-0.5 text-xs font-semibold text-[#222222]">
              <span aria-hidden="true">{statusMeta.symbol}</span>
              <span>{order.status}</span>
            </span>
          </div>

          <p className="text-xs text-[#6B7280]">
            Placed {formatElapsedSince(order.createdAt)} (
            {formatOrderTimestamp(order.createdAt)})
          </p>

          <ul className="divide-y divide-[#E5E7EB] rounded-xl border border-[#E5E7EB] bg-[#F5F5F5]/60">
            {order.items.map((item, idx) => (
              <li
                key={`${order.id}-${item.productName}-${idx}`}
                className="flex items-center justify-between gap-2 px-3 py-2 text-sm"
              >
                <span className="font-medium text-[#222222]">
                  {item.productName}
                </span>
                <span className="font-bold text-[#222222]">
                  × {item.quantity}
                </span>
              </li>
            ))}
          </ul>

          {order.notes ? (
            <p className="rounded-lg border border-[#92400E]/20 bg-[#FEF3C7] px-3 py-2 text-xs font-medium text-[#92400E]">
              Note: {order.notes}
            </p>
          ) : null}
        </div>

        {actions.length > 0 ? (
          <div className="flex flex-col gap-2 pt-1 sm:flex-row">
            {actions.map((action) => (
              <Button
                key={action.nextStatus}
                type="button"
                variant={action.variant}
                disabled={isBusy || Boolean(updatingOrderId)}
                className="h-11 flex-1 text-sm"
                onClick={() => {
                  if (action.requiresConfirmation) {
                    setCancelTarget(order);
                  } else {
                    void handleStatusTransition(order, action.nextStatus);
                  }
                }}
              >
                {isBusy ? "Updating..." : action.label}
              </Button>
            ))}
          </div>
        ) : null}
      </article>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-[#D80621]">
            Kitchen Display
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-[#222222]">
            Kitchen Orders
          </h1>
          <p className="mt-1 text-sm text-[#6B7280]">
            {staffName ? `${staffName} (${staffRole}) • ` : ""}
            {isTabVisible
              ? isPolling
                ? "Refreshing queue..."
                : "Auto-refreshing every 10 seconds"
              : "Polling paused while tab is inactive"}
          </p>
        </div>

        <Button
          type="button"
          variant="secondary"
          disabled={isLoading || isPolling}
          onClick={() => void loadFullQueue(false)}
        >
          {isPolling ? "Refreshing..." : "Refresh Now"}
        </Button>
      </div>

      {feedback ? (
        <div
          role="status"
          className="rounded-xl border border-[#166534]/25 bg-[#166534]/10 px-4 py-3 text-sm font-medium text-[#166534]"
        >
          {feedback}
        </div>
      ) : null}

      {errorMessage ? (
        <div
          role="alert"
          className="flex flex-col justify-between gap-3 rounded-xl border border-[#D80621]/30 bg-[#D80621]/5 px-4 py-3 text-sm text-[#D80621] sm:flex-row sm:items-center"
        >
          <span className="font-medium">{errorMessage}</span>
          <Button
            type="button"
            variant="secondary"
            onClick={() => void loadFullQueue(false)}
          >
            Retry
          </Button>
        </div>
      ) : null}

      {/* Filters */}
      <section className="rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-sm sm:p-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="kitchen-status-filter">Queue View</Label>
            <select
              id="kitchen-status-filter"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as KitchenStatusFilter);
                setPage(1);
              }}
              className="flex h-10 w-full rounded-lg border border-[#D1D5DB] bg-white px-3 text-sm text-[#222222] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D80621]"
            >
              <option value="ACTIVE">Active Queue (Received, Preparing, Ready)</option>
              <option value="RECEIVED">Received Only</option>
              <option value="PREPARING">Preparing Only</option>
              <option value="READY">Ready Only</option>
              <option value="SERVED">Served History</option>
              <option value="CANCELLED">Cancelled History</option>
              <option value="ALL">All Orders</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="kitchen-table-search">Filter by Table Number</Label>
            <Input
              id="kitchen-table-search"
              type="search"
              value={tableSearch}
              placeholder="e.g. Table 04"
              onChange={(e) => {
                setTableSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="kitchen-sort-order">Order Sequence</Label>
            <select
              id="kitchen-sort-order"
              value={sortOrder}
              onChange={(e) => {
                setSortOrder(e.target.value as "asc" | "desc");
                setPage(1);
              }}
              className="flex h-10 w-full rounded-lg border border-[#D1D5DB] bg-white px-3 text-sm text-[#222222] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D80621]"
            >
              <option value="asc">Oldest First (FIFO)</option>
              <option value="desc">Newest First</option>
            </select>
          </div>
        </div>
      </section>

      {/* Queue Content */}
      {isLoading ? (
        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-8 text-center text-sm text-[#6B7280] shadow-sm">
          Loading kitchen orders...
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#D1D5DB] bg-white p-8 text-center shadow-sm">
          <p className="text-sm font-semibold text-[#222222]">
            No orders in this queue
          </p>
          <p className="mt-1 text-xs text-[#6B7280]">
            {statusFilter === "ACTIVE"
              ? "All active orders are caught up. New customer orders will appear automatically."
              : "Try adjusting your status or table filter."}
          </p>
        </div>
      ) : statusFilter === "ACTIVE" ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {ACTIVE_COLUMNS.map((col) => {
            const columnOrders = orders.filter((o) => o.status === col.status);
            return (
              <section key={col.status} className="space-y-3">
                <div className="flex items-center justify-between rounded-xl border border-[#E5E7EB] bg-white px-4 py-2.5">
                  <h2 className="text-sm font-bold text-[#222222]">
                    {col.title}
                  </h2>
                  <span className="rounded-full bg-[#F5F5F5] px-2.5 py-0.5 text-xs font-bold text-[#222222]">
                    {columnOrders.length}
                  </span>
                </div>
                {columnOrders.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#D1D5DB] bg-white/60 p-4 text-center text-xs text-[#6B7280]">
                    No {col.title.toLowerCase()} orders
                  </div>
                ) : (
                  <div className="space-y-3">
                    {columnOrders.map(renderOrderCard)}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {orders.map(renderOrderCard)}
          </div>

          <div className="flex flex-col items-center justify-between gap-3 rounded-2xl border border-[#E5E7EB] bg-white px-4 py-3 text-xs text-[#6B7280] sm:flex-row">
            <span>
              Page {pagination.page} of {pagination.totalPages} (
              {pagination.total} total)
            </span>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="secondary"
                disabled={pagination.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <Button
                type="button"
                variant="secondary"
                disabled={pagination.page >= pagination.totalPages}
                onClick={() =>
                  setPage((p) => Math.min(pagination.totalPages, p + 1))
                }
              >
                Next
              </Button>
            </div>
          </div>
        </div>
      )}

      <CancelOrderDialog
        order={cancelTarget}
        open={Boolean(cancelTarget)}
        isSubmitting={Boolean(updatingOrderId)}
        onCancel={() => setCancelTarget(null)}
        onConfirm={(reason) => {
          if (cancelTarget) {
            void handleStatusTransition(cancelTarget, "CANCELLED", reason);
          }
        }}
      />
    </div>
  );
}
