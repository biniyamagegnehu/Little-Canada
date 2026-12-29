"use client";

import { Badge } from "@/components/ui/badge";
import { formatEtb } from "@/lib/utils/currency";
import { Button } from "@/components/ui/button";
import { formatCustomerDateTime } from "@/features/orders/customer-client";
import type { CustomerOrderDto } from "@/features/orders/types";

interface OrderConfirmationViewProps {
  order: CustomerOrderDto;
  onStartNewOrder: () => void;
  onTrackOrder?: () => void;
}

export function OrderConfirmationView({
  order,
  onStartNewOrder,
  onTrackOrder,
}: OrderConfirmationViewProps) {
  return (
    <section
      aria-labelledby="order-confirmed-title"
      className="mx-auto w-full max-w-xl overflow-hidden rounded-2xl border border-lc-border bg-lc-surface shadow-sm"
    >
      <div aria-hidden="true" className="h-1.5 w-full bg-lc-success" />
      <div className="space-y-5 p-5 sm:p-6">
        <div className="space-y-2 text-center">
          <Badge variant="success">
            <span aria-hidden="true">✓</span>
            <span>Order Sent to Kitchen</span>
          </Badge>
          <h2
            id="order-confirmed-title"
            className="text-2xl font-bold text-lc-text"
          >
            Thank You!
          </h2>
          <p className="text-sm text-lc-text-secondary">
            Your order for <strong className="text-lc-text">{order.tableNumber}</strong>{" "}
            has been received and sent directly to the kitchen.
          </p>
        </div>

        <dl className="grid grid-cols-2 gap-3 rounded-xl border border-lc-border bg-lc-surface-elevated p-4 text-sm">
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-lc-text-secondary">
              Order Reference
            </dt>
            <dd className="mt-0.5 font-mono font-semibold text-lc-text">
              {order.orderNumber}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-lc-text-secondary">
              Table
            </dt>
            <dd className="mt-0.5 font-semibold text-lc-text">
              {order.tableNumber}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-lc-text-secondary">
              Status
            </dt>
            <dd className="mt-0.5 font-semibold text-lc-success">
              {order.status}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-lc-text-secondary">
              Submitted
            </dt>
            <dd className="mt-0.5 font-medium text-lc-text">
              {formatCustomerDateTime(order.createdAt)}
            </dd>
          </div>
        </dl>

        <div className="space-y-2.5">
          <h3 className="text-sm font-semibold text-lc-text">Order Summary</h3>
          <ul className="divide-y divide-lc-border rounded-xl border border-lc-border">
            {order.items.map((item, idx) => (
              <li
                key={`${item.productName}-${idx}`}
                className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
              >
                <div>
                  <p className="font-medium text-lc-text">
                    {item.quantity} × {item.productName}
                  </p>
                  <p className="text-xs text-lc-text-secondary">
                    {formatEtb(item.unitPrice)} each
                  </p>
                </div>
                <span className="font-semibold text-lc-text">
                  {formatEtb(item.lineTotal)}
                </span>
              </li>
            ))}
          </ul>

          {order.notes ? (
            <p className="rounded-lg border border-lc-border bg-lc-surface-elevated px-3.5 py-2.5 text-xs text-lc-text-secondary">
              <strong className="text-lc-text">Notes:</strong> {order.notes}
            </p>
          ) : null}

          <div className="flex items-center justify-between border-t border-lc-border pt-3 text-base font-bold text-lc-text">
            <span>Final Order Total</span>
            <span>{formatEtb(order.totalAmount)}</span>
          </div>
        </div>

        <p className="rounded-xl border border-lc-border bg-lc-surface-elevated px-4 py-3 text-xs text-lc-text-secondary">
          Payment is handled at the café with staff when your visit is complete.
          You can track this order or place another round anytime.
        </p>

        <div className="flex flex-col gap-2.5 sm:flex-row">
          {onTrackOrder ? (
            <Button
              type="button"
              variant="primary"
              className="h-12 flex-1 text-base"
              onClick={onTrackOrder}
            >
              Track Order Status
            </Button>
          ) : null}
          <Button
            type="button"
            variant={onTrackOrder ? "secondary" : "primary"}
            className="h-12 flex-1 text-base"
            onClick={onStartNewOrder}
          >
            Start Another Order
          </Button>
        </div>
      </div>
    </section>
  );
}
