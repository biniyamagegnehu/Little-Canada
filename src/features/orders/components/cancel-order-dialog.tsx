"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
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

  if (!open || !order) return null;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;
    const trimmed = reason.trim();
    onConfirm(trimmed.length > 0 ? trimmed : undefined);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cancel-order-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-lg">
        <div aria-hidden="true" className="h-1.5 w-full bg-[#D80621]" />
        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          <div>
            <h2
              id="cancel-order-title"
              className="text-lg font-bold text-[#222222]"
            >
              Cancel Order {order.orderNumber}?
            </h2>
            <p className="mt-1 text-sm text-[#6B7280]">
              {order.tableNumber} • Cancelling an order is final and cannot be
              reopened.
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cancel-order-reason">
              Cancellation Reason (Optional)
            </Label>
            <textarea
              id="cancel-order-reason"
              rows={2}
              maxLength={300}
              disabled={isSubmitting}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g., Out of ingredient, customer requested..."
              className="w-full rounded-lg border border-[#D1D5DB] bg-white px-3 py-2 text-sm text-[#222222] placeholder:text-[#6B7280] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D80621]"
            />
            <p className="text-right text-[11px] text-[#6B7280]">
              {reason.length}/300
            </p>
          </div>

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="secondary"
              disabled={isSubmitting}
              onClick={() => {
                setReason("");
                onCancel();
              }}
            >
              Keep Order
            </Button>
            <Button type="submit" variant="primary" disabled={isSubmitting}>
              {isSubmitting ? "Cancelling..." : "Confirm Cancel Order"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
