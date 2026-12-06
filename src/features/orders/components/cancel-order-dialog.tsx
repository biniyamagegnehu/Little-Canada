"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { KitchenOrderDto } from "@/features/orders/types";

interface CancelOrderDialogProps {
  order: KitchenOrderDto | null;
  open: boolean;
  isSubmitting: boolean;
  onCancel: () => void;
  onConfirm: (reason?: string) => void;
}

export function CancelOrderDialog({
  order,
  open,
  isSubmitting,
  onCancel,
  onConfirm,
}: CancelOrderDialogProps) {
  const [reason, setReason] = useState("");

  function handleClose() {
    setReason("");
    onCancel();
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;
    const trimmed = reason.trim();
    onConfirm(trimmed.length > 0 ? trimmed : undefined);
  }

  return (
    <Dialog
      open={open && Boolean(order)}
      onClose={handleClose}
      titleId="cancel-order-title"
      maxWidth="md"
      disableClose={isSubmitting}
    >
      {order ? (
        <form onSubmit={handleSubmit} className="space-y-4 p-5 sm:p-6">
          <div>
            <h2
              id="cancel-order-title"
              className="text-lg font-bold text-lc-text"
            >
              Cancel Order {order.orderNumber}?
            </h2>
            <p className="mt-1 text-sm text-lc-text-secondary">
              {order.tableNumber} • Cancelling an order is final and cannot be
              reopened.
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cancel-order-reason">
              Cancellation Reason (Optional)
            </Label>
            <Textarea
              id="cancel-order-reason"
              rows={2}
              maxLength={300}
              disabled={isSubmitting}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g., Out of ingredient, customer requested..."
            />
            <p className="text-right text-[11px] text-lc-text-secondary">
              {reason.length}/300
            </p>
          </div>

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="secondary"
              disabled={isSubmitting}
              onClick={handleClose}
              className="h-11 sm:h-10"
            >
              Keep Order
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={isSubmitting}
              className="h-11 sm:h-10"
            >
              {isSubmitting ? "Cancelling..." : "Confirm Cancel Order"}
            </Button>
          </div>
        </form>
      ) : null}
    </Dialog>
  );
}
