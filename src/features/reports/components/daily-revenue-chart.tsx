"use client";

import { useState } from "react";
import { formatEtb, formatEtbCompact } from "@/lib/utils/currency";
import { EmptyState } from "@/components/ui/empty-state";
import {
  formatReportCalendarDate,
  formatReportShortDate,
} from "@/features/reports/reports-client";
import type { DailyRevenuePointDto } from "@/features/reports/types";

interface DailyRevenueChartProps {
  dailyRevenue: readonly DailyRevenuePointDto[];
  totalRevenue: string;
}

export function DailyRevenueChart({
  dailyRevenue,
  totalRevenue,
}: DailyRevenueChartProps) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const numericValues = dailyRevenue.map((point) => Number(point.revenue));
  const maxRevenue = Math.max(0, ...numericValues);
  const hasAnyRevenue = maxRevenue > 0;

  if (dailyRevenue.length === 0 || !hasAnyRevenue) {
    return (
      <EmptyState
        title="No recorded PAID revenue in this period"
        description={`Total recorded revenue is ${formatEtb(totalRevenue)}. Daily revenue bars appear once PAID payments are recorded within the selected date range.`}
      />
    );
  }

  const chartHeight = 200;
  const chartWidth = Math.max(480, dailyRevenue.length * 32);
  const padLeft = 56;
  const padRight = 16;
  const padTop = 16;
  const padBottom = 34;
  const plotWidth = chartWidth - padLeft - padRight;
  const plotHeight = chartHeight - padTop - padBottom;

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => ({
    ratio,
    value: (maxRevenue * ratio).toFixed(2),
    y: padTop + plotHeight * (1 - ratio),
  }));

  const slotWidth = plotWidth / dailyRevenue.length;
  const barWidth = Math.max(6, Math.min(34, slotWidth * 0.64));
  const labelStride = Math.max(1, Math.ceil(dailyRevenue.length / 8));

  const activePoint =
    hoveredIndex !== null ? (dailyRevenue[hoveredIndex] ?? null) : null;

  return (
    <div className="space-y-3">
      <div className="flex min-h-7 flex-wrap items-center justify-between gap-2 text-xs text-lc-text-secondary">
        <span>Hover or focus a bar to inspect daily PAID revenue.</span>
        {activePoint ? (
          <span className="rounded-lg border border-lc-border bg-lc-surface-muted px-2.5 py-1 font-medium text-lc-text">
            {formatReportCalendarDate(activePoint.date)}: $
            {activePoint.revenue} ({activePoint.paymentCount} payment
            {activePoint.paymentCount === 1 ? "" : "s"})
          </span>
        ) : null}
      </div>

      <div className="w-full">
        <svg
          role="img"
          aria-label={`Daily recorded PAID revenue chart totaling ${formatEtb(totalRevenue)}`}
          viewBox={`0 0 ${chartWidth} ${chartHeight}`}
          preserveAspectRatio="xMidYMid meet"
          className="h-52 w-full sm:h-60"
        >
          {/* Horizontal gridlines & Y-axis labels */}
          {yTicks.map((tick) => (
            <g key={tick.ratio}>
              <line
                x1={padLeft}
                y1={tick.y}
                x2={chartWidth - padRight}
                y2={tick.y}
                stroke="var(--lc-border)"
                strokeWidth="1"
              />
              <text
                x={padLeft - 8}
                y={tick.y + 4}
                textAnchor="end"
                fontSize="10"
                fill="var(--lc-text-secondary)"
              >
                {formatEtbCompact(Number(tick.value))}
              </text>
            </g>
          ))}

          {/* Bars & X-axis labels */}
          {dailyRevenue.map((point, index) => {
            const value = Number(point.revenue);
            const barHeight =
              maxRevenue > 0 ? (value / maxRevenue) * plotHeight : 0;
            const x =
              padLeft + index * slotWidth + (slotWidth - barWidth) / 2;
            const y = padTop + plotHeight - barHeight;
            const isHovered = hoveredIndex === index;
            const showLabel =
              index % labelStride === 0 || index === dailyRevenue.length - 1;

            return (
              <g key={point.date}>
                <rect
                  x={x}
                  y={barHeight > 0 ? y : padTop + plotHeight - 2}
                  width={barWidth}
                  height={barHeight > 0 ? barHeight : 2}
                  rx={barHeight > 0 ? 3 : 0}
                  fill={
                    barHeight > 0
                      ? isHovered
                        ? "var(--lc-primary-hover)"
                        : "var(--lc-primary)"
                      : "var(--lc-border)"
                  }
                  tabIndex={0}
                  aria-label={`${point.date}: ${formatEtb(point.revenue)} from ${point.paymentCount} payment(s)`}
                  onMouseEnter={() => setHoveredIndex(index)}
                  onMouseLeave={() => setHoveredIndex(null)}
                  onFocus={() => setHoveredIndex(index)}
                  onBlur={() => setHoveredIndex(null)}
                  className="cursor-pointer outline-none focus-visible:opacity-90"
                >
                  <title>
                    {`${formatReportCalendarDate(point.date)}: ${formatEtb(point.revenue)} (${point.paymentCount} payment${point.paymentCount === 1 ? "" : "s"})`}
                  </title>
                </rect>

                {showLabel ? (
                  <text
                    x={padLeft + index * slotWidth + slotWidth / 2}
                    y={chartHeight - 10}
                    textAnchor="middle"
                    fontSize="10"
                    fill="var(--lc-text-secondary)"
                  >
                    {formatReportShortDate(point.date)}
                  </text>
                ) : null}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
