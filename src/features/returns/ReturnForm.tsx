"use client";

import { useState } from "react";
import Button from "@/components/Button";
import MoneyDisplay from "@/components/MoneyDisplay";
import { findProduct, getCatalogItemsForCurrency } from "@/data/catalog";
import { useRegisterCurrency } from "@/hooks/use-register-currency";
import type { ReturnLine } from "@/stores/manager-queue-store";
import type { Sale } from "@/stores/cart-store";
import type { CashierSelection } from "@/data/chains";
import type { LineClaim, RefundTender } from "@/api/types";
import {
  HIGH_VALUE_RECEIPTLESS_THRESHOLD,
  computePriceSpread,
  computeTightestWindow,
  daysBetween,
  isTenderMismatch,
} from "@/utils/fraud-signals";
import CustomerPicker from "@/components/CustomerPicker";
import ReceiptPickerModal from "./ReceiptPickerModal";

/**
 * ReturnForm — the left pane of `/returns`. Renders controlled inputs against
 * the page-level form state (so JsonPreview on the right can mirror typing in
 * real time). All cross-section validation happens on the page.
 *
 * Sections, top-to-bottom (§8):
 *   - Customer block: customerId + email
 *   - Items block: ReceiptLookup toggle, line list, "Add item" controls
 *   - Refund block: auto-calculated subtotal with override
 *   - Receipt block: hasReceipt toggle + receiptId
 *
 * No form library — local `useState` only (§12). Status colors stay off this
 * surface; the only color allowed is the accent on focus rings.
 */

// ---------------------------------------------------------------------------
// Form state shape — hoisted to the page so JsonPreview shares it
// ---------------------------------------------------------------------------

export interface ReturnFormState {
  customerId: string;
  email: string;
  items: ReturnLine[];
  /** Cashier-edited refund amount. When null, the form falls back to subtotal. */
  refundOverride: number | null;
  /** Mirror of selection === "receipted" for the chain payload + the
   *  conditional Receipt ID field. */
  hasReceipt: boolean;
  receiptId: string;
  /** Which of the four tap-target cards the cashier picked. null until the
   *  cashier commits; submit stays disabled while null (unless the pre-emption
   *  banner overrides it to force flagged-customer-return). */
  selection: CashierSelection | null;
  /** Refund-tender chip selection (Original payment / Loyalty wallet / Store credit). */
  refundTender: RefundTender;
  /** For the Exchange card — the SKU of the item being returned (original)
   *  and the SKU of its replacement (new). Same-family check happens at submit. */
  exchangeOriginalSku: string;
  exchangeNewSku: string;
}

export const INITIAL_RETURN_FORM_STATE: ReturnFormState = {
  customerId: "",
  email: "",
  items: [],
  refundOverride: null,
  hasReceipt: false,
  receiptId: "",
  selection: null,
  refundTender: "ORIGINAL",
  exchangeOriginalSku: "",
  exchangeNewSku: "",
};

interface ChooserCard {
  id: CashierSelection;
  emoji: string;
  label: string;
  subtitle: string;
}

const CHOOSER_CARDS: ReadonlyArray<ChooserCard> = [
  {
    id: "receipted",
    emoji: "🧾",
    label: "With receipt",
    subtitle: "Customer brought it",
  },
  {
    id: "receiptless",
    emoji: "❓",
    label: "No receipt",
    subtitle: "Lost or never had",
  },
  {
    id: "exchange",
    emoji: "🔄",
    label: "Exchange",
    subtitle: "Same item, new variant",
  },
  {
    id: "restricted",
    emoji: "💊",
    label: "Formula / OTC",
    subtitle: "Restricted category",
  },
];

const REFUND_TENDER_CHIPS: ReadonlyArray<{
  id: RefundTender;
  label: string;
}> = [
  { id: "ORIGINAL", label: "Original payment" },
  { id: "LOYALTY_WALLET", label: "Loyalty wallet" },
  { id: "STORE_CREDIT", label: "Store credit" },
];

const TENDER_LABELS: Record<RefundTender, string> = {
  ORIGINAL: "Card",
  LOYALTY_WALLET: "Loyalty wallet",
  STORE_CREDIT: "Store credit",
  CASH: "Cash",
};

function tenderDisplayLabel(tender: RefundTender): string {
  return TENDER_LABELS[tender];
}

const CLAIM_OPTIONS: ReadonlyArray<{ value: Exclude<LineClaim, null>; label: string }> = [
  { value: "defect", label: "Defect" },
  { value: "allergic_reaction", label: "Allergic reaction" },
  { value: "not_charging", label: "Not charging" },
  { value: "faulty", label: "Faulty" },
  { value: "wrong_size", label: "Wrong size" },
  { value: "other", label: "Other" },
];

const RESTRICTED_CATEGORY_IDS = new Set([
  "mother-baby",
  "health-wellness",
]);

/** True if any line item belongs to a regulated category. The yellow note
 *  below the chooser fires off this. */
function hasRestrictedItems(items: ReturnLine[]): boolean {
  return items.some((l) => {
    const product = findProduct(l.sku);
    return product ? RESTRICTED_CATEGORY_IDS.has(product.categoryId) : false;
  });
}

/** True when the original SKU and new SKU share a category. Stub family-match
 *  proxy until real brand+line metadata is on Product. */
export function isExchangeSameFamilySkus(originalSku: string, newSku: string): boolean {
  if (!originalSku || !newSku) return false;
  const a = findProduct(originalSku);
  const b = findProduct(newSku);
  if (!a || !b) return false;
  return a.categoryId === b.categoryId;
}

/** Sum of qty × unitPrice — the auto-calculated refund (no tax). */
export function computeItemsSubtotal(items: ReturnLine[]): number {
  const raw = items.reduce((sum, l) => sum + l.qty * l.unitPrice, 0);
  return Math.round(raw * 100) / 100;
}

/** The effective refund amount (override if set, else the items subtotal). */
export function computeRefundAmount(state: ReturnFormState): number {
  if (state.refundOverride !== null) return state.refundOverride;
  return computeItemsSubtotal(state.items);
}

export interface ReturnFormProps {
  value: ReturnFormState;
  onChange: (next: ReturnFormState) => void;
  /** Disables every field on the form. v1 doesn't actually exercise this. */
  disabled?: boolean;
  /** When true (pre-emption banner is up), hide the return-type chooser and
   *  its sub-flow entirely — the cashier's only path is "Submit for review". */
  chooserHidden?: boolean;
  /** Stored Sale matching the cashier's Receipt ID. When non-null powers
   *  the status affix, policy-window chip, cross-check strip, line "On
   *  receipt" badges, and tender-mismatch chip. Pure presentation prop —
   *  derived once on the page from useCart().recentSales. */
  resolvedSale?: Sale | null;
}

export default function ReturnForm({
  value,
  onChange,
  disabled,
  chooserHidden,
  resolvedSale,
}: ReturnFormProps) {
  const { currencyCode, currency } = useRegisterCurrency();
  const catalogItems = getCatalogItemsForCurrency(currencyCode);

  const [receiptModalOpen, setReceiptModalOpen] = useState(false);
  const [addSku, setAddSku] = useState<string>(catalogItems[0]?.sku ?? "");
  const [addQty, setAddQty] = useState<number>(1);

  const subtotal = computeItemsSubtotal(value.items);
  const refundAmount = computeRefundAmount(value);
  const overridden = value.refundOverride !== null;

  // ---- At-intake fraud signals (computed once per render) -------------------

  // SKU set on the resolved receipt — used by ItemRow to render the "On
  // receipt" / "Not on receipt" badge.
  const resolvedSaleSkus = new Set<string>(
    (resolvedSale?.lines ?? []).map((l) => l.sku),
  );

  // Tightest return-window across the basket; null when nothing resolves.
  const windowInfo = computeTightestWindow(value.items, currencyCode);

  // Days since the resolved sale's paidAt — null when no resolution.
  const daysSincePurchase = resolvedSale
    ? daysBetween(resolvedSale.paidAt)
    : null;

  // Is the return outside the tightest applicable window?
  const outsidePolicyWindow =
    daysSincePurchase !== null &&
    windowInfo.windowDays !== null &&
    daysSincePurchase > windowInfo.windowDays;

  // Tender mismatch: cashier asked for a tender different from the original.
  const tenderMismatchFlag = isTenderMismatch(
    value.refundTender,
    resolvedSale?.originalTender,
  );

  // Receipt-id status: "match" / "miss" / "empty"
  const receiptIdStatus: "match" | "miss" | "empty" =
    value.receiptId.trim().length === 0
      ? "empty"
      : resolvedSale
        ? "match"
        : "miss";

  // High-value receiptless catch.
  const highValueReceiptless =
    value.selection === "receiptless" &&
    refundAmount > HIGH_VALUE_RECEIPTLESS_THRESHOLD;

  // -- Items mutations -------------------------------------------------------

  const setItems = (items: ReturnLine[]) => onChange({ ...value, items });

  const addItem = () => {
    const item = catalogItems.find((c) => c.sku === addSku);
    if (!item || addQty <= 0) return;

    const existingIdx = value.items.findIndex((l) => l.sku === addSku);
    if (existingIdx !== -1) {
      setItems(
        value.items.map((l, i) =>
          i === existingIdx ? { ...l, qty: l.qty + addQty } : l,
        ),
      );
      return;
    }
    setItems([
      ...value.items,
      { sku: item.sku, name: item.name, qty: addQty, unitPrice: item.price },
    ]);
    setAddQty(1);
  };

  const setLineQty = (sku: string, qty: number) => {
    if (qty <= 0) {
      setItems(value.items.filter((l) => l.sku !== sku));
      return;
    }
    setItems(value.items.map((l) => (l.sku === sku ? { ...l, qty } : l)));
  };

  const removeLine = (sku: string) =>
    setItems(value.items.filter((l) => l.sku !== sku));

  // -- Pulled-sale handler ---------------------------------------------------

  const handlePickSale = (sale: {
    lines: { sku: string; name: string; qty: number; unitPrice: number }[];
    customerId?: string;
  }) => {
    onChange({
      ...value,
      items: sale.lines.map((l) => ({
        sku: l.sku,
        name: l.name,
        qty: l.qty,
        unitPrice: l.unitPrice,
      })),
      // Only stamp customerId if the form's field is empty — don't clobber
      // a value the cashier already typed.
      customerId:
        value.customerId.length === 0 && sale.customerId
          ? sale.customerId
          : value.customerId,
      // Clear any stale override so the refund auto-recomputes against the
      // newly pulled lines.
      refundOverride: null,
    });
  };

  // -- Render ----------------------------------------------------------------

  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={(e) => e.preventDefault()}
      aria-label="Return entry form"
    >
      {/* Customer block ---------------------------------------------------- */}
      <fieldset className="flex flex-col gap-3" disabled={disabled}>
        <legend className="text-sm font-semibold text-ink mb-1">
          Customer
        </legend>
        <CustomerPicker
          value={value.customerId}
          disabled={disabled}
          onSelect={(customer) => {
            if (!customer) {
              onChange({ ...value, customerId: "", email: "" });
              return;
            }
            onChange({
              ...value,
              customerId: customer.id,
              // Autofill email if the customer has one AND the cashier hasn't
              // typed something custom into the field already.
              email:
                customer.email && value.email.length === 0
                  ? customer.email
                  : value.email,
            });
          }}
        />
        <LabelledInput
          label="Email"
          type="email"
          value={value.email}
          onChange={(email) => onChange({ ...value, email })}
          autoComplete="off"
          placeholder="customer@example.com"
        />
      </fieldset>

      {/* Return-type chooser ---------------------------------------------- */}
      {chooserHidden ? null : (
      <fieldset className="flex flex-col gap-3" disabled={disabled}>
        <legend className="text-sm font-semibold text-ink mb-1">
          Return type
        </legend>
        <div
          role="radiogroup"
          aria-label="Return type"
          className="grid grid-cols-2 gap-3"
        >
          {CHOOSER_CARDS.map((card) => {
            const selected = card.id === value.selection;
            return (
              <button
                key={card.id}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => {
                  // Keep hasReceipt + selection in sync so the rest of the
                  // form (and the JSON preview) reflects the choice.
                  onChange({
                    ...value,
                    selection: card.id,
                    hasReceipt: card.id === "receipted",
                  });
                }}
                className={[
                  "min-h-24 p-4 flex flex-col items-start justify-between text-left",
                  "border transition-colors",
                  selected
                    ? "border-(--accent) bg-(--surface-soft)"
                    : "border-hairline bg-(--surface-soft) hover:bg-(--surface-strong)",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--accent) focus-visible:ring-offset-2 focus-visible:ring-offset-(--surface)",
                ].join(" ")}
              >
                <span className="text-2xl leading-none" aria-hidden="true">
                  {card.emoji}
                </span>
                <span className="flex flex-col">
                  <span className="text-sm font-medium text-ink">
                    {card.label}
                  </span>
                  <span className="text-xs text-ink-soft">{card.subtitle}</span>
                </span>
              </button>
            );
          })}
        </div>

        {/* Conditional sub-flow for the picked card -------------------------- */}
        {value.selection === "receipted" && (
          <ReceiptIdField
            value={value.receiptId}
            onChange={(receiptId) => onChange({ ...value, receiptId })}
            status={receiptIdStatus}
            resolvedSale={resolvedSale}
            daysSincePurchase={daysSincePurchase}
            outsideWindow={outsidePolicyWindow}
            tightestWindowDays={windowInfo.windowDays}
            tightestCategoryName={windowInfo.categoryName}
            currencyCode={currencyCode}
          />
        )}
        {value.selection === "receiptless" && (
          <p className="text-xs text-ink-soft">
            Pick the customer above to run the loyalty lookup. If their
            recent purchases include a match, the chain treats it as
            loyalty-confirmed.
          </p>
        )}
        {value.selection === "exchange" && (
          <ExchangePicker
            value={value}
            onChange={onChange}
            catalogItems={catalogItems}
          />
        )}
        {value.selection === "restricted" && (
          <div
            className="border border-(--verdict-review) bg-(--surface-soft) px-3 py-2"
            role="note"
          >
            <p className="text-xs text-ink">
              Restricted category — opened items require team review.
            </p>
          </div>
        )}

        {/* Auto-detect hint: if any item is restricted but the chooser isn't
            "restricted", warn that the chain will auto-route. */}
        {value.selection !== "restricted" && hasRestrictedItems(value.items) && (
          <div
            className="border border-(--verdict-review) bg-(--surface-soft) px-3 py-2"
            role="note"
          >
            <p className="text-xs text-ink">
              Basket contains a restricted-category item — this return will
              auto-route to the review team regardless of selection.
            </p>
          </div>
        )}
      </fieldset>
      )}

      {/* Items block ------------------------------------------------------- */}
      <fieldset className="flex flex-col gap-3" disabled={disabled}>
        <div className="flex items-center justify-between gap-2">
          <legend className="text-sm font-semibold text-ink">Items</legend>
          <button
            type="button"
            onClick={() => setReceiptModalOpen(true)}
            className="
              text-sm text-(--accent) hover:underline
              focus-visible:outline-none
              focus-visible:ring-2 focus-visible:ring-(--accent)
              focus-visible:ring-offset-2 focus-visible:ring-offset-(--surface)
              rounded-sm
            "
          >
            Pull from recent sale
          </button>
        </div>

        <ReceiptPickerModal
          open={receiptModalOpen}
          onClose={() => setReceiptModalOpen(false)}
          onPick={handlePickSale}
        />

        {/* Cross-check strip: only when a Receipt ID resolves */}
        {resolvedSale ? (
          <OriginalSaleStrip
            sale={resolvedSale}
            currency={currency}
          />
        ) : null}

        {/* High-value receiptless catch (bonus signal) */}
        {highValueReceiptless ? (
          <HighValueReceiptlessChip
            amount={refundAmount}
            currency={currency}
          />
        ) : null}

        {/* Items list */}
        {value.items.length === 0 ? (
          <div className="bg-(--surface-soft) border border-hairline p-3">
            <p className="text-sm text-(--ink-muted)">
              No items yet — pull from a recent sale or add manually below.
            </p>
          </div>
        ) : (
          <ul
            className="bg-(--surface-soft) border border-hairline"
            role="list"
          >
            {value.items.map((line) => (
              <ItemRow
                key={line.sku}
                line={line}
                currency={currency}
                currencyCode={currencyCode}
                onReceipt={resolvedSale ? resolvedSaleSkus.has(line.sku) : null}
                onDec={() => setLineQty(line.sku, line.qty - 1)}
                onInc={() => setLineQty(line.sku, line.qty + 1)}
                onRemove={() => removeLine(line.sku)}
                onConditionChange={(condition) =>
                  setItems(
                    value.items.map((l) =>
                      l.sku === line.sku
                        ? {
                            ...l,
                            condition,
                            // Sealed lines can't carry a claim — clear it
                            // when the cashier toggles back.
                            claim: condition === "sealed" ? null : l.claim,
                          }
                        : l,
                    ),
                  )
                }
                onClaimChange={(claim) =>
                  setItems(
                    value.items.map((l) =>
                      l.sku === line.sku ? { ...l, claim } : l,
                    ),
                  )
                }
                onSnapToCatalog={(catalogUnitPrice) =>
                  setItems(
                    value.items.map((l) =>
                      l.sku === line.sku
                        ? { ...l, unitPrice: catalogUnitPrice }
                        : l,
                    ),
                  )
                }
              />
            ))}
          </ul>
        )}

        {/* Manual add controls */}
        <div className="flex items-end gap-2 flex-wrap">
          <div className="flex flex-col gap-1 flex-1 min-w-[180px]">
            <label
              htmlFor="return-add-sku"
              className="text-xs text-ink-soft"
            >
              SKU
            </label>
            <select
              id="return-add-sku"
              value={addSku}
              onChange={(e) => setAddSku(e.target.value)}
              className="
                h-12 px-3
                bg-surface-soft border border-hairline
                text-ink text-sm
                focus-visible:outline-none
                focus-visible:ring-2 focus-visible:ring-(--accent)
                focus-visible:ring-offset-2 focus-visible:ring-offset-(--surface)
              "
            >
              {catalogItems.map((item) => (
                <option key={item.sku} value={item.sku}>
                  {item.sku} — {item.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1 w-24">
            <label
              htmlFor="return-add-qty"
              className="text-xs text-ink-soft"
            >
              Qty
            </label>
            <input
              id="return-add-qty"
              type="number"
              min={1}
              value={addQty}
              onChange={(e) => {
                const n = Number.parseInt(e.target.value, 10);
                setAddQty(Number.isFinite(n) && n > 0 ? n : 1);
              }}
              className="
                h-12 px-3
                bg-surface-soft border border-hairline
                text-ink text-sm tabular-nums
                focus-visible:outline-none
                focus-visible:ring-2 focus-visible:ring-(--accent)
                focus-visible:ring-offset-2 focus-visible:ring-offset-(--surface)
              "
            />
          </div>
          <Button
            type="button"
            size="md"
            variant="subtle"
            onClick={addItem}
          >
            Add
          </Button>
        </div>
      </fieldset>

      {/* Refund block ------------------------------------------------------ */}
      <fieldset className="flex flex-col gap-2" disabled={disabled}>
        <legend className="text-sm font-semibold text-ink mb-1">
          Refund amount
        </legend>
        <div className="flex items-center gap-3">
          <div className="flex items-center h-12 px-3 bg-surface-soft border border-hairline">
            <span className="text-ink-soft mr-1">
              {currency.symbol}
            </span>
            <input
              type="number"
              min={0}
              step="0.01"
              value={
                overridden
                  ? String(value.refundOverride ?? 0)
                  : subtotal.toFixed(currency.decimalDigits)
              }
              onChange={(e) => {
                const raw = e.target.value;
                if (raw === "") {
                  onChange({ ...value, refundOverride: 0 });
                  return;
                }
                const n = Number.parseFloat(raw);
                onChange({
                  ...value,
                  refundOverride: Number.isFinite(n) ? n : 0,
                });
              }}
              className="
                bg-transparent border-0 outline-0
                text-ink text-base tabular-nums
                w-32
                p-0
              "
              aria-label="Refund amount"
            />
          </div>
          {overridden ? (
            <button
              type="button"
              onClick={() => onChange({ ...value, refundOverride: null })}
              className="text-xs text-(--accent) hover:underline"
            >
              Reset to auto
            </button>
          ) : null}
        </div>
        <p className="text-xs text-ink-soft">
          {overridden ? (
            <>
              Auto: {currency.symbol}
              {subtotal.toFixed(currency.decimalDigits)} (override
              active)
            </>
          ) : (
            <>Calculated from items above.</>
          )}
        </p>
      </fieldset>

      {/* Refund tender ----------------------------------------------------- */}
      <fieldset className="flex flex-col gap-2" disabled={disabled}>
        <legend className="text-sm font-semibold text-ink mb-1">
          Refund tender
        </legend>
        {resolvedSale ? (
          <div className="flex items-center gap-2 -mt-1 mb-1">
            <span
              className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-wide px-2 py-1 border border-hairline bg-(--surface-strong) text-ink-soft"
              title="Tender used at sale time"
            >
              Originally paid · {tenderDisplayLabel(resolvedSale.originalTender)}
            </span>
          </div>
        ) : null}
        <div
          role="radiogroup"
          aria-label="Refund tender"
          className="flex gap-2 flex-wrap"
        >
          {REFUND_TENDER_CHIPS.map((chip) => {
            const active = chip.id === value.refundTender;
            return (
              <button
                key={chip.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onChange({ ...value, refundTender: chip.id })}
                className={
                  active
                    ? "shrink-0 min-h-10 px-3 text-sm font-medium border border-(--accent) bg-(--accent) text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--accent) focus-visible:ring-offset-2 focus-visible:ring-offset-(--surface)"
                    : "shrink-0 min-h-10 px-3 text-sm font-medium border border-hairline bg-(--surface-soft) text-ink active:bg-(--surface-strong) transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--accent) focus-visible:ring-offset-2 focus-visible:ring-offset-(--surface)"
                }
              >
                {chip.label}
              </button>
            );
          })}
        </div>
        {tenderMismatchFlag && resolvedSale ? (
          <p
            className="text-xs text-(--verdict-review) mt-1"
            role="alert"
          >
            Refunding to a different tender than original (
            {tenderDisplayLabel(resolvedSale.originalTender)} →{" "}
            {tenderDisplayLabel(value.refundTender)}). Confirm with customer.
          </p>
        ) : null}
      </fieldset>

      {/* Summary line — small, helps the cashier eyeball what'll be sent. */}
      <div className="flex items-baseline justify-between pt-2 border-t border-hairline">
        <span className="text-sm text-ink-soft">Refund total</span>
        <MoneyDisplay
          amount={refundAmount}
          currency={currency}
          size="lg"
          className="text-ink"
        />
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

interface LabelledInputProps {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  placeholder?: string;
  autoComplete?: string;
}

function LabelledInput({
  label,
  value,
  onChange,
  type = "text",
  placeholder,
  autoComplete,
}: LabelledInputProps) {
  const id = `return-field-${label.replace(/\s+/g, "-").toLowerCase()}`;
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-xs text-ink-soft">
        {label}
      </label>
      <input
        id={id}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        className="
          h-12 px-4
          bg-surface-soft border border-hairline
          text-ink text-sm
          placeholder:text-(--ink-muted)
          focus-visible:outline-none
          focus-visible:ring-2 focus-visible:ring-(--accent)
          focus-visible:ring-offset-2 focus-visible:ring-offset-(--surface)
        "
      />
    </div>
  );
}

interface ItemRowProps {
  line: ReturnLine;
  currency: { code: string; symbol: string; decimalDigits: number };
  currencyCode: string;
  /** null when no Receipt ID has resolved; true if SKU is on the receipt,
   *  false if not. Drives the "On receipt" / "Not on receipt" badge. */
  onReceipt: boolean | null;
  onDec: () => void;
  onInc: () => void;
  onRemove: () => void;
  onConditionChange: (next: "sealed" | "opened") => void;
  onClaimChange: (next: LineClaim) => void;
  /** Snap entered unitPrice to the catalog value when the cashier hits
   *  "Use catalog price" on the spread-flagged inline note. */
  onSnapToCatalog: (catalogUnitPrice: number) => void;
}

function ItemRow({
  line,
  currency,
  currencyCode,
  onReceipt,
  onDec,
  onInc,
  onRemove,
  onConditionChange,
  onClaimChange,
  onSnapToCatalog,
}: ItemRowProps) {
  const lineTotal = line.qty * line.unitPrice;
  const condition = line.condition ?? "sealed";
  const claim = line.claim ?? null;
  const isOpened = condition === "opened";
  const spread = computePriceSpread(line.sku, line.unitPrice, currencyCode);
  return (
    <li className="flex flex-col gap-2 px-3 py-2 border-b border-hairline last:border-b-0">
      <div className="flex items-center gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <div className="text-sm font-medium text-ink truncate">
              {line.name}
            </div>
            {onReceipt === true ? (
              <span
                className="shrink-0 text-[10px] font-medium uppercase tracking-wide px-1.5 py-0.5 border border-hairline text-ink-soft bg-(--surface-strong)"
                title="This SKU is on the resolved receipt"
              >
                On receipt
              </span>
            ) : null}
            {onReceipt === false ? (
              <span
                className="shrink-0 text-[10px] font-medium uppercase tracking-wide px-1.5 py-0.5 border border-(--verdict-block) text-(--verdict-block) bg-(--surface-soft)"
                title="This SKU is NOT on the resolved receipt"
              >
                Not on receipt
              </span>
            ) : null}
          </div>
          <div className="text-xs text-ink-soft tabular-nums">{line.sku}</div>
        </div>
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
        <div className="w-20 text-right shrink-0">
          <MoneyDisplay amount={lineTotal} currency={currency} />
        </div>
        <Button
          size="sm"
          variant="subtle"
          onClick={onRemove}
          aria-label={`Remove ${line.name}`}
          className="!px-0 w-9"
        >
          ×
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-2 pl-1">
        {/* Segmented Sealed | Opened */}
        <div
          role="radiogroup"
          aria-label={`Condition for ${line.name}`}
          className="inline-flex border border-hairline"
        >
          {(["sealed", "opened"] as const).map((opt) => {
            const active = condition === opt;
            return (
              <button
                key={opt}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onConditionChange(opt)}
                className={
                  active
                    ? "min-h-8 px-3 text-xs font-medium bg-(--accent) text-white"
                    : "min-h-8 px-3 text-xs font-medium bg-(--surface) text-ink-soft hover:text-ink"
                }
              >
                {opt === "sealed" ? "Sealed" : "Opened"}
              </button>
            );
          })}
        </div>
        {/* Claim only enabled when Opened */}
        <select
          aria-label={`Claim for ${line.name}`}
          value={claim ?? ""}
          disabled={!isOpened}
          onChange={(e) =>
            onClaimChange((e.target.value || null) as LineClaim)
          }
          className="
            min-h-8 px-2 text-xs
            bg-(--surface-soft) border border-hairline
            text-ink
            disabled:opacity-50 disabled:cursor-not-allowed
            focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--accent)
          "
        >
          <option value="">{isOpened ? "Pick a claim…" : "No claim"}</option>
          {CLAIM_OPTIONS.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
      </div>
      {/* Price-spread catch — fires only when entered price is materially
          below catalog (asymmetric). Inline so the cashier can resolve in
          one tap via the snap-link. */}
      {spread.flagged && spread.catalogUnitPrice !== null ? (
        <div className="pl-1 flex items-start gap-2 flex-wrap">
          <span
            className="text-xs text-(--verdict-review)"
            role="alert"
          >
            Catalog price {currency.symbol}
            {spread.catalogUnitPrice.toFixed(currency.decimalDigits)} — entered{" "}
            {currency.symbol}
            {line.unitPrice.toFixed(currency.decimalDigits)}. Confirm price tag.
          </span>
          <button
            type="button"
            onClick={() => onSnapToCatalog(spread.catalogUnitPrice as number)}
            className="
              text-xs text-(--accent) hover:underline
              focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--accent)
            "
          >
            Use catalog price
          </button>
        </div>
      ) : null}
    </li>
  );
}

// ---------------------------------------------------------------------------
// ExchangePicker — stub for the Exchange card sub-flow. Two SKU dropdowns,
// same-category proxy as the family check (real brand/family lookup TODO).
// ---------------------------------------------------------------------------

interface ExchangePickerProps {
  value: ReturnFormState;
  onChange: (next: ReturnFormState) => void;
  catalogItems: ReadonlyArray<{ sku: string; name: string }>;
}

function ExchangePicker({ value, onChange, catalogItems }: ExchangePickerProps) {
  const family = isExchangeSameFamilySkus(
    value.exchangeOriginalSku,
    value.exchangeNewSku,
  );
  const showFamilyWarning =
    value.exchangeOriginalSku && value.exchangeNewSku && !family;

  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-2 gap-2">
        <div className="flex flex-col gap-1">
          <label
            htmlFor="exchange-original"
            className="text-xs text-ink-soft"
          >
            Original SKU
          </label>
          <select
            id="exchange-original"
            value={value.exchangeOriginalSku}
            onChange={(e) =>
              onChange({ ...value, exchangeOriginalSku: e.target.value })
            }
            className="h-10 px-2 bg-(--surface-soft) border border-hairline text-ink text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--accent)"
          >
            <option value="">Select…</option>
            {catalogItems.map((item) => (
              <option key={item.sku} value={item.sku}>
                {item.sku} — {item.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="exchange-new" className="text-xs text-ink-soft">
            Replacement SKU
          </label>
          <select
            id="exchange-new"
            value={value.exchangeNewSku}
            onChange={(e) =>
              onChange({ ...value, exchangeNewSku: e.target.value })
            }
            className="h-10 px-2 bg-(--surface-soft) border border-hairline text-ink text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--accent)"
          >
            <option value="">Select…</option>
            {catalogItems.map((item) => (
              <option key={item.sku} value={item.sku}>
                {item.sku} — {item.name}
              </option>
            ))}
          </select>
        </div>
      </div>
      {showFamilyWarning ? (
        <p className="text-xs text-(--verdict-block)" role="alert">
          Different category — same-family exchange is not allowed at the
          lane. Route to manager.
        </p>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// ReceiptIdField — Receipt ID input with status affix + policy-window chip.
// Wraps the labelled input pattern and overlays the receipt-resolution
// indicator (✓ match / ⚠ no match in store) plus the per-category window
// chip ("Purchased 47 days ago — outside 7-day window for Snacks").
// ---------------------------------------------------------------------------

interface ReceiptIdFieldProps {
  value: string;
  onChange: (next: string) => void;
  status: "match" | "miss" | "empty";
  resolvedSale: Sale | null | undefined;
  daysSincePurchase: number | null;
  outsideWindow: boolean;
  tightestWindowDays: number | null;
  tightestCategoryName: string | null;
  currencyCode: string;
}

function ReceiptIdField({
  value,
  onChange,
  status,
  resolvedSale,
  daysSincePurchase,
  outsideWindow,
  tightestWindowDays,
  tightestCategoryName,
  currencyCode,
}: ReceiptIdFieldProps) {
  const id = "return-field-receipt-id";

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-xs text-ink-soft">
        Receipt ID
      </label>
      <div className="flex items-stretch gap-2 flex-wrap">
        <input
          id={id}
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete="off"
          placeholder="INV-…"
          className="
            flex-1 min-w-[180px] h-12 px-4
            bg-surface-soft border border-hairline
            text-ink text-sm tabular-nums
            placeholder:text-(--ink-muted)
            focus-visible:outline-none
            focus-visible:ring-2 focus-visible:ring-(--accent)
            focus-visible:ring-offset-2 focus-visible:ring-offset-(--surface)
          "
        />
        {status === "match" && resolvedSale ? (
          <ReceiptStatusChip
            tone="ok"
            icon="check"
            label={`Match · ${resolvedSale.invoiceNumber}`}
          />
        ) : null}
        {status === "miss" ? (
          <ReceiptStatusChip
            tone="warn"
            icon="warn"
            label="No match in this store"
          />
        ) : null}
      </div>
      {/* Policy-window chip: only meaningful when we have both a resolved
          sale (daysSincePurchase) and a category window from the basket. */}
      {daysSincePurchase !== null && tightestWindowDays !== null ? (
        <div className="flex items-center gap-2 flex-wrap">
          <WindowChip
            days={daysSincePurchase}
            windowDays={tightestWindowDays}
            categoryName={tightestCategoryName}
            outsideWindow={outsideWindow}
          />
          {resolvedSale && (
            <MoneyDisplay
              amount={resolvedSale.total}
              currency={{
                code: resolvedSale.currency,
                symbol:
                  resolvedSale.currency === currencyCode ? "" : resolvedSale.currency + " ",
                decimalDigits: 2,
              }}
              className="text-xs text-ink-soft tabular-nums"
            />
          )}
        </div>
      ) : null}
    </div>
  );
}

function ReceiptStatusChip({
  tone,
  icon,
  label,
}: {
  tone: "ok" | "warn";
  icon: "check" | "warn";
  label: string;
}) {
  const tokenClass =
    tone === "ok"
      ? "border-(--verdict-ok) text-(--verdict-ok)"
      : "border-(--verdict-review) text-(--verdict-review)";
  return (
    <span
      className={`shrink-0 inline-flex items-center gap-1.5 h-12 px-3 border ${tokenClass} bg-(--surface-soft) text-xs font-medium`}
      role="status"
    >
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {icon === "check" ? (
          <polyline points="20 6 9 17 4 12" />
        ) : (
          <>
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </>
        )}
      </svg>
      <span className="tabular-nums">{label}</span>
    </span>
  );
}

// ---------------------------------------------------------------------------
// OriginalSaleStrip — compact view of the receipt's stored lines, shown
// above the Items list when a Receipt ID resolves. Per-line "On receipt"
// badges on ItemRow handle the inverse (current items vs. receipt).
// ---------------------------------------------------------------------------

function OriginalSaleStrip({
  sale,
  currency,
}: {
  sale: Sale;
  currency: { code: string; symbol: string; decimalDigits: number };
}) {
  return (
    <div
      className="border border-hairline bg-(--surface-soft) flex flex-col"
      role="region"
      aria-label="Original sale on the resolved receipt"
    >
      <div className="flex items-baseline justify-between gap-2 px-3 py-2 border-b border-hairline">
        <div className="flex flex-col min-w-0">
          <span className="text-xs uppercase tracking-wide text-ink-soft">
            Original sale
          </span>
          <span className="text-sm font-medium text-ink tabular-nums truncate">
            {sale.invoiceNumber}
          </span>
        </div>
        <MoneyDisplay
          amount={sale.total}
          currency={currency}
          className="text-ink tabular-nums"
        />
      </div>
      <ul role="list" className="text-xs">
        {sale.lines.map((l) => (
          <li
            key={l.sku}
            className="grid grid-cols-[1fr_auto_auto] items-center gap-3 px-3 py-1.5 border-b border-hairline last:border-b-0"
          >
            <span className="text-ink truncate">{l.name}</span>
            <span className="text-ink-soft tabular-nums">
              {l.sku} · {l.qty}
            </span>
            <span className="text-ink tabular-nums">
              <MoneyDisplay
                amount={l.qty * l.unitPrice}
                currency={currency}
              />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---------------------------------------------------------------------------
// HighValueReceiptlessChip — bonus catch. Surfaces when the cashier is
// running a receiptless return whose total exceeds the threshold.
// ---------------------------------------------------------------------------

function HighValueReceiptlessChip({
  amount,
  currency,
}: {
  amount: number;
  currency: { code: string; symbol: string; decimalDigits: number };
}) {
  return (
    <div
      className="border-l-4 border-(--verdict-review) border-y border-r border-hairline bg-(--surface-soft) px-3 py-2"
      role="status"
    >
      <p className="text-xs text-ink">
        Receiptless return over {currency.symbol}
        {HIGH_VALUE_RECEIPTLESS_THRESHOLD.toFixed(currency.decimalDigits)} (
        {currency.symbol}
        {amount.toFixed(currency.decimalDigits)}) — manager approval likely.
      </p>
    </div>
  );
}

function WindowChip({
  days,
  windowDays,
  categoryName,
  outsideWindow,
}: {
  days: number;
  windowDays: number;
  categoryName: string | null;
  outsideWindow: boolean;
}) {
  const tokenClass = outsideWindow
    ? "border-(--verdict-review) text-(--verdict-review) bg-(--surface-soft)"
    : "border-hairline text-ink-soft bg-(--surface-soft)";
  const label = outsideWindow
    ? `Purchased ${days} days ago — outside ${windowDays}-day window${
        categoryName ? ` for ${categoryName}` : ""
      }`
    : `Purchased ${days} day${days === 1 ? "" : "s"} ago · within ${windowDays}-day window`;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-1 border ${tokenClass} text-xs tabular-nums`}
      role="status"
    >
      {label}
    </span>
  );
}
