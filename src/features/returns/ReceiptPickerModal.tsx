"use client";

import { useEffect, useMemo, useState } from "react";

import Button from "@/components/Button";
import MoneyDisplay from "@/components/MoneyDisplay";
import { findCurrencyOrUSD } from "@/data/catalog";
import { useCart, type Sale } from "@/stores/cart-store";
import { formatSaleDate } from "@/features/returns/ReceiptLookup";

/**
 * ReceiptPickerModal — two-step picker for seeding the return form from a
 * past sale.
 *
 *   Step 1 — LIST: filtered list of recent sales (search + date-range chips).
 *   Step 2 — DETAIL: read-only receipt preview of the picked sale, with
 *            "Use this sale" (commits via onPick + closes) and "Back"
 *            (returns to step 1, keeping filter state).
 *
 * Both steps live inside the same dialog shell — no nested modals.
 *
 * Modal shell mirrors ReturnDetailsModal (§15 — --radius-modal, --shadow-e4,
 * monochrome chrome). No status colors here.
 */

export interface ReceiptPickerModalProps {
  open: boolean;
  onClose: () => void;
  onPick: (sale: Sale) => void;
}

type DateRange = "today" | "7d" | "30d" | "all";

interface RangeChip {
  id: DateRange;
  label: string;
}

const RANGE_CHIPS: RangeChip[] = [
  { id: "today", label: "Today" },
  { id: "7d", label: "Last 7 days" },
  { id: "30d", label: "Last 30 days" },
  { id: "all", label: "All" },
];

const DAY_MS = 24 * 60 * 60 * 1000;

function isInRange(saleIso: string, range: DateRange, now: Date): boolean {
  if (range === "all") return true;
  const t = new Date(saleIso).getTime();
  if (Number.isNaN(t)) return false;
  if (range === "today") {
    const sd = new Date(saleIso);
    return (
      sd.getFullYear() === now.getFullYear() &&
      sd.getMonth() === now.getMonth() &&
      sd.getDate() === now.getDate()
    );
  }
  const days = range === "7d" ? 7 : 30;
  return now.getTime() - t <= days * DAY_MS;
}

export default function ReceiptPickerModal({
  open,
  onClose,
  onPick,
}: ReceiptPickerModalProps) {
  // Esc-to-close. Same pattern as ReturnDetailsModal / SettingsDrawer.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  // The body owns view state (filters + preview selection). Mounting it only
  // while open ensures the preview view is fresh every time the modal opens —
  // no setState-in-effect needed to reset it.
  return <ReceiptPickerBody onClose={onClose} onPick={onPick} />;
}

interface ReceiptPickerBodyProps {
  onClose: () => void;
  onPick: (sale: Sale) => void;
}

function ReceiptPickerBody({ onClose, onPick }: ReceiptPickerBodyProps) {
  const { recentSales } = useCart();
  const [query, setQuery] = useState("");
  const [range, setRange] = useState<DateRange>("all");
  const [previewSale, setPreviewSale] = useState<Sale | null>(null);

  const filtered = useMemo(() => {
    const now = new Date();
    const q = query.trim().toLowerCase();
    return recentSales.filter((sale) => {
      if (!isInRange(sale.paidAt, range, now)) return false;
      if (q && !sale.invoiceNumber.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [recentSales, query, range]);

  const inDetail = previewSale !== null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-picker-title"
    >
      <button
        type="button"
        aria-label="Close receipt picker"
        onClick={onClose}
        className="absolute inset-0 bg-black/40"
      />

      <div
        className="
          relative w-full max-w-[640px] mx-4
          max-h-[85vh] flex flex-col
          bg-(--surface)
          rounded-(--radius-modal)
          shadow-(--shadow-e4)
        "
      >
        {/* Header */}
        <header className="flex items-start justify-between gap-3 p-6 border-b border-hairline">
          <div className="flex items-start gap-2 min-w-0">
            {inDetail && (
              <button
                type="button"
                onClick={() => setPreviewSale(null)}
                aria-label="Back to sales list"
                className="inline-flex items-center justify-center w-9 h-9 -ml-2 -mt-1 text-ink-soft hover:text-ink transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--accent) focus-visible:ring-offset-2 focus-visible:ring-offset-(--surface) rounded-full"
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <polyline points="15 18 9 12 15 6" />
                </svg>
              </button>
            )}
            <div className="flex flex-col gap-0.5 min-w-0">
              <h2
                id="receipt-picker-title"
                className="text-xl font-semibold text-ink truncate"
              >
                {inDetail ? previewSale.invoiceNumber : "Pick a recent sale"}
              </h2>
              <span className="text-xs text-ink-soft tabular-nums">
                {inDetail
                  ? formatSaleDate(previewSale.paidAt)
                  : filtered.length === recentSales.length
                    ? `${recentSales.length} sale${recentSales.length === 1 ? "" : "s"}`
                    : `${filtered.length} of ${recentSales.length}`}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="inline-flex items-center justify-center w-9 h-9 -mr-2 -mt-1 text-ink-soft hover:text-ink transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--accent) focus-visible:ring-offset-2 focus-visible:ring-offset-(--surface) rounded-full"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </header>

        {inDetail ? (
          <ReceiptDetailView
            sale={previewSale}
            onBack={() => setPreviewSale(null)}
            onConfirm={() => {
              onPick(previewSale);
              onClose();
            }}
          />
        ) : (
          <>
            {/* Filters */}
            <div className="px-6 pt-4 pb-3 flex flex-col gap-3 border-b border-hairline">
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by invoice number…"
                aria-label="Search by invoice number"
                className="h-10 px-3 bg-(--surface-soft) border border-hairline text-ink placeholder:text-(--ink-muted) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--accent)"
              />
              <div
                role="tablist"
                aria-label="Date range"
                className="flex gap-2 flex-wrap"
              >
                {RANGE_CHIPS.map((chip) => {
                  const active = chip.id === range;
                  return (
                    <button
                      key={chip.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setRange(chip.id)}
                      className={
                        active
                          ? "shrink-0 min-h-9 px-3 text-sm font-medium border border-(--accent) bg-(--accent) text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--accent) focus-visible:ring-offset-2 focus-visible:ring-offset-(--surface)"
                          : "shrink-0 min-h-9 px-3 text-sm font-medium border border-hairline bg-(--surface-soft) text-ink active:bg-(--surface-strong) transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--accent) focus-visible:ring-offset-2 focus-visible:ring-offset-(--surface)"
                      }
                    >
                      {chip.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* List */}
            <div className="flex-1 min-h-0 overflow-y-auto">
              {filtered.length === 0 ? (
                <div className="p-6">
                  <p className="text-sm text-(--ink-muted)">
                    {recentSales.length === 0
                      ? "No recent sales — record one from the Sales tab first."
                      : "No sales match the current filters."}
                  </p>
                </div>
              ) : (
                <ul role="list">
                  {filtered.map((sale) => {
                    const saleCurrency = findCurrencyOrUSD(sale.currency);
                    const lineCount = sale.lines.reduce(
                      (sum, l) => sum + l.qty,
                      0,
                    );
                    const lineLabel =
                      lineCount === 1 ? "1 item" : `${lineCount} items`;
                    return (
                      <li key={sale.id}>
                        <button
                          type="button"
                          onClick={() => setPreviewSale(sale)}
                          className="
                            w-full grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1
                            px-6 py-3 text-left
                            border-b border-hairline last:border-b-0
                            active:bg-(--surface-soft)
                            focus-visible:outline-none
                            focus-visible:ring-2 focus-visible:ring-(--accent)
                            focus-visible:ring-inset
                          "
                          aria-label={`Preview ${sale.invoiceNumber}, ${formatSaleDate(sale.paidAt)}, ${lineLabel}, total ${saleCurrency.symbol}${sale.total.toFixed(saleCurrency.decimalDigits)}`}
                        >
                          <span className="text-sm font-medium text-ink tabular-nums truncate">
                            {sale.invoiceNumber}
                          </span>
                          <span className="text-ink justify-self-end">
                            <MoneyDisplay
                              amount={sale.total}
                              currency={saleCurrency}
                            />
                          </span>
                          <span className="text-xs text-ink-soft tabular-nums">
                            {formatSaleDate(sale.paidAt)}
                          </span>
                          <span className="text-xs text-ink-soft justify-self-end">
                            {lineLabel}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

interface ReceiptDetailViewProps {
  sale: Sale;
  onBack: () => void;
  onConfirm: () => void;
}

/**
 * Read-only receipt preview of a picked sale. Shows line items, subtotal,
 * tax, and total in the sale's own currency (not the register's active
 * currency — historical sales may have a different one).
 */
function ReceiptDetailView({
  sale,
  onBack,
  onConfirm,
}: ReceiptDetailViewProps) {
  const currency = findCurrencyOrUSD(sale.currency);
  const lineCount = sale.lines.reduce((sum, l) => sum + l.qty, 0);

  return (
    <>
      <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 flex flex-col gap-5">
        {/* Meta */}
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          <dt className="text-ink-soft">Items</dt>
          <dd className="text-ink tabular-nums text-right">
            {lineCount === 1 ? "1 item" : `${lineCount} items`}
          </dd>
          {sale.customerId ? (
            <>
              <dt className="text-ink-soft">Customer</dt>
              <dd className="text-ink tabular-nums text-right truncate">
                {sale.customerId}
              </dd>
            </>
          ) : null}
          <dt className="text-ink-soft">Currency</dt>
          <dd className="text-ink tabular-nums text-right">{currency.code}</dd>
        </dl>

        {/* Line items */}
        <div>
          <div className="text-xs uppercase tracking-wide text-ink-soft mb-2">
            Line items
          </div>
          <ul role="list" className="border border-hairline">
            {sale.lines.map((line) => {
              const lineTotal = line.qty * line.unitPrice;
              return (
                <li
                  key={line.sku}
                  className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-0.5 px-3 py-2 border-b border-hairline last:border-b-0"
                >
                  <span className="text-sm font-medium text-ink truncate">
                    {line.name}
                  </span>
                  <span className="text-sm text-ink tabular-nums justify-self-end">
                    <MoneyDisplay amount={lineTotal} currency={currency} />
                  </span>
                  <span className="text-xs text-ink-soft tabular-nums">
                    {line.sku} · {line.qty} ×{" "}
                    <MoneyDisplay
                      amount={line.unitPrice}
                      currency={currency}
                    />
                  </span>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Totals */}
        <div className="flex flex-col gap-1 pt-3 border-t border-hairline">
          <div className="flex items-baseline justify-between text-sm">
            <span className="text-ink-soft">Subtotal</span>
            <MoneyDisplay
              amount={sale.subtotal}
              currency={currency}
              className="text-ink"
            />
          </div>
          <div className="flex items-baseline justify-between text-sm">
            <span className="text-ink-soft">Tax</span>
            <MoneyDisplay
              amount={sale.tax}
              currency={currency}
              className="text-ink"
            />
          </div>
          <div className="flex items-baseline justify-between pt-1">
            <span className="text-sm font-semibold text-ink">Total</span>
            <MoneyDisplay
              amount={sale.total}
              currency={currency}
              size="lg"
              className="text-ink"
            />
          </div>
        </div>
      </div>

      {/* Footer actions */}
      <footer className="flex items-center justify-end gap-2 px-6 py-4 border-t border-hairline">
        <Button size="md" variant="subtle" onClick={onBack}>
          Back to list
        </Button>
        <Button size="md" variant="primary" onClick={onConfirm}>
          Use this sale
        </Button>
      </footer>
    </>
  );
}
