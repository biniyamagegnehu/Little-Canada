import type { OrderStatus, PaymentMethod } from "@/generated/prisma/enums";

export type ReportPreset = "daily" | "weekly" | "monthly" | "custom";

export interface ReportPeriodDto {
  preset: ReportPreset;
  startDate: string;
  endDate: string;
  endDateInclusive: true;
  dayCount: number;
  timezone: string;
  timezoneSource: "configured" | "default";
  utcStart: string;
  utcEndExclusive: string;
}

export interface RevenueSummaryDto {
  dateBasis: string;
  totalRevenue: string;
  paidPaymentCount: number;
  averagePaymentAmount: string | null;
}

export interface DailyRevenuePointDto {
  date: string;
  paymentCount: number;
  revenue: string;
}

export interface PaymentMethodSummaryDto {
  method: PaymentMethod;
  paymentCount: number;
  totalAmount: string;
  percentageOfRevenue: string;
}

export interface DailyOrderPointDto {
  date: string;
  orderCount: number;
  servedCount: number;
  cancelledCount: number;
}

export interface OrderStatisticsDto {
  dateBasis: string;
  totalOrders: number;
  servedOrders: number;
  cancelledOrders: number;
  byStatus: Record<OrderStatus, number>;
  daily: DailyOrderPointDto[];
}

export interface DailySessionPointDto {
  date: string;
  openedCount: number;
  closedCount: number;
}

export interface TableSessionStatisticsDto {
  periodDateBasis: string;
  openedCount: number;
  closedCount: number;
  currentlyOpenCount: number;
  averageDurationMinutes: number | null;
  daily: DailySessionPointDto[];
}

export interface AdminReportDto {
  period: ReportPeriodDto;
  revenue: RevenueSummaryDto;
  dailyRevenue: DailyRevenuePointDto[];
  paymentMethods: PaymentMethodSummaryDto[];
  orders: OrderStatisticsDto;
  sessions: TableSessionStatisticsDto;
}
