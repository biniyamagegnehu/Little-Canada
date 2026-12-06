"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Badge, type BadgeVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/spinner";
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

const ORDER_BADGE_VARIANTS: Record<OrderStatus, BadgeVariant> = {
  RECEIVED: "warning",
  PREPARING: "info",
  READY: "success",
  SERVED: "neutral",
  CANCELLED: "danger",
};

const ORDER_CARD_ACCENT: Record<OrderStatus, string> = {
  RECEIVED: "border-l-4 border-l-lc-warning",
  PREPARING: "border-l-4 border-l-lc-info",
  READY: "border-l-4 border-l-lc-success",
  SERVED: "border-l-4 border-l-lc-border",
  CANCELLED: "border-l-4 border-l-lc-danger",
};

const ACTIVE_COLUMNS: readonly { status: OrderStatus; title: string }[] = [
  { status: "RECEIVED", title: "Incoming (Received)" },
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
        className={`flex flex-col justify-between gap-3 rounded-2xl border border-lc-border bg-lc-surface p-4 shadow-sm ${ORDER_CARD_ACCENT[order.status]}`}
      >
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wide text-lc-primary">
                {order.tableNumber}
              </p>
              <h3 className="truncate font-mono text-base font-bold text-lc-text">
                {order.orderNumber}
              </h3>
            </div>

            <Badge variant={ORDER_BADGE_VARIANTS[order.status]}>
              <span aria-hidden="true">{statusMeta.symbol}</span>
              <span>{order.status}</span>
            </Badge>
          </div>

          <p className="text-xs text-lc-text-secondary">
            Placed {formatElapsedSince(order.createdAt)} (
            {formatOrderTimestamp(order.createdAt)})
          </p>

          <ul className="divide-y divide-lc-border rounded-xl border border-lc-border bg-lc-surface-muted">
            {order.items.map((item, idx) => (
              <li
                key={`${order.id}-${item.productName}-${idx}`}
                className="flex items-center justify-between gap-2 px-3 py-2 text-sm"
              >
                <span className="min-w-0 break-words font-medium text-lc-text">
                  {item.productName}
                </span>
                <span className="shrink-0 rounded-md bg-lc-surface px-2 py-0.5 text-xs font-bold text-lc-text">
                  × {item.quantity}
                </span>
              </li>
            ))}
          </ul>

          {order.notes ? (
            <p className="rounded-lg border border-lc-warning-border bg-lc-warning-bg px-3 py-2 text-xs font-medium text-lc-warning">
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
    <div className="space-y-5">
      <PageHeader
        eyebrow="Kitchen Display"
        title="Kitchen Orders"
        description={`${staffName ? `${staffName} (${staffRole}) • ` : ""}${
          isTabVisible
            ? isPolling
              ? "Refreshing queue..."
              : "Auto-refreshing every 10 seconds"
            : "Polling paused while tab is inactive"
        }`}
        actions={
          <Button
            type="button"
            variant="secondary"
            disabled={isLoading || isPolling}
            onClick={() => void loadFullQueue(false)}
            className="h-10"
          >
            {isPolling ? "Refreshing..." : "Refresh Now"}
          </Button>
        }
      />

      {feedback ? (
        <div
          role="status"
          className="rounded-xl border border-lc-success-border bg-lc-success-bg px-4 py-3 text-sm font-medium text-lc-success"
        >
          {feedback}
        </div>
      ) : null}

      {errorMessage ? (
        <div
          role="alert"
          className="flex flex-col justify-between gap-3 rounded-xl border border-lc-danger-border bg-lc-danger-bg px-4 py-3 text-sm text-lc-danger sm:flex-row sm:items-center"
        >
          <span className="font-medium">{errorMessage}</span>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => void loadFullQueue(false)}
          >
            Retry
          </Button>
        </div>
      ) : null}

      {/* Filters */}
      <section className="rounded-2xl border border-lc-border bg-lc-surface p-4 shadow-sm sm:p-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="kitchen-status-filter">Queue View</Label>
            <Select
              id="kitchen-status-filter"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as KitchenStatusFilter);
                setPage(1);
              }}
            >
              <option value="ACTIVE">
                Active Queue (Received, Preparing, Ready)
              </option>
              <option value="RECEIVED">Received Only</option>
              <option value="PREPARING">Preparing Only</option>
              <option value="READY">Ready Only</option>
              <option value="SERVED">Served History</option>
              <option value="CANCELLED">Cancelled History</option>
              <option value="ALL">All Orders</option>
            </Select>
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
            <Select
              id="kitchen-sort-order"
              value={sortOrder}
              onChange={(e) => {
                setSortOrder(e.target.value as "asc" | "desc");
                setPage(1);
              }}
            >
              <option value="asc">Oldest First (FIFO)</option>
              <option value="desc">Newest First</option>
            </Select>
          </div>
        </div>
      </section>

      {/* Queue Content */}
      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-52 w-full rounded-2xl" />
          <Skeleton className="h-52 w-full rounded-2xl" />
          <Skeleton className="h-52 w-full rounded-2xl" />
        </div>
      ) : orders.length === 0 ? (
        <EmptyState
          title="No orders in this queue"
          description={
            statusFilter === "ACTIVE"
              ? "All active orders are caught up. New customer orders will appear automatically."
              : "Try adjusting your status or table filter."
          }
        />
      ) : statusFilter === "ACTIVE" ? (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {ACTIVE_COLUMNS.map((col) => {
            const columnOrders = orders.filter((o) => o.status === col.status);
            return (
              <section key={col.status} className="space-y-3">
                <div className="flex items-center justify-between rounded-xl border border-lc-border bg-lc-surface px-4 py-2.5">
                  <h2 className="text-sm font-bold text-lc-text">
                    {col.title}
                  </h2>
                  <Badge variant={ORDER_BADGE_VARIANTS[col.status]}>
                    {columnOrders.length}
                  </Badge>
                </div>
                {columnOrders.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-lc-border bg-lc-surface-muted p-4 text-center text-xs text-lc-text-secondary">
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

          <div className="flex flex-col items-center justify-between gap-3 rounded-2xl border border-lc-border bg-lc-surface px-4 py-3 text-xs text-lc-text-secondary sm:flex-row">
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
