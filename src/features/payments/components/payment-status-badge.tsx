import type { PaymentStatus } from "@/generated/prisma/enums";

const PAYMENT_STATUS_STYLES: Record<
  PaymentStatus | "UNPAID",
  { badge: string; symbol: string; label: string }
> = {
  UNPAID: {
    badge: "border-[#92400E]/25 bg-[#FEF3C7] text-[#92400E]",
    symbol: "○",
    label: "UNPAID",
  },
  PENDING: {
    badge: "border-[#1D4ED8]/25 bg-[#DBEAFE] text-[#1E40AF]",
    symbol: "◔",
    label: "PENDING",
  },
  PAID: {
    badge: "border-[#166534]/25 bg-[#166534]/10 text-[#166534]",
    symbol: "✓",
    label: "PAID",
  },
  FAILED: {
    badge: "border-[#D80621]/25 bg-[#D80621]/10 text-[#D80621]",
    symbol: "✕",
    label: "FAILED",
  },
  REFUNDED: {
    badge: "border-[#6B7280]/30 bg-[#F5F5F5] text-[#4B5563]",
    symbol: "↺",
    label: "REFUNDED",
  },
};

export function PaymentStatusBadge({
  status,
}: {
  status: PaymentStatus | "UNPAID";
}) {
  const style = PAYMENT_STATUS_STYLES[status];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${style.badge}`}
    >
      <span aria-hidden="true" className="text-[11px] leading-none">
        {style.symbol}
      </span>
      <span>{style.label}</span>
    </span>
  );
}
