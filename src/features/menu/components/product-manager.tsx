"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { ConfirmDeleteDialog } from "@/components/shared/confirm-delete-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageContainer, PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { compressProductImageForUpload } from "@/features/menu/image-compression";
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
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ProductFormState>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCompressingImage, setIsCompressingImage] = useState(false);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [imageUploadError, setImageUploadError] = useState<string | null>(null);
  const imageUploadSeqRef = useRef(0);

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

  function startCreate() {
    setEditingId(null);
    setForm({
      ...EMPTY_FORM,
      categoryId: categories[0]?.id ?? "",
    });
    setFieldErrors({});
    setFormError(null);
    setImageUploadError(null);
    setFormOpen(true);
  }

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
    setFormOpen(true);
  }

  function resetForm() {
    imageUploadSeqRef.current += 1;
    setIsCompressingImage(false);
    setIsUploadingImage(false);
    setEditingId(null);
    setForm({
      ...EMPTY_FORM,
      categoryId: categories[0]?.id ?? "",
    });
    setFieldErrors({});
    setFormError(null);
    setImageUploadError(null);
    setFormOpen(false);
  }

  async function handleImageFileChange(
    event: React.ChangeEvent<HTMLInputElement>,
  ) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || isUploadingImage || isCompressingImage) return;

    const attemptId = ++imageUploadSeqRef.current;
    setImageUploadError(null);
    setIsCompressingImage(true);

    let fileToUpload: File;
    try {
      const outcome = await compressProductImageForUpload(file);
      if (attemptId !== imageUploadSeqRef.current) return;
      fileToUpload = outcome.file;
    } catch (error) {
      if (attemptId !== imageUploadSeqRef.current) return;
      setImageUploadError(
        error instanceof Error
          ? error.message
          : "Failed to optimize image before upload.",
      );
      return;
    } finally {
      if (attemptId === imageUploadSeqRef.current) {
        setIsCompressingImage(false);
      }
    }

    setIsUploadingImage(true);
    try {
      const result = await uploadProductImage(fileToUpload);
      if (attemptId !== imageUploadSeqRef.current) return;
      if (!result.ok) {
        setImageUploadError(result.message);
        return;
      }
      setForm((prev) => ({ ...prev, imageUrl: result.data.imageUrl }));
    } finally {
      if (attemptId === imageUploadSeqRef.current) {
        setIsUploadingImage(false);
      }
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
    <PageContainer className="space-y-6">
      <div className="space-y-2">
        <Link
          href="/admin/menu"
          className="inline-flex items-center text-xs font-semibold text-lc-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary"
        >
          ← Back to Menu Management
        </Link>
        <PageHeader
          eyebrow="Menu Catalogue"
          title="Products"
          description="Manage menu items, prices, stock availability, and visibility."
          actions={
            <div className="flex flex-wrap gap-2">
              <Link href="/admin/menu/categories">
                <Button type="button" variant="secondary" className="h-10">
                  Go to Categories
                </Button>
              </Link>
              <Button type="button" onClick={startCreate} className="h-10">
                Add Product
              </Button>
            </div>
          }
        />
      </div>

      {/* Product List & Filters */}
      <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 rounded-2xl border border-lc-border bg-lc-surface p-4 shadow-sm sm:grid-cols-2">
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

            <Select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All categories</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </Select>

            <div className="grid grid-cols-2 gap-2">
              <Select
                aria-label="Filter by availability"
                value={availabilityFilter}
                onChange={(e) => {
                  setAvailabilityFilter(
                    e.target.value as "all" | "true" | "false",
                  );
                  setPage(1);
                }}
              >
                <option value="all">All stock</option>
                <option value="true">Available</option>
                <option value="false">Unavailable</option>
              </Select>

              <Select
                aria-label="Filter by active status"
                value={activeFilter}
                onChange={(e) => {
                  setActiveFilter(e.target.value as "all" | "true" | "false");
                  setPage(1);
                }}
              >
                <option value="all">All visibility</option>
                <option value="true">Active</option>
                <option value="false">Inactive</option>
              </Select>
            </div>
          </div>

          {listError ? (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-lc-danger-border bg-lc-danger-bg p-4 text-sm font-medium text-lc-danger"
            >
              <span>{listError}</span>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={loadProducts}
              >
                Retry
              </Button>
            </div>
          ) : null}

          {isLoading ? (
            <div className="space-y-3">
              <p className="sr-only">Loading products...</p>
              <Skeleton className="h-24 w-full rounded-2xl" />
              <Skeleton className="h-24 w-full rounded-2xl" />
              <Skeleton className="h-24 w-full rounded-2xl" />
            </div>
          ) : products.length === 0 ? (
            <EmptyState
              title="No products match your current filters."
              description="Try clearing your search or filters, or create a new menu product."
            />
          ) : (
            <div className="space-y-4">
              {/* Wide Desktop Table (>= 1280px) */}
              <div className="hidden overflow-hidden rounded-2xl border border-lc-border bg-lc-surface shadow-sm xl:block">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-lc-border bg-lc-surface-muted text-xs font-semibold uppercase tracking-wide text-lc-text-secondary">
                        <th className="px-4 py-3">Product</th>
                        <th className="px-4 py-3">Category</th>
                        <th className="px-4 py-3 text-right">Price</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-lc-border">
                      {products.map((product) => (
                        <tr
                          key={product.id}
                          className="transition-colors hover:bg-lc-surface-muted/60"
                        >
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-3">
                              {product.imageUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={product.imageUrl}
                                  alt={product.name}
                                  loading="lazy"
                                  decoding="async"
                                  className="h-10 w-10 shrink-0 rounded-lg border border-lc-border object-cover"
                                />
                              ) : (
                                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-lc-border bg-lc-surface-muted text-[10px] font-medium text-lc-text-secondary">
                                  No img
                                </div>
                              )}
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-lc-text">
                                  {product.name}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-lc-text-secondary">
                            {product.categoryName}
                          </td>
                          <td className="px-4 py-3 text-right font-bold text-lc-text">
                            {formatCurrency(product.price)}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap gap-1.5">
                              <Badge
                                variant={
                                  product.isAvailable ? "success" : "danger"
                                }
                              >
                                {product.isAvailable
                                  ? "Available"
                                  : "Unavailable"}
                              </Badge>
                              <Badge
                                variant={
                                  product.isActive ? "neutral" : "warning"
                                }
                              >
                                {product.isActive ? "Active" : "Inactive"}
                              </Badge>
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex justify-end gap-1.5">
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={() => startEdit(product)}
                              >
                                Edit
                              </Button>
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={() =>
                                  handleToggleAvailability(product)
                                }
                              >
                                {product.isAvailable
                                  ? "Mark Unavailable"
                                  : "Mark Available"}
                              </Button>
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={() => handleToggleActive(product)}
                              >
                                {product.isActive ? "Deactivate" : "Activate"}
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="text-lc-danger hover:bg-lc-danger-bg hover:text-lc-danger"
                                onClick={() => {
                                  setDeleteError(null);
                                  setDeleteTarget(product);
                                }}
                              >
                                Delete
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Mobile & Tablet Cards (< 1280px) */}
              <div className="space-y-3 xl:hidden">
                {products.map((product) => (
                  <div
                    key={product.id}
                    className="flex flex-col justify-between gap-4 rounded-2xl border border-lc-border bg-lc-surface p-4 shadow-sm sm:p-5"
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      {product.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={product.imageUrl}
                          alt={product.name}
                          loading="lazy"
                          decoding="async"
                          className="h-14 w-14 shrink-0 rounded-xl border border-lc-border object-cover"
                        />
                      ) : (
                        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-lc-border bg-lc-surface-muted text-[11px] font-medium text-lc-text-secondary">
                          No img
                        </div>
                      )}
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <h3 className="text-base font-semibold text-lc-text">
                            {product.name}
                          </h3>
                          <span className="text-sm font-bold text-lc-primary">
                            {formatCurrency(product.price)}
                          </span>
                        </div>
                        <p className="text-xs text-lc-text-secondary">
                          {product.categoryName} • Order: {product.sortOrder}
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          <Badge
                            variant={product.isAvailable ? "success" : "danger"}
                          >
                            {product.isAvailable ? "Available" : "Unavailable"}
                          </Badge>
                          <Badge
                            variant={product.isActive ? "neutral" : "warning"}
                          >
                            {product.isActive ? "Active" : "Inactive"}
                          </Badge>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => startEdit(product)}
                        className="h-9"
                      >
                        Edit
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => handleToggleAvailability(product)}
                        className="h-9"
                      >
                        {product.isAvailable
                          ? "Mark Unavailable"
                          : "Mark Available"}
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => handleToggleActive(product)}
                        className="h-9"
                      >
                        {product.isActive ? "Deactivate" : "Activate"}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-9 text-lc-danger hover:bg-lc-danger-bg hover:text-lc-danger"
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
              </div>

              {pagination.totalPages > 1 ? (
                <div className="flex flex-col items-center justify-between gap-3 rounded-xl border border-lc-border bg-lc-surface px-4 py-3 text-sm sm:flex-row">
                  <span className="text-lc-text-secondary">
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

      {/* Create / Edit Product Modal */}
      <Dialog
        open={formOpen}
        onClose={resetForm}
        titleId="product-modal-title"
        maxWidth="lg"
        disableClose={isSubmitting || isCompressingImage || isUploadingImage}
      >
        <form
          onSubmit={handleSubmit}
          noValidate
          className="space-y-4 p-5 sm:p-6"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2
                id="product-modal-title"
                className="text-lg font-bold text-lc-text"
              >
                {editingId ? "Edit Product" : "Add Product"}
              </h2>
              <p className="mt-0.5 text-xs text-lc-text-secondary">
                {editingId
                  ? "Update this product's details, price, image, and menu status."
                  : "Add a new item to your menu with pricing in ETB and optional image."}
              </p>
            </div>
            <button
              type="button"
              aria-label="Close product modal"
              disabled={isSubmitting || isCompressingImage || isUploadingImage}
              onClick={resetForm}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-sm font-semibold text-lc-text-secondary transition-colors hover:bg-lc-surface-muted hover:text-lc-text focus-visible:outline-2 focus-visible:outline-lc-primary disabled:opacity-50"
            >
              ✕
            </button>
          </div>

          {formError ? (
            <div
              role="alert"
              className="rounded-lg border border-lc-danger-border bg-lc-danger-bg px-3 py-2 text-sm font-medium text-lc-danger"
            >
              {formError}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="prod-category">Category</Label>
            <Select
              id="prod-category"
              value={form.categoryId}
              onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
              disabled={isSubmitting || categories.length === 0}
              hasError={Boolean(fieldErrors.categoryId)}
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
            </Select>
            {fieldErrors.categoryId ? (
              <p role="alert" className="text-xs font-medium text-lc-danger">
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
              autoFocus
              required
            />
            {fieldErrors.name ? (
              <p role="alert" className="text-xs font-medium text-lc-danger">
                {fieldErrors.name}
              </p>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="prod-price">Price (ETB)</Label>
              <Input
                id="prod-price"
                type="text"
                inputMode="decimal"
                value={form.price}
                onChange={(e) => setForm({ ...form, price: e.target.value })}
                placeholder="350.00"
                hasError={Boolean(fieldErrors.price)}
                disabled={isSubmitting}
                required
              />
              {fieldErrors.price ? (
                <p role="alert" className="text-xs font-medium text-lc-danger">
                  {fieldErrors.price}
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
                onChange={(e) =>
                  setForm({ ...form, sortOrder: e.target.value })
                }
                hasError={Boolean(fieldErrors.sortOrder)}
                disabled={isSubmitting}
              />
              {fieldErrors.sortOrder ? (
                <p role="alert" className="text-xs font-medium text-lc-danger">
                  {fieldErrors.sortOrder}
                </p>
              ) : null}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="prod-description">Description (optional)</Label>
            <Textarea
              id="prod-description"
              rows={3}
              value={form.description}
              onChange={(e) =>
                setForm({ ...form, description: e.target.value })
              }
              placeholder="Ingredients or short note"
              disabled={isSubmitting}
              hasError={Boolean(fieldErrors.description)}
            />
            {fieldErrors.description ? (
              <p role="alert" className="text-xs font-medium text-lc-danger">
                {fieldErrors.description}
              </p>
            ) : null}
          </div>

          <div className="space-y-2 border-t border-lc-border pt-3">
            <Label htmlFor="prod-image-file">Product Image (optional)</Label>
            <input
              id="prod-image-file"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={handleImageFileChange}
              disabled={isSubmitting || isCompressingImage || isUploadingImage}
              className="block w-full cursor-pointer rounded-lg border border-lc-border bg-lc-surface-muted px-3 py-2 text-xs text-lc-text file:mr-3 file:cursor-pointer file:rounded-md file:border-0 file:bg-lc-primary file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-lc-primary-foreground hover:file:bg-lc-primary-hover focus-visible:outline-2 focus-visible:outline-lc-primary disabled:cursor-not-allowed disabled:opacity-60"
            />
            <p className="text-[11px] text-lc-text-secondary">
              Accepted formats: JPEG, PNG, WebP, GIF (max 5 MB). Large JPEG/PNG
              images are automatically optimized to WebP before upload.
            </p>
            {isCompressingImage ? (
              <p className="text-xs font-medium text-lc-text-secondary">
                Optimizing image...
              </p>
            ) : isUploadingImage ? (
              <p className="text-xs font-medium text-lc-text-secondary">
                Uploading image...
              </p>
            ) : null}
            {imageUploadError ? (
              <p role="alert" className="text-xs font-medium text-lc-danger">
                {imageUploadError}
              </p>
            ) : null}
            {form.imageUrl ? (
              <div className="flex items-center gap-3 rounded-lg border border-lc-border bg-lc-surface-muted p-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={form.imageUrl}
                  alt={form.name || "Product preview"}
                  className="h-12 w-12 rounded-md border border-lc-border object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium text-lc-text">
                    Image uploaded
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setForm((prev) => ({ ...prev, imageUrl: "" }))}
                  disabled={isSubmitting || isCompressingImage || isUploadingImage}
                  className="text-xs font-semibold text-lc-danger hover:underline focus-visible:outline-2 focus-visible:outline-lc-primary"
                >
                  Remove
                </button>
              </div>
            ) : null}
            {fieldErrors.imageUrl ? (
              <p role="alert" className="text-xs font-medium text-lc-danger">
                {fieldErrors.imageUrl}
              </p>
            ) : null}
          </div>

          <div className="space-y-2 border-t border-lc-border pt-3">
            <label className="flex items-center gap-2 text-sm font-medium text-lc-text">
              <input
                type="checkbox"
                checked={form.isAvailable}
                onChange={(e) =>
                  setForm({ ...form, isAvailable: e.target.checked })
                }
                disabled={isSubmitting}
                className="h-4 w-4 accent-lc-primary"
              />
              Available for ordering
            </label>
            <label className="flex items-center gap-2 text-sm font-medium text-lc-text">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) =>
                  setForm({ ...form, isActive: e.target.checked })
                }
                disabled={isSubmitting}
                className="h-4 w-4 accent-lc-primary"
              />
              Active on public menu
            </label>
          </div>

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="secondary"
              disabled={isSubmitting || isCompressingImage || isUploadingImage}
              onClick={resetForm}
              className="h-10"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={
                isSubmitting ||
                isCompressingImage ||
                isUploadingImage ||
                categories.length === 0
              }
              isLoading={isSubmitting}
              className="h-10"
            >
              {isSubmitting
                ? editingId
                  ? "Saving..."
                  : "Creating..."
                : editingId
                  ? "Save Changes"
                  : "Create Product"}
            </Button>
          </div>
        </form>
      </Dialog>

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
    </PageContainer>
  );
}
