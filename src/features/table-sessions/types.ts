import type {
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  TableSessionStatus,
} from "@/generated/prisma/enums";

export interface SessionStaffSummaryDto {
  id: string;
  name: string;
}

export interface SessionPaymentSummaryDto {
  id: string;
  amount: string;
  method: PaymentMethod;
  status: PaymentStatus;
  reference: string | null;
  paidAt: string | null;
  createdAt: string;
}

export interface SessionOrderSummaryDto {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  notes: string | null;
  itemCount: number;
  createdAt: string;
  servedAt: string | null;
  cancelledAt: string | null;
}

export interface AdminTableSessionSummaryDto {
  id: string;
  tableId: string;
  tableNumber: string;
  tableIsActive: boolean;
  status: TableSessionStatus;
  openedAt: string;
  closedAt: string | null;
  openedBy: SessionStaffSummaryDto | null;
  closedBy: SessionStaffSummaryDto | null;
  orderCount: number;
  payment: SessionPaymentSummaryDto | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminTableSessionDetailDto extends AdminTableSessionSummaryDto {
  orders: SessionOrderSummaryDto[];
}

export interface TableSessionPaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface PaginatedTableSessionsResult {
  items: AdminTableSessionSummaryDto[];
  pagination: TableSessionPaginationMeta;
}
