"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ConfirmDeleteDialog } from "@/components/shared/confirm-delete-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  createAdminCategory,
  deleteAdminCategory,
  fetchAdminCategories,
  updateAdminCategory,
  validateCategoryForm,
} from "@/features/menu/menu-client";
import type { AdminCategoryDto, PaginationMeta } from "@/features/menu/types";

interface CategoryFormState {
  name: string;
  description: string;
  sortOrder: string;
  isActive: boolean;
}

const EMPTY_FORM: CategoryFormState = {
  name: "",
  description: "",
  sortOrder: "0",
  isActive: true,
};

export function CategoryManager() {
  const [categories, setCategories] = useState<AdminCategoryDto[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    pageSize: 20,
    total: 0,
    totalPages: 1,
  });
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "true" | "false">(
    "all",
  );
  const [page, setPage] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  // Form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<CategoryFormState>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Delete dialog state
  const [deleteTarget, setDeleteTarget] = useState<AdminCategoryDto | null>(
    null,
  );
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const loadCategories = useCallback(() => {
    setIsLoading(true);
    setListError(null);
    setRefreshKey((k) => k + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const result = await fetchAdminCategories({
        search,
        isActive: statusFilter,
        page,
        pageSize: 20,
      });
      if (cancelled) return;

      if (!result.ok) {
        setListError(result.message);
        setIsLoading(false);
        return;
      }

      setCategories(result.data.items);
      setPagination(result.data.pagination);
      setListError(null);
      setIsLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [search, statusFilter, page, refreshKey]);

  function startEdit(category: AdminCategoryDto) {
    setEditingId(category.id);
    setForm({
      name: category.name,
      description: category.description ?? "",
      sortOrder: String(category.sortOrder),
      isActive: category.isActive,
    });
    setFieldErrors({});
    setFormError(null);
  }

  function resetForm() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFieldErrors({});
    setFormError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;

    setFormError(null);
    const validation = validateCategoryForm(form);
    if (!validation.valid) {
      setFieldErrors(validation.fieldErrors);
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);

    try {
      const result = editingId
        ? await updateAdminCategory(editingId, validation.data)
        : await createAdminCategory(validation.data);

      if (!result.ok) {
        if (result.fieldErrors) {
          setFieldErrors(result.fieldErrors);
        }
        setFormError(result.message);
        return;
      }

      resetForm();
      await loadCategories();
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleToggleActive(category: AdminCategoryDto) {
    setListError(null);
    const result = await updateAdminCategory(category.id, {
      isActive: !category.isActive,
    });
    if (!result.ok) {
      setListError(result.message);
      return;
    }
    await loadCategories();
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || isDeleting) return;
    setIsDeleting(true);
    setDeleteError(null);

    try {
      const result = await deleteAdminCategory(deleteTarget.id);
      if (!result.ok) {
        setDeleteError(result.message);
        return;
      }
      if (editingId === deleteTarget.id) {
        resetForm();
      }
      setDeleteTarget(null);
      await loadCategories();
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
            Categories
          </h1>
          <p className="mt-1 text-sm text-[#6B7280]">
            Create, organize, activate, and remove menu categories.
          </p>
        </div>
        <Link
          href="/admin/menu/products"
          className="inline-flex items-center justify-center rounded-lg border border-[#E5E7EB] bg-[#F5F5F5] px-4 py-2 text-sm font-semibold text-[#222222] hover:bg-[#EAEAEA]"
        >
          Go to Products
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Create / Edit Category Form */}
        <form
          onSubmit={handleSubmit}
          noValidate
          className="h-fit space-y-4 rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-sm"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-[#222222]">
              {editingId ? "Edit Category" : "New Category"}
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
            <Label htmlFor="cat-name">Name</Label>
            <Input
              id="cat-name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. Burgers"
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
            <Label htmlFor="cat-description">Description (optional)</Label>
            <textarea
              id="cat-description"
              rows={3}
              value={form.description}
              onChange={(e) =>
                setForm({ ...form, description: e.target.value })
              }
              placeholder="Short category description"
              disabled={isSubmitting}
              className="w-full rounded-lg border border-[#E5E7EB] bg-[#F5F5F5] px-3.5 py-2 text-sm text-[#222222] placeholder:text-[#6B7280] focus:border-[#D80621] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#D80621]/20 disabled:opacity-60"
            />
            {fieldErrors.description ? (
              <p role="alert" className="text-xs font-medium text-[#D80621]">
                {fieldErrors.description}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cat-sort-order">Display Order</Label>
            <Input
              id="cat-sort-order"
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

          <label className="flex items-center gap-2 text-sm font-medium text-[#222222]">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
              disabled={isSubmitting}
              className="h-4 w-4 accent-[#D80621]"
            />
            Active on public menu
          </label>

          <Button type="submit" disabled={isSubmitting} className="w-full">
            {isSubmitting
              ? editingId
                ? "Saving..."
                : "Creating..."
              : editingId
                ? "Save Changes"
                : "Create Category"}
          </Button>
        </form>

        {/* Category List */}
        <div className="space-y-4 lg:col-span-2">
          <div className="flex flex-col gap-3 rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-sm sm:flex-row">
            <div className="flex-1">
              <Label htmlFor="cat-search" className="sr-only">
                Search categories
              </Label>
              <Input
                id="cat-search"
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search categories by name..."
              />
            </div>
            <div>
              <Label htmlFor="cat-status-filter" className="sr-only">
                Filter by status
              </Label>
              <select
                id="cat-status-filter"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as "all" | "true" | "false");
                  setPage(1);
                }}
                className="w-full rounded-lg border border-[#E5E7EB] bg-[#F5F5F5] px-3 py-2.5 text-sm text-[#222222] focus:border-[#D80621] focus:bg-white focus:outline-none"
              >
                <option value="all">All statuses</option>
                <option value="true">Active only</option>
                <option value="false">Inactive only</option>
              </select>
            </div>
          </div>

          {listError ? (
            <div
              role="alert"
              className="flex items-center justify-between gap-3 rounded-xl border border-[#D80621]/30 bg-white p-4 text-sm font-medium text-[#D80621]"
            >
              <span>{listError}</span>
              <Button type="button" variant="secondary" onClick={loadCategories}>
                Retry
              </Button>
            </div>
          ) : null}

          {isLoading ? (
            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-8 text-center text-sm text-[#6B7280]">
              Loading categories...
            </div>
          ) : categories.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#E5E7EB] bg-white p-8 text-center text-sm text-[#6B7280]">
              No categories found. Create a category using the form to get
              started.
            </div>
          ) : (
            <div className="space-y-3">
              {categories.map((category) => (
                <div
                  key={category.id}
                  className="flex flex-col justify-between gap-4 rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-sm sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-semibold text-[#222222]">
                        {category.name}
                      </h3>
                      <span
                        className={
                          category.isActive
                            ? "rounded bg-[#F5F5F5] px-2 py-0.5 text-xs font-semibold text-[#222222]"
                            : "rounded bg-[#D80621]/10 px-2 py-0.5 text-xs font-semibold text-[#D80621]"
                        }
                      >
                        {category.isActive ? "Active" : "Inactive"}
                      </span>
                      <span className="text-xs text-[#6B7280]">
                        Order: {category.sortOrder} • {category.productCount}{" "}
                        {category.productCount === 1 ? "product" : "products"}
                      </span>
                    </div>
                    {category.description ? (
                      <p className="text-sm text-[#6B7280]">
                        {category.description}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => startEdit(category)}
                    >
                      Edit
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => handleToggleActive(category)}
                    >
                      {category.isActive ? "Deactivate" : "Activate"}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      className="text-[#D80621] hover:bg-[#D80621]/10 hover:text-[#D80621]"
                      onClick={() => {
                        setDeleteError(null);
                        setDeleteTarget(category);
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
        title="Delete category"
        description={
          deleteTarget
            ? `Are you sure you want to delete "${deleteTarget.name}"? This cannot be undone.`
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
