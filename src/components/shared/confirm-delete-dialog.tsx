"use client";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";

interface ConfirmDeleteDialogProps {
  open: boolean;
  title: string;
  description: string;
  isDeleting: boolean;
  errorMessage?: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmDeleteDialog({
  open,
  title,
  description,
  isDeleting,
  errorMessage,
  onCancel,
  onConfirm,
}: ConfirmDeleteDialogProps) {
  return (
    <Dialog
      open={open}
      onClose={onCancel}
      titleId="confirm-delete-title"
      maxWidth="md"
      disableClose={isDeleting}
    >
      <div className="space-y-4 p-6">
        <h2
          id="confirm-delete-title"
          className="text-lg font-semibold text-lc-text"
        >
          {title}
        </h2>
        <p className="text-sm text-lc-text-secondary">{description}</p>

        {errorMessage ? (
          <div
            role="alert"
            className="rounded-lg border border-lc-danger-border bg-lc-danger-bg px-3.5 py-2.5 text-sm font-medium text-lc-danger"
          >
            {errorMessage}
          </div>
        ) : null}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="secondary"
            disabled={isDeleting}
            onClick={onCancel}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="primary"
            isLoading={isDeleting}
            onClick={onConfirm}
          >
            {isDeleting ? "Deleting..." : "Confirm delete"}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
