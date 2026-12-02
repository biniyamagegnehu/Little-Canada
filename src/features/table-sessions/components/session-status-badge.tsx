import type { OrderStatus, TableSessionStatus } from "@/generated/prisma/enums";

export function SessionStatusBadge({ status }: { status: TableSessionStatus }) {
  const isOpen = status === "OPEN";

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
        isOpen
          ? "border-[#166534]/25 bg-[#166534]/10 text-[#166534]"
          : "border-[#6B7280]/30 bg-[#F5F5F5] text-[#4B5563]"
      }`}
    >
      <span aria-hidden="true" className="text-[10px] leading-none">
        {isOpen ? "●" : "■"}
      </span>
      <span>{isOpen ? "OPEN" : "CLOSED"}</span>
    </span>
  );
}

const ORDER_STATUS_STYLES: Record<
  OrderStatus,
  { badge: string; symbol: string; label: string }
> = {
  RECEIVED: {
    badge: "border-[#92400E]/25 bg-[#FEF3C7] text-[#92400E]",
    symbol: "◔",
    label: "RECEIVED",
  },
  PREPARING: {
    badge: "border-[#1D4ED8]/25 bg-[#DBEAFE] text-[#1E40AF]",
    symbol: "◑",
    label: "PREPARING",
  },
  READY: {
    badge: "border-[#047857]/25 bg-[#D1FAE5] text-[#065F46]",
    symbol: "◕",
    label: "READY",
  },
  SERVED: {
    badge: "border-[#166534]/25 bg-[#166534]/10 text-[#166534]",
    symbol: "✓",
    label: "SERVED",
  },
  CANCELLED: {
    badge: "border-[#D80621]/25 bg-[#D80621]/10 text-[#D80621]",
    symbol: "✕",
    label: "CANCELLED",
  },
};

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const style = ORDER_STATUS_STYLES[status];

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${style.badge}`}
    >
      <span aria-hidden="true">{style.symbol}</span>
      <span>{style.label}</span>
    </span>
  );
}
