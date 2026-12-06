"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import {
  fetchAdminTableSessions,
  filterAvailableTablesForSession,
  openAdminTableSession,
  validateOpenSessionForm,
} from "@/features/table-sessions/session-client";
import type { AdminTableSessionSummaryDto } from "@/features/table-sessions/types";
import { fetchAdminTables } from "@/features/tables/table-client";
import type { AdminTableDto } from "@/features/tables/types";

interface OpenSessionDialogProps {
  open: boolean;
  onClose: () => void;
  onSuccess: (session: AdminTableSessionSummaryDto) => void;
}

export function OpenSessionDialog({
  open,
  onClose,
  onSuccess,
}: OpenSessionDialogProps) {
  const [availableTables, setAvailableTables] = useState<AdminTableDto[]>([]);
  const [selectedTableId, setSelectedTableId] = useState("");
  const [isLoadingOptions, setIsLoadingOptions] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;

    let cancelled = false;

    void (async () => {
      await Promise.resolve();
      if (cancelled) return;
      setIsLoadingOptions(true);
      setLoadError(null);
      setFieldError(null);
      setSubmitError(null);

      const [tablesRes, openSessionsRes] = await Promise.all([
        fetchAdminTables({ isActive: "true", page: 1, pageSize: 100 }),
        fetchAdminTableSessions({ status: "OPEN", page: 1, pageSize: 100 }),
      ]);

      if (cancelled) return;

      if (!tablesRes.ok) {
        setLoadError(tablesRes.message);
        setAvailableTables([]);
        setIsLoadingOptions(false);
        return;
      }

      const openSessions = openSessionsRes.ok ? openSessionsRes.data.items : [];
      const eligible = filterAvailableTablesForSession(
        tablesRes.data.items,
        openSessions,
      );

      setAvailableTables(eligible);
      setSelectedTableId((current) =>
        eligible.some((t) => t.id === current) ? current : (eligible[0]?.id ?? ""),
      );
      if (!openSessionsRes.ok) {
        setLoadError(
          "Could not verify currently open sessions. Backend validation will still prevent duplicate open sessions.",
        );
      }
      setIsLoadingOptions(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [open]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;

    setFieldError(null);
    setSubmitError(null);

    const validation = validateOpenSessionForm({ tableId: selectedTableId });
    if (!validation.valid) {
      setFieldError(validation.fieldErrors.tableId ?? "Please select a table.");
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await openAdminTableSession(validation.data);
      if (!result.ok) {
        if (result.fieldErrors?.tableId) {
          setFieldError(result.fieldErrors.tableId);
        }
        setSubmitError(result.message);
        return;
      }

      onSuccess(result.data);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      titleId="open-session-title"
      maxWidth="md"
      disableClose={isSubmitting}
    >
      <form onSubmit={handleSubmit} className="space-y-4 p-5 sm:p-6" noValidate>
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="open-session-title"
              className="text-lg font-semibold text-lc-text"
            >
              Open Table Session
            </h2>
            <p className="mt-1 text-sm text-lc-text-secondary">
              Select an active, unoccupied table to start a dining visit.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close open session dialog"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-sm font-medium text-lc-text-secondary hover:bg-lc-surface-muted hover:text-lc-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary disabled:opacity-50"
          >
            ✕
          </button>
        </div>

        {loadError ? (
          <div
            role="alert"
            className="rounded-lg border border-lc-danger-border bg-lc-danger-bg px-3.5 py-2.5 text-sm font-medium text-lc-danger"
          >
            {loadError}
          </div>
        ) : null}

        {submitError ? (
          <div
            role="alert"
            className="rounded-lg border border-lc-danger-border bg-lc-danger-bg px-3.5 py-2.5 text-sm font-medium text-lc-danger"
          >
            {submitError}
          </div>
        ) : null}

        {isLoadingOptions ? (
          <div className="rounded-xl border border-lc-border bg-lc-surface-muted p-4 text-sm text-lc-text-secondary">
            Loading available active tables...
          </div>
        ) : availableTables.length === 0 ? (
          <div className="rounded-xl border border-dashed border-lc-border bg-lc-surface-muted p-4 text-sm text-lc-text-secondary">
            No active tables are currently available. All active tables either
            already have an open session or no active tables exist.
          </div>
        ) : (
          <div className="space-y-1.5">
            <Label htmlFor="open-session-table">Available Table</Label>
            <Select
              id="open-session-table"
              name="tableId"
              value={selectedTableId}
              onChange={(e) => {
                setSelectedTableId(e.target.value);
                setFieldError(null);
                setSubmitError(null);
              }}
              disabled={isSubmitting}
              aria-invalid={Boolean(fieldError)}
            >
              {availableTables.map((table) => (
                <option key={table.id} value={table.id}>
                  {table.tableNumber}
                </option>
              ))}
            </Select>
            {fieldError ? (
              <p role="alert" className="text-xs font-medium text-lc-danger">
                {fieldError}
              </p>
            ) : (
              <p className="text-xs text-lc-text-secondary">
                Only active tables without an open session are shown.
              </p>
            )}
          </div>
        )}

        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="secondary"
            disabled={isSubmitting}
            onClick={onClose}
            className="h-11 sm:h-10"
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={
              isSubmitting ||
              isLoadingOptions ||
              availableTables.length === 0
            }
            className="h-11 sm:h-10"
          >
            {isSubmitting ? "Opening Session..." : "Open Session"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
