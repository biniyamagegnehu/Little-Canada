"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { ConfirmDeleteDialog } from "@/components/shared/confirm-delete-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TableQrDialog } from "@/features/tables/components/table-qr-dialog";
import {
  createAdminTable,
  deleteAdminTable,
  fetchAdminTables,
  updateAdminTable,
  validateTableForm,
} from "@/features/tables/table-client";
import type {
  AdminTableDto,
  TablePaginationMeta,
} from "@/features/tables/types";

interface TableFormState {
  tableNumber: string;
  isActive: boolean;
}

const EMPTY_FORM: TableFormState = {
  tableNumber: "",
  isActive: true,
};

export function TableManager() {
  const [tables, setTables] = useState<AdminTableDto[]>([]);
  const [pagination, setPagination] = useState<TablePaginationMeta>({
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
  const [feedback, setFeedback] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  // Form state
  const [editingTable, setEditingTable] = useState<AdminTableDto | null>(null);
  const [form, setForm] = useState<TableFormState>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Dialogs
  const [qrTarget, setQrTarget] = useState<AdminTableDto | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminTableDto | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const tableNumberInputRef = useRef<HTMLInputElement | null>(null);

  const loadTables = useCallback(() => {
    setIsLoading(true);
    setListError(null);
    setRefreshKey((k) => k + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const result = await fetchAdminTables({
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

      setTables(result.data.items);
      setPagination(result.data.pagination);
      setListError(null);
      setIsLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [search, statusFilter, page, refreshKey]);

  function startCreate() {
    setEditingTable(null);
    setForm(EMPTY_FORM);
    setFieldErrors({});
    setFormError(null);
    setFeedback(null);
    tableNumberInputRef.current?.focus();
  }

  function startEdit(table: AdminTableDto) {
    setEditingTable(table);
    setForm({
      tableNumber: table.tableNumber,
      isActive: table.isActive,
    });
    setFieldErrors({});
    setFormError(null);
    setFeedback(null);
    tableNumberInputRef.current?.focus();
  }

  function resetForm() {
    setEditingTable(null);
    setForm(EMPTY_FORM);
    setFieldErrors({});
    setFormError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;

    setFormError(null);
    setFeedback(null);
    const validation = validateTableForm(form);
    if (!validation.valid) {
      setFieldErrors(validation.fieldErrors);
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);

    try {
      const result = editingTable
        ? await updateAdminTable(editingTable.id, validation.data)
        : await createAdminTable(validation.data);

      if (!result.ok) {
        if (result.fieldErrors) {
          setFieldErrors(result.fieldErrors);
        }
        setFormError(result.message);
        return;
      }

      const savedNumber = result.data.table.tableNumber;
      setFeedback(
        editingTable
          ? `Updated "${savedNumber}" (QR code preserved).`
          : `Created "${savedNumber}" with a permanent QR code.`,
      );
      resetForm();
      loadTables();
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleToggleActive(table: AdminTableDto) {
    setListError(null);
    setFeedback(null);
    const result = await updateAdminTable(table.id, {
      isActive: !table.isActive,
    });
    if (!result.ok) {
      setListError(result.message);
      return;
    }
    setFeedback(
      `${result.data.table.tableNumber} is now ${
        result.data.table.isActive ? "Active" : "Inactive"
      }.`,
    );
    loadTables();
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || isDeleting) return;
    setIsDeleting(true);
    setDeleteError(null);

    try {
      const result = await deleteAdminTable(deleteTarget.id);
      if (!result.ok) {
        setDeleteError(result.message);
        return;
      }
      if (editingTable?.id === deleteTarget.id) {
        resetForm();
      }
      setFeedback(`Deleted "${deleteTarget.tableNumber}".`);
      setDeleteTarget(null);
      loadTables();
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <section className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-4 rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold tracking-wide text-[#D80621] uppercase">
            Floor & QR Management
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#222222]">
            Tables & QR Codes
          </h1>
          <p className="mt-1 text-sm text-[#6B7280]">
            Manage café tables and download their permanent customer QR codes.
          </p>
        </div>

        <Button type="button" onClick={startCreate}>
          Add Table
        </Button>
      </div>

      {feedback ? (
        <div
          role="status"
          className="rounded-xl border border-[#E5E7EB] bg-white px-4 py-3 text-sm font-medium text-[#222222] shadow-xs"
        >
          {feedback}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Create / Edit Table Form */}
        <form
          onSubmit={handleSubmit}
          noValidate
          className="h-fit space-y-4 rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-sm"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-[#222222]">
              {editingTable ? "Edit Table" : "New Table"}
            </h2>
            {editingTable ? (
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
            <Label htmlFor="table-number">Table Number / Name</Label>
            <Input
              ref={tableNumberInputRef}
              id="table-number"
              value={form.tableNumber}
              onChange={(e) =>
                setForm({ ...form, tableNumber: e.target.value })
              }
              placeholder="e.g. Table 1 or Patio 2"
              hasError={Boolean(fieldErrors.tableNumber)}
              disabled={isSubmitting}
              required
            />
            {fieldErrors.tableNumber ? (
              <p role="alert" className="text-xs font-medium text-[#D80621]">
                {fieldErrors.tableNumber}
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
            Table is active
          </label>

          {editingTable ? (
            <p className="rounded-lg bg-[#F5F5F5] px-3 py-2 text-xs text-[#6B7280]">
              Editing this table preserves its permanent QR identity.
            </p>
          ) : null}

          <Button type="submit" disabled={isSubmitting} className="w-full">
            {isSubmitting
              ? editingTable
                ? "Saving..."
                : "Creating..."
              : editingTable
                ? "Save Changes"
                : "Create Table"}
          </Button>
        </form>

        {/* Table List */}
        <div className="space-y-4 lg:col-span-2">
          <div className="flex flex-col gap-3 rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-sm sm:flex-row">
            <div className="flex-1">
              <Label htmlFor="table-search" className="sr-only">
                Search tables
              </Label>
              <Input
                id="table-search"
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search by table number..."
              />
            </div>
            <div>
              <Label htmlFor="table-status-filter" className="sr-only">
                Filter by status
              </Label>
              <select
                id="table-status-filter"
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
              <Button type="button" variant="secondary" onClick={loadTables}>
                Retry
              </Button>
            </div>
          ) : null}

          {isLoading ? (
            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-8 text-center text-sm text-[#6B7280]">
              Loading tables...
            </div>
          ) : tables.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#E5E7EB] bg-white p-8 text-center text-sm text-[#6B7280]">
              No tables found. Add a table using the form to generate its
              permanent QR code.
            </div>
          ) : (
            <div className="space-y-3">
              {tables.map((table) => (
                <div
                  key={table.id}
                  className="flex flex-col justify-between gap-4 rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-sm sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-semibold text-[#222222]">
                        {table.tableNumber}
                      </h3>
                      <span
                        className={
                          table.isActive
                            ? "rounded bg-[#F5F5F5] px-2 py-0.5 text-xs font-semibold text-[#222222]"
                            : "rounded bg-[#D80621]/10 px-2 py-0.5 text-xs font-semibold text-[#D80621]"
                        }
                      >
                        {table.isActive ? "Active" : "Inactive"}
                      </span>
                      <span className="rounded border border-[#E5E7EB] bg-white px-2 py-0.5 text-xs font-medium text-[#6B7280]">
                        QR Ready
                      </span>
                    </div>
                    <p className="text-xs text-[#6B7280]">
                      {table.sessionCount}{" "}
                      {table.sessionCount === 1 ? "session" : "sessions"}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="primary"
                      onClick={() => setQrTarget(table)}
                    >
                      View QR
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => startEdit(table)}
                    >
                      Edit
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => handleToggleActive(table)}
                    >
                      {table.isActive ? "Deactivate" : "Activate"}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      className="text-[#D80621] hover:bg-[#D80621]/10 hover:text-[#D80621]"
                      onClick={() => {
                        setDeleteError(null);
                        setDeleteTarget(table);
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

      <TableQrDialog table={qrTarget} onClose={() => setQrTarget(null)} />

      <ConfirmDeleteDialog
        open={Boolean(deleteTarget)}
        title="Delete table"
        description={
          deleteTarget
            ? `Are you sure you want to delete "${deleteTarget.tableNumber}"? Tables with session history cannot be deleted; deactivate them instead.`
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
