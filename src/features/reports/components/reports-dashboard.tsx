"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageContainer, PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/spinner";
import type { OrderStatus } from "@/generated/prisma/enums";
import { DailyRevenueChart } from "@/features/reports/components/daily-revenue-chart";
import {
  fetchAdminReport,
  formatPaymentMethodLabel,
  formatReportCalendarDate,
  formatReportCurrency,
  formatReportDuration,
  getPresetLabel,
  type ReportFilter,
  validateCustomDateRange,
} from "@/features/reports/reports-client";
import type { AdminReportDto } from "@/features/reports/types";
import { OrderStatusBadge } from "@/features/table-sessions/components/session-status-badge";

interface ReportsDashboardProps {
  initialReport?: AdminReportDto | null;
  initialError?: string | null;
}

const PRESETS: ReadonlyArray<{
  value: "daily" | "weekly" | "monthly" | "custom";
  label: string;
}> = [
  { value: "daily", label: "Daily" },
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
  { value: "custom", label: "Custom Range" },
];

const ORDER_STATUS_ORDER: readonly OrderStatus[] = [
  "RECEIVED",
  "PREPARING",
  "READY",
  "SERVED",
  "CANCELLED",
];

export function ReportsDashboard({
  initialReport = null,
  initialError = null,
}: ReportsDashboardProps) {
  const [selectedPreset, setSelectedPreset] = useState<
    "daily" | "weekly" | "monthly" | "custom"
  >(initialReport?.period.preset ?? "daily");
  const [customStartDate, setCustomStartDate] = useState(
    initialReport?.period.startDate ?? "",
  );
  const [customEndDate, setCustomEndDate] = useState(
    initialReport?.period.endDate ?? "",
  );
  const [customRangeError, setCustomRangeError] = useState<string | null>(null);

  const [activeFilter, setActiveFilter] = useState<ReportFilter>({
    preset: "daily",
  });
  const [report, setReport] = useState<AdminReportDto | null>(initialReport);
  const [isLoading, setIsLoading] = useState(!initialReport && !initialError);
  const [errorMessage, setErrorMessage] = useState<string | null>(initialError);

  const requestIdRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);

  const loadReport = useCallback(async (filter: ReportFilter) => {
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    const reqId = ++requestIdRef.current;
    setIsLoading(true);
    setErrorMessage(null);

    const result = await fetchAdminReport(filter, fetch, controller.signal);

    if (reqId !== requestIdRef.current) {
      return;
    }

    if (!result.ok) {
      if (result.aborted) return;
      setErrorMessage(result.message);
      setIsLoading(false);
      return;
    }

    setReport(result.data);
    setErrorMessage(null);
    setIsLoading(false);
  }, []);

  useEffect(() => {
    if (initialReport || initialError) return;

    const timer = setTimeout(() => {
      void loadReport(activeFilter);
    }, 0);

    return () => {
      clearTimeout(timer);
      abortControllerRef.current?.abort();
    };
  }, [activeFilter, initialError, initialReport, loadReport]);

  function handlePresetClick(preset: "daily" | "weekly" | "monthly" | "custom") {
    setSelectedPreset(preset);
    setCustomRangeError(null);

    if (preset === "custom") {
      if (!customStartDate && report) {
        setCustomStartDate(report.period.startDate);
      }
      if (!customEndDate && report) {
        setCustomEndDate(report.period.endDate);
      }
      return;
    }

    if (activeFilter.preset === preset && isLoading) {
      return;
    }

    const nextFilter: ReportFilter = { preset };
    setActiveFilter(nextFilter);
    if (initialReport || initialError) {
      void loadReport(nextFilter);
    }
  }

  function handleApplyCustomRange(e: React.FormEvent) {
    e.preventDefault();
    const validation = validateCustomDateRange(customStartDate, customEndDate);
    if (!validation.valid) {
      setCustomRangeError(validation.message);
      return;
    }

    setCustomRangeError(null);
    if (
      activeFilter.preset === "custom" &&
      activeFilter.startDate === validation.startDate &&
      activeFilter.endDate === validation.endDate &&
      isLoading
    ) {
      return;
    }

    const nextFilter: ReportFilter = {
      preset: "custom",
      startDate: validation.startDate,
      endDate: validation.endDate,
    };
    setActiveFilter(nextFilter);
    if (initialReport || initialError) {
      void loadReport(nextFilter);
    }
  }

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        eyebrow="Administration Analytics"
        title="Reports Dashboard"
        description="Authoritative sales revenue from recorded PAID payments, order volume, and table-session metrics."
        actions={
          <Button
            type="button"
            variant="secondary"
            disabled={isLoading}
            onClick={() => void loadReport(activeFilter)}
            className="h-10"
          >
            {isLoading ? "Refreshing..." : "Refresh"}
          </Button>
        }
      />

      {/* Date Filters */}
      <section className="space-y-4 rounded-2xl border border-lc-border bg-lc-surface p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="group"
            aria-label="Reporting period presets"
            className="flex flex-wrap gap-2"
          >
            {PRESETS.map((preset) => {
              const active = selectedPreset === preset.value;
              return (
                <button
                  key={preset.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handlePresetClick(preset.value)}
                  className={`min-h-9 rounded-lg px-3.5 py-2 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary ${
                    active
                      ? "bg-lc-primary text-lc-primary-foreground shadow-xs"
                      : "border border-lc-border bg-lc-surface-muted text-lc-text hover:bg-lc-surface-elevated"
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          {report ? (
            <div className="text-xs text-lc-text-secondary">
              <span className="font-semibold text-lc-text">
                {getPresetLabel(report.period.preset)}:
              </span>{" "}
              {formatReportCalendarDate(report.period.startDate)} –{" "}
              {formatReportCalendarDate(report.period.endDate)} (
              {report.period.dayCount} day
              {report.period.dayCount === 1 ? "" : "s"} •{" "}
              {report.period.timezone})
            </div>
          ) : null}
        </div>

        {selectedPreset === "custom" ? (
          <form
            onSubmit={handleApplyCustomRange}
            className="grid grid-cols-1 items-end gap-3 border-t border-lc-border pt-4 sm:grid-cols-3"
            noValidate
          >
            <div className="space-y-1.5">
              <Label htmlFor="report-start-date">Start Date (Inclusive)</Label>
              <Input
                id="report-start-date"
                type="date"
                value={customStartDate}
                onChange={(e) => {
                  setCustomStartDate(e.target.value);
                  setCustomRangeError(null);
                }}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="report-end-date">End Date (Inclusive)</Label>
              <Input
                id="report-end-date"
                type="date"
                value={customEndDate}
                onChange={(e) => {
                  setCustomEndDate(e.target.value);
                  setCustomRangeError(null);
                }}
              />
            </div>
            <div>
              <Button
                type="submit"
                variant="primary"
                disabled={isLoading}
                className="h-10 w-full sm:w-auto"
              >
                Apply Date Range
              </Button>
            </div>
            {customRangeError ? (
              <p
                role="alert"
                className="text-xs font-medium text-lc-danger sm:col-span-3"
              >
                {customRangeError}
              </p>
            ) : null}
          </form>
        ) : null}
      </section>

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
            onClick={() => void loadReport(activeFilter)}
          >
            Retry
          </Button>
        </div>
      ) : null}

      {isLoading && !report ? (
        <div
          aria-busy="true"
          className="grid grid-cols-1 gap-4 sm:grid-cols-3"
        >
          {[1, 2, 3].map((item) => (
            <Skeleton key={item} className="h-28 w-full rounded-2xl" />
          ))}
        </div>
      ) : report ? (
        <>
          {/* Sales Overview */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-lc-text">
                Sales &amp; Revenue Overview
              </h2>
              <span className="text-xs text-lc-text-secondary">
                Basis: {report.revenue.dateBasis}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Card>
                <CardHeader>
                  <CardDescription className="text-xs font-semibold uppercase tracking-wide">
                    Total Recorded Revenue
                  </CardDescription>
                  <CardTitle className="text-3xl font-bold">
                    {formatReportCurrency(report.revenue.totalRevenue)}
                  </CardTitle>
                  <p className="text-xs text-lc-text-secondary">
                    Recorded PAID payments only
                  </p>
                </CardHeader>
              </Card>

              <Card>
                <CardHeader>
                  <CardDescription className="text-xs font-semibold uppercase tracking-wide">
                    Successful Payments
                  </CardDescription>
                  <CardTitle className="text-3xl font-bold">
                    {report.revenue.paidPaymentCount}
                  </CardTitle>
                  <p className="text-xs text-lc-text-secondary">
                    Settled in-person transactions
                  </p>
                </CardHeader>
              </Card>

              <Card>
                <CardHeader>
                  <CardDescription className="text-xs font-semibold uppercase tracking-wide">
                    Average Payment
                  </CardDescription>
                  <CardTitle className="text-3xl font-bold">
                    {formatReportCurrency(report.revenue.averagePaymentAmount)}
                  </CardTitle>
                  <p className="text-xs text-lc-text-secondary">
                    {report.revenue.paidPaymentCount > 0
                      ? "Mean per PAID payment"
                      : "No PAID payments in period"}
                  </p>
                </CardHeader>
              </Card>
            </div>
          </section>

          {/* Daily Revenue Chart */}
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle>Daily Revenue</CardTitle>
                <CardDescription>
                  Grouped by Payment.paidAt ({report.period.timezone})
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <DailyRevenueChart
                dailyRevenue={report.dailyRevenue}
                totalRevenue={report.revenue.totalRevenue}
              />
            </CardContent>
          </Card>

          {/* Payment-Method Breakdown */}
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle>Payment-Method Breakdown</CardTitle>
                <CardDescription>
                  Reconciles to {formatReportCurrency(report.revenue.totalRevenue)}
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              {/* Mobile cards */}
              <div className="space-y-2.5 sm:hidden">
                {report.paymentMethods.map((item) => (
                  <div
                    key={item.method}
                    className="flex items-center justify-between rounded-xl border border-lc-border bg-lc-surface-muted p-3 text-sm"
                  >
                    <div>
                      <p className="font-semibold text-lc-text">
                        {formatPaymentMethodLabel(item.method)}
                      </p>
                      <p className="text-xs text-lc-text-secondary">
                        {item.paymentCount} payment(s) •{" "}
                        {item.percentageOfRevenue}%
                      </p>
                    </div>
                    <span className="font-bold text-lc-text">
                      {formatReportCurrency(item.totalAmount)}
                    </span>
                  </div>
                ))}
              </div>

              {/* Tablet & Desktop table */}
              <div className="hidden overflow-x-auto sm:block">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-lc-border bg-lc-surface-muted text-xs font-semibold uppercase tracking-wide text-lc-text-secondary">
                      <th className="px-4 py-2.5">Method</th>
                      <th className="px-4 py-2.5 text-right">Payments</th>
                      <th className="px-4 py-2.5 text-right">Total Amount</th>
                      <th className="px-4 py-2.5 text-right">Share</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-lc-border">
                    {report.paymentMethods.map((item) => (
                      <tr key={item.method}>
                        <td className="px-4 py-3 font-semibold text-lc-text">
                          {formatPaymentMethodLabel(item.method)}
                        </td>
                        <td className="px-4 py-3 text-right text-lc-text-secondary">
                          {item.paymentCount}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-lc-text">
                          {formatReportCurrency(item.totalAmount)}
                        </td>
                        <td className="px-4 py-3 text-right text-lc-text-secondary">
                          {item.percentageOfRevenue}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          {/* Order Statistics & Table-Session Statistics */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Order Statistics */}
            <Card>
              <CardHeader>
                <CardTitle>Order Statistics</CardTitle>
                <CardDescription>{report.orders.dateBasis}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-3 gap-3">
                  <div className="rounded-xl border border-lc-border bg-lc-surface-muted p-3">
                    <p className="text-xs text-lc-text-secondary">
                      Total Orders
                    </p>
                    <p className="mt-1 text-xl font-bold text-lc-text">
                      {report.orders.totalOrders}
                    </p>
                  </div>
                  <div className="rounded-xl border border-lc-border bg-lc-surface-muted p-3">
                    <p className="text-xs text-lc-text-secondary">Served</p>
                    <p className="mt-1 text-xl font-bold text-lc-success">
                      {report.orders.servedOrders}
                    </p>
                  </div>
                  <div className="rounded-xl border border-lc-border bg-lc-surface-muted p-3">
                    <p className="text-xs text-lc-text-secondary">Cancelled</p>
                    <p className="mt-1 text-xl font-bold text-lc-danger">
                      {report.orders.cancelledOrders}
                    </p>
                  </div>
                </div>

                <div className="space-y-2 border-t border-lc-border pt-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-lc-text-secondary">
                    Counts by Order Status
                  </p>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {ORDER_STATUS_ORDER.map((status) => (
                      <div
                        key={status}
                        className="flex items-center justify-between rounded-lg border border-lc-border px-3 py-2 text-xs"
                      >
                        <OrderStatusBadge status={status} />
                        <span className="font-bold text-lc-text">
                          {report.orders.byStatus[status]}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Table-Session Statistics */}
            <Card>
              <CardHeader>
                <CardTitle>Table-Session Statistics</CardTitle>
                <CardDescription>
                  {report.sessions.periodDateBasis}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-lc-border bg-lc-surface-muted p-3.5">
                    <p className="text-xs text-lc-text-secondary">
                      Opened in Period
                    </p>
                    <p className="mt-1 text-2xl font-bold text-lc-text">
                      {report.sessions.openedCount}
                    </p>
                  </div>
                  <div className="rounded-xl border border-lc-border bg-lc-surface-muted p-3.5">
                    <p className="text-xs text-lc-text-secondary">
                      Closed in Period
                    </p>
                    <p className="mt-1 text-2xl font-bold text-lc-text">
                      {report.sessions.closedCount}
                    </p>
                  </div>
                  <div className="rounded-xl border border-lc-border bg-lc-surface-muted p-3.5">
                    <p className="text-xs text-lc-text-secondary">
                      Avg Closed Duration
                    </p>
                    <p className="mt-1 text-2xl font-bold text-lc-text">
                      {formatReportDuration(
                        report.sessions.averageDurationMinutes,
                      )}
                    </p>
                  </div>
                  <div className="rounded-xl border border-lc-success-border bg-lc-success-bg p-3.5">
                    <p className="text-xs font-medium text-lc-success">
                      Currently Open (Live)
                    </p>
                    <p className="mt-1 text-2xl font-bold text-lc-success">
                      {report.sessions.currentlyOpenCount}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </>
      ) : null}
    </PageContainer>
  );
}
