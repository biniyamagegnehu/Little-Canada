import type {
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  TableSessionStatus,
} from "@/generated/prisma/enums";

export interface PaymentStaffSummaryDto {
  id: string;
  name: string;
}

export interface RecordedPaymentDto {
  id: string;
  tableSessionId: string;
  amount: string;
  method: PaymentMethod;
  status: PaymentStatus;
  reference: string | null;
  recordedBy: PaymentStaffSummaryDto;
  paidAt: string | null;
  createdAt: string;
}

export interface BillOrderItemDto {
  id: string;
  productName: string;
  quantity: number;
  unitPrice: string;
  lineTotal: string;
}

export interface BillOrderDto {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  notes: string | null;
  itemCount: number;
  totalAmount: string;
  includedInBill: boolean;
  items: BillOrderItemDto[];
  createdAt: string;
  servedAt: string | null;
  cancelledAt: string | null;
}

export interface SessionBillSummaryDto {
  tableSessionId: string;
  tableId: string;
  tableNumber: string;
  tableIsActive: boolean;
  sessionStatus: TableSessionStatus;
  openedAt: string;
  closedAt: string | null;
  orders: BillOrderDto[];
  payableOrderCount: number;
  cancelledOrderCount: number;
  unfinishedOrderCount: number;
  totalAmountDue: string;
  paymentStatus: PaymentStatus | "UNPAID";
  canRecordPayment: boolean;
  canCloseSession: boolean;
  payment: RecordedPaymentDto | null;
}

export interface RecordSessionPaymentResult {
  payment: RecordedPaymentDto;
  bill: SessionBillSummaryDto;
  replayed: boolean;
}
