import type {
  PublicMenuDto,
  PublicMenuProductDto,
} from "@/features/menu/types";
import {
  createOrderSchema,
  MAX_ITEM_QUANTITY,
  MAX_ORDER_ITEMS,
} from "@/features/orders/schemas";
import type { CustomerOrderDto } from "@/features/orders/types";
import type { PublicTableVerificationDto } from "@/features/tables/types";

export type CustomerApiResult<T> =
  | { ok: true; data: T; status: number }
  | {
      ok: false;
      status: number;
      message: string;
      fieldErrors?: Record<string, string>;
    };

interface RawApiResponse<T> {
  success?: boolean;
  data?: T;
  error?: {
    code?: string;
    message?: string;
    details?: Array<{ field?: string; message: string }>;
  };
}

async function requestJson<T>(
  url: string,
  init: RequestInit = {},
  fetchFn: typeof fetch = fetch,
): Promise<CustomerApiResult<T>> {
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
      const fieldErrors: Record<string, string> = {};
      if (json?.error?.details) {
        for (const detail of json.error.details) {
          if (detail.field && !fieldErrors[detail.field]) {
            fieldErrors[detail.field] = detail.message;
          }
        }
      }

      return {
        ok: false,
        status: res.status,
        message:
          json?.error?.message ?? "Request failed. Please try again.",
        ...(Object.keys(fieldErrors).length > 0 ? { fieldErrors } : {}),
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

export async function verifyTableQr(
  qrToken: string,
  fetchFn: typeof fetch = fetch,
): Promise<CustomerApiResult<PublicTableVerificationDto>> {
  return requestJson<PublicTableVerificationDto>(
    `/api/tables/verify?qrToken=${encodeURIComponent(qrToken)}`,
    { method: "GET" },
    fetchFn,
  );
}

export async function fetchPublicMenu(
  fetchFn: typeof fetch = fetch,
): Promise<CustomerApiResult<PublicMenuDto>> {
  return requestJson<PublicMenuDto>(
    "/api/menu",
    { method: "GET" },
    fetchFn,
  );
}

export async function submitPublicOrder(
  input: {
    qrToken: string;
    items: Array<{ productId: string; quantity: number }>;
    notes?: string;
  },
  idempotencyKey: string,
  fetchFn: typeof fetch = fetch,
): Promise<CustomerApiResult<CustomerOrderDto>> {
  const result = await requestJson<{ order: CustomerOrderDto }>(
    "/api/orders",
    {
      method: "POST",
      headers: {
        "Idempotency-Key": idempotencyKey,
      },
      body: JSON.stringify({
        qrToken: input.qrToken,
        items: input.items,
        ...(input.notes && input.notes.trim().length > 0
          ? { notes: input.notes.trim() }
          : {}),
      }),
    },
    fetchFn,
  );

  if (!result.ok) return result;
  return { ok: true, data: result.data.order, status: result.status };
}

/**
 * Generates a cryptographically secure client-side Idempotency-Key.
 */
export function generateClientIdempotencyKey(): string {
  if (
    typeof globalThis.crypto !== "undefined" &&
    typeof globalThis.crypto.randomUUID === "function"
  ) {
    return `lc_${globalThis.crypto.randomUUID()}`;
  }

  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join(
    "",
  );
  return `lc_${hex}`;
}

// =============================================================================
// Client-Side Cart State & Helpers (Table-QR Isolated)
// =============================================================================

export interface CartItem {
  productId: string;
  productName: string;
  unitPrice: string;
  quantity: number;
}

export interface CartState {
  qrToken: string;
  items: CartItem[];
  notes: string;
}

export function createEmptyCart(qrToken: string): CartState {
  return {
    qrToken,
    items: [],
    notes: "",
  };
}

export interface CartMutationResult {
  cart: CartState;
  error: string | null;
}

export function addToCart(
  cart: CartState,
  product: PublicMenuProductDto,
): CartMutationResult {
  if (!product.isAvailable) {
    return {
      cart,
      error: `"${product.name}" is currently unavailable and cannot be added.`,
    };
  }

  const existing = cart.items.find((item) => item.productId === product.id);
  if (existing) {
    if (existing.quantity >= MAX_ITEM_QUANTITY) {
      return {
        cart,
        error: `Maximum quantity (${MAX_ITEM_QUANTITY}) reached for "${product.name}".`,
      };
    }
    return {
      cart: {
        ...cart,
        items: cart.items.map((item) =>
          item.productId === product.id
            ? {
                ...item,
                productName: product.name,
                unitPrice: product.price,
                quantity: item.quantity + 1,
              }
            : item,
        ),
      },
      error: null,
    };
  }

  if (cart.items.length >= MAX_ORDER_ITEMS) {
    return {
      cart,
      error: `You can include up to ${MAX_ORDER_ITEMS} distinct items per order.`,
    };
  }

  return {
    cart: {
      ...cart,
      items: [
        ...cart.items,
        {
          productId: product.id,
          productName: product.name,
          unitPrice: product.price,
          quantity: 1,
        },
      ],
    },
    error: null,
  };
}

export function updateCartQuantity(
  cart: CartState,
  productId: string,
  nextQuantity: number,
): CartMutationResult {
  if (nextQuantity <= 0) {
    return {
      cart: removeFromCart(cart, productId),
      error: null,
    };
  }

  const bounded = Math.min(Math.floor(nextQuantity), MAX_ITEM_QUANTITY);
  const capped = nextQuantity > MAX_ITEM_QUANTITY;

  return {
    cart: {
      ...cart,
      items: cart.items.map((item) =>
        item.productId === productId ? { ...item, quantity: bounded } : item,
      ),
    },
    error: capped
      ? `Maximum quantity per item is ${MAX_ITEM_QUANTITY}.`
      : null,
  };
}

export function removeFromCart(cart: CartState, productId: string): CartState {
  return {
    ...cart,
    items: cart.items.filter((item) => item.productId !== productId),
  };
}

export function parsePriceToCents(price: string): number {
  const num = Number(price);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.round(num * 100);
}

export function formatCents(cents: number): string {
  return (cents / 100).toFixed(2);
}

export function calculateCartItemSubtotal(item: CartItem): string {
  return formatCents(parsePriceToCents(item.unitPrice) * item.quantity);
}

export function calculateCartEstimate(items: readonly CartItem[]): {
  totalItems: number;
  estimatedTotal: string;
} {
  let totalItems = 0;
  let totalCents = 0;
  for (const item of items) {
    totalItems += item.quantity;
    totalCents += parsePriceToCents(item.unitPrice) * item.quantity;
  }
  return {
    totalItems,
    estimatedTotal: formatCents(totalCents),
  };
}

export interface CartPriceChange {
  productId: string;
  productName: string;
  oldPrice: string;
  newPrice: string;
}

export interface CartReconciliationResult {
  reconciledCart: CartState;
  priceChanges: CartPriceChange[];
  removedUnavailable: string[];
  hasChanges: boolean;
}

export function reconcileCartWithMenu(
  cart: CartState,
  menu: PublicMenuDto,
): CartReconciliationResult {
  const productMap = new Map<string, PublicMenuProductDto>();
  for (const category of menu.categories) {
    for (const product of category.products) {
      productMap.set(product.id, product);
    }
  }

  const priceChanges: CartPriceChange[] = [];
  const removedUnavailable: string[] = [];
  const nextItems: CartItem[] = [];

  for (const item of cart.items) {
    const latest = productMap.get(item.productId);
    if (!latest || !latest.isAvailable) {
      removedUnavailable.push(latest?.name ?? item.productName);
      continue;
    }

    if (latest.price !== item.unitPrice) {
      priceChanges.push({
        productId: item.productId,
        productName: latest.name,
        oldPrice: item.unitPrice,
        newPrice: latest.price,
      });
    }

    nextItems.push({
      ...item,
      productName: latest.name,
      unitPrice: latest.price,
    });
  }

  return {
    reconciledCart: {
      ...cart,
      items: nextItems,
    },
    priceChanges,
    removedUnavailable,
    hasChanges: priceChanges.length > 0 || removedUnavailable.length > 0,
  };
}

export function validateOrderBeforeSubmit(cart: CartState):
  | { valid: true }
  | { valid: false; message: string } {
  const parsed = createOrderSchema.safeParse({
    qrToken: cart.qrToken,
    items: cart.items.map((item) => ({
      productId: item.productId,
      quantity: item.quantity,
    })),
    ...(cart.notes.trim().length > 0 ? { notes: cart.notes.trim() } : {}),
  });

  if (parsed.success) {
    return { valid: true };
  }

  return {
    valid: false,
    message:
      parsed.error.issues[0]?.message ??
      "Please check your order details and try again.",
  };
}

export function formatCustomerDateTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return new Intl.DateTimeFormat("en-CA", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}
