"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { ConfirmDeleteDialog } from "@/components/shared/confirm-delete-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageContainer, PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/spinner";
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

interface TableManagerProps {
  canManageTables?: boolean;
}

export function TableManager({ canManageTables = true }: TableManagerProps) {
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
    <PageContainer className="space-y-6">
      <PageHeader
        eyebrow={canManageTables ? "Floor & QR Management" : "Front of House"}
        title="Tables & QR Codes"
        description={
          canManageTables
            ? "Manage café tables and download their permanent customer QR codes."
            : "View café tables and open their permanent customer QR codes."
        }
        actions={
          canManageTables ? (
            <Button type="button" onClick={startCreate} className="h-10">
              Add Table
            </Button>
          ) : undefined
        }
      />

      {feedback ? (
        <div
          role="status"
          className="rounded-xl border border-lc-success-border bg-lc-success-bg px-4 py-3 text-sm font-medium text-lc-success shadow-xs"
        >
          {feedback}
        </div>
      ) : null}

      <div
        className={
          canManageTables
            ? "grid grid-cols-1 gap-6 lg:grid-cols-3"
            : "grid grid-cols-1 gap-6"
        }
      >
        {/* Create / Edit Table Form (ADMIN only) */}
        {canManageTables ? (
        <form
          onSubmit={handleSubmit}
          noValidate
          className="h-fit space-y-4 rounded-2xl border border-lc-border bg-lc-surface p-5 shadow-sm sm:p-6"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-lc-text">
              {editingTable ? "Edit Table" : "New Table"}
            </h2>
            {editingTable ? (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-medium text-lc-text-secondary hover:text-lc-text focus-visible:outline-2 focus-visible:outline-lc-primary"
              >
                Cancel edit
              </button>
            ) : null}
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
              <p role="alert" className="text-xs font-medium text-lc-danger">
                {fieldErrors.tableNumber}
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
            Table is active
          </label>

          {editingTable ? (
            <p className="rounded-lg border border-lc-border bg-lc-surface-muted px-3 py-2 text-xs text-lc-text-secondary">
              Editing this table preserves its permanent QR identity.
            </p>
          ) : null}

          <Button type="submit" disabled={isSubmitting} className="h-10 w-full">
            {isSubmitting
              ? editingTable
                ? "Saving..."
                : "Creating..."
              : editingTable
                ? "Save Changes"
                : "Create Table"}
          </Button>
        </form>
        ) : null}

        {/* Table List */}
        <div
          className={
            canManageTables ? "space-y-4 lg:col-span-2" : "space-y-4"
          }
        >
          <div className="flex flex-col gap-3 rounded-2xl border border-lc-border bg-lc-surface p-4 shadow-sm sm:flex-row">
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
            <div className="sm:w-44">
              <Label htmlFor="table-status-filter" className="sr-only">
                Filter by status
              </Label>
              <Select
                id="table-status-filter"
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
                onClick={loadTables}
              >
                Retry
              </Button>
            </div>
          ) : null}

          {isLoading ? (
            <div aria-label="Loading tables..." className="space-y-3">
              <Skeleton className="h-24 w-full rounded-2xl" />
              <Skeleton className="h-24 w-full rounded-2xl" />
              <Skeleton className="h-24 w-full rounded-2xl" />
            </div>
          ) : tables.length === 0 ? (
            <EmptyState
              title="No tables found."
              description={
                canManageTables
                  ? "Add a table using the form to generate its permanent QR code."
                  : "No tables are currently available. Ask an administrator to configure tables."
              }
            />
          ) : (
            <div className="space-y-3">
              {tables.map((table) => (
                <div
                  key={table.id}
                  className="flex flex-col justify-between gap-4 rounded-2xl border border-lc-border bg-lc-surface p-5 shadow-sm sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-semibold text-lc-text">
                        {table.tableNumber}
                      </h3>
                      <Badge variant={table.isActive ? "success" : "danger"}>
                        {table.isActive ? "Active" : "Inactive"}
                      </Badge>
                      <Badge variant="info">QR Ready</Badge>
                    </div>
                    <p className="text-xs text-lc-text-secondary">
                      {table.sessionCount}{" "}
                      {table.sessionCount === 1 ? "session" : "sessions"}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      onClick={() => setQrTarget(table)}
                      className="h-9"
                    >
                      View QR
                    </Button>
                    {canManageTables ? (
                      <>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => startEdit(table)}
                          className="h-9"
                        >
                          Edit
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => handleToggleActive(table)}
                          className="h-9"
                        >
                          {table.isActive ? "Deactivate" : "Activate"}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-9 text-lc-danger hover:bg-lc-danger-bg hover:text-lc-danger"
                          onClick={() => {
                            setDeleteError(null);
                            setDeleteTarget(table);
                          }}
                        >
                          Delete
                        </Button>
                      </>
                    ) : null}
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
      </div>

      <TableQrDialog table={qrTarget} onClose={() => setQrTarget(null)} />

      {canManageTables ? (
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
      ) : null}
    </PageContainer>
  );
}
