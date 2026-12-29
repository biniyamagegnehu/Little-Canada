"use client";

import { formatEtb } from "@/lib/utils/currency";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  calculateCartEstimate,
  calculateCartItemSubtotal,
  type CartPriceChange,
  type CartState,
} from "@/features/orders/customer-client";

interface OrderReviewDialogProps {
  open: boolean;
  tableNumber: string;
  cart: CartState;
  isSubmitting: boolean;
  errorMessage: string | null;
  priceChanges: CartPriceChange[];
  removedUnavailable: string[];
  onClose: () => void;
  onUpdateQuantity: (productId: string, nextQuantity: number) => void;
  onRemoveItem: (productId: string) => void;
  onUpdateNotes: (notes: string) => void;
  onSubmitOrder: () => void;
}

export function OrderReviewDialog({
  open,
  tableNumber,
  cart,
  isSubmitting,
  errorMessage,
  priceChanges,
  removedUnavailable,
  onClose,
  onUpdateQuantity,
  onRemoveItem,
  onUpdateNotes,
  onSubmitOrder,
}: OrderReviewDialogProps) {
  const { totalItems, estimatedTotal } = calculateCartEstimate(cart.items);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      titleId="order-review-title"
      variant="sheet"
      maxWidth="lg"
      disableClose={isSubmitting}
    >
      <div className="space-y-4 p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="order-review-title"
              className="text-lg font-bold text-lc-text"
            >
              Review Your Order
            </h2>
            <p className="text-xs text-lc-text-secondary">
              {tableNumber} • {totalItems} item(s)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close order review"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-sm font-medium text-lc-text-secondary transition-colors hover:bg-lc-surface-elevated hover:text-lc-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary disabled:opacity-50"
          >
            ✕
          </button>
        </div>

        {priceChanges.length > 0 || removedUnavailable.length > 0 ? (
          <div
            role="status"
            className="space-y-1 rounded-xl border border-lc-warning/30 bg-lc-warning-bg px-3.5 py-3 text-xs text-lc-warning"
          >
            <p className="font-semibold">Menu Updated Before Submission</p>
            {priceChanges.map((change) => (
              <p key={change.productId}>
                • {change.productName} price updated from {formatEtb(change.oldPrice)} to{" "}
                {formatEtb(change.newPrice)}.
              </p>
            ))}
            {removedUnavailable.length > 0 ? (
              <p>
                • Removed unavailable item(s):{" "}
                {removedUnavailable.join(", ")}.
              </p>
            ) : null}
            <p>Please review the updated total and submit again to confirm.</p>
          </div>
        ) : null}

        {errorMessage ? (
          <div
            role="alert"
            className="rounded-xl border border-lc-danger-border bg-lc-danger-bg px-3.5 py-3 text-sm font-medium text-lc-danger"
          >
            {errorMessage}
          </div>
        ) : null}

        {cart.items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-lc-border bg-lc-surface-elevated p-6 text-center text-sm text-lc-text-secondary">
            Your cart is empty. Add items from the menu to place an order.
          </div>
        ) : (
          <>
            <ul className="divide-y divide-lc-border rounded-xl border border-lc-border bg-lc-surface">
              {cart.items.map((item) => (
                <li key={item.productId} className="space-y-2 p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-lc-text">
                        {item.productName}
                      </p>
                      <p className="text-xs text-lc-text-secondary">
                        {formatEtb(item.unitPrice)} each
                      </p>
                    </div>
                    <span className="text-sm font-bold text-lc-text">
                      {formatEtb(calculateCartItemSubtotal(item))}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div className="inline-flex items-center rounded-lg border border-lc-border bg-lc-surface-elevated">
                      <button
                        type="button"
                        disabled={isSubmitting}
                        aria-label={`Decrease quantity of ${item.productName}`}
                        onClick={() =>
                          onUpdateQuantity(item.productId, item.quantity - 1)
                        }
                        className="h-9 w-10 rounded-l-lg text-base font-semibold text-lc-text transition-colors hover:bg-lc-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary disabled:opacity-50"
                      >
                        −
                      </button>
                      <span
                        aria-label={`Quantity of ${item.productName}`}
                        className="min-w-8 text-center text-sm font-semibold text-lc-text"
                      >
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        disabled={isSubmitting}
                        aria-label={`Increase quantity of ${item.productName}`}
                        onClick={() =>
                          onUpdateQuantity(item.productId, item.quantity + 1)
                        }
                        className="h-9 w-10 rounded-r-lg text-base font-semibold text-lc-text transition-colors hover:bg-lc-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary disabled:opacity-50"
                      >
                        +
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => onRemoveItem(item.productId)}
                      className="rounded px-2 py-1 text-xs font-medium text-lc-danger hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary disabled:opacity-50"
                    >
                      Remove
                    </button>
                  </div>
                </li>
              ))}
            </ul>

            <div className="space-y-1.5">
              <Label htmlFor="customer-order-notes">
                Order Notes (Optional)
              </Label>
              <Textarea
                id="customer-order-notes"
                rows={2}
                maxLength={500}
                disabled={isSubmitting}
                value={cart.notes}
                onChange={(e) => onUpdateNotes(e.target.value)}
                placeholder="Allergies or preparation notes (max 500 chars)..."
              />
              <p className="text-right text-[11px] text-lc-text-secondary">
                {cart.notes.length}/500
              </p>
            </div>

            <div className="space-y-1.5 rounded-xl border border-lc-border bg-lc-surface-elevated p-3.5 text-sm">
              <div className="flex items-center justify-between font-bold text-lc-text">
                <span>Estimated Total</span>
                <span>{formatEtb(estimatedTotal)}</span>
              </div>
              <p className="text-xs text-lc-text-secondary">
                Your order will be sent directly to the kitchen. Payment is
                handled at the café — no online payment is collected here.
              </p>
            </div>
          </>
        )}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="secondary"
            disabled={isSubmitting}
            onClick={onClose}
            className="h-11 sm:h-10"
          >
            Back to Menu
          </Button>
          <Button
            type="button"
            variant="primary"
            disabled={isSubmitting || cart.items.length === 0}
            onClick={onSubmitOrder}
            className="h-11 sm:h-10"
          >
            {isSubmitting ? "Submitting Order..." : "Submit Order"}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
