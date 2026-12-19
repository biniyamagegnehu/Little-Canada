import {
  createCategorySchema,
  createProductSchema,
  type CreateCategoryInput,
  type CreateProductInput,
  type UpdateCategoryInput,
  type UpdateProductInput,
} from "@/features/menu/schemas";
import type {
  AdminCategoryDto,
  AdminProductDto,
  PaginatedResult,
} from "@/features/menu/types";

export type ApiCallResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      status: number;
      message: string;
      fieldErrors?: Record<string, string>;
    };

export interface MenuOverviewStats {
  totalCategories: number;
  totalProducts: number;
  availableProducts: number;
  unavailableProducts: number;
  activeProducts: number;
  inactiveProducts: number;
}

interface RawApiResponse<T> {
  success?: boolean;
  data?: T;
  error?: {
    code?: string;
    message?: string;
    details?: Array<{ field?: string; message: string }>;
  };
}

export function formatCurrency(price: string | number): string {
  const numeric = typeof price === "number" ? price : Number(price);
  if (!Number.isFinite(numeric)) {
    return "$0.00";
  }
  return `$${numeric.toFixed(2)}`;
}

async function requestJson<T>(
  url: string,
  init: RequestInit = {},
  fetchFn: typeof fetch = fetch,
): Promise<ApiCallResult<T>> {
  try {
    const res = await fetchFn(url, {
      credentials: "same-origin",
      cache: "no-store",
      ...init,
      headers: {
        ...(init.body && !(init.body instanceof FormData)
          ? { "Content-Type": "application/json" }
          : {}),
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
            ? "You do not have permission to perform this action."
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

export function validateCategoryForm(input: {
  name: string;
  description: string;
  sortOrder: string;
  isActive: boolean;
}):
  | { valid: true; data: CreateCategoryInput }
  | { valid: false; fieldErrors: Record<string, string> } {
  const parsedSort = input.sortOrder.trim() === "" ? 0 : Number(input.sortOrder);
  const result = createCategorySchema.safeParse({
    name: input.name,
    description: input.description,
    sortOrder: parsedSort,
    isActive: input.isActive,
  });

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

export function validateProductForm(input: {
  categoryId: string;
  name: string;
  description: string;
  price: string;
  imageUrl: string;
  isActive: boolean;
  isAvailable: boolean;
  sortOrder: string;
}):
  | { valid: true; data: CreateProductInput }
  | { valid: false; fieldErrors: Record<string, string> } {
  const parsedSort = input.sortOrder.trim() === "" ? 0 : Number(input.sortOrder);
  const result = createProductSchema.safeParse({
    categoryId: input.categoryId,
    name: input.name,
    description: input.description,
    price: input.price,
    imageUrl: input.imageUrl,
    isActive: input.isActive,
    isAvailable: input.isAvailable,
    sortOrder: parsedSort,
  });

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

// =============================================================================
// Category APIs
// =============================================================================

export async function fetchAdminCategories(
  params: {
    search?: string;
    isActive?: "all" | "true" | "false";
    page?: number;
    pageSize?: number;
  } = {},
  fetchFn: typeof fetch = fetch,
): Promise<ApiCallResult<PaginatedResult<AdminCategoryDto>>> {
  const qs = new URLSearchParams();
  if (params.search?.trim()) qs.set("search", params.search.trim());
  if (params.isActive && params.isActive !== "all") {
    qs.set("isActive", params.isActive);
  }
  if (params.page) qs.set("page", String(params.page));
  if (params.pageSize) qs.set("pageSize", String(params.pageSize));

  const query = qs.toString();
  return requestJson<PaginatedResult<AdminCategoryDto>>(
    `/api/admin/categories${query ? `?${query}` : ""}`,
    { method: "GET" },
    fetchFn,
  );
}

export async function createAdminCategory(
  input: CreateCategoryInput,
  fetchFn: typeof fetch = fetch,
): Promise<ApiCallResult<{ category: AdminCategoryDto }>> {
  return requestJson<{ category: AdminCategoryDto }>(
    "/api/admin/categories",
    { method: "POST", body: JSON.stringify(input) },
    fetchFn,
  );
}

export async function updateAdminCategory(
  id: string,
  input: UpdateCategoryInput,
  fetchFn: typeof fetch = fetch,
): Promise<ApiCallResult<{ category: AdminCategoryDto }>> {
  return requestJson<{ category: AdminCategoryDto }>(
    `/api/admin/categories/${encodeURIComponent(id)}`,
    { method: "PATCH", body: JSON.stringify(input) },
    fetchFn,
  );
}

export async function deleteAdminCategory(
  id: string,
  fetchFn: typeof fetch = fetch,
): Promise<ApiCallResult<{ id: string; deleted: true }>> {
  return requestJson<{ id: string; deleted: true }>(
    `/api/admin/categories/${encodeURIComponent(id)}`,
    { method: "DELETE" },
    fetchFn,
  );
}

// =============================================================================
// Product APIs
// =============================================================================

export async function fetchAdminProducts(
  params: {
    search?: string;
    categoryId?: string;
    isAvailable?: "all" | "true" | "false";
    isActive?: "all" | "true" | "false";
    page?: number;
    pageSize?: number;
  } = {},
  fetchFn: typeof fetch = fetch,
): Promise<ApiCallResult<PaginatedResult<AdminProductDto>>> {
  const qs = new URLSearchParams();
  if (params.search?.trim()) qs.set("search", params.search.trim());
  if (params.categoryId) qs.set("categoryId", params.categoryId);
  if (params.isAvailable && params.isAvailable !== "all") {
    qs.set("isAvailable", params.isAvailable);
  }
  if (params.isActive && params.isActive !== "all") {
    qs.set("isActive", params.isActive);
  }
  if (params.page) qs.set("page", String(params.page));
  if (params.pageSize) qs.set("pageSize", String(params.pageSize));

  const query = qs.toString();
  return requestJson<PaginatedResult<AdminProductDto>>(
    `/api/admin/products${query ? `?${query}` : ""}`,
    { method: "GET" },
    fetchFn,
  );
}

export async function createAdminProduct(
  input: CreateProductInput,
  fetchFn: typeof fetch = fetch,
): Promise<ApiCallResult<{ product: AdminProductDto }>> {
  return requestJson<{ product: AdminProductDto }>(
    "/api/admin/products",
    { method: "POST", body: JSON.stringify(input) },
    fetchFn,
  );
}

export async function updateAdminProduct(
  id: string,
  input: UpdateProductInput,
  fetchFn: typeof fetch = fetch,
): Promise<ApiCallResult<{ product: AdminProductDto }>> {
  return requestJson<{ product: AdminProductDto }>(
    `/api/admin/products/${encodeURIComponent(id)}`,
    { method: "PATCH", body: JSON.stringify(input) },
    fetchFn,
  );
}

export async function deleteAdminProduct(
  id: string,
  fetchFn: typeof fetch = fetch,
): Promise<ApiCallResult<{ id: string; deleted: true }>> {
  return requestJson<{ id: string; deleted: true }>(
    `/api/admin/products/${encodeURIComponent(id)}`,
    { method: "DELETE" },
    fetchFn,
  );
}

export async function uploadProductImage(
  file: File,
  fetchFn: typeof fetch = fetch,
): Promise<ApiCallResult<{ imageUrl: string }>> {
  const formData = new FormData();
  formData.append("file", file);

  return requestJson<{ imageUrl: string }>(
    "/api/admin/uploads/product-image",
    {
      method: "POST",
      body: formData,
    },
    fetchFn,
  );
}

// =============================================================================
// Overview Statistics (derived from real paginated API counts)
// =============================================================================

export async function fetchMenuOverviewStats(
  fetchFn: typeof fetch = fetch,
): Promise<ApiCallResult<MenuOverviewStats>> {
  const [catsRes, allProdsRes, availRes, unavailRes, activeRes, inactiveRes] =
    await Promise.all([
      fetchAdminCategories({ page: 1, pageSize: 1 }, fetchFn),
      fetchAdminProducts({ page: 1, pageSize: 1 }, fetchFn),
      fetchAdminProducts({ page: 1, pageSize: 1, isAvailable: "true" }, fetchFn),
      fetchAdminProducts(
        { page: 1, pageSize: 1, isAvailable: "false" },
        fetchFn,
      ),
      fetchAdminProducts({ page: 1, pageSize: 1, isActive: "true" }, fetchFn),
      fetchAdminProducts({ page: 1, pageSize: 1, isActive: "false" }, fetchFn),
    ]);

  const firstFailure = [
    catsRes,
    allProdsRes,
    availRes,
    unavailRes,
    activeRes,
    inactiveRes,
  ].find((r) => !r.ok);

  if (firstFailure && !firstFailure.ok) {
    return firstFailure;
  }

  return {
    ok: true,
    data: {
      totalCategories: catsRes.ok ? catsRes.data.pagination.total : 0,
      totalProducts: allProdsRes.ok ? allProdsRes.data.pagination.total : 0,
      availableProducts: availRes.ok ? availRes.data.pagination.total : 0,
      unavailableProducts: unavailRes.ok ? unavailRes.data.pagination.total : 0,
      activeProducts: activeRes.ok ? activeRes.data.pagination.total : 0,
      inactiveProducts: inactiveRes.ok ? inactiveRes.data.pagination.total : 0,
    },
  };
}
