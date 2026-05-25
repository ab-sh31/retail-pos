// Wire-level types for the fraud-detection backend. Mirror of CONTEXT.md §6.
// Pure types: no runtime code lives here.

export interface GraphListItem {
  id: string;
  name: string;
  updatedAt: string;
  nodeCount: number;
}

// Canonical chain payload. Every fraud-detection chain we point at consumes
// this shape; per-scenario signal values are merged in by buildPayload at
// submit time (see src/data/scenarios.ts → SCENARIO_PRESETS).
export type RefundTender =
  | "ORIGINAL"
  | "LOYALTY_WALLET"
  | "STORE_CREDIT"
  | "CASH";

export type LineCondition = "sealed" | "opened";

export type LineClaim =
  | null
  | "defect"
  | "allergic_reaction"
  | "not_charging"
  | "faulty"
  | "wrong_size"
  | "other";

export type LoyaltyTier = "silver" | "gold" | null;

export interface ReturnPayloadItem {
  sku: string;          // matches data/seed/products.json sku
  categoryId: string;   // matches data/seed/categories.json id
  qty: number;
  unitPrice: number;    // in `currency`
  condition: LineCondition;
  claim: LineClaim;
  /** At-intake signal: (catalogUnitPrice − enteredUnitPrice) / catalogUnitPrice,
   *  clamped at 0 (asymmetric, only flags underpricing). Omitted when the
   *  SKU isn't in the catalog or has no price in the active currency. */
  priceSpreadPct?: number;
}

export interface ReturnPayload {
  channel: "in-store";
  storeId: string;
  currency: string;     // ISO-4217, matches products.json keys
  evaluatedAt: string;  // ISO
  originalTxnId: string | null;
  receiptPresent: boolean;
  receiptIssuedAt: string | null;
  refundTenderRequested: RefundTender;
  isExchangeSameFamily: boolean;
  items: ReturnPayloadItem[];
  loyaltyId: string | null;
  loyaltyTier: LoyaltyTier;
  loyaltyHistoryConfirmsReceipt: boolean;
  customer90dReturns: number;
  customer90dReturnStores: number;
  customer90dReceiptlessReturnsPct: number; // 0–1
  customer90dRefundAggregate: number;       // in `currency`
  crossStoreReturn: boolean;
  currencyMismatch: boolean;
  /** At-intake signal: refundTenderRequested differs from the resolved
   *  sale's originalTender. Defaults to false when no sale is resolved. */
  tenderMismatch?: boolean;
}

// Uniform verdict shape every chain emits. The action drives which UI variant
// + which downstream record action the cashier sees.
export type VerdictAction =
  | 'CASHIER_APPROVE'   // refund at the lane
  | 'MANAGER_OVERRIDE'  // page a manager
  | 'REVIEW_TEAM';      // hold for async review

export interface Verdict {
  action: VerdictAction;
  reason: string;
  riskLevel?: 'LOW' | 'MEDIUM' | 'HIGH';
  /** Names of intake/chain signals that contributed to the verdict.
   *  Rendered as a chip stack on VerdictPanel for the demo. Backfilled
   *  from `reasons[]` at the API boundary if a chain emits the legacy
   *  plural shape (see api/graphs.ts). */
  signals?: string[];
}

/** Same union as RefundTender — aliased for the Sale.originalTender field
 *  so the intent at the call site is obvious. */
export type LineTender = RefundTender;

export interface EvaluateResponse {
  result: Verdict;
  trace?: Record<string, unknown>; // Zen's per-node trace when ?trace=1
}

// Discriminated union of every non-2xx response shape the backend emits.
// React components pattern-match on `error.name` to pick the right UX.
export type BackendErrorName =
  | 'INPUT_VALIDATION_ERROR' // 400 — request shape invalid (treat as a POS bug)
  | 'NOT_FOUND_ERROR' // 404 — configured graphId doesn't exist
  | 'GRAPH_EVALUATION_ERROR' // 422 — Zen threw mid-graph; soft-fail to manager review
  | 'INTERNAL_SERVER_ERROR'; // 500 / network — soft-fail to manager review

// 400 (Joi) emits an array of validation issues; 422 (Zen) emits a single
// object pointing at the failing node. Keep both shapes so callers can narrow.
export type BackendErrorCause =
  | Array<{ message: string; path: (string | number)[]; type?: string }>
  | { message: string; nodeId?: string; nodeKind?: string; source?: string };

export interface BackendErrorEnvelope {
  status: number;
  name: BackendErrorName;
  message: string;
  cause?: BackendErrorCause;
}
