"use client";

import { useState } from "react";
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
      <div className="rounded-xl border border-dashed border-[#D1D5DB] bg-[#F5F5F5] p-8 text-center">
        <p className="text-sm font-semibold text-[#222222]">
          No recorded PAID revenue in this period
        </p>
        <p className="mt-1 text-xs text-[#6B7280]">
          Total recorded revenue is ${totalRevenue}. Daily revenue bars appear
          once PAID payments are recorded within the selected date range.
        </p>
      </div>
    );
  }

  const chartHeight = 200;
  const chartWidth = Math.max(560, dailyRevenue.length * 36);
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
  const labelStride = Math.max(1, Math.ceil(dailyRevenue.length / 10));

  const activePoint =
    hoveredIndex !== null ? dailyRevenue[hoveredIndex] ?? null : null;

  return (
    <div className="space-y-3">
      <div className="flex min-h-7 items-center justify-between gap-2 text-xs text-[#6B7280]">
        <span>Hover or focus a bar to inspect daily PAID revenue.</span>
        {activePoint ? (
          <span className="rounded-lg border border-[#E5E7EB] bg-[#F5F5F5] px-2.5 py-1 font-medium text-[#222222]">
            {formatReportCalendarDate(activePoint.date)}: $
            {activePoint.revenue} ({activePoint.paymentCount} payment
            {activePoint.paymentCount === 1 ? "" : "s"})
          </span>
        ) : null}
      </div>

      <div className="overflow-x-auto">
        <svg
          role="img"
          aria-label={`Daily recorded PAID revenue chart totaling $${totalRevenue}`}
          viewBox={`0 0 ${chartWidth} ${chartHeight}`}
          className="h-56 w-full min-w-[520px]"
        >
          {/* Horizontal gridlines & Y-axis labels */}
          {yTicks.map((tick) => (
            <g key={tick.ratio}>
              <line
                x1={padLeft}
                y1={tick.y}
                x2={chartWidth - padRight}
                y2={tick.y}
                stroke="#E5E7EB"
                strokeWidth="1"
              />
              <text
                x={padLeft - 8}
                y={tick.y + 4}
                textAnchor="end"
                fontSize="10"
                fill="#6B7280"
              >
                ${tick.value}
              </text>
            </g>
          ))}

          {/* Bars & X-axis labels */}
          {dailyRevenue.map((point, index) => {
            const value = Number(point.revenue);
            const barHeight = maxRevenue > 0 ? (value / maxRevenue) * plotHeight : 0;
            const x = padLeft + index * slotWidth + (slotWidth - barWidth) / 2;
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
                        ? "#A60419"
                        : "#D80621"
                      : "#D1D5DB"
                  }
                  tabIndex={0}
                  aria-label={`${point.date}: $${point.revenue} from ${point.paymentCount} payment(s)`}
                  onMouseEnter={() => setHoveredIndex(index)}
                  onMouseLeave={() => setHoveredIndex(null)}
                  onFocus={() => setHoveredIndex(index)}
                  onBlur={() => setHoveredIndex(null)}
                  className="cursor-pointer outline-none"
                >
                  <title>
                    {`${formatReportCalendarDate(point.date)}: $${point.revenue} (${point.paymentCount} payment${point.paymentCount === 1 ? "" : "s"})`}
                  </title>
                </rect>

                {showLabel ? (
                  <text
                    x={padLeft + index * slotWidth + slotWidth / 2}
                    y={chartHeight - 10}
                    textAnchor="middle"
                    fontSize="10"
                    fill="#6B7280"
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
