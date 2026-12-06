import { Badge, type BadgeVariant } from "@/components/ui/badge";
import type { PaymentStatus } from "@/generated/prisma/enums";

const PAYMENT_STATUS_STYLES: Record<
  PaymentStatus | "UNPAID",
  { variant: BadgeVariant; symbol: string; label: string }
> = {
  UNPAID: {
    variant: "warning",
    symbol: "○",
    label: "UNPAID",
  },
  PENDING: {
    variant: "info",
    symbol: "◔",
    label: "PENDING",
  },
  PAID: {
    variant: "success",
    symbol: "✓",
    label: "PAID",
  },
  FAILED: {
    variant: "danger",
    symbol: "✕",
    label: "FAILED",
  },
  REFUNDED: {
    variant: "neutral",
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
    <Badge variant={style.variant}>
      <span aria-hidden="true" className="text-[11px] leading-none">
        {style.symbol}
      </span>
      <span>{style.label}</span>
    </Badge>
  );
}
