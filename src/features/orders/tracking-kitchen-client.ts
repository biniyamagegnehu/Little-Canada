import type { OrderStatus } from "@/generated/prisma/enums";
import { ALLOWED_ORDER_TRANSITIONS } from "@/features/orders/status-transitions";
import type {
  CustomerOrderTrackingDto,
  KitchenOrderDto,
  PaginatedKitchenOrdersResult,
} from "@/features/orders/types";

export type TrackingKitchenApiResult<T> =
  | { ok: true; data: T; status: number }
  | {
      ok: false;
      status: number;
      message: string;
    };

interface RawApiResponse<T> {
  success?: boolean;
  data?: T;
  error?: {
    code?: string;
    message?: string;
  };
}

async function requestJson<T>(
  url: string,
  init: RequestInit = {},
  fetchFn: typeof fetch = fetch,
): Promise<TrackingKitchenApiResult<T>> {
  try {
    const res = await fetchFn(url, {
      credentials: "same-origin",
      cache: "no-store",
      ...init,
      headers: {
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...init.headers,
      },
    });

    const json = (await res.json().catch(() => null)) as RawApiResponse<T> | null;

    if (!res.ok || !json?.success || json.data === undefined) {
      return {
        ok: false,
        status: res.status,
        message:
          json?.error?.message ?? "Request failed. Please try again.",
      };
    }

    return { ok: true, data: json.data, status: res.status };
  } catch {
    return {
      ok: false,
      status: 0,
      message: "Network error. Please check your connection and try again.",
    };
  }
}

// =============================================================================
// Customer Tracking Helpers
// =============================================================================

export const TRACKING_PROGRESS_STEPS: readonly OrderStatus[] = [
  "RECEIVED",
  "PREPARING",
  "READY",
  "SERVED",
] as const;

export const ORDER_STATUS_DISPLAY: Record<
  OrderStatus,
  { label: string; description: string; symbol: string }
> = {
  RECEIVED: {
    label: "Order received",
    description: "Your order has arrived in the kitchen queue.",
    symbol: "◔",
  },
  PREPARING: {
    label: "Being prepared",
    description: "Our kitchen team is preparing your items.",
    symbol: "◑",
  },
  READY: {
    label: "Ready for serving",
    description: "Your order is ready and will be brought to your table.",
    symbol: "◕",
  },
  SERVED: {
    label: "Served",
    description: "Your order has been served. Enjoy!",
    symbol: "✓",
  },
  CANCELLED: {
    label: "Cancelled",
    description: "This order was cancelled. Please speak with staff if needed.",
    symbol: "✕",
  },
};

export function isTerminalOrderStatus(status: OrderStatus): boolean {
  return status === "SERVED" || status === "CANCELLED";
}

export function getTrackingStepIndex(status: OrderStatus): number {
  return TRACKING_PROGRESS_STEPS.indexOf(status);
}

export async function fetchCustomerOrderTracking(
  token: string,
  fetchFn: typeof fetch = fetch,
): Promise<TrackingKitchenApiResult<CustomerOrderTrackingDto>> {
  const res = await requestJson<{ order: CustomerOrderTrackingDto }>(
    `/api/orders/track/${encodeURIComponent(token)}`,
    { method: "GET" },
    fetchFn,
  );
  if (!res.ok) return res;
  return { ok: true, data: res.data.order, status: res.status };
}

// =============================================================================
// Kitchen Dashboard Helpers
// =============================================================================

export type KitchenStatusFilter =
  | "ACTIVE"
  | "ALL"
  | "RECEIVED"
  | "PREPARING"
  | "READY"
  | "SERVED"
  | "CANCELLED";

export interface FetchKitchenOrdersParams {
  status?: KitchenStatusFilter;
  tableNumber?: string;
  updatedAfter?: string;
  sort?: "asc" | "desc";
  page?: number;
  limit?: number;
}

export async function fetchKitchenOrders(
  params: FetchKitchenOrdersParams = {},
  fetchFn: typeof fetch = fetch,
): Promise<TrackingKitchenApiResult<PaginatedKitchenOrdersResult>> {
  const qs = new URLSearchParams();
  qs.set("status", params.status ?? "ACTIVE");
  if (params.tableNumber && params.tableNumber.trim().length > 0) {
    qs.set("tableNumber", params.tableNumber.trim());
  }
  if (params.updatedAfter) {
    qs.set("updatedAfter", params.updatedAfter);
  }
  qs.set("sort", params.sort ?? "asc");
  qs.set("page", String(params.page ?? 1));
  qs.set("limit", String(params.limit ?? 50));

  return requestJson<PaginatedKitchenOrdersResult>(
    `/api/kitchen/orders?${qs.toString()}`,
    { method: "GET" },
    fetchFn,
  );
}

export async function updateKitchenOrderStatusClient(
  orderId: string,
  input: { status: OrderStatus; reason?: string },
  fetchFn: typeof fetch = fetch,
): Promise<TrackingKitchenApiResult<KitchenOrderDto>> {
  const res = await requestJson<{ order: KitchenOrderDto }>(
    `/api/kitchen/orders/${encodeURIComponent(orderId)}/status`,
    {
      method: "PATCH",
      body: JSON.stringify({
        status: input.status,
        ...(input.reason && input.reason.trim().length > 0
          ? { reason: input.reason.trim() }
          : {}),
      }),
    },
    fetchFn,
  );
  if (!res.ok) return res;
  return { ok: true, data: res.data.order, status: res.status };
}

export interface KitchenActionOption {
  nextStatus: OrderStatus;
  label: string;
  variant: "primary" | "secondary";
  requiresConfirmation: boolean;
}

export function getAvailableKitchenActions(
  status: OrderStatus,
): KitchenActionOption[] {
  const allowed = ALLOWED_ORDER_TRANSITIONS[status];
  return allowed.map((nextStatus) => {
    switch (nextStatus) {
      case "PREPARING":
        return {
          nextStatus,
          label: "Start Preparing",
          variant: "primary",
          requiresConfirmation: false,
        };
      case "READY":
        return {
          nextStatus,
          label: "Mark Ready",
          variant: "primary",
          requiresConfirmation: false,
        };
      case "SERVED":
        return {
          nextStatus,
          label: "Mark Served",
          variant: "primary",
          requiresConfirmation: false,
        };
      case "CANCELLED":
        return {
          nextStatus,
          label: "Cancel Order",
          variant: "secondary",
          requiresConfirmation: true,
        };
      default:
        return {
          nextStatus,
          label: nextStatus,
          variant: "secondary",
          requiresConfirmation: false,
        };
    }
  });
}

export function mergeIncrementalKitchenOrders(
  existing: readonly KitchenOrderDto[],
  delta: readonly KitchenOrderDto[],
  filter: KitchenStatusFilter,
  sort: "asc" | "desc",
): KitchenOrderDto[] {
  const byId = new Map<string, KitchenOrderDto>();
  for (const order of existing) {
    byId.set(order.id, order);
  }
  for (const updated of delta) {
    byId.set(updated.id, updated);
  }

  const matchesFilter = (order: KitchenOrderDto): boolean => {
    if (filter === "ALL") return true;
    if (filter === "ACTIVE") {
      return (
        order.status === "RECEIVED" ||
        order.status === "PREPARING" ||
        order.status === "READY"
      );
    }
    return order.status === filter;
  };

  return Array.from(byId.values())
    .filter(matchesFilter)
    .sort((a, b) => {
      const diff =
        new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      return sort === "asc" ? diff : -diff;
    });
}

export function shouldPollNow(options: {
  isTabVisible: boolean;
  isTerminal?: boolean;
  isInFlight: boolean;
}): boolean {
  if (!options.isTabVisible) return false;
  if (options.isTerminal) return false;
  if (options.isInFlight) return false;
  return true;
}

export function formatElapsedSince(
  isoString: string,
  nowMs: number = Date.now(),
): string {
  const createdMs = new Date(isoString).getTime();
  if (Number.isNaN(createdMs)) return "—";
  const diffSec = Math.max(0, Math.floor((nowMs - createdMs) / 1000));
  if (diffSec < 60) return "Just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `${hours}h ${remMins}m ago` : `${hours}h ago`;
}

export function formatOrderTimestamp(isoString: string | null): string {
  if (!isoString) return "—";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-CA", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}
