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

export interface CustomerOrderTrackingItemDto {
  productName: string;
  quantity: number;
}

export interface CustomerOrderTrackingDto {
  orderNumber: string;
  tableNumber: string;
  status: OrderStatus;
  items: CustomerOrderTrackingItemDto[];
  totalAmount: string;
  createdAt: string;
  updatedAt: string;
  servedAt: string | null;
  cancelledAt: string | null;
}

export interface KitchenOrderItemDto {
  productName: string;
  quantity: number;
}

export interface KitchenOrderDto {
  id: string;
  orderNumber: string;
  tableNumber: string;
  status: OrderStatus;
  notes: string | null;
  items: KitchenOrderItemDto[];
  createdAt: string;
  updatedAt: string;
  servedAt: string | null;
  cancelledAt: string | null;
}

export interface KitchenOrdersPaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PaginatedKitchenOrdersResult {
  items: KitchenOrderDto[];
  pagination: KitchenOrdersPaginationMeta;
  serverTime: string;
}
