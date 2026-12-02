import QRCode from "qrcode";
import {
  createTableSchema,
  type CreateTableInput,
  type UpdateTableInput,
} from "@/features/tables/schemas";
import type {
  AdminTableDto,
  PaginatedTablesResult,
} from "@/features/tables/types";

export type TableApiResult<T> =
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
): Promise<TableApiResult<T>> {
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
            ? "You do not have permission to manage tables."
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

export function validateTableForm(input: {
  tableNumber: string;
  isActive: boolean;
}):
  | { valid: true; data: CreateTableInput }
  | { valid: false; fieldErrors: Record<string, string> } {
  const result = createTableSchema.safeParse(input);
  if (result.success) {
    return { valid: true, data: result.data };
  }

  const fieldErrors: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const key = String(issue.path[0] ?? "form");
    if (!fieldErrors[key]) {
      fieldErrors[key] = issue.message;
    }
  }
  return { valid: false, fieldErrors };
}

export function buildTableQrFilename(tableNumber: string): string {
  const slug = tableNumber
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `little-canada-${slug || "table"}.png`;
}

export async function generateTableQrDataUrl(qrUrl: string): Promise<string> {
  return QRCode.toDataURL(qrUrl, {
    width: 512,
    margin: 4,
    errorCorrectionLevel: "M",
    color: {
      dark: "#222222",
      light: "#FFFFFF",
    },
  });
}

export async function fetchAdminTables(
  params: {
    search?: string;
    isActive?: "all" | "true" | "false";
    page?: number;
    pageSize?: number;
  } = {},
  fetchFn: typeof fetch = fetch,
): Promise<TableApiResult<PaginatedTablesResult>> {
  const qs = new URLSearchParams();
  if (params.search?.trim()) qs.set("search", params.search.trim());
  if (params.isActive && params.isActive !== "all") {
    qs.set("isActive", params.isActive);
  }
  if (params.page) qs.set("page", String(params.page));
  if (params.pageSize) qs.set("pageSize", String(params.pageSize));

  const query = qs.toString();
  return requestJson<PaginatedTablesResult>(
    `/api/admin/tables${query ? `?${query}` : ""}`,
    { method: "GET" },
    fetchFn,
  );
}

export async function createAdminTable(
  input: CreateTableInput,
  fetchFn: typeof fetch = fetch,
): Promise<TableApiResult<{ table: AdminTableDto }>> {
  return requestJson<{ table: AdminTableDto }>(
    "/api/admin/tables",
    { method: "POST", body: JSON.stringify(input) },
    fetchFn,
  );
}

export async function updateAdminTable(
  id: string,
  input: UpdateTableInput,
  fetchFn: typeof fetch = fetch,
): Promise<TableApiResult<{ table: AdminTableDto }>> {
  return requestJson<{ table: AdminTableDto }>(
    `/api/admin/tables/${encodeURIComponent(id)}`,
    { method: "PATCH", body: JSON.stringify(input) },
    fetchFn,
  );
}

export async function deleteAdminTable(
  id: string,
  fetchFn: typeof fetch = fetch,
): Promise<TableApiResult<{ id: string; deleted: true }>> {
  return requestJson<{ id: string; deleted: true }>(
    `/api/admin/tables/${encodeURIComponent(id)}`,
    { method: "DELETE" },
    fetchFn,
  );
}
