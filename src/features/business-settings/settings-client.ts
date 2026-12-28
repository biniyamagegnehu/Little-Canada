import type {
  BusinessSettingsDto,
  PublicBusinessSettingsDto,
} from "@/features/business-settings/types";

export interface SettingsApiSuccess<T> {
  ok: true;
  data: T;
}

export interface SettingsApiFailure {
  ok: false;
  status: number;
  message: string;
}

export type SettingsApiResult<T> = SettingsApiSuccess<T> | SettingsApiFailure;

async function requestJson<T>(
  url: string,
  init: RequestInit = {},
  fetchImpl: typeof fetch = fetch,
): Promise<SettingsApiResult<T>> {
  try {
    const response = await fetchImpl(url, {
      ...init,
      credentials: "same-origin",
      headers: {
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...(init.headers ?? {}),
      },
    });

    const json = (await response.json().catch(() => null)) as {
      success?: boolean;
      data?: T;
      error?: { message?: string };
    } | null;

    if (!response.ok || !json?.success || json.data === undefined) {
      return {
        ok: false,
        status: response.status,
        message:
          json?.error?.message ??
          "Request failed. Please review your entries and try again.",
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

export async function fetchAdminBusinessSettings(
  fetchImpl: typeof fetch = fetch,
): Promise<SettingsApiResult<{ settings: BusinessSettingsDto }>> {
  return requestJson<{ settings: BusinessSettingsDto }>(
    "/api/admin/business-settings",
    { method: "GET" },
    fetchImpl,
  );
}

export async function updateAdminBusinessSettings(
  payload: Partial<PublicBusinessSettingsDto>,
  fetchImpl: typeof fetch = fetch,
): Promise<SettingsApiResult<{ settings: BusinessSettingsDto }>> {
  return requestJson<{ settings: BusinessSettingsDto }>(
    "/api/admin/business-settings",
    { method: "PATCH", body: JSON.stringify(payload) },
    fetchImpl,
  );
}
