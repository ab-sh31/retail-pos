// Chain routing for the new five-chain catalog.
//
// pickChain() implements the brief's priority order:
//   1. System pre-emption: serial-returner pattern OR cross-store+currency
//      mismatch → 'flagged-customer-return'.
//   2. Restricted-category auto-detect: any item in mother-baby /
//      health-wellness → 'restricted-category-return'.
//   3. Cashier's intake selection: receipted / receiptless / exchange /
//      restricted → the corresponding chain.
//
// The returned ChainId is a POS-side slug. The backend graphId is resolved
// at submit time by matching the chain's display name (CHAIN_NAMES below)
// against the `name` field on GET /graph results — see resolveGraphId().

import type { GraphListItem, ReturnPayload } from "@/api/types";

export type ChainId =
  | "receipted-return"
  | "receiptless-return"
  | "exchange"
  | "restricted-category-return"
  | "flagged-customer-return";

export type CashierSelection =
  | "receipted"
  | "receiptless"
  | "exchange"
  | "restricted";

/** Display names the backend stores on each chain's `name` field. Case-
 *  insensitive match at resolve time so trivial casing drift is forgiven. */
export const CHAIN_NAMES: Record<ChainId, string> = {
  "receipted-return": "With receipt return",
  "receiptless-return": "Without receipt return",
  "exchange": "Exchange",
  "restricted-category-return": "Restricted category return",
  "flagged-customer-return": "Flagged customer return",
};

/** Look up the backend graph id for a chain by matching the chain's display
 *  name against the list from GET /graph. Returns null if no graph in the
 *  list matches (the caller surfaces the toast). */
export function resolveGraphId(
  chainId: ChainId,
  graphs: GraphListItem[] | undefined,
): string | null {
  if (!graphs) return null;
  const target = CHAIN_NAMES[chainId].toLowerCase();
  const match = graphs.find((g) => g.name.toLowerCase() === target);
  return match ? match.id : null;
}

const SERIAL_RETURNER_GATES = {
  returns: 10,
  stores: 3,
  receiptlessPct: 0.5,
  aggregate: 800,
} as const;

const RESTRICTED_CATEGORIES = new Set([
  "mother-baby",
  "health-wellness",
]);

/** True when the payload trips a fraud-team review pattern. Lets the UI
 *  show the pre-emption banner before the cashier picks anything. */
export function isPreemptedToFlagged(payload: ReturnPayload): boolean {
  const serialReturner =
    payload.customer90dReturns >= SERIAL_RETURNER_GATES.returns &&
    payload.customer90dReturnStores >= SERIAL_RETURNER_GATES.stores &&
    payload.customer90dReceiptlessReturnsPct >=
      SERIAL_RETURNER_GATES.receiptlessPct &&
    payload.customer90dRefundAggregate >= SERIAL_RETURNER_GATES.aggregate;

  const crossBorderAnomaly =
    payload.crossStoreReturn && payload.currencyMismatch;

  return serialReturner || crossBorderAnomaly;
}

/** Why the pre-emption banner fired. Returns null if not pre-empted. */
export function preemptReason(payload: ReturnPayload): string | null {
  const serialReturner =
    payload.customer90dReturns >= SERIAL_RETURNER_GATES.returns &&
    payload.customer90dReturnStores >= SERIAL_RETURNER_GATES.stores &&
    payload.customer90dReceiptlessReturnsPct >=
      SERIAL_RETURNER_GATES.receiptlessPct &&
    payload.customer90dRefundAggregate >= SERIAL_RETURNER_GATES.aggregate;
  if (serialReturner) return "serial returner";

  if (payload.crossStoreReturn && payload.currencyMismatch)
    return "cross-store anomaly";

  return null;
}

/** True if any line item belongs to a regulated category. Used both for
 *  pickChain's auto-detect step and for showing the yellow restricted note. */
export function hasRestrictedItems(payload: ReturnPayload): boolean {
  return payload.items.some((i) => RESTRICTED_CATEGORIES.has(i.categoryId));
}

const SELECTION_TO_CHAIN: Record<CashierSelection, ChainId> = {
  receipted: "receipted-return",
  receiptless: "receiptless-return",
  exchange: "exchange",
  restricted: "restricted-category-return",
};

/** Picks the chain to evaluate against. */
export function pickChain(
  payload: ReturnPayload,
  selection: CashierSelection | null,
): ChainId {
  if (isPreemptedToFlagged(payload)) return "flagged-customer-return";
  if (hasRestrictedItems(payload)) return "restricted-category-return";
  if (selection) return SELECTION_TO_CHAIN[selection];
  // Cashier hasn't picked yet and nothing pre-empts — defer to manager.
  return "flagged-customer-return";
}
