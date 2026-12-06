"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageContainer, PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/spinner";
import {
  fetchKitchenOrders,
  formatOrderTimestamp,
} from "@/features/orders/tracking-kitchen-client";
import type { PaginatedKitchenOrdersResult } from "@/features/orders/types";
import { PaymentStatusBadge } from "@/features/payments/components/payment-status-badge";
import { formatPaymentMethodLabel } from "@/features/payments/payment-client";
import {
  fetchAdminReport,
  formatReportCurrency,
} from "@/features/reports/reports-client";
import type { AdminReportDto } from "@/features/reports/types";
import {
  OrderStatusBadge,
  SessionStatusBadge,
} from "@/features/table-sessions/components/session-status-badge";
import {
  fetchAdminTableSessions,
  formatSessionDateTime,
} from "@/features/table-sessions/session-client";
import type { PaginatedTableSessionsResult } from "@/features/table-sessions/types";

export interface AdminDashboardData {
  report: AdminReportDto;
  activeOrders: PaginatedKitchenOrdersResult;
  openSessions: PaginatedTableSessionsResult;
}

interface AdminDashboardOverviewProps {
  staffName: string;
  initialData?: AdminDashboardData | null;
  initialError?: string | null;
}

const QUICK_LINKS = [
  {
    href: "/admin/table-sessions",
    label: "Table Sessions & Payments",
    description: "Open tables, review bills, and record payments",
  },
  {
    href: "/admin/menu",
    label: "Menu Management",
    description: "Update categories, prices, and availability",
  },
  {
    href: "/admin/tables",
    label: "Tables & QR",
    description: "Manage tables and print QR codes",
  },
  {
    href: "/admin/reports",
    label: "Sales Reports",
    description: "Explore daily, weekly, and custom analytics",
  },
  {
    href: "/kitchen",
    label: "Kitchen Queue",
    description: "Monitor live order preparation",
  },
] as const;

export function AdminDashboardOverview({
  staffName,
  initialData = null,
  initialError = null,
}: AdminDashboardOverviewProps) {
  const [data, setData] = useState<AdminDashboardData | null>(initialData);
  const [isLoading, setIsLoading] = useState(!initialData && !initialError);
  const [errorMessage, setErrorMessage] = useState<string | null>(initialError);

  const loadDashboard = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);

    const [reportRes, ordersRes, sessionsRes] = await Promise.all([
      fetchAdminReport({ preset: "daily" }),
      fetchKitchenOrders({ status: "ACTIVE", sort: "desc", page: 1, limit: 5 }),
      fetchAdminTableSessions({
        status: "OPEN",
        sortOrder: "desc",
        page: 1,
        pageSize: 5,
      }),
    ]);

    if (!reportRes.ok) {
      setErrorMessage(reportRes.message);
      setIsLoading(false);
      return;
    }

    if (!ordersRes.ok) {
      setErrorMessage(ordersRes.message);
      setIsLoading(false);
      return;
    }

    if (!sessionsRes.ok) {
      setErrorMessage(sessionsRes.message);
      setIsLoading(false);
      return;
    }

    setData({
      report: reportRes.data,
      activeOrders: ordersRes.data,
      openSessions: sessionsRes.data,
    });
    setErrorMessage(null);
    setIsLoading(false);
  }, []);

  useEffect(() => {
    if (initialData || initialError) return;
    const timer = setTimeout(() => {
      void loadDashboard();
    }, 0);
    return () => clearTimeout(timer);
  }, [initialData, initialError, loadDashboard]);

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Administration"
        title="Admin Overview"
        description={`Welcome back, ${staffName}. Live operational snapshot for today (${data?.report.period.timezone ?? "business timezone"}).`}
        actions={
          <>
            <Button
              type="button"
              variant="secondary"
              disabled={isLoading}
              isLoading={isLoading}
              onClick={() => void loadDashboard()}
            >
              {isLoading ? "Refreshing..." : "Refresh"}
            </Button>
            <Link
              href="/admin/reports"
              className="inline-flex items-center justify-center rounded-lg bg-lc-primary px-4 py-2.5 text-sm font-semibold text-lc-primary-foreground shadow-xs transition-colors hover:bg-lc-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary"
            >
              View Full Reports
            </Link>
          </>
        }
      />

      {errorMessage ? (
        <div
          role="alert"
          className="flex flex-col justify-between gap-3 rounded-xl border border-lc-danger-border bg-lc-danger-bg px-4 py-3 text-sm text-lc-danger sm:flex-row sm:items-center"
        >
          <span className="font-medium">{errorMessage}</span>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => void loadDashboard()}
          >
            Retry
          </Button>
        </div>
      ) : null}

      {/* Summary KPI Cards */}
      {isLoading && !data ? (
        <div
          aria-busy="true"
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
        >
          {[1, 2, 3, 4].map((item) => (
            <Skeleton key={item} className="h-32 w-full rounded-2xl" />
          ))}
        </div>
      ) : data ? (
        <>
          <section
            aria-label="Today's key metrics"
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            <Card>
              <CardContent className="p-5">
                <p className="text-xs font-semibold uppercase tracking-wide text-lc-text-secondary">
                  Today&apos;s Revenue
                </p>
                <p className="mt-2 text-3xl font-bold tracking-tight text-lc-text">
                  {formatReportCurrency(data.report.revenue.totalRevenue)}
                </p>
                <p className="mt-1 text-xs text-lc-text-secondary">
                  {data.report.revenue.paidPaymentCount} PAID payment(s)
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5">
                <p className="text-xs font-semibold uppercase tracking-wide text-lc-text-secondary">
                  Today&apos;s Orders
                </p>
                <p className="mt-2 text-3xl font-bold tracking-tight text-lc-text">
                  {data.report.orders.totalOrders}
                </p>
                <p className="mt-1 text-xs text-lc-text-secondary">
                  {data.report.orders.servedOrders} served •{" "}
                  {data.report.orders.cancelledOrders} cancelled
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5">
                <p className="text-xs font-semibold uppercase tracking-wide text-lc-text-secondary">
                  Active Table Sessions
                </p>
                <p className="mt-2 text-3xl font-bold tracking-tight text-lc-text">
                  {data.report.sessions.currentlyOpenCount}
                </p>
                <p className="mt-1 text-xs text-lc-text-secondary">
                  {data.report.sessions.openedCount} opened today •{" "}
                  {data.report.sessions.closedCount} closed
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5">
                <p className="text-xs font-semibold uppercase tracking-wide text-lc-text-secondary">
                  Orders in Kitchen
                </p>
                <p className="mt-2 text-3xl font-bold tracking-tight text-lc-primary">
                  {data.activeOrders.pagination.total}
                </p>
                <p className="mt-1 text-xs text-lc-text-secondary">
                  RECEIVED, PREPARING, or READY
                </p>
              </CardContent>
            </Card>
          </section>

          {/* Quick Navigation */}
          <section aria-label="Quick navigation" className="space-y-3">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-lc-text-secondary">
              Quick Actions
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {QUICK_LINKS.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="group rounded-2xl border border-lc-border bg-lc-surface p-4 shadow-xs transition-colors hover:border-lc-primary/50 hover:bg-lc-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary"
                >
                  <p className="text-sm font-semibold text-lc-text group-hover:text-lc-primary">
                    {item.label}
                  </p>
                  <p className="mt-1 text-xs text-lc-text-secondary">
                    {item.description}
                  </p>
                </Link>
              ))}
            </div>
          </section>

          {/* Active Orders & Open Sessions */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            {/* Active Kitchen Orders */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-2">
                <div>
                  <CardTitle>Active Kitchen Orders</CardTitle>
                  <CardDescription>
                    Most recent orders currently in progress
                  </CardDescription>
                </div>
                <Link
                  href="/kitchen"
                  className="text-xs font-semibold text-lc-primary hover:underline"
                >
                  Open Kitchen →
                </Link>
              </CardHeader>
              <CardContent>
                {data.activeOrders.items.length === 0 ? (
                  <EmptyState
                    title="No active kitchen orders"
                    description="All orders are currently served or cancelled."
                  />
                ) : (
                  <div className="divide-y divide-lc-border">
                    {data.activeOrders.items.map((order) => (
                      <div
                        key={order.id}
                        className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0"
                      >
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-lc-text">
                              {order.orderNumber}
                            </span>
                            <Badge variant="neutral">{order.tableNumber}</Badge>
                          </div>
                          <p className="text-xs text-lc-text-secondary">
                            {order.items.length} line item(s) •{" "}
                            {formatOrderTimestamp(order.createdAt)}
                          </p>
                        </div>
                        <OrderStatusBadge status={order.status} />
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Open Table Sessions */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-2">
                <div>
                  <CardTitle>Active Table Sessions</CardTitle>
                  <CardDescription>
                    Currently seated tables and payment status
                  </CardDescription>
                </div>
                <Link
                  href="/admin/table-sessions"
                  className="text-xs font-semibold text-lc-primary hover:underline"
                >
                  Manage Sessions →
                </Link>
              </CardHeader>
              <CardContent>
                {data.openSessions.items.length === 0 ? (
                  <EmptyState
                    title="No active table sessions"
                    description="Open a session when guests are seated at a table."
                  />
                ) : (
                  <div className="divide-y divide-lc-border">
                    {data.openSessions.items.map((session) => (
                      <div
                        key={session.id}
                        className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0"
                      >
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-lc-text">
                              {session.tableNumber}
                            </span>
                            <SessionStatusBadge status={session.status} />
                          </div>
                          <p className="text-xs text-lc-text-secondary">
                            {session.orderCount} order(s) • Opened{" "}
                            {formatSessionDateTime(session.openedAt)}
                          </p>
                        </div>
                        <PaymentStatusBadge
                          status={session.payment?.status ?? "UNPAID"}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Today's Payment Summary */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <div>
                <CardTitle>Today&apos;s Payment Summary</CardTitle>
                <CardDescription>
                  Recorded PAID payments grouped by method (reconciles to{" "}
                  {formatReportCurrency(data.report.revenue.totalRevenue)})
                </CardDescription>
              </div>
              <Link
                href="/admin/reports"
                className="text-xs font-semibold text-lc-primary hover:underline"
              >
                Detailed Breakdown →
              </Link>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {data.report.paymentMethods.map((method) => (
                  <div
                    key={method.method}
                    className="rounded-xl border border-lc-border bg-lc-surface-muted p-4"
                  >
                    <p className="text-xs font-semibold uppercase tracking-wide text-lc-text-secondary">
                      {formatPaymentMethodLabel(method.method)}
                    </p>
                    <p className="mt-1.5 text-xl font-bold text-lc-text">
                      {formatReportCurrency(method.totalAmount)}
                    </p>
                    <p className="mt-0.5 text-xs text-lc-text-secondary">
                      {method.paymentCount} payment(s) •{" "}
                      {method.percentageOfRevenue}%
                    </p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </>
      ) : null}
    </PageContainer>
  );
}
