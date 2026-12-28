import type { AccountProfileDto } from "@/features/account-settings/types";

export interface AccountApiSuccess<T> {
  ok: true;
  data: T;
}

export interface AccountApiFailure {
  ok: false;
  status: number;
  message: string;
}

export type AccountApiResult<T> = AccountApiSuccess<T> | AccountApiFailure;

async function requestJson<T>(
  url: string,
  init: RequestInit = {},
  fetchImpl: typeof fetch = fetch,
): Promise<AccountApiResult<T>> {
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
          "Request failed. Please verify your details and try again.",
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

export async function fetchAccountProfile(
  fetchImpl: typeof fetch = fetch,
): Promise<AccountApiResult<{ account: AccountProfileDto }>> {
  return requestJson<{ account: AccountProfileDto }>(
    "/api/admin/account",
    { method: "GET" },
    fetchImpl,
  );
}

export async function updateAccountEmail(
  payload: {
    currentPassword: string;
    newEmail: string;
    confirmNewEmail: string;
  },
  fetchImpl: typeof fetch = fetch,
): Promise<AccountApiResult<{ account: AccountProfileDto }>> {
  return requestJson<{ account: AccountProfileDto }>(
    "/api/admin/account/email",
    { method: "PATCH", body: JSON.stringify(payload) },
    fetchImpl,
  );
}

export async function updateAccountPassword(
  payload: {
    currentPassword: string;
    newPassword: string;
    confirmNewPassword: string;
  },
  fetchImpl: typeof fetch = fetch,
): Promise<AccountApiResult<{ changed: true; revokedSessions: number }>> {
  return requestJson<{ changed: true; revokedSessions: number }>(
    "/api/admin/account/password",
    { method: "POST", body: JSON.stringify(payload) },
    fetchImpl,
  );
}
