export const CURRENCY_CODE = "ETB";
export const CURRENCY_NAME = "Ethiopian Birr";

const ETB_NUMBER_FORMATTER = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const ETB_WHOLE_FORMATTER = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

/**
 * Formats a stored monetary value as Ethiopian Birr (e.g. "ETB 1,250.00").
 * Does NOT perform currency conversion or exchange-rate calculations.
 */
export function formatEtb(value: string | number): string {
  const numeric = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(numeric)) {
    return `${CURRENCY_CODE} ${value}`;
  }
  return `${CURRENCY_CODE} ${ETB_NUMBER_FORMATTER.format(numeric)}`;
}

/**
 * Compact formatter for chart axis ticks (e.g. "ETB 1.2k" or "ETB 450").
 */
export function formatEtbCompact(value: number): string {
  if (!Number.isFinite(value)) return `${CURRENCY_CODE} 0`;
  if (Math.abs(value) >= 1000) {
    return `${CURRENCY_CODE} ${(value / 1000).toFixed(value >= 10000 ? 0 : 1)}k`;
  }
  return `${CURRENCY_CODE} ${ETB_WHOLE_FORMATTER.format(value)}`;
}
