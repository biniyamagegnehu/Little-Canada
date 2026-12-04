"use client";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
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
  if (!open) return null;

  const { totalItems, estimatedTotal } = calculateCartEstimate(cart.items);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="order-review-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 sm:items-center sm:p-4"
    >
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-[#E5E7EB] bg-white shadow-xl sm:rounded-2xl">
        <div aria-hidden="true" className="h-1.5 w-full bg-[#D80621]" />
        <div className="space-y-4 p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2
                id="order-review-title"
                className="text-lg font-bold text-[#222222]"
              >
                Review Your Order
              </h2>
              <p className="text-xs text-[#6B7280]">
                {tableNumber} • {totalItems} item(s)
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              aria-label="Close order review"
              className="rounded-lg px-2.5 py-1.5 text-sm font-medium text-[#6B7280] hover:bg-[#F5F5F5] hover:text-[#222222] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D80621]"
            >
              ✕
            </button>
          </div>

          {priceChanges.length > 0 || removedUnavailable.length > 0 ? (
            <div
              role="status"
              className="space-y-1 rounded-xl border border-[#92400E]/30 bg-[#FEF3C7] px-3.5 py-3 text-xs text-[#92400E]"
            >
              <p className="font-semibold">Menu Updated Before Submission</p>
              {priceChanges.map((change) => (
                <p key={change.productId}>
                  • {change.productName} price updated from ${change.oldPrice}{" "}
                  to ${change.newPrice}.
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
              className="rounded-xl border border-[#D80621]/30 bg-[#D80621]/5 px-3.5 py-3 text-sm font-medium text-[#D80621]"
            >
              {errorMessage}
            </div>
          ) : null}

          {cart.items.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#D1D5DB] bg-[#F5F5F5] p-6 text-center text-sm text-[#6B7280]">
              Your cart is empty. Add items from the menu to place an order.
            </div>
          ) : (
            <>
              <ul className="divide-y divide-[#E5E7EB] rounded-xl border border-[#E5E7EB]">
                {cart.items.map((item) => (
                  <li key={item.productId} className="space-y-2 p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-[#222222]">
                          {item.productName}
                        </p>
                        <p className="text-xs text-[#6B7280]">
                          ${item.unitPrice} each
                        </p>
                      </div>
                      <span className="text-sm font-bold text-[#222222]">
                        ${calculateCartItemSubtotal(item)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <div className="inline-flex items-center rounded-lg border border-[#D1D5DB] bg-[#F5F5F5]">
                        <button
                          type="button"
                          disabled={isSubmitting}
                          aria-label={`Decrease quantity of ${item.productName}`}
                          onClick={() =>
                            onUpdateQuantity(item.productId, item.quantity - 1)
                          }
                          className="h-9 w-9 text-base font-semibold text-[#222222] hover:bg-[#E5E7EB] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D80621]"
                        >
                          −
                        </button>
                        <span
                          aria-label={`Quantity of ${item.productName}`}
                          className="min-w-8 text-center text-sm font-semibold text-[#222222]"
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
                          className="h-9 w-9 text-base font-semibold text-[#222222] hover:bg-[#E5E7EB] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D80621]"
                        >
                          +
                        </button>
                      </div>

                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => onRemoveItem(item.productId)}
                        className="text-xs font-medium text-[#D80621] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D80621]"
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
                <textarea
                  id="customer-order-notes"
                  rows={2}
                  maxLength={500}
                  disabled={isSubmitting}
                  value={cart.notes}
                  onChange={(e) => onUpdateNotes(e.target.value)}
                  placeholder="Allergies or preparation notes (max 500 chars)..."
                  className="w-full rounded-lg border border-[#D1D5DB] bg-white px-3 py-2 text-sm text-[#222222] placeholder:text-[#6B7280] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D80621]"
                />
                <p className="text-right text-[11px] text-[#6B7280]">
                  {cart.notes.length}/500
                </p>
              </div>

              <div className="space-y-1.5 rounded-xl border border-[#E5E7EB] bg-[#F5F5F5] p-3.5 text-sm">
                <div className="flex items-center justify-between font-bold text-[#222222]">
                  <span>Estimated Total</span>
                  <span>${estimatedTotal}</span>
                </div>
                <p className="text-xs text-[#6B7280]">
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
      </div>
    </div>
  );
}
