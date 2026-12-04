import "server-only";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import type { OrderStatus, PaymentMethod } from "@/generated/prisma/enums";
import { getPrismaClient } from "@/lib/db/prisma";
import { PAYMENT_METHODS } from "@/features/payments/schemas";
import type { ReportQueryInput } from "@/features/reports/schemas";
import {
  addCalendarDays,
  diffCalendarDaysInclusive,
  enumerateCalendarDates,
  getConfiguredBusinessTimezone,
  getTodayInTimezone,
  resolveBusinessDateRangeUtc,
} from "@/features/reports/timezone";
import type {
  AdminReportDto,
  DailyOrderPointDto,
  DailyRevenuePointDto,
  DailySessionPointDto,
  PaymentMethodSummaryDto,
  ReportPreset,
} from "@/features/reports/types";

const ORDER_STATUSES: readonly OrderStatus[] = [
  "RECEIVED",
  "PREPARING",
  "READY",
  "SERVED",
  "CANCELLED",
];

interface DailyRevenueRow {
  day: string;
  paymentCount: bigint | number;
  revenue: Prisma.Decimal | string;
}

interface PaymentMethodRow {
  method: PaymentMethod;
  paymentCount: bigint | number;
  totalAmount: Prisma.Decimal | string;
}

interface DailyOrderRow {
  day: string;
  status: OrderStatus;
  orderCount: bigint | number;
}

interface DailySessionCountRow {
  day: string;
  sessionCount: bigint | number;
}

interface ClosedSessionAggregateRow {
  closedCount: bigint | number;
  avgDurationMinutes: number | string | null;
}

function toCount(value: bigint | number | null | undefined): number {
  if (typeof value === "bigint") return Number(value);
  if (typeof value === "number") return value;
  return 0;
}

function resolvePeriodDates(
  query: ReportQueryInput,
  timezone: string,
  now: Date,
): {
  preset: ReportPreset;
  startDate: string;
  endDate: string;
} {
  if (query.startDate && query.endDate) {
    return {
      preset: query.preset ?? "custom",
      startDate: query.startDate,
      endDate: query.endDate,
    };
  }

  const today = getTodayInTimezone(timezone, now);
  const preset: ReportPreset = query.preset ?? "daily";

  if (preset === "weekly") {
    return {
      preset: "weekly",
      startDate: addCalendarDays(today, -6),
      endDate: today,
    };
  }

  if (preset === "monthly") {
    return {
      preset: "monthly",
      startDate: `${today.slice(0, 8)}01`,
      endDate: today,
    };
  }

  return {
    preset: "daily",
    startDate: today,
    endDate: today,
  };
}

/**
 * Generates an authoritative admin report for the requested period using
 * database-level aggregations and `Prisma.Decimal` arithmetic.
 */
export async function getAdminReport(
  query: ReportQueryInput,
  prismaClient: PrismaClient = getPrismaClient(),
  now: Date = new Date(),
): Promise<AdminReportDto> {
  const { timezone, timezoneSource } = getConfiguredBusinessTimezone();
  const { preset, startDate, endDate } = resolvePeriodDates(
    query,
    timezone,
    now,
  );
  const dayCount = diffCalendarDaysInclusive(startDate, endDate);
  const { utcStart, utcEndExclusive } = resolveBusinessDateRangeUtc(
    startDate,
    endDate,
    timezone,
  );
  const calendarDates = enumerateCalendarDates(startDate, endDate);

  const [
    dailyRevenueRows,
    methodRows,
    dailyOrderRows,
    dailyOpenedRows,
    dailyClosedRows,
    closedAggregateRows,
    currentlyOpenCount,
  ] = await Promise.all([
    prismaClient.$queryRaw<DailyRevenueRow[]>`
      SELECT
        TO_CHAR(("paidAt" AT TIME ZONE 'UTC' AT TIME ZONE ${timezone}), 'YYYY-MM-DD') AS "day",
        COUNT(*)::bigint AS "paymentCount",
        COALESCE(SUM("amount"), 0) AS "revenue"
      FROM "payments"
      WHERE "status" = 'PAID'
        AND "paidAt" IS NOT NULL
        AND "paidAt" >= ${utcStart}
        AND "paidAt" < ${utcEndExclusive}
      GROUP BY 1
      ORDER BY 1 ASC
    `,
    prismaClient.$queryRaw<PaymentMethodRow[]>`
      SELECT
        "method",
        COUNT(*)::bigint AS "paymentCount",
        COALESCE(SUM("amount"), 0) AS "totalAmount"
      FROM "payments"
      WHERE "status" = 'PAID'
        AND "paidAt" IS NOT NULL
        AND "paidAt" >= ${utcStart}
        AND "paidAt" < ${utcEndExclusive}
      GROUP BY "method"
    `,
    prismaClient.$queryRaw<DailyOrderRow[]>`
      SELECT
        TO_CHAR(("createdAt" AT TIME ZONE 'UTC' AT TIME ZONE ${timezone}), 'YYYY-MM-DD') AS "day",
        "status",
        COUNT(*)::bigint AS "orderCount"
      FROM "orders"
      WHERE "createdAt" >= ${utcStart}
        AND "createdAt" < ${utcEndExclusive}
      GROUP BY 1, "status"
      ORDER BY 1 ASC
    `,
    prismaClient.$queryRaw<DailySessionCountRow[]>`
      SELECT
        TO_CHAR(("openedAt" AT TIME ZONE 'UTC' AT TIME ZONE ${timezone}), 'YYYY-MM-DD') AS "day",
        COUNT(*)::bigint AS "sessionCount"
      FROM "table_sessions"
      WHERE "openedAt" >= ${utcStart}
        AND "openedAt" < ${utcEndExclusive}
      GROUP BY 1
      ORDER BY 1 ASC
    `,
    prismaClient.$queryRaw<DailySessionCountRow[]>`
      SELECT
        TO_CHAR(("closedAt" AT TIME ZONE 'UTC' AT TIME ZONE ${timezone}), 'YYYY-MM-DD') AS "day",
        COUNT(*)::bigint AS "sessionCount"
      FROM "table_sessions"
      WHERE "status" = 'CLOSED'
        AND "closedAt" IS NOT NULL
        AND "closedAt" >= ${utcStart}
        AND "closedAt" < ${utcEndExclusive}
      GROUP BY 1
      ORDER BY 1 ASC
    `,
    prismaClient.$queryRaw<ClosedSessionAggregateRow[]>`
      SELECT
        COUNT(*)::bigint AS "closedCount",
        AVG(EXTRACT(EPOCH FROM ("closedAt" - "openedAt")) / 60.0) AS "avgDurationMinutes"
      FROM "table_sessions"
      WHERE "status" = 'CLOSED'
        AND "closedAt" IS NOT NULL
        AND "closedAt" >= ${utcStart}
        AND "closedAt" < ${utcEndExclusive}
    `,
    prismaClient.tableSession.count({
      where: { status: "OPEN" },
    }),
  ]);

  // 1. Revenue & Daily Revenue
  const dailyRevenueMap = new Map<
    string,
    { paymentCount: number; revenue: Prisma.Decimal }
  >();
  let totalRevenueDecimal = new Prisma.Decimal(0);
  let paidPaymentCount = 0;

  for (const row of dailyRevenueRows) {
    const count = toCount(row.paymentCount);
    const revenue = new Prisma.Decimal(row.revenue);
    dailyRevenueMap.set(row.day, { paymentCount: count, revenue });
    paidPaymentCount += count;
    totalRevenueDecimal = totalRevenueDecimal.add(revenue);
  }

  const dailyRevenue: DailyRevenuePointDto[] = calendarDates.map((date) => {
    const found = dailyRevenueMap.get(date);
    return {
      date,
      paymentCount: found?.paymentCount ?? 0,
      revenue: (found?.revenue ?? new Prisma.Decimal(0)).toFixed(2),
    };
  });

  const averagePaymentAmount =
    paidPaymentCount > 0
      ? totalRevenueDecimal
          .div(paidPaymentCount)
          .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP)
          .toFixed(2)
      : null;

  // 2. Payment-Method Breakdown
  const methodMap = new Map<
    PaymentMethod,
    { paymentCount: number; totalAmount: Prisma.Decimal }
  >();
  for (const row of methodRows) {
    methodMap.set(row.method, {
      paymentCount: toCount(row.paymentCount),
      totalAmount: new Prisma.Decimal(row.totalAmount),
    });
  }

  const paymentMethods: PaymentMethodSummaryDto[] = PAYMENT_METHODS.map(
    (method) => {
      const found = methodMap.get(method);
      const count = found?.paymentCount ?? 0;
      const amount = found?.totalAmount ?? new Prisma.Decimal(0);
      const percentage = totalRevenueDecimal.gt(0)
        ? amount
            .div(totalRevenueDecimal)
            .mul(100)
            .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP)
            .toFixed(2)
        : "0.00";

      return {
        method,
        paymentCount: count,
        totalAmount: amount.toFixed(2),
        percentageOfRevenue: percentage,
      };
    },
  );

  // 3. Order Statistics
  const byStatus: Record<OrderStatus, number> = {
    RECEIVED: 0,
    PREPARING: 0,
    READY: 0,
    SERVED: 0,
    CANCELLED: 0,
  };
  const dailyOrdersMap = new Map<
    string,
    { orderCount: number; servedCount: number; cancelledCount: number }
  >();

  let totalOrders = 0;
  for (const row of dailyOrderRows) {
    const count = toCount(row.orderCount);
    if (ORDER_STATUSES.includes(row.status)) {
      byStatus[row.status] += count;
    }
    totalOrders += count;

    const current = dailyOrdersMap.get(row.day) ?? {
      orderCount: 0,
      servedCount: 0,
      cancelledCount: 0,
    };
    current.orderCount += count;
    if (row.status === "SERVED") {
      current.servedCount += count;
    } else if (row.status === "CANCELLED") {
      current.cancelledCount += count;
    }
    dailyOrdersMap.set(row.day, current);
  }

  const dailyOrders: DailyOrderPointDto[] = calendarDates.map((date) => {
    const found = dailyOrdersMap.get(date);
    return {
      date,
      orderCount: found?.orderCount ?? 0,
      servedCount: found?.servedCount ?? 0,
      cancelledCount: found?.cancelledCount ?? 0,
    };
  });

  // 4. Table-Session Statistics
  const openedMap = new Map<string, number>();
  let openedCount = 0;
  for (const row of dailyOpenedRows) {
    const count = toCount(row.sessionCount);
    openedMap.set(row.day, count);
    openedCount += count;
  }

  const closedMap = new Map<string, number>();
  for (const row of dailyClosedRows) {
    closedMap.set(row.day, toCount(row.sessionCount));
  }

  const closedAggregate = closedAggregateRows[0];
  const closedCount = toCount(closedAggregate?.closedCount);
  const rawAvgDuration = closedAggregate?.avgDurationMinutes;
  const averageDurationMinutes =
    closedCount > 0 && rawAvgDuration !== null && rawAvgDuration !== undefined
      ? Number(Number(rawAvgDuration).toFixed(2))
      : null;

  const dailySessions: DailySessionPointDto[] = calendarDates.map((date) => ({
    date,
    openedCount: openedMap.get(date) ?? 0,
    closedCount: closedMap.get(date) ?? 0,
  }));

  return {
    period: {
      preset,
      startDate,
      endDate,
      endDateInclusive: true,
      dayCount,
      timezone,
      timezoneSource,
      utcStart: utcStart.toISOString(),
      utcEndExclusive: utcEndExclusive.toISOString(),
    },
    revenue: {
      dateBasis: "Payment.paidAt (PAID payments only)",
      totalRevenue: totalRevenueDecimal.toFixed(2),
      paidPaymentCount,
      averagePaymentAmount,
    },
    dailyRevenue,
    paymentMethods,
    orders: {
      dateBasis:
        "Order.createdAt (order volume only; does not represent paid revenue)",
      totalOrders,
      servedOrders: byStatus.SERVED,
      cancelledOrders: byStatus.CANCELLED,
      byStatus,
      daily: dailyOrders,
    },
    sessions: {
      periodDateBasis:
        "TableSession.openedAt (openedCount) and TableSession.closedAt (closedCount, averageDurationMinutes); currentlyOpenCount is a live current-state metric",
      openedCount,
      closedCount,
      currentlyOpenCount,
      averageDurationMinutes,
      daily: dailySessions,
    },
  };
}
