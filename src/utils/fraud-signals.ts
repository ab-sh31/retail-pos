// Pure helper functions powering the /returns demo-anti-fraud surface.
// Imported by ReturnForm + the /returns page; no React, no IO, no
// localStorage. Every export is referentially transparent and tree-shakeable.

import { findProduct, findCategory } from "@/data/catalog";
import type { Sale } from "@/stores/cart-store";
import type { RefundTender } from "@/api/types";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** Asymmetric tolerance: a line is flagged when entered unit price is more
 *  than 20% below the catalog price. Catches tag-swap; ignores legitimate
 *  cashier-marked-down damaged items. */
export const PRICE_SPREAD_TOLERANCE = 0.2;

/** Above this refund total, a receiptless return is loud enough to warn
 *  the cashier inline ("manager approval likely"). In the active currency. */
export const HIGH_VALUE_RECEIPTLESS_THRESHOLD = 150;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface CategoryWindowResult {
  /** The tightest category-window in days across the basket. Null when the
   *  basket has no products that resolve through findProduct → findCategory
   *  (or every product's category has no returnWindowDays). */
  windowDays: number | null;
  /** Display name of the category whose window is tightest. Used as the
   *  chip's secondary line ("for Snacks & Confectionery"). */
  categoryName: string | null;
}

export interface PriceSpreadResult {
  /** Catalog unit price for this SKU in the active currency, or null if
   *  the SKU isn't in the catalog or has no price in that currency. */
  catalogUnitPrice: number | null;
  /** (catalog − entered) / catalog. Clamped at 0 when entered ≥ catalog
   *  (asymmetric — we only flag underpricing). Null when catalog is null. */
  spreadPct: number | null;
  /** True when spreadPct > PRICE_SPREAD_TOLERANCE. */
  flagged: boolean;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Returns the tightest return-window across the basket. Resolves each
 *  line's product → category → returnWindowDays; the minimum value (and
 *  whichever category set it) wins. */
export function computeTightestWindow(
  lines: ReadonlyArray<{ sku: string }>,
  // currencyCode is unused today — accepting it now so a future per-currency
  // policy table can land without changing the signature.
  _currencyCode: string, // eslint-disable-line @typescript-eslint/no-unused-vars
): CategoryWindowResult {
  let windowDays: number | null = null;
  let categoryName: string | null = null;

  for (const line of lines) {
    const product = findProduct(line.sku);
    if (!product) continue;
    const category = findCategory(product.categoryId);
    if (!category) continue;
    // Defensive: tolerate seeds that haven't shipped returnWindowDays yet.
    const window = (category as { returnWindowDays?: number }).returnWindowDays;
    if (typeof window !== "number") continue;
    if (windowDays === null || window < windowDays) {
      windowDays = window;
      categoryName = category.name;
    }
  }

  return { windowDays, categoryName };
}

/** Whole days elapsed between two ISO timestamps. `later` defaults to now.
 *  Negative when `earlier` is in the future. */
export function daysBetween(earlierIso: string, laterIso?: string): number {
  const earlier = new Date(earlierIso).getTime();
  const later = laterIso ? new Date(laterIso).getTime() : Date.now();
  if (Number.isNaN(earlier) || Number.isNaN(later)) return 0;
  return Math.floor((later - earlier) / MS_PER_DAY);
}

/** Case-insensitive, trimmed lookup of a sale by its invoice number. */
export function findSaleByInvoice(
  recentSales: ReadonlyArray<Sale>,
  invoiceNumber: string,
): Sale | null {
  const needle = invoiceNumber.trim().toLowerCase();
  if (needle.length === 0) return null;
  const match = recentSales.find(
    (s) => s.invoiceNumber.toLowerCase() === needle,
  );
  return match ?? null;
}

/** Asymmetric price-spread analysis for a single line. Only flags lines
 *  where the cashier-entered price is meaningfully below the catalog price. */
export function computePriceSpread(
  sku: string,
  enteredUnitPrice: number,
  currencyCode: string,
): PriceSpreadResult {
  const product = findProduct(sku);
  const catalogUnitPrice =
    product && product.prices[currencyCode] !== undefined
      ? product.prices[currencyCode]
      : null;

  if (catalogUnitPrice === null || catalogUnitPrice <= 0) {
    return { catalogUnitPrice, spreadPct: null, flagged: false };
  }

  const rawSpread = (catalogUnitPrice - enteredUnitPrice) / catalogUnitPrice;
  const spreadPct = Math.max(0, rawSpread);
  return {
    catalogUnitPrice,
    spreadPct,
    flagged: spreadPct > PRICE_SPREAD_TOLERANCE,
  };
}

/** True when the form's chosen refund tender differs from the sale's
 *  original tender. False if either side is missing. */
export function isTenderMismatch(
  refundTender: RefundTender,
  originalTender: RefundTender | undefined | null,
): boolean {
  if (!originalTender) return false;
  return refundTender !== originalTender;
}
