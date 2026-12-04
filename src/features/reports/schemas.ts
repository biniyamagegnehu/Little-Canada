import { z } from "zod";
import {
  diffCalendarDaysInclusive,
  isValidCalendarDate,
} from "@/features/reports/timezone";

export const MAX_REPORT_RANGE_DAYS = 366;

const calendarDateSchema = z
  .string()
  .trim()
  .refine(isValidCalendarDate, {
    message: "Date must be a valid calendar date in YYYY-MM-DD format.",
  });

export const reportQuerySchema = z
  .object({
    preset: z.enum(["daily", "weekly", "monthly", "custom"]).optional(),
    startDate: calendarDateSchema.optional(),
    endDate: calendarDateSchema.optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    const hasStart = data.startDate !== undefined;
    const hasEnd = data.endDate !== undefined;

    if (hasStart !== hasEnd) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [hasStart ? "endDate" : "startDate"],
        message:
          "Both startDate and endDate must be provided together for a custom date range.",
      });
      return;
    }

    if (data.preset === "custom" && !hasStart) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["startDate"],
        message:
          "startDate and endDate are required when preset is 'custom'.",
      });
      return;
    }

    if (data.startDate && data.endDate) {
      if (
        !isValidCalendarDate(data.startDate) ||
        !isValidCalendarDate(data.endDate)
      ) {
        return;
      }
      const days = diffCalendarDaysInclusive(data.startDate, data.endDate);
      if (days < 1) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["startDate"],
          message: "startDate must be on or before endDate.",
        });
        return;
      }

      if (days > MAX_REPORT_RANGE_DAYS) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["endDate"],
          message: `Date range cannot exceed ${MAX_REPORT_RANGE_DAYS} days.`,
        });
      }
    }
  });

export type ReportQueryInput = z.infer<typeof reportQuerySchema>;
