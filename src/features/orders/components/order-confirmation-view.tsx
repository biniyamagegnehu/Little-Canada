"use client";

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
      className="mx-auto w-full max-w-xl overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-sm"
    >
      <div aria-hidden="true" className="h-1.5 w-full bg-[#166534]" />
      <div className="space-y-5 p-6">
        <div className="space-y-2 text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#166534]/25 bg-[#166534]/10 px-3 py-1 text-xs font-semibold text-[#166534]">
            <span aria-hidden="true">✓</span>
            <span>Order Sent to Kitchen</span>
          </span>
          <h2
            id="order-confirmed-title"
            className="text-2xl font-bold text-[#222222]"
          >
            Thank You!
          </h2>
          <p className="text-sm text-[#6B7280]">
            Your order for <strong>{order.tableNumber}</strong> has been
            received and sent directly to the kitchen.
          </p>
        </div>

        <dl className="grid grid-cols-2 gap-3 rounded-xl border border-[#E5E7EB] bg-[#F5F5F5] p-4 text-sm">
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-[#6B7280]">
              Order Reference
            </dt>
            <dd className="mt-0.5 font-mono font-semibold text-[#222222]">
              {order.orderNumber}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-[#6B7280]">
              Table
            </dt>
            <dd className="mt-0.5 font-semibold text-[#222222]">
              {order.tableNumber}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-[#6B7280]">
              Status
            </dt>
            <dd className="mt-0.5 font-semibold text-[#166534]">
              {order.status}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-[#6B7280]">
              Submitted
            </dt>
            <dd className="mt-0.5 font-medium text-[#222222]">
              {formatCustomerDateTime(order.createdAt)}
            </dd>
          </div>
        </dl>

        <div className="space-y-2.5">
          <h3 className="text-sm font-semibold text-[#222222]">
            Order Summary
          </h3>
          <ul className="divide-y divide-[#E5E7EB] rounded-xl border border-[#E5E7EB]">
            {order.items.map((item, idx) => (
              <li
                key={`${item.productName}-${idx}`}
                className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
              >
                <div>
                  <p className="font-medium text-[#222222]">
                    {item.quantity} × {item.productName}
                  </p>
                  <p className="text-xs text-[#6B7280]">
                    ${item.unitPrice} each
                  </p>
                </div>
                <span className="font-semibold text-[#222222]">
                  ${item.lineTotal}
                </span>
              </li>
            ))}
          </ul>

          {order.notes ? (
            <p className="rounded-lg bg-[#F5F5F5] px-3.5 py-2.5 text-xs text-[#4B5563]">
              <strong>Notes:</strong> {order.notes}
            </p>
          ) : null}

          <div className="flex items-center justify-between border-t border-[#E5E7EB] pt-3 text-base font-bold text-[#222222]">
            <span>Final Order Total</span>
            <span>${order.totalAmount}</span>
          </div>
        </div>

        <p className="rounded-xl border border-[#E5E7EB] bg-[#F5F5F5] px-4 py-3 text-xs text-[#4B5563]">
          Payment is handled at the café with staff when your visit is complete.
          You can place another order round anytime while your table session is
          open.
        </p>

        <div className="flex flex-col gap-2.5 sm:flex-row">
          {onTrackOrder ? (
            <Button
              type="button"
              variant="secondary"
              className="h-12 flex-1 text-base"
              onClick={onTrackOrder}
            >
              Track Order Status
            </Button>
          ) : null}
          <Button
            type="button"
            variant="primary"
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
