"use client";

import Button from "@/components/Button";
import MoneyDisplay from "@/components/MoneyDisplay";
import { computeLineTotals } from "@/data/catalog";
import { useRegisterCurrency } from "@/hooks/use-register-currency";
import { useCart, type CartLine } from "@/stores/cart-store";

function formatEffectiveTaxLabel(subtotal: number, tax: number): string {
  if (subtotal <= 0) return "Tax";
  const rate = (tax / subtotal) * 100;
  return `Tax (effective ${rate.toFixed(1)}%)`;
}

/**
 * Cart — right pane of the Sales screen (CONTEXT.md §8).
 *
 * Renders the current in-progress cart with qty pickers, line totals, and a
 * footer showing Subtotal / Tax / Total. The PayButton is rendered by the
 * page, not here — see `src/app/page.tsx`.
 *
 * Math mirrors `recordSale` in `cart-store.tsx` exactly: same computeLineTotals
 * call, same currency. If the active currency drifts between the two calls,
 * the displayed total would differ from what gets persisted — so both read
 * currencyCode from the same hook.
 */

export default function Cart() {
  const { lines, setQty, removeLine } = useCart();
  const { currencyCode, currency } = useRegisterCurrency();
  const { subtotal, tax, total } = computeLineTotals(lines, currencyCode);

  return (
    <div className="flex flex-col h-full bg-(--surface) border-l border-hairline">
      {/* Header */}
      <div className="flex items-baseline justify-between px-4 py-3 border-b border-hairline">
        <h2 className="text-base font-semibold text-ink">Cart</h2>
        <span className="text-xs text-ink-soft tabular-nums">
          {lines.length} {lines.length === 1 ? "line" : "lines"}
        </span>
      </div>

      {/* Body */}
      {lines.length === 0 ? (
        <div className="flex-1 flex items-center justify-center px-4 py-12">
          <p className="text-sm text-(--ink-muted)">
            Add items from the catalog
          </p>
        </div>
      ) : (
        <ul className="flex-1 overflow-y-auto">
          {lines.map((line) => (
            <CartRow
              key={line.sku}
              line={line}
              currency={currency}
              onDec={() => setQty(line.sku, line.qty - 1)}
              onInc={() => setQty(line.sku, line.qty + 1)}
              onRemove={() => removeLine(line.sku)}
            />
          ))}
        </ul>
      )}

      {/* Totals — always visible so the cashier sees the running tally even
          when the cart is empty (it'll read as 0.00 across the board). */}
      <div className="px-4 py-3 border-t border-hairline flex flex-col gap-1.5">
        <div className="flex items-baseline justify-between">
          <span className="text-sm text-ink-soft">Subtotal</span>
          <MoneyDisplay amount={subtotal} currency={currency} />
        </div>
        <div className="flex items-baseline justify-between">
          <span className="text-sm text-ink-soft">{formatEffectiveTaxLabel(subtotal, tax)}</span>
          <MoneyDisplay amount={tax} currency={currency} />
        </div>
        <div className="flex items-baseline justify-between pt-1.5 mt-1 text-base border-t border-hairline">
          <span className="font-medium text-ink">Total</span>
          {/* §15 "numerals are kingmakers" — grand total at 1.5× the
              surrounding label text via MoneyDisplay's `xl` size (inline
              fontSize: 1.5em). text-base parent × 1.5 ≈ 24px (text-2xl). */}
          <MoneyDisplay
            amount={total}
            currency={currency}
            size="xl"
            className="text-ink"
          />
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Row
// ---------------------------------------------------------------------------

interface CartRowProps {
  line: CartLine;
  currency: { code: string; symbol: string; decimalDigits: number };
  onDec: () => void;
  onInc: () => void;
  onRemove: () => void;
}

function CartRow({ line, currency, onDec, onInc, onRemove }: CartRowProps) {
  const lineTotal = line.qty * line.unitPrice;

  return (
    <li className="flex items-center gap-3 px-4 py-3 border-b border-hairline last:border-b-0">
      {/* Identity */}
      <div className="flex-1 min-w-0">
        <div className="text-sm font-medium text-ink truncate">{line.name}</div>
        <div className="text-xs text-ink-soft tabular-nums">{line.sku}</div>
      </div>

      {/* Qty picker */}
      <div className="flex items-center gap-1 shrink-0">
        <Button
          size="sm"
          variant="subtle"
          onClick={onDec}
          aria-label={`Decrease quantity of ${line.name}`}
          className="!px-0 w-9"
        >
          −
        </Button>
        <span
          className="w-9 text-center tabular-nums text-sm text-ink"
          aria-live="polite"
          aria-label={`Quantity ${line.qty}`}
        >
          {line.qty}
        </span>
        <Button
          size="sm"
          variant="subtle"
          onClick={onInc}
          aria-label={`Increase quantity of ${line.name}`}
          className="!px-0 w-9"
        >
          +
        </Button>
      </div>

      {/* Line total */}
      <div className="w-20 text-right shrink-0">
        <MoneyDisplay amount={lineTotal} currency={currency} />
      </div>

      {/* Remove */}
      <Button
        size="sm"
        variant="subtle"
        onClick={onRemove}
        aria-label={`Remove ${line.name} from cart`}
        className="!px-0 w-9"
      >
        <TrashIcon />
      </Button>
    </li>
  );
}

function TrashIcon() {
  // Inline SVG — no icon dependency. 16px nominal, currentColor inherits ink.
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M2.5 4h11" />
      <path d="M6 4V2.5h4V4" />
      <path d="M3.5 4l.7 8.5a1 1 0 0 0 1 .92h5.6a1 1 0 0 0 1-.92L12.5 4" />
      <path d="M6.5 7v4" />
      <path d="M9.5 7v4" />
    </svg>
  );
}
