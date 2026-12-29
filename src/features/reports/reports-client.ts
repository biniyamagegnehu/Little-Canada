import { formatPaymentMethodLabel } from "@/features/payments/payment-client";
import { formatEtb } from "@/lib/utils/currency";
import type { AdminReportDto, ReportPreset } from "@/features/reports/types";

export const MAX_REPORT_RANGE_DAYS = 366;

export type ReportFilter =
  | { preset: "daily" | "weekly" | "monthly" }
  | { preset: "custom"; startDate: string; endDate: string };

export type ReportsApiResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      status: number;
      aborted?: boolean;
      message: string;
      fieldErrors?: Record<string, string>;
    };

interface RawApiResponse<T> {
  success?: boolean;
  data?: T;
  error?: {
    code?: string;
    message?: string;
    details?: Array<{ field?: string; message: string }>;
  };
}

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

export function parseReportCalendarDate(
  dateStr: string,
): { year: number; month: number; day: number } | null {
  const match = DATE_PATTERN.exec(dateStr.trim());
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() + 1 !== month ||
    check.getUTCDate() !== day
  ) {
    return null;
  }

  return { year, month, day };
}

export function diffReportDaysInclusive(
  startDate: string,
  endDate: string,
): number | null {
  const s = parseReportCalendarDate(startDate);
  const e = parseReportCalendarDate(endDate);
  if (!s || !e) return null;

  const startMs = Date.UTC(s.year, s.month - 1, s.day);
  const endMs = Date.UTC(e.year, e.month - 1, e.day);
  return Math.round((endMs - startMs) / MS_PER_DAY) + 1;
}

export function validateCustomDateRange(
  startDate: string,
  endDate: string,
):
  | { valid: true; startDate: string; endDate: string }
  | { valid: false; message: string } {
  const trimmedStart = startDate.trim();
  const trimmedEnd = endDate.trim();

  if (!trimmedStart || !trimmedEnd) {
    return {
      valid: false,
      message: "Both start date and end date are required for a custom range.",
    };
  }

  if (!parseReportCalendarDate(trimmedStart)) {
    return {
      valid: false,
      message: "Start date must be a valid date in YYYY-MM-DD format.",
    };
  }

  if (!parseReportCalendarDate(trimmedEnd)) {
    return {
      valid: false,
      message: "End date must be a valid date in YYYY-MM-DD format.",
    };
  }

  const days = diffReportDaysInclusive(trimmedStart, trimmedEnd);
  if (days === null || days < 1) {
    return {
      valid: false,
      message: "Start date must be on or before end date.",
    };
  }

  if (days > MAX_REPORT_RANGE_DAYS) {
    return {
      valid: false,
      message: `Date range cannot exceed ${MAX_REPORT_RANGE_DAYS} days.`,
    };
  }

  return {
    valid: true,
    startDate: trimmedStart,
    endDate: trimmedEnd,
  };
}

export function buildReportsQueryUrl(filter: ReportFilter): string {
  const qs = new URLSearchParams();
  qs.set("preset", filter.preset);
  if (filter.preset === "custom") {
    qs.set("startDate", filter.startDate);
    qs.set("endDate", filter.endDate);
  }
  return `/api/admin/reports?${qs.toString()}`;
}

export function formatReportCurrency(amount: string | null): string {
  if (amount === null) return "—";
  return formatEtb(amount);
}

export function formatReportDuration(minutes: number | null): string {
  if (minutes === null) return "—";
  return `${minutes.toFixed(1)} min`;
}

/**
 * Formats a `YYYY-MM-DD` business calendar date without shifting into the
 * browser's local timezone.
 */
export function formatReportCalendarDate(dateStr: string): string {
  const parsed = parseReportCalendarDate(dateStr);
  if (!parsed) return dateStr;

  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day)));
}

export function formatReportShortDate(dateStr: string): string {
  const parsed = parseReportCalendarDate(dateStr);
  if (!parsed) return dateStr;

  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
  }).format(new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day)));
}

export function getPresetLabel(preset: ReportPreset): string {
  switch (preset) {
    case "daily":
      return "Daily (Today)";
    case "weekly":
      return "Weekly (Last 7 Days)";
    case "monthly":
      return "Monthly (Month-to-Date)";
    case "custom":
      return "Custom Range";
  }
}

export { formatPaymentMethodLabel };

export async function fetchAdminReport(
  filter: ReportFilter,
  fetchFn: typeof fetch = fetch,
  signal?: AbortSignal,
): Promise<ReportsApiResult<AdminReportDto>> {
  try {
    const res = await fetchFn(buildReportsQueryUrl(filter), {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
      signal,
    });

    const json = (await res.json().catch(() => null)) as RawApiResponse<{
      report: AdminReportDto;
    }> | null;

    if (!res.ok || !json?.success || !json.data?.report) {
      const fieldErrors: Record<string, string> = {};
      if (json?.error?.details) {
        for (const detail of json.error.details) {
          if (detail.field && !fieldErrors[detail.field]) {
            fieldErrors[detail.field] = detail.message;
          }
        }
      }

      const fallbackMessage =
        res.status === 401
          ? "Your session has expired. Please sign in again."
          : res.status === 403
            ? "You do not have permission to view administrator reports."
            : "Unable to load report data. Please try again.";

      return {
        ok: false,
        status: res.status,
        message: json?.error?.message ?? fallbackMessage,
        ...(Object.keys(fieldErrors).length > 0 ? { fieldErrors } : {}),
      };
    }

    return { ok: true, data: json.data.report };
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      return {
        ok: false,
        status: 0,
        aborted: true,
        message: "Request cancelled.",
      };
    }

    return {
      ok: false,
      status: 0,
      message: "Network error. Please check your connection and try again.",
    };
  }
}
