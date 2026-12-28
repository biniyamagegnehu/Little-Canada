import type {
  AdminStaffListResponse,
  AdminStaffMemberDto,
  ManageableStaffRole,
} from "@/features/staff-management/types";

export interface StaffApiFailure {
  ok: false;
  status: number;
  message: string;
}

export interface StaffApiSuccess<T> {
  ok: true;
  data: T;
}

export type StaffApiResult<T> = StaffApiSuccess<T> | StaffApiFailure;

async function requestJson<T>(
  url: string,
  init: RequestInit = {},
  fetchImpl: typeof fetch = fetch,
): Promise<StaffApiResult<T>> {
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

export async function fetchAdminStaff(
  params: {
    search?: string;
    role?: "all" | ManageableStaffRole;
    isActive?: "all" | "true" | "false";
    page?: number;
    pageSize?: number;
  } = {},
  fetchImpl: typeof fetch = fetch,
): Promise<StaffApiResult<AdminStaffListResponse>> {
  const sp = new URLSearchParams();
  if (params.search?.trim()) sp.set("search", params.search.trim());
  if (params.role && params.role !== "all") sp.set("role", params.role);
  if (params.isActive && params.isActive !== "all") {
    sp.set("isActive", params.isActive);
  }
  if (params.page) sp.set("page", String(params.page));
  if (params.pageSize) sp.set("pageSize", String(params.pageSize));
  const qs = sp.toString();

  return requestJson<AdminStaffListResponse>(
    `/api/admin/staff${qs ? `?${qs}` : ""}`,
    { method: "GET" },
    fetchImpl,
  );
}

export async function createAdminStaffRequest(
  payload: {
    name: string;
    email: string;
    password: string;
    confirmPassword: string;
    role: ManageableStaffRole;
  },
  fetchImpl: typeof fetch = fetch,
): Promise<StaffApiResult<{ staff: AdminStaffMemberDto }>> {
  return requestJson<{ staff: AdminStaffMemberDto }>(
    "/api/admin/staff",
    { method: "POST", body: JSON.stringify(payload) },
    fetchImpl,
  );
}

export async function updateAdminStaffRequest(
  id: string,
  payload: {
    name?: string;
    email?: string;
    role?: ManageableStaffRole;
  },
  fetchImpl: typeof fetch = fetch,
): Promise<StaffApiResult<{ staff: AdminStaffMemberDto }>> {
  return requestJson<{ staff: AdminStaffMemberDto }>(
    `/api/admin/staff/${encodeURIComponent(id)}`,
    { method: "PATCH", body: JSON.stringify(payload) },
    fetchImpl,
  );
}

export async function setAdminStaffStatusRequest(
  id: string,
  isActive: boolean,
  fetchImpl: typeof fetch = fetch,
): Promise<
  StaffApiResult<{ staff: AdminStaffMemberDto; revokedSessions: number }>
> {
  return requestJson<{ staff: AdminStaffMemberDto; revokedSessions: number }>(
    `/api/admin/staff/${encodeURIComponent(id)}/status`,
    { method: "PATCH", body: JSON.stringify({ isActive }) },
    fetchImpl,
  );
}

export async function resetAdminStaffPasswordRequest(
  id: string,
  payload: { password: string; confirmPassword: string },
  fetchImpl: typeof fetch = fetch,
): Promise<
  StaffApiResult<{ staff: AdminStaffMemberDto; revokedSessions: number }>
> {
  return requestJson<{ staff: AdminStaffMemberDto; revokedSessions: number }>(
    `/api/admin/staff/${encodeURIComponent(id)}/reset-password`,
    { method: "POST", body: JSON.stringify(payload) },
    fetchImpl,
  );
}
