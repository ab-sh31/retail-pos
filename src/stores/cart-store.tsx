"use client";

import {
  createContext,
  useContext,
  useEffect,
  useReducer,
  type Dispatch,
  type ReactNode,
} from "react";
import { computeLineTotals, findProduct } from "@/data/catalog";
import type { RefundTender } from "@/api/types";

const STORAGE_KEY = "pos-cart-store";
const MAX_RECENT_SALES = 20;

// ---------------------------------------------------------------------------
// Domain types (§7)
// ---------------------------------------------------------------------------

export interface CartLine {
  sku: string;
  name: string;
  qty: number;
  unitPrice: number;
}

export interface Sale {
  id: string;
  /** Human-facing receipt id derived from paidAt — format `INV-YYYYMMDDHHmmss`.
   *  Stable, sortable, and unique-per-second per register. Backfilled on
   *  HYDRATE for sales recorded before the field existed. */
  invoiceNumber: string;
  lines: CartLine[];
  subtotal: number;
  tax: number;
  total: number;
  paidAt: string; // ISO
  currency: string; // ISO 4217 code — required; HYDRATE backfills 'USD' for legacy
  customerId?: string;
  /** Tender used at sale time. Read by /returns to flag refund-tender
   *  mismatches at intake. HYDRATE backfills "ORIGINAL" for legacy sales. */
  originalTender: RefundTender;
}

/** Derive the receipt id from a Sale's paidAt timestamp. Pure, deterministic. */
export function makeInvoiceNumber(paidAtIso: string): string {
  const d = new Date(paidAtIso);
  if (Number.isNaN(d.getTime())) return "INV-00000000000000";
  const pad = (n: number, width = 2) => String(n).padStart(width, "0");
  const yyyy = d.getFullYear();
  const mm = pad(d.getMonth() + 1);
  const dd = pad(d.getDate());
  const hh = pad(d.getHours());
  const mi = pad(d.getMinutes());
  const ss = pad(d.getSeconds());
  return `INV-${yyyy}${mm}${dd}${hh}${mi}${ss}`;
}

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

interface CartState {
  lines: CartLine[];
  recentSales: Sale[];
}

const INITIAL_STATE: CartState = {
  lines: [],
  recentSales: [],
};

// ---------------------------------------------------------------------------
// Actions (discriminated union — exhaustive; never check in default)
// ---------------------------------------------------------------------------

type CartAction =
  | { type: "ADD_LINE"; payload: { sku: string; name: string; unitPrice: number } }
  | { type: "REMOVE_LINE"; payload: { sku: string } }
  | { type: "SET_QTY"; payload: { sku: string; qty: number } }
  | { type: "CLEAR_CART" }
  | {
      type: "RECORD_SALE";
      payload: {
        currency: string;
        customerId?: string;
        originalTender: RefundTender;
      };
    }
  | { type: "CLEAR_ALL" }
  | { type: "HYDRATE"; payload: CartState };

// ---------------------------------------------------------------------------
// Reducer
// ---------------------------------------------------------------------------

function cartReducer(state: CartState, action: CartAction): CartState {
  switch (action.type) {
    case "ADD_LINE": {
      const { sku, name, unitPrice } = action.payload;

      const existingIdx = state.lines.findIndex((l) => l.sku === sku);
      if (existingIdx !== -1) {
        const updatedLines = state.lines.map((l, i) =>
          i === existingIdx ? { ...l, qty: l.qty + 1 } : l,
        );
        return { ...state, lines: updatedLines };
      }
      const newLine: CartLine = { sku, name, qty: 1, unitPrice };
      return { ...state, lines: [...state.lines, newLine] };
    }

    case "REMOVE_LINE": {
      return {
        ...state,
        lines: state.lines.filter((l) => l.sku !== action.payload.sku),
      };
    }

    case "SET_QTY": {
      const { sku, qty } = action.payload;
      if (qty <= 0) {
        return { ...state, lines: state.lines.filter((l) => l.sku !== sku) };
      }
      return {
        ...state,
        lines: state.lines.map((l) => (l.sku === sku ? { ...l, qty } : l)),
      };
    }

    case "CLEAR_CART": {
      return { ...state, lines: [] };
    }

    case "RECORD_SALE": {
      if (state.lines.length === 0) return state; // no-op on empty cart

      const { currency, customerId, originalTender } = action.payload;
      const { subtotal, tax, total } = computeLineTotals(state.lines, currency);
      const paidAt = new Date().toISOString();

      const sale: Sale = {
        id: crypto.randomUUID(),
        invoiceNumber: makeInvoiceNumber(paidAt),
        lines: [...state.lines],
        subtotal,
        tax,
        total,
        paidAt,
        currency,
        customerId,
        originalTender,
      };

      const updatedSales = [sale, ...state.recentSales].slice(
        0,
        MAX_RECENT_SALES,
      );

      return { lines: [], recentSales: updatedSales };
    }

    case "CLEAR_ALL": {
      return { lines: [], recentSales: [] };
    }

    case "HYDRATE": {
      // Backfill fields added after the cart-store first shipped to disk:
      //   - currency: defaults to USD for pre-currency sales
      //   - invoiceNumber: derived from paidAt
      //   - originalTender: defaults to "ORIGINAL" for pre-tender sales
      const recentSales = action.payload.recentSales.map((s) => {
        const withCurrency = s.currency ? s : { ...s, currency: "USD" };
        const withInvoice = withCurrency.invoiceNumber
          ? withCurrency
          : {
              ...withCurrency,
              invoiceNumber: makeInvoiceNumber(withCurrency.paidAt),
            };
        return withInvoice.originalTender
          ? withInvoice
          : { ...withInvoice, originalTender: "ORIGINAL" as RefundTender };
      });
      return { ...action.payload, recentSales };
    }

    default: {
      // Exhaustiveness guard — TypeScript will error if a new action type is
      // added to CartAction without a corresponding case above.
      const _exhaustive: never = action;
      return _exhaustive;
    }
  }
}

// ---------------------------------------------------------------------------
// Context
// ---------------------------------------------------------------------------

interface CartContextValue {
  state: CartState;
  dispatch: Dispatch<CartAction>;
}

const CartContext = createContext<CartContextValue | null>(null);

// ---------------------------------------------------------------------------
// Provider
// ---------------------------------------------------------------------------

export function CartStoreProvider({ children }: { children: ReactNode }) {
  // Start with an empty deterministic state so SSR and the first client render
  // agree. We reconcile with localStorage in a useEffect below.
  const [state, dispatch] = useReducer(cartReducer, INITIAL_STATE);

  // Hydrate from localStorage after first paint (SSR-safe).
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as CartState;
        if (
          parsed !== null &&
          typeof parsed === "object" &&
          Array.isArray(parsed.lines) &&
          Array.isArray(parsed.recentSales)
        ) {
          dispatch({ type: "HYDRATE", payload: parsed });
        }
      }
    } catch {
      // Corrupted localStorage — silently start fresh.
    }
  }, []);

  // Persist on every state change.
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Storage quota exceeded or unavailable — ignore.
    }
  }, [state]);

  return (
    <CartContext.Provider value={{ state, dispatch }}>
      {children}
    </CartContext.Provider>
  );
}

// ---------------------------------------------------------------------------
// Public hook — helper methods bound to dispatch
// ---------------------------------------------------------------------------

export interface CartHelpers {
  /** Lines currently in the in-progress cart. */
  lines: CartLine[];
  /** Last ≤20 completed sales, newest first. */
  recentSales: Sale[];
  /** Add one unit of a SKU with pre-resolved name and unit price.
   *  The caller (CatalogPicker) resolves these via getCatalogItemsForCurrency
   *  before dispatching, so the reducer never needs to touch the catalog. */
  addLine: (sku: string, name: string, unitPrice: number) => void;
  /** Remove a SKU line from the cart entirely. */
  removeLine: (sku: string) => void;
  /** Set qty exactly; qty ≤ 0 removes the line. */
  setQty: (sku: string, qty: number) => void;
  /** Wipe all lines without recording a sale. */
  clearCart: () => void;
  /** Build a Sale from current lines, push to recentSales, clear lines.
   *  No-op on empty cart. Requires the active currency code for totals math.
   *  `options.originalTender` defaults to "ORIGINAL" (Card/Original-payment)
   *  when omitted — keeps older call sites working. */
  recordSale: (
    currencyCode: string,
    options?: { customerId?: string; originalTender?: RefundTender },
  ) => void;
  /** Wipe lines and recentSales (settings "Clear demo data"). */
  clearAll: () => void;
  /** One-shot demo seeder. No-op when recentSales already has entries.
   *  /returns calls this once on mount so the receipt-resolution catches
   *  always have something to hit in a fresh browser session. */
  seedDemoSalesIfEmpty: (currencyCode: string) => void;
}

export function useCart(): CartHelpers {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used within CartStoreProvider");

  const { state, dispatch } = ctx;

  return {
    lines: state.lines,
    recentSales: state.recentSales,
    addLine: (sku, name, unitPrice) =>
      dispatch({ type: "ADD_LINE", payload: { sku, name, unitPrice } }),
    removeLine: (sku) => dispatch({ type: "REMOVE_LINE", payload: { sku } }),
    setQty: (sku, qty) => dispatch({ type: "SET_QTY", payload: { sku, qty } }),
    clearCart: () => dispatch({ type: "CLEAR_CART" }),
    recordSale: (currencyCode, options) =>
      dispatch({
        type: "RECORD_SALE",
        payload: {
          currency: currencyCode,
          customerId: options?.customerId,
          originalTender: options?.originalTender ?? "ORIGINAL",
        },
      }),
    clearAll: () => dispatch({ type: "CLEAR_ALL" }),
    seedDemoSalesIfEmpty: (currencyCode) =>
      seedDemoSalesIfEmpty(dispatch, state, currencyCode),
  };
}

// ---------------------------------------------------------------------------
// Demo-data seeding for /returns
//
// When the audience sees an empty store, the receipt-resolution + cross-check
// catches go silent. This helper plants three Sales spanning useful demo
// dates (in-window today, in-window 3 days ago, outside-window 47 days ago
// with a CASH tender for the mismatch catch). Caller decides when to invoke
// — only the /returns page mounts it via useEffect today.
// ---------------------------------------------------------------------------

const DEMO_SALE_BLUEPRINTS: ReadonlyArray<{
  daysAgo: number;
  customerId?: string;
  originalTender: RefundTender;
  lines: Array<{ sku: string; qty: number }>;
}> = [
  {
    daysAgo: 0.25, // ~6 hours ago — clearly in-window
    customerId: undefined,
    originalTender: "ORIGINAL",
    lines: [
      { sku: "STN-001", qty: 1 },
      { sku: "STN-002", qty: 2 },
    ],
  },
  {
    daysAgo: 3,
    customerId: "cust-001",
    originalTender: "ORIGINAL",
    lines: [
      { sku: "SNK-001", qty: 2 },
      { sku: "BEV-001", qty: 1 },
    ],
  },
  {
    daysAgo: 47, // outside even the 30-day beauty window — demo catch
    customerId: "cust-002",
    originalTender: "CASH",
    lines: [{ sku: "BTY-004", qty: 1 }],
  },
];

const DAY_MS = 24 * 60 * 60 * 1000;

/** If no real sales are in the store yet, seed three fabricated ones so the
 *  /returns demo always has something to resolve against. Dispatches one
 *  HYDRATE preserving any in-flight cart lines. No-op when recentSales has
 *  entries (real or seeded). */
export function seedDemoSalesIfEmpty(
  dispatch: Dispatch<CartAction>,
  state: CartState,
  currencyCode: string,
): void {
  if (state.recentSales.length > 0) return;

  const now = Date.now();
  const demoSales: Sale[] = [];

  for (const blueprint of DEMO_SALE_BLUEPRINTS) {
    const paidAt = new Date(now - blueprint.daysAgo * DAY_MS).toISOString();
    const cartLines: CartLine[] = [];
    for (const { sku, qty } of blueprint.lines) {
      const product = findProduct(sku);
      if (!product) continue; // skip lines whose SKU isn't in the catalog
      const unitPrice = product.prices[currencyCode];
      if (unitPrice === undefined) continue;
      cartLines.push({ sku, name: product.name, qty, unitPrice });
    }
    if (cartLines.length === 0) continue;

    const { subtotal, tax, total } = computeLineTotals(cartLines, currencyCode);
    demoSales.push({
      id: crypto.randomUUID(),
      invoiceNumber: makeInvoiceNumber(paidAt),
      lines: cartLines,
      subtotal,
      tax,
      total,
      paidAt,
      currency: currencyCode,
      customerId: blueprint.customerId,
      originalTender: blueprint.originalTender,
    });
  }

  if (demoSales.length === 0) return;

  dispatch({
    type: "HYDRATE",
    payload: { lines: state.lines, recentSales: demoSales },
  });
}
