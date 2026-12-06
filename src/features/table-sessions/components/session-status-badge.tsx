import { Badge, type BadgeVariant } from "@/components/ui/badge";
import type { OrderStatus, TableSessionStatus } from "@/generated/prisma/enums";

export function SessionStatusBadge({ status }: { status: TableSessionStatus }) {
  const isOpen = status === "OPEN";

  return (
    <Badge variant={isOpen ? "success" : "neutral"}>
      <span aria-hidden="true" className="text-[10px] leading-none">
        {isOpen ? "●" : "■"}
      </span>
      <span>{isOpen ? "OPEN" : "CLOSED"}</span>
    </Badge>
  );
}

const ORDER_STATUS_STYLES: Record<
  OrderStatus,
  { variant: BadgeVariant; symbol: string; label: string }
> = {
  RECEIVED: {
    variant: "warning",
    symbol: "◔",
    label: "RECEIVED",
  },
  PREPARING: {
    variant: "info",
    symbol: "◑",
    label: "PREPARING",
  },
  READY: {
    variant: "success",
    symbol: "◕",
    label: "READY",
  },
  SERVED: {
    variant: "success",
    symbol: "✓",
    label: "SERVED",
  },
  CANCELLED: {
    variant: "danger",
    symbol: "✕",
    label: "CANCELLED",
  },
};

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const style = ORDER_STATUS_STYLES[status];

  return (
    <Badge variant={style.variant}>
      <span aria-hidden="true">{style.symbol}</span>
      <span>{style.label}</span>
    </Badge>
  );
}
