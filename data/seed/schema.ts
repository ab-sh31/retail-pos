// Schema for the seeded POS catalog under data/seed/.
//
// The runtime catalog (src/data/catalog.ts) re-exports a subset of these for
// use by the cart store. Anything that needs the full catalog can import from
// here directly via the path alias once scaffolded.

export interface Category {
  id: string;          // kebab-case slug, e.g. "snacks-confectionery"
  name: string;        // display name shown on the register grid
  description: string; // short blurb for the settings/admin surface
  taxRate: number;     // decimal, e.g. 0.08 for 8%
  /** Days a sealed-condition return of this category is in-policy. The
   *  /returns form uses the tightest window across the basket as the
   *  return policy window for the whole return. */
  returnWindowDays: number;
  sortOrder: number;   // display order on the register grid (lower = first)
}

export interface Currency {
  code: string;          // ISO 4217, e.g. "USD"
  symbol: string;        // printed glyph, e.g. "$", "¥", "₩"
  name: string;          // "US Dollar"
  country: string;       // primary issuing country / zone
  decimalDigits: number; // 2 for most; 0 for JPY/KRW/VND/IDR
  ratePerUSD: number;    // 1 USD = ratePerUSD units of this currency (demo rates, not live)
}

// Map of ISO 4217 code -> price in that currency's major units.
// Currencies with decimalDigits=0 (JPY, KRW, IDR, VND) hold integer values.
export type PriceMap = Record<string, number>;

export interface Product {
  sku: string;         // stable identifier, e.g. "SNK-001"
  name: string;        // shelf-tag name, includes brand + size where relevant
  categoryId: string;  // FK -> Category.id
  brand: string;
  prices: PriceMap;    // keyed by Currency.code
  unit: string;        // pack descriptor ("each", "75g", "500ml", "4-pack")
  barcode: string;     // 13-digit EAN, fabricated for demo data
  description: string; // one-line product summary
}

export interface Customer {
  id: string;          // "cust-001..cust-NNN" for seeds; uuid for runtime-added
  name: string;        // display name — required
  email?: string;      // optional today; ReturnPayload may demand it later
  phone?: string;      // optional; free-form for now (E.164 not enforced)
  createdAt: string;   // ISO timestamp

  // Loyalty tier the chain payload reads as `loyaltyTier`. Optional — most
  // customers don't have one.
  loyaltyTier?: "silver" | "gold";

  // Optional return-history fields read by the POS pre-emption check at
  // intake time. Real backend integration will hydrate these per-lookup;
  // seeded values let us demo the flagged-customer banner end-to-end.
  customer90dReturns?: number;             // count of returns in last 90 days
  customer90dReturnStores?: number;        // distinct stores in last 90 days
  customer90dReceiptlessReturnsPct?: number; // 0–1
  customer90dRefundAggregate?: number;     // in store currency (demo: SGD)
  /** Last return was at a different store. Trips the cross-store leg of the
   *  pre-emption check when combined with currencyMismatchFlag. */
  crossStoreFlag?: boolean;
  /** Last return's receipt currency differed from the lane currency. */
  currencyMismatchFlag?: boolean;
}
