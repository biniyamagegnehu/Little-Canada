import { openTableSessionSchema } from "@/features/table-sessions/schemas";
import type {
  AdminTableSessionDetailDto,
  AdminTableSessionSummaryDto,
  PaginatedTableSessionsResult,
  SessionOrderSummaryDto,
} from "@/features/table-sessions/types";
import type { AdminTableDto } from "@/features/tables/types";

export type SessionApiResult<T> =
  | { ok: true; data: T }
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
): Promise<SessionApiResult<T>> {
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
            ? "You do not have permission to manage table sessions."
            : "Request failed. Please try again.";

      return {
        ok: false,
        status: res.status,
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

export function validateOpenSessionForm(input: { tableId: string }):
  | { valid: true; data: { tableId: string } }
  | { valid: false; fieldErrors: Record<string, string> } {
  const result = openTableSessionSchema.safeParse(input);
  if (result.success) {
    return { valid: true, data: result.data };
  }

  const fieldErrors: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const key = String(issue.path[0] ?? "tableId");
    if (!fieldErrors[key]) {
      fieldErrors[key] = issue.message;
    }
  }
  return { valid: false, fieldErrors };
}

export function filterAvailableTablesForSession(
  tables: readonly AdminTableDto[],
  openSessions: readonly AdminTableSessionSummaryDto[],
): AdminTableDto[] {
  const openTableIds = new Set(
    openSessions
      .filter((session) => session.status === "OPEN")
      .map((session) => session.tableId),
  );

  return tables.filter(
    (table) => table.isActive && !openTableIds.has(table.id),
  );
}

export interface SessionClosureEligibility {
  canClose: boolean;
  unfinishedOrders: SessionOrderSummaryDto[];
  hasPaidPayment: boolean;
  reasons: string[];
}

export function getSessionClosureEligibility(
  session: AdminTableSessionDetailDto,
): SessionClosureEligibility {
  if (session.status !== "OPEN") {
    return {
      canClose: false,
      unfinishedOrders: [],
      hasPaidPayment: session.payment?.status === "PAID",
      reasons: ["This table session is already closed."],
    };
  }

  const unfinishedOrders = session.orders.filter(
    (order) => order.status !== "SERVED" && order.status !== "CANCELLED",
  );
  const hasPaidPayment = session.payment?.status === "PAID";
  const reasons: string[] = [];

  if (unfinishedOrders.length > 0) {
    reasons.push(
      `${unfinishedOrders.length} order(s) are not yet SERVED or CANCELLED.`,
    );
  }

  if (!hasPaidPayment) {
    reasons.push(
      "A PAID payment record is required before closing this session (payment recording is scheduled for Phase 9.1).",
    );
  }

  return {
    canClose: reasons.length === 0,
    unfinishedOrders,
    hasPaidPayment,
    reasons,
  };
}

export function formatSessionDateTime(isoString: string | null): string {
  if (!isoString) return "—";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-CA", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export interface FetchTableSessionsParams {
  status?: "OPEN" | "CLOSED" | "ALL";
  tableId?: string;
  search?: string;
  sortOrder?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}

export async function fetchAdminTableSessions(
  params: FetchTableSessionsParams = {},
  fetchFn: typeof fetch = fetch,
): Promise<SessionApiResult<PaginatedTableSessionsResult>> {
  const qs = new URLSearchParams();
  if (params.status && params.status !== "ALL") {
    qs.set("status", params.status);
  }
  if (params.tableId) {
    qs.set("tableId", params.tableId);
  }
  if (params.search && params.search.trim().length > 0) {
    qs.set("search", params.search.trim());
  }
  if (params.sortOrder) {
    qs.set("sortOrder", params.sortOrder);
  }
  qs.set("page", String(params.page ?? 1));
  qs.set("pageSize", String(params.pageSize ?? 20));

  return requestJson<PaginatedTableSessionsResult>(
    `/api/admin/table-sessions?${qs.toString()}`,
    { method: "GET" },
    fetchFn,
  );
}

export async function fetchAdminTableSessionDetail(
  sessionId: string,
  fetchFn: typeof fetch = fetch,
): Promise<SessionApiResult<AdminTableSessionDetailDto>> {
  const result = await requestJson<{ session: AdminTableSessionDetailDto }>(
    `/api/admin/table-sessions/${encodeURIComponent(sessionId)}`,
    { method: "GET" },
    fetchFn,
  );
  if (!result.ok) return result;
  return { ok: true, data: result.data.session };
}

export async function openAdminTableSession(
  input: { tableId: string },
  fetchFn: typeof fetch = fetch,
): Promise<SessionApiResult<AdminTableSessionSummaryDto>> {
  const result = await requestJson<{ session: AdminTableSessionSummaryDto }>(
    "/api/admin/table-sessions",
    {
      method: "POST",
      body: JSON.stringify({ tableId: input.tableId }),
    },
    fetchFn,
  );
  if (!result.ok) return result;
  return { ok: true, data: result.data.session };
}

export async function closeAdminTableSession(
  sessionId: string,
  fetchFn: typeof fetch = fetch,
): Promise<SessionApiResult<AdminTableSessionDetailDto>> {
  const result = await requestJson<{ session: AdminTableSessionDetailDto }>(
    `/api/admin/table-sessions/${encodeURIComponent(sessionId)}/close`,
    {
      method: "POST",
    },
    fetchFn,
  );
  if (!result.ok) return result;
  return { ok: true, data: result.data.session };
}
