"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-[#D80621]">
            Administration Analytics
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#222222]">
            Reports Dashboard
          </h1>
          <p className="mt-1 text-sm text-[#6B7280]">
            Authoritative sales revenue from recorded PAID payments, order
            volume, and table-session metrics.
          </p>
        </div>
        <Button
          type="button"
          variant="secondary"
          disabled={isLoading}
          onClick={() => void loadReport(activeFilter)}
        >
          {isLoading ? "Refreshing..." : "Refresh"}
        </Button>
      </div>

      {/* Date Filters */}
      <section className="space-y-4 rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-sm sm:p-5">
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
                  className={`rounded-lg px-3.5 py-2 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D80621] ${
                    active
                      ? "bg-[#D80621] text-white"
                      : "border border-[#E5E7EB] bg-[#F5F5F5] text-[#222222] hover:bg-[#EAEAEA]"
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          {report ? (
            <div className="text-xs text-[#6B7280]">
              <span className="font-semibold text-[#222222]">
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
            className="grid grid-cols-1 items-end gap-3 border-t border-[#E5E7EB] pt-4 sm:grid-cols-3"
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
                className="w-full sm:w-auto"
              >
                Apply Date Range
              </Button>
            </div>
            {customRangeError ? (
              <p
                role="alert"
                className="text-xs font-medium text-[#D80621] sm:col-span-3"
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
          className="flex flex-col justify-between gap-3 rounded-xl border border-[#D80621]/30 bg-[#D80621]/5 px-4 py-3 text-sm text-[#D80621] sm:flex-row sm:items-center"
        >
          <span className="font-medium">{errorMessage}</span>
          <Button
            type="button"
            variant="secondary"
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
            <div
              key={item}
              className="h-28 animate-pulse rounded-2xl border border-[#E5E7EB] bg-[#F5F5F5] p-5"
            />
          ))}
        </div>
      ) : report ? (
        <>
          {/* Sales Overview */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[#222222]">
                Sales & Revenue Overview
              </h2>
              <span className="text-xs text-[#6B7280]">
                Basis: {report.revenue.dateBasis}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-sm">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#6B7280]">
                  Total Recorded Revenue
                </p>
                <p className="mt-2 text-3xl font-bold text-[#222222]">
                  {formatReportCurrency(report.revenue.totalRevenue)}
                </p>
                <p className="mt-1 text-xs text-[#6B7280]">
                  Recorded PAID payments only
                </p>
              </div>

              <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-sm">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#6B7280]">
                  Successful Payments
                </p>
                <p className="mt-2 text-3xl font-bold text-[#222222]">
                  {report.revenue.paidPaymentCount}
                </p>
                <p className="mt-1 text-xs text-[#6B7280]">
                  Settled in-person transactions
                </p>
              </div>

              <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-sm">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#6B7280]">
                  Average Payment
                </p>
                <p className="mt-2 text-3xl font-bold text-[#222222]">
                  {formatReportCurrency(report.revenue.averagePaymentAmount)}
                </p>
                <p className="mt-1 text-xs text-[#6B7280]">
                  {report.revenue.paidPaymentCount > 0
                    ? "Mean per PAID payment"
                    : "No PAID payments in period"}
                </p>
              </div>
            </div>
          </section>

          {/* Daily Revenue Chart */}
          <section className="space-y-3 rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[#222222]">
                Daily Revenue
              </h2>
              <span className="text-xs text-[#6B7280]">
                Grouped by Payment.paidAt ({report.period.timezone})
              </span>
            </div>
            <DailyRevenueChart
              dailyRevenue={report.dailyRevenue}
              totalRevenue={report.revenue.totalRevenue}
            />
          </section>

          {/* Payment-Method Breakdown */}
          <section className="space-y-3 rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[#222222]">
                Payment-Method Breakdown
              </h2>
              <span className="text-xs text-[#6B7280]">
                Reconciles to {formatReportCurrency(report.revenue.totalRevenue)}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#E5E7EB] bg-[#F5F5F5] text-xs font-semibold uppercase tracking-wide text-[#6B7280]">
                    <th className="px-4 py-2.5">Method</th>
                    <th className="px-4 py-2.5 text-right">Payments</th>
                    <th className="px-4 py-2.5 text-right">Total Amount</th>
                    <th className="px-4 py-2.5 text-right">Share</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]">
                  {report.paymentMethods.map((item) => (
                    <tr key={item.method}>
                      <td className="px-4 py-3 font-semibold text-[#222222]">
                        {formatPaymentMethodLabel(item.method)}
                      </td>
                      <td className="px-4 py-3 text-right text-[#4B5563]">
                        {item.paymentCount}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-[#222222]">
                        {formatReportCurrency(item.totalAmount)}
                      </td>
                      <td className="px-4 py-3 text-right text-[#4B5563]">
                        {item.percentageOfRevenue}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Order Statistics & Table-Session Statistics */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Order Statistics */}
            <section className="space-y-4 rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-sm">
              <div>
                <h2 className="text-base font-semibold text-[#222222]">
                  Order Statistics
                </h2>
                <p className="mt-0.5 text-xs text-[#6B7280]">
                  {report.orders.dateBasis}
                </p>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-xl border border-[#E5E7EB] bg-[#F5F5F5] p-3">
                  <p className="text-xs text-[#6B7280]">Total Orders</p>
                  <p className="mt-1 text-xl font-bold text-[#222222]">
                    {report.orders.totalOrders}
                  </p>
                </div>
                <div className="rounded-xl border border-[#E5E7EB] bg-[#F5F5F5] p-3">
                  <p className="text-xs text-[#6B7280]">Served</p>
                  <p className="mt-1 text-xl font-bold text-[#166534]">
                    {report.orders.servedOrders}
                  </p>
                </div>
                <div className="rounded-xl border border-[#E5E7EB] bg-[#F5F5F5] p-3">
                  <p className="text-xs text-[#6B7280]">Cancelled</p>
                  <p className="mt-1 text-xl font-bold text-[#D80621]">
                    {report.orders.cancelledOrders}
                  </p>
                </div>
              </div>

              <div className="space-y-2 border-t border-[#E5E7EB] pt-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#6B7280]">
                  Counts by Order Status
                </p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {ORDER_STATUS_ORDER.map((status) => (
                    <div
                      key={status}
                      className="flex items-center justify-between rounded-lg border border-[#E5E7EB] px-3 py-2 text-xs"
                    >
                      <OrderStatusBadge status={status} />
                      <span className="font-bold text-[#222222]">
                        {report.orders.byStatus[status]}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* Table-Session Statistics */}
            <section className="space-y-4 rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-sm">
              <div>
                <h2 className="text-base font-semibold text-[#222222]">
                  Table-Session Statistics
                </h2>
                <p className="mt-0.5 text-xs text-[#6B7280]">
                  {report.sessions.periodDateBasis}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-[#E5E7EB] bg-[#F5F5F5] p-3.5">
                  <p className="text-xs text-[#6B7280]">Opened in Period</p>
                  <p className="mt-1 text-2xl font-bold text-[#222222]">
                    {report.sessions.openedCount}
                  </p>
                </div>
                <div className="rounded-xl border border-[#E5E7EB] bg-[#F5F5F5] p-3.5">
                  <p className="text-xs text-[#6B7280]">Closed in Period</p>
                  <p className="mt-1 text-2xl font-bold text-[#222222]">
                    {report.sessions.closedCount}
                  </p>
                </div>
                <div className="rounded-xl border border-[#E5E7EB] bg-[#F5F5F5] p-3.5">
                  <p className="text-xs text-[#6B7280]">
                    Avg Closed Duration
                  </p>
                  <p className="mt-1 text-2xl font-bold text-[#222222]">
                    {formatReportDuration(
                      report.sessions.averageDurationMinutes,
                    )}
                  </p>
                </div>
                <div className="rounded-xl border border-[#166534]/25 bg-[#166534]/5 p-3.5">
                  <p className="text-xs font-medium text-[#166534]">
                    Currently Open (Live)
                  </p>
                  <p className="mt-1 text-2xl font-bold text-[#166534]">
                    {report.sessions.currentlyOpenCount}
                  </p>
                </div>
              </div>
            </section>
          </div>
        </>
      ) : null}
    </div>
  );
}
