import type { CSSProperties } from "react";

/**
 * MoneyDisplay — renders an amount with tabular numerals and currency prefix.
 *
 * Deterministic formatter (no Intl.NumberFormat) so server and client render
 * identical strings — avoids hydration mismatches when a server-rendered
 * cart total mounts under different locale settings on the cashier device.
 *
 * Decimal handling reads from the caller's currency config — 2 for USD/EUR,
 * 0 for JPY/KRW/IDR/VND, etc.
 */

export interface MoneyCurrency {
  code: string;
  symbol: string;
  decimalDigits: number;
}

export type MoneySize = "sm" | "md" | "lg" | "xl";

export interface MoneyDisplayProps {
  amount: number;
  currency: MoneyCurrency;
  size?: MoneySize;
  className?: string;
}

const SIZE_CLASSES: Record<MoneySize, string> = {
  sm: "text-sm",
  md: "text-base",
  lg: "text-lg",
  // xl handled with inline style for the 1.5em relative bump used on totals
  // and the verdict card display.
  xl: "font-semibold",
};

// Tiny local class composer — keep dependency-free.
function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

/**
 * formatAmount — deterministic, locale-independent formatter.
 * - Rounds to `digits` decimal places (banker's-style rounding NOT used; we
 *   use standard half-away-from-zero via Math.round to match register
 *   expectations).
 * - Inserts a comma every three integer digits.
 * - Preserves a leading minus sign for negative amounts.
 */
export function formatAmount(value: number, digits: number): string {
  if (!Number.isFinite(value)) return "0";

  const negative = value < 0;
  const absolute = Math.abs(value);

  // Round to the target precision.
  const factor = Math.pow(10, digits);
  const rounded = Math.round(absolute * factor) / factor;

  // Split into integer/fractional strings.
  const fixed = rounded.toFixed(digits); // "1234.50" or "1234"
  const [intPart, fracPart] = fixed.split(".");

  // Insert thousands separators into the integer part.
  const withSeparators = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");

  const body =
    digits > 0 && fracPart !== undefined
      ? `${withSeparators}.${fracPart}`
      : withSeparators;

  return negative ? `-${body}` : body;
}

export default function MoneyDisplay({
  amount,
  currency,
  size = "md",
  className,
}: MoneyDisplayProps) {
  const formatted = formatAmount(amount, currency.decimalDigits);

  const style: CSSProperties | undefined =
    size === "xl"
      ? { fontSize: "1.5em", fontFeatureSettings: '"tnum"' }
      : undefined;

  return (
    <span
      className={cn("tabular-nums", SIZE_CLASSES[size], className)}
      style={style}
      aria-label={`${currency.code} ${formatted}`}
    >
      {currency.symbol}
      {formatted}
    </span>
  );
}
