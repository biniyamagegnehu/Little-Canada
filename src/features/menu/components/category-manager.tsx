"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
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

  // Form modal state
  const [formOpen, setFormOpen] = useState(false);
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

  function startCreate() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFieldErrors({});
    setFormError(null);
    setFormOpen(true);
  }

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
    setFormOpen(true);
  }

  function resetForm() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFieldErrors({});
    setFormError(null);
    setFormOpen(false);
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
          title="Categories"
          description="Create, organize, activate, and remove menu categories."
          actions={
            <div className="flex flex-wrap gap-2">
              <Link href="/admin/menu/products">
                <Button type="button" variant="secondary" className="h-10">
                  Go to Products
                </Button>
              </Link>
              <Button type="button" onClick={startCreate} className="h-10">
                Add Category
              </Button>
            </div>
          }
        />
      </div>

      {/* Category List */}
      <div className="space-y-4">
          <div className="flex flex-col gap-3 rounded-2xl border border-lc-border bg-lc-surface p-4 shadow-sm sm:flex-row">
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
            <div className="sm:w-44">
              <Label htmlFor="cat-status-filter" className="sr-only">
                Filter by status
              </Label>
              <Select
                id="cat-status-filter"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as "all" | "true" | "false");
                  setPage(1);
                }}
              >
                <option value="all">All statuses</option>
                <option value="true">Active only</option>
                <option value="false">Inactive only</option>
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
                onClick={loadCategories}
              >
                Retry
              </Button>
            </div>
          ) : null}

          {isLoading ? (
            <div className="space-y-3">
              <p className="sr-only">Loading categories...</p>
              <Skeleton className="h-24 w-full rounded-2xl" />
              <Skeleton className="h-24 w-full rounded-2xl" />
              <Skeleton className="h-24 w-full rounded-2xl" />
            </div>
          ) : categories.length === 0 ? (
            <EmptyState
              title="No categories found."
              description="Create a category using the form to get started."
            />
          ) : (
            <div className="space-y-3">
              {categories.map((category) => (
                <div
                  key={category.id}
                  className="flex flex-col justify-between gap-4 rounded-2xl border border-lc-border bg-lc-surface p-5 shadow-sm sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-semibold text-lc-text">
                        {category.name}
                      </h3>
                      <Badge variant={category.isActive ? "success" : "danger"}>
                        {category.isActive ? "Active" : "Inactive"}
                      </Badge>
                      <span className="text-xs text-lc-text-secondary">
                        Order: {category.sortOrder} • {category.productCount}{" "}
                        {category.productCount === 1 ? "product" : "products"}
                      </span>
                    </div>
                    {category.description ? (
                      <p className="text-sm text-lc-text-secondary">
                        {category.description}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => startEdit(category)}
                      className="h-9"
                    >
                      Edit
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => handleToggleActive(category)}
                      className="h-9"
                    >
                      {category.isActive ? "Deactivate" : "Activate"}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-9 text-lc-danger hover:bg-lc-danger-bg hover:text-lc-danger"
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

      {/* Create / Edit Category Modal */}
      <Dialog
        open={formOpen}
        onClose={resetForm}
        titleId="category-modal-title"
        maxWidth="md"
        disableClose={isSubmitting}
      >
        <form
          onSubmit={handleSubmit}
          noValidate
          className="space-y-4 p-5 sm:p-6"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2
                id="category-modal-title"
                className="text-lg font-bold text-lc-text"
              >
                {editingId ? "Edit Category" : "Add Category"}
              </h2>
              <p className="mt-0.5 text-xs text-lc-text-secondary">
                {editingId
                  ? "Update this category's details and menu visibility."
                  : "Create a new category to organize your menu items."}
              </p>
            </div>
            <button
              type="button"
              aria-label="Close category modal"
              disabled={isSubmitting}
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
            <Label htmlFor="cat-name">Name</Label>
            <Input
              id="cat-name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. Burgers"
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

          <div className="space-y-1.5">
            <Label htmlFor="cat-description">Description (optional)</Label>
            <Textarea
              id="cat-description"
              rows={3}
              value={form.description}
              onChange={(e) =>
                setForm({ ...form, description: e.target.value })
              }
              placeholder="Short category description"
              disabled={isSubmitting}
              hasError={Boolean(fieldErrors.description)}
            />
            {fieldErrors.description ? (
              <p role="alert" className="text-xs font-medium text-lc-danger">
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
              <p role="alert" className="text-xs font-medium text-lc-danger">
                {fieldErrors.sortOrder}
              </p>
            ) : null}
          </div>

          <label className="flex items-center gap-2 text-sm font-medium text-lc-text">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
              disabled={isSubmitting}
              className="h-4 w-4 accent-lc-primary"
            />
            Active on public menu
          </label>

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="secondary"
              disabled={isSubmitting}
              onClick={resetForm}
              className="h-10"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting}
              isLoading={isSubmitting}
              className="h-10"
            >
              {isSubmitting
                ? editingId
                  ? "Saving..."
                  : "Creating..."
                : editingId
                  ? "Save Changes"
                  : "Create Category"}
            </Button>
          </div>
        </form>
      </Dialog>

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
    </PageContainer>
  );
}
