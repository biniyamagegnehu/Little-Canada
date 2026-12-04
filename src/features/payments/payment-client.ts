import type { PaymentMethod, PaymentStatus } from "@/generated/prisma/enums";
import {
  PAYMENT_METHODS,
  recordPaymentSchema,
} from "@/features/payments/schemas";
import type {
  RecordedPaymentDto,
  SessionBillSummaryDto,
} from "@/features/payments/types";

export type PaymentApiResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      status: number;
      code?: string;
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

export const PAYMENT_METHOD_OPTIONS: ReadonlyArray<{
  value: PaymentMethod;
  label: string;
  description: string;
}> = [
  {
    value: "CASH",
    label: "Cash",
    description: "In-person cash collected at the table or counter.",
  },
  {
    value: "CARD",
    label: "Card",
    description: "In-person debit or credit card via café terminal.",
  },
  {
    value: "MOBILE_TRANSFER",
    label: "Mobile Transfer",
    description: "In-person mobile wallet or bank transfer confirmed by staff.",
  },
  {
    value: "OTHER",
    label: "Other",
    description: "Other approved in-person settlement method.",
  },
];

export function formatPaymentMethodLabel(method: PaymentMethod): string {
  const found = PAYMENT_METHOD_OPTIONS.find((item) => item.value === method);
  return found?.label ?? method;
}

export function formatPaymentDateTime(isoString: string | null): string {
  if (!isoString) return "—";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-CA", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function generatePaymentIdempotencyKey(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return `pay_${crypto.randomUUID()}`;
  }

  return `pay_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
}

export function validatePaymentForm(input: {
  method: string;
  reference?: string | null;
}):
  | {
      valid: true;
      data: { method: PaymentMethod; reference: string | null };
    }
  | {
      valid: false;
      fieldErrors: Record<string, string>;
    } {
  if (!PAYMENT_METHODS.includes(input.method as PaymentMethod)) {
    return {
      valid: false,
      fieldErrors: {
        method:
          "Please select a valid payment method (CASH, CARD, MOBILE_TRANSFER, or OTHER).",
      },
    };
  }

  const parsed = recordPaymentSchema.safeParse({
    method: input.method,
    reference: input.reference ?? null,
  });

  if (parsed.success) {
    return { valid: true, data: parsed.data };
  }

  const fieldErrors: Record<string, string> = {};
  for (const issue of parsed.error.issues) {
    const key = String(issue.path[0] ?? "method");
    if (!fieldErrors[key]) {
      fieldErrors[key] = issue.message;
    }
  }

  return { valid: false, fieldErrors };
}

async function requestJson<T>(
  url: string,
  init: RequestInit = {},
  fetchFn: typeof fetch = fetch,
): Promise<PaymentApiResult<T>> {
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

      const fallbackMessage =
        res.status === 401
          ? "Your session has expired. Please sign in again."
          : res.status === 403
            ? "You do not have permission to manage session payments."
            : "Request failed. Please try again.";

      return {
        ok: false,
        status: res.status,
        code: json?.error?.code,
        message: json?.error?.message ?? fallbackMessage,
        ...(Object.keys(fieldErrors).length > 0 ? { fieldErrors } : {}),
      };
    }

    return { ok: true, data: json.data };
  } catch {
    return {
      ok: false,
      status: 0,
      message: "Network error. Please check your connection and try again.",
    };
  }
}

export async function fetchSessionBill(
  sessionId: string,
  fetchFn: typeof fetch = fetch,
): Promise<PaymentApiResult<SessionBillSummaryDto>> {
  const result = await requestJson<{ bill: SessionBillSummaryDto }>(
    `/api/admin/table-sessions/${encodeURIComponent(sessionId)}/payments`,
    { method: "GET" },
    fetchFn,
  );
  if (!result.ok) return result;
  return { ok: true, data: result.data.bill };
}

export async function recordSessionPaymentClient(
  sessionId: string,
  input: { method: PaymentMethod; reference?: string | null },
  idempotencyKey: string,
  fetchFn: typeof fetch = fetch,
): Promise<
  PaymentApiResult<{
    payment: RecordedPaymentDto;
    bill: SessionBillSummaryDto;
  }>
> {
  const payload: { method: PaymentMethod; reference?: string | null } = {
    method: input.method,
    ...(input.reference !== undefined && input.reference !== null
      ? { reference: input.reference }
      : {}),
  };

  return requestJson<{
    payment: RecordedPaymentDto;
    bill: SessionBillSummaryDto;
  }>(
    `/api/admin/table-sessions/${encodeURIComponent(sessionId)}/payments`,
    {
      method: "POST",
      headers: {
        "Idempotency-Key": idempotencyKey,
      },
      body: JSON.stringify(payload),
    },
    fetchFn,
  );
}

export function getPaymentStatusLabel(status: PaymentStatus | "UNPAID"): string {
  switch (status) {
    case "PAID":
      return "PAID";
    case "PENDING":
      return "PENDING";
    case "FAILED":
      return "FAILED";
    case "REFUNDED":
      return "REFUNDED";
    default:
      return "UNPAID";
  }
}
