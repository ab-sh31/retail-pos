// Runtime catalog adapter. Re-exports the seed data for use by the cashier UI.
// Consumers import from here, never from @seed/* directly, so the seed shape
// is isolated to this one boundary.

import type { Category, Currency, Product } from "@seed/schema";
import PRODUCTS_JSON from "@seed/products.json";
import CATEGORIES_JSON from "@seed/categories.json";
import CURRENCIES_JSON from "@seed/currencies.json";

// TypeScript widens JSON imports to their inferred literal shapes; cast through
// `unknown` to the authoritative seed types to restore proper typing.
export const PRODUCTS: ReadonlyArray<Product> =
  PRODUCTS_JSON as unknown as Product[];
export const CATEGORIES: ReadonlyArray<Category> =
  CATEGORIES_JSON as unknown as Category[];
export const CURRENCIES: ReadonlyArray<Currency> =
  CURRENCIES_JSON as unknown as Currency[];

export const DEFAULT_CURRENCY_CODE = "USD";

// ---------------------------------------------------------------------------
// Shape the cashier UI consumes — narrower than Product. Carries the resolved
// price in whichever currency the caller asked for, so consumers (CatalogPicker,
// ReturnForm) don't need to know about PriceMap.
// ---------------------------------------------------------------------------

export interface CatalogItem {
  sku: string;
  name: string;
  categoryId: string;
  price: number;
}

// ---------------------------------------------------------------------------
// Lookups
// ---------------------------------------------------------------------------

export function findProduct(sku: string): Product | undefined {
  return PRODUCTS.find((p) => p.sku === sku);
}

export function findCategory(id: string): Category | undefined {
  return CATEGORIES.find((c) => c.id === id);
}

export function findCurrency(code: string): Currency | undefined {
  return CURRENCIES.find((c) => c.code === code);
}

/** Throws if the currency code is not in the seed. Use when the caller has
 *  already validated the code (e.g. after readInitialCode in the hook). */
export function getCurrency(code: string): Currency {
  const c = findCurrency(code);
  if (!c) throw new Error(`Unknown currency code: ${code}`);
  return c;
}

/** Resolve to the named currency or fall back to USD (for historical records
 *  that may carry a missing / unknown currency code). */
export function findCurrencyOrUSD(code: string | undefined | null): Currency {
  if (code) {
    const found = findCurrency(code);
    if (found) return found;
  }
  return getCurrency(DEFAULT_CURRENCY_CODE);
}

// ---------------------------------------------------------------------------
// Catalog items for a given currency code
// ---------------------------------------------------------------------------

/** The flat list the picker iterates over. Sorted by category.sortOrder,
 *  then sku. Products whose currency price is missing are skipped. */
export function getCatalogItemsForCurrency(code: string): CatalogItem[] {
  const items: CatalogItem[] = [];

  for (const product of PRODUCTS) {
    const price = product.prices[code];
    if (price === undefined) continue; // currency not priced for this product
    items.push({
      sku: product.sku,
      name: product.name,
      categoryId: product.categoryId,
      price,
    });
  }

  // Sort: category.sortOrder ascending, then sku ascending for stable order.
  items.sort((a, b) => {
    const catA = findCategory(a.categoryId)?.sortOrder ?? 999;
    const catB = findCategory(b.categoryId)?.sortOrder ?? 999;
    if (catA !== catB) return catA - catB;
    return a.sku.localeCompare(b.sku);
  });

  return items;
}

// ---------------------------------------------------------------------------
// Tax helpers
// ---------------------------------------------------------------------------

/** Round n to the number of decimal digits the currency uses.
 *  0-decimal currencies (JPY, KRW, VND, IDR) get integer rounding.
 *  2-decimal currencies (USD, EUR, …) get cent rounding. */
function roundToCurrency(n: number, digits: number): number {
  const factor = Math.pow(10, digits);
  return Math.round(n * factor) / factor;
}

/** Per-line tax: qty × unitPrice × category.taxRate.
 *  If the SKU's category is unknown, defaults to 0% tax (defensive). */
export function computeLineTax(line: {
  sku: string;
  qty: number;
  unitPrice: number;
}): number {
  const product = findProduct(line.sku);
  const category = product ? findCategory(product.categoryId) : undefined;
  const taxRate = category?.taxRate ?? 0;
  return line.qty * line.unitPrice * taxRate;
}

export interface LineTotalsBreakdown {
  subtotal: number;
  tax: number;
  total: number;
  /** Per-category breakdown — useful for receipts later. */
  byCategory: Array<{
    categoryId: string;
    taxRate: number;
    subtotal: number;
    tax: number;
  }>;
}

/** Compute subtotal / weighted tax / total for an array of cart lines.
 *  All values are rounded to the active currency's decimal precision. */
export function computeLineTotals(
  lines: Array<{ sku: string; qty: number; unitPrice: number }>,
  currencyCode: string,
): LineTotalsBreakdown {
  const currency = findCurrency(currencyCode);
  const digits = currency?.decimalDigits ?? 2;

  // Accumulate per-category buckets so the breakdown stays accurate even when
  // multiple lines share the same category.
  const buckets = new Map<
    string,
    { taxRate: number; subtotal: number; tax: number }
  >();

  for (const line of lines) {
    const product = findProduct(line.sku);
    const category = product ? findCategory(product.categoryId) : undefined;
    const categoryId = category?.id ?? "__unknown__";
    const taxRate = category?.taxRate ?? 0;
    const lineSubtotal = line.qty * line.unitPrice;
    const lineTax = lineSubtotal * taxRate;

    const bucket = buckets.get(categoryId);
    if (bucket) {
      bucket.subtotal += lineSubtotal;
      bucket.tax += lineTax;
    } else {
      buckets.set(categoryId, { taxRate, subtotal: lineSubtotal, tax: lineTax });
    }
  }

  let rawSubtotal = 0;
  let rawTax = 0;
  const byCategory: LineTotalsBreakdown["byCategory"] = [];

  for (const [categoryId, bucket] of buckets) {
    rawSubtotal += bucket.subtotal;
    rawTax += bucket.tax;
    byCategory.push({
      categoryId,
      taxRate: bucket.taxRate,
      subtotal: roundToCurrency(bucket.subtotal, digits),
      tax: roundToCurrency(bucket.tax, digits),
    });
  }

  const subtotal = roundToCurrency(rawSubtotal, digits);
  const tax = roundToCurrency(rawTax, digits);
  const total = roundToCurrency(rawSubtotal + rawTax, digits);

  return { subtotal, tax, total, byCategory };
}
