"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ConfirmDeleteDialog } from "@/components/shared/confirm-delete-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  createAdminProduct,
  deleteAdminProduct,
  fetchAdminCategories,
  fetchAdminProducts,
  formatCurrency,
  updateAdminProduct,
  uploadProductImage,
  validateProductForm,
} from "@/features/menu/menu-client";
import type {
  AdminCategoryDto,
  AdminProductDto,
  PaginationMeta,
} from "@/features/menu/types";

interface ProductFormState {
  categoryId: string;
  name: string;
  description: string;
  price: string;
  imageUrl: string;
  isAvailable: boolean;
  isActive: boolean;
  sortOrder: string;
}

const EMPTY_FORM: ProductFormState = {
  categoryId: "",
  name: "",
  description: "",
  price: "",
  imageUrl: "",
  isAvailable: true,
  isActive: true,
  sortOrder: "0",
};

export function ProductManager() {
  const [categories, setCategories] = useState<AdminCategoryDto[]>([]);
  const [products, setProducts] = useState<AdminProductDto[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    pageSize: 20,
    total: 0,
    totalPages: 1,
  });

  // Filters
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [availabilityFilter, setAvailabilityFilter] = useState<
    "all" | "true" | "false"
  >("all");
  const [activeFilter, setActiveFilter] = useState<"all" | "true" | "false">(
    "all",
  );
  const [page, setPage] = useState(1);

  const [isLoading, setIsLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  // Form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ProductFormState>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [imageUploadError, setImageUploadError] = useState<string | null>(null);

  // Delete dialog state
  const [deleteTarget, setDeleteTarget] = useState<AdminProductDto | null>(
    null,
  );
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const loadProducts = useCallback(() => {
    setIsLoading(true);
    setListError(null);
    setRefreshKey((k) => k + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const result = await fetchAdminCategories({ page: 1, pageSize: 100 });
      if (cancelled || !result.ok) return;
      setCategories(result.data.items);
      setForm((prev) =>
        prev.categoryId || result.data.items.length === 0
          ? prev
          : { ...prev, categoryId: result.data.items[0]!.id },
      );
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const result = await fetchAdminProducts({
        search,
        categoryId: categoryFilter || undefined,
        isAvailable: availabilityFilter,
        isActive: activeFilter,
        page,
        pageSize: 20,
      });
      if (cancelled) return;

      if (!result.ok) {
        setListError(result.message);
        setIsLoading(false);
        return;
      }

      setProducts(result.data.items);
      setPagination(result.data.pagination);
      setListError(null);
      setIsLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [search, categoryFilter, availabilityFilter, activeFilter, page, refreshKey]);

  function startEdit(product: AdminProductDto) {
    setEditingId(product.id);
    setForm({
      categoryId: product.categoryId,
      name: product.name,
      description: product.description ?? "",
      price: product.price,
      imageUrl: product.imageUrl ?? "",
      isAvailable: product.isAvailable,
      isActive: product.isActive,
      sortOrder: String(product.sortOrder),
    });
    setFieldErrors({});
    setFormError(null);
    setImageUploadError(null);
  }

  function resetForm() {
    setEditingId(null);
    setForm({
      ...EMPTY_FORM,
      categoryId: categories[0]?.id ?? "",
    });
    setFieldErrors({});
    setFormError(null);
    setImageUploadError(null);
  }

  async function handleImageFileChange(
    event: React.ChangeEvent<HTMLInputElement>,
  ) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setImageUploadError(null);
    setIsUploadingImage(true);
    try {
      const result = await uploadProductImage(file);
      if (!result.ok) {
        setImageUploadError(result.message);
        return;
      }
      setForm((prev) => ({ ...prev, imageUrl: result.data.imageUrl }));
    } finally {
      setIsUploadingImage(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;

    setFormError(null);
    const validation = validateProductForm(form);
    if (!validation.valid) {
      setFieldErrors(validation.fieldErrors);
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);

    try {
      const result = editingId
        ? await updateAdminProduct(editingId, validation.data)
        : await createAdminProduct(validation.data);

      if (!result.ok) {
        if (result.fieldErrors) {
          setFieldErrors(result.fieldErrors);
        }
        setFormError(result.message);
        return;
      }

      resetForm();
      await loadProducts();
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleToggleAvailability(product: AdminProductDto) {
    setListError(null);
    const result = await updateAdminProduct(product.id, {
      isAvailable: !product.isAvailable,
    });
    if (!result.ok) {
      setListError(result.message);
      return;
    }
    await loadProducts();
  }

  async function handleToggleActive(product: AdminProductDto) {
    setListError(null);
    const result = await updateAdminProduct(product.id, {
      isActive: !product.isActive,
    });
    if (!result.ok) {
      setListError(result.message);
      return;
    }
    await loadProducts();
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || isDeleting) return;
    setIsDeleting(true);
    setDeleteError(null);

    try {
      const result = await deleteAdminProduct(deleteTarget.id);
      if (!result.ok) {
        setDeleteError(result.message);
        return;
      }
      if (editingId === deleteTarget.id) {
        resetForm();
      }
      setDeleteTarget(null);
      await loadProducts();
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <section className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-3 rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href="/admin/menu"
            className="text-xs font-semibold text-[#D80621] hover:underline"
          >
            ← Back to Menu Management
          </Link>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#222222]">
            Products
          </h1>
          <p className="mt-1 text-sm text-[#6B7280]">
            Manage menu items, prices, stock availability, and visibility.
          </p>
        </div>
        <Link
          href="/admin/menu/categories"
          className="inline-flex items-center justify-center rounded-lg border border-[#E5E7EB] bg-[#F5F5F5] px-4 py-2 text-sm font-semibold text-[#222222] hover:bg-[#EAEAEA]"
        >
          Go to Categories
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Create / Edit Product Form */}
        <form
          onSubmit={handleSubmit}
          noValidate
          className="h-fit space-y-4 rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-sm"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-[#222222]">
              {editingId ? "Edit Product" : "New Product"}
            </h2>
            {editingId ? (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-medium text-[#6B7280] hover:text-[#222222]"
              >
                Cancel edit
              </button>
            ) : null}
          </div>

          {formError ? (
            <div
              role="alert"
              className="rounded-lg border border-[#D80621]/30 bg-[#D80621]/5 px-3 py-2 text-sm font-medium text-[#D80621]"
            >
              {formError}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="prod-category">Category</Label>
            <select
              id="prod-category"
              value={form.categoryId}
              onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
              disabled={isSubmitting || categories.length === 0}
              className="w-full rounded-lg border border-[#E5E7EB] bg-[#F5F5F5] px-3 py-2.5 text-sm text-[#222222] focus:border-[#D80621] focus:bg-white focus:outline-none disabled:opacity-60"
            >
              {categories.length === 0 ? (
                <option value="">No categories available</option>
              ) : (
                categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                    {cat.isActive ? "" : " (Inactive)"}
                  </option>
                ))
              )}
            </select>
            {fieldErrors.categoryId ? (
              <p role="alert" className="text-xs font-medium text-[#D80621]">
                {fieldErrors.categoryId}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="prod-name">Name</Label>
            <Input
              id="prod-name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. Maple Bacon Burger"
              hasError={Boolean(fieldErrors.name)}
              disabled={isSubmitting}
              required
            />
            {fieldErrors.name ? (
              <p role="alert" className="text-xs font-medium text-[#D80621]">
                {fieldErrors.name}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="prod-price">Price</Label>
            <Input
              id="prod-price"
              type="text"
              inputMode="decimal"
              value={form.price}
              onChange={(e) => setForm({ ...form, price: e.target.value })}
              placeholder="14.50"
              hasError={Boolean(fieldErrors.price)}
              disabled={isSubmitting}
              required
            />
            {fieldErrors.price ? (
              <p role="alert" className="text-xs font-medium text-[#D80621]">
                {fieldErrors.price}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="prod-description">Description (optional)</Label>
            <textarea
              id="prod-description"
              rows={3}
              value={form.description}
              onChange={(e) =>
                setForm({ ...form, description: e.target.value })
              }
              placeholder="Ingredients or short note"
              disabled={isSubmitting}
              className="w-full rounded-lg border border-[#E5E7EB] bg-[#F5F5F5] px-3.5 py-2 text-sm text-[#222222] placeholder:text-[#6B7280] focus:border-[#D80621] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#D80621]/20 disabled:opacity-60"
            />
            {fieldErrors.description ? (
              <p role="alert" className="text-xs font-medium text-[#D80621]">
                {fieldErrors.description}
              </p>
            ) : null}
          </div>

          <div className="space-y-2">
            <Label htmlFor="prod-image-file">Product Image (optional)</Label>
            <input
              id="prod-image-file"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={handleImageFileChange}
              disabled={isSubmitting || isUploadingImage}
              className="block w-full cursor-pointer rounded-lg border border-[#E5E7EB] bg-[#F5F5F5] px-3 py-2 text-xs text-[#222222] file:mr-3 file:cursor-pointer file:rounded-md file:border-0 file:bg-[#D80621] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-[#B8051C] disabled:cursor-not-allowed disabled:opacity-60"
            />
            <p className="text-[11px] text-[#6B7280]">
              Accepted formats: JPEG, PNG, WebP, GIF (max 5 MB).
            </p>
            {isUploadingImage ? (
              <p className="text-xs font-medium text-[#6B7280]">
                Uploading image...
              </p>
            ) : null}
            {imageUploadError ? (
              <p role="alert" className="text-xs font-medium text-[#D80621]">
                {imageUploadError}
              </p>
            ) : null}
            {form.imageUrl ? (
              <div className="flex items-center gap-3 rounded-lg border border-[#E5E7EB] bg-[#F5F5F5] p-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={form.imageUrl}
                  alt={form.name || "Product preview"}
                  className="h-12 w-12 rounded-md object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium text-[#222222]">
                    Image uploaded
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setForm((prev) => ({ ...prev, imageUrl: "" }))}
                  disabled={isSubmitting || isUploadingImage}
                  className="text-xs font-semibold text-[#D80621] hover:underline"
                >
                  Remove
                </button>
              </div>
            ) : null}
            {fieldErrors.imageUrl ? (
              <p role="alert" className="text-xs font-medium text-[#D80621]">
                {fieldErrors.imageUrl}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="prod-sort-order">Display Order</Label>
            <Input
              id="prod-sort-order"
              type="number"
              min={0}
              value={form.sortOrder}
              onChange={(e) => setForm({ ...form, sortOrder: e.target.value })}
              hasError={Boolean(fieldErrors.sortOrder)}
              disabled={isSubmitting}
            />
            {fieldErrors.sortOrder ? (
              <p role="alert" className="text-xs font-medium text-[#D80621]">
                {fieldErrors.sortOrder}
              </p>
            ) : null}
          </div>

          <div className="space-y-2 pt-1">
            <label className="flex items-center gap-2 text-sm font-medium text-[#222222]">
              <input
                type="checkbox"
                checked={form.isAvailable}
                onChange={(e) =>
                  setForm({ ...form, isAvailable: e.target.checked })
                }
                disabled={isSubmitting}
                className="h-4 w-4 accent-[#D80621]"
              />
              Available for ordering
            </label>
            <label className="flex items-center gap-2 text-sm font-medium text-[#222222]">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) =>
                  setForm({ ...form, isActive: e.target.checked })
                }
                disabled={isSubmitting}
                className="h-4 w-4 accent-[#D80621]"
              />
              Active on public menu
            </label>
          </div>

          <Button
            type="submit"
            disabled={isSubmitting || categories.length === 0}
            className="w-full"
          >
            {isSubmitting
              ? editingId
                ? "Saving..."
                : "Creating..."
              : editingId
                ? "Save Changes"
                : "Create Product"}
          </Button>
        </form>

        {/* Product List & Filters */}
        <div className="space-y-4 lg:col-span-2">
          <div className="grid grid-cols-1 gap-3 rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-sm sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label htmlFor="prod-search" className="sr-only">
                Search products
              </Label>
              <Input
                id="prod-search"
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search products by name..."
              />
            </div>

            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-[#E5E7EB] bg-[#F5F5F5] px-3 py-2 text-sm text-[#222222] focus:border-[#D80621] focus:bg-white focus:outline-none"
            >
              <option value="">All categories</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>

            <div className="grid grid-cols-2 gap-2">
              <select
                aria-label="Filter by availability"
                value={availabilityFilter}
                onChange={(e) => {
                  setAvailabilityFilter(
                    e.target.value as "all" | "true" | "false",
                  );
                  setPage(1);
                }}
                className="rounded-lg border border-[#E5E7EB] bg-[#F5F5F5] px-3 py-2 text-sm text-[#222222] focus:border-[#D80621] focus:bg-white focus:outline-none"
              >
                <option value="all">All stock</option>
                <option value="true">Available</option>
                <option value="false">Unavailable</option>
              </select>

              <select
                aria-label="Filter by active status"
                value={activeFilter}
                onChange={(e) => {
                  setActiveFilter(e.target.value as "all" | "true" | "false");
                  setPage(1);
                }}
                className="rounded-lg border border-[#E5E7EB] bg-[#F5F5F5] px-3 py-2 text-sm text-[#222222] focus:border-[#D80621] focus:bg-white focus:outline-none"
              >
                <option value="all">All visibility</option>
                <option value="true">Active</option>
                <option value="false">Inactive</option>
              </select>
            </div>
          </div>

          {listError ? (
            <div
              role="alert"
              className="flex items-center justify-between gap-3 rounded-xl border border-[#D80621]/30 bg-white p-4 text-sm font-medium text-[#D80621]"
            >
              <span>{listError}</span>
              <Button type="button" variant="secondary" onClick={loadProducts}>
                Retry
              </Button>
            </div>
          ) : null}

          {isLoading ? (
            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-8 text-center text-sm text-[#6B7280]">
              Loading products...
            </div>
          ) : products.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#E5E7EB] bg-white p-8 text-center text-sm text-[#6B7280]">
              No products match your current filters.
            </div>
          ) : (
            <div className="space-y-3">
              {products.map((product) => (
                <div
                  key={product.id}
                  className="flex flex-col justify-between gap-4 rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-sm sm:flex-row sm:items-center"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    {product.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={product.imageUrl}
                        alt={product.name}
                        className="h-14 w-14 shrink-0 rounded-lg border border-[#E5E7EB] object-cover"
                      />
                    ) : null}
                    <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-semibold text-[#222222]">
                        {product.name}
                      </h3>
                      <span className="text-sm font-bold text-[#222222]">
                        {formatCurrency(product.price)}
                      </span>
                      <span
                        className={
                          product.isAvailable
                            ? "rounded bg-[#F5F5F5] px-2 py-0.5 text-xs font-semibold text-[#222222]"
                            : "rounded bg-[#D80621]/10 px-2 py-0.5 text-xs font-semibold text-[#D80621]"
                        }
                      >
                        {product.isAvailable ? "Available" : "Unavailable"}
                      </span>
                      <span
                        className={
                          product.isActive
                            ? "rounded border border-[#E5E7EB] bg-white px-2 py-0.5 text-xs font-medium text-[#6B7280]"
                            : "rounded bg-[#222222] px-2 py-0.5 text-xs font-medium text-white"
                        }
                      >
                        {product.isActive ? "Active" : "Inactive"}
                      </span>
                    </div>
                    <p className="text-xs text-[#6B7280]">
                      Category: {product.categoryName} • Order:{" "}
                      {product.sortOrder}
                    </p>
                    {product.description ? (
                      <p className="text-sm text-[#6B7280]">
                        {product.description}
                      </p>
                    ) : null}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => startEdit(product)}
                    >
                      Edit
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => handleToggleAvailability(product)}
                    >
                      {product.isAvailable
                        ? "Mark Unavailable"
                        : "Mark Available"}
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => handleToggleActive(product)}
                    >
                      {product.isActive ? "Deactivate" : "Activate"}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      className="text-[#D80621] hover:bg-[#D80621]/10 hover:text-[#D80621]"
                      onClick={() => {
                        setDeleteError(null);
                        setDeleteTarget(product);
                      }}
                    >
                      Delete
                    </Button>
                  </div>
                </div>
              ))}

              {pagination.totalPages > 1 ? (
                <div className="flex items-center justify-between rounded-xl border border-[#E5E7EB] bg-white px-4 py-3 text-sm">
                  <span className="text-[#6B7280]">
                    Page {pagination.page} of {pagination.totalPages} (
                    {pagination.total} total)
                  </span>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      Previous
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={page >= pagination.totalPages}
                      onClick={() => setPage((p) => p + 1)}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </div>
      </div>

      <ConfirmDeleteDialog
        open={Boolean(deleteTarget)}
        title="Delete product"
        description={
          deleteTarget
            ? `Are you sure you want to delete "${deleteTarget.name}"? Products referenced by past orders cannot be deleted.`
            : ""
        }
        isDeleting={isDeleting}
        errorMessage={deleteError}
        onCancel={() => {
          setDeleteTarget(null);
          setDeleteError(null);
        }}
        onConfirm={handleConfirmDelete}
      />
    </section>
  );
}
