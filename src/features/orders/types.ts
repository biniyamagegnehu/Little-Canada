import type { OrderStatus } from "@/generated/prisma/enums";

export interface CustomerOrderItemDto {
  productName: string;
  quantity: number;
  unitPrice: string;
  lineTotal: string;
}

export interface CustomerOrderDto {
  orderNumber: string;
  tableNumber: string;
  status: OrderStatus;
  notes: string | null;
  items: CustomerOrderItemDto[];
  totalAmount: string;
  createdAt: string;
  trackingToken: string;
}

export interface SubmitCustomerOrderResult {
  order: CustomerOrderDto;
  replayed: boolean;
}
