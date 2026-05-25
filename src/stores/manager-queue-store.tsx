"use client";

import {
  createContext,
  useContext,
  useEffect,
  useReducer,
  type Dispatch,
  type ReactNode,
} from "react";
import type { Verdict } from "@/api/types";

const STORAGE_KEY = "pos-manager-queue";
const MAX_RESOLVED = 20;

// ---------------------------------------------------------------------------
// Domain type (§7) — Return
// ---------------------------------------------------------------------------
// Defined here (not re-exported from api/types) because it is a POS-side
// domain object. It imports Verdict from the API types module.

export interface ReturnLine {
  sku: string;
  name: string;
  qty: number;
  unitPrice: number;
  /** Per-line condition captured at intake. Defaults to "sealed" so existing
   *  state (e.g. localStorage from before this field landed) is consistent. */
  condition?: "sealed" | "opened";
  /** Reason on the line when condition is "opened". Null for sealed lines. */
  claim?:
    | null
    | "defect"
    | "allergic_reaction"
    | "not_charging"
    | "faulty"
    | "wrong_size"
    | "other";
}

export interface PosReturn {
  id: string;
  customerId: string;
  customerEmail: string;
  lines: ReturnLine[];
  refundAmount: number;
  hasReceipt: boolean;
  originalReceiptId?: string;
  submittedAt: string; // ISO
  verdict: Verdict | null; // null while pending
  managerOverride?: "APPROVE" | "DECLINE";
  finalStatus: "PROCESSED" | "DECLINED" | "PENDING_REVIEW";
  currency: string; // ISO 4217 code — required; HYDRATE backfills 'USD' for legacy
}

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

interface ManagerQueueState {
  /** Returns awaiting a manager override (finalStatus === 'PENDING_REVIEW'). */
  pending: PosReturn[];
  /** Resolved returns (PROCESSED or DECLINED), capped at 20, newest first. */
  resolved: PosReturn[];
}

const INITIAL_STATE: ManagerQueueState = {
  pending: [],
  resolved: [],
};

// ---------------------------------------------------------------------------
// Actions (discriminated union — exhaustive)
// ---------------------------------------------------------------------------

type ManagerQueueAction =
  | { type: "ENQUEUE"; payload: { returnItem: PosReturn } }
  | { type: "APPROVE"; payload: { id: string } }
  | { type: "DECLINE"; payload: { id: string } }
  | { type: "CLEAR_ALL" }
  | { type: "HYDRATE"; payload: ManagerQueueState };

// ---------------------------------------------------------------------------
// Reducer
// ---------------------------------------------------------------------------

function managerQueueReducer(
  state: ManagerQueueState,
  action: ManagerQueueAction
): ManagerQueueState {
  switch (action.type) {
    case "ENQUEUE": {
      return {
        ...state,
        pending: [...state.pending, action.payload.returnItem],
      };
    }

    case "APPROVE": {
      const { id } = action.payload;
      const target = state.pending.find((r) => r.id === id);
      if (!target) return state; // no-op if not found

      const approved: PosReturn = {
        ...target,
        managerOverride: "APPROVE",
        finalStatus: "PROCESSED",
      };
      const resolved = [approved, ...state.resolved].slice(0, MAX_RESOLVED);

      return {
        pending: state.pending.filter((r) => r.id !== id),
        resolved,
      };
    }

    case "DECLINE": {
      const { id } = action.payload;
      const target = state.pending.find((r) => r.id === id);
      if (!target) return state;

      const declined: PosReturn = {
        ...target,
        managerOverride: "DECLINE",
        finalStatus: "DECLINED",
      };
      const resolved = [declined, ...state.resolved].slice(0, MAX_RESOLVED);

      return {
        pending: state.pending.filter((r) => r.id !== id),
        resolved,
      };
    }

    case "CLEAR_ALL": {
      return { pending: [], resolved: [] };
    }

    case "HYDRATE": {
      // Backfill currency on any PosReturn written before this field existed.
      const backfill = (r: PosReturn): PosReturn =>
        r.currency ? r : { ...r, currency: "USD" };
      return {
        pending: action.payload.pending.map(backfill),
        resolved: action.payload.resolved.map(backfill),
      };
    }

    default: {
      // Exhaustiveness guard.
      const _exhaustive: never = action;
      return _exhaustive;
    }
  }
}

// ---------------------------------------------------------------------------
// Context
// ---------------------------------------------------------------------------

interface ManagerQueueContextValue {
  state: ManagerQueueState;
  dispatch: Dispatch<ManagerQueueAction>;
}

const ManagerQueueContext = createContext<ManagerQueueContextValue | null>(null);

// ---------------------------------------------------------------------------
// Provider
// ---------------------------------------------------------------------------

export function ManagerQueueStoreProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [state, dispatch] = useReducer(managerQueueReducer, INITIAL_STATE);

  // Hydrate from localStorage after mount (SSR-safe).
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as ManagerQueueState;
        if (
          parsed !== null &&
          typeof parsed === "object" &&
          Array.isArray(parsed.pending) &&
          Array.isArray(parsed.resolved)
        ) {
          dispatch({ type: "HYDRATE", payload: parsed });
        }
      }
    } catch {
      // Corrupted localStorage — start fresh.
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
    <ManagerQueueContext.Provider value={{ state, dispatch }}>
      {children}
    </ManagerQueueContext.Provider>
  );
}

// ---------------------------------------------------------------------------
// Public hook — helper methods bound to dispatch
// ---------------------------------------------------------------------------

export interface ManagerQueueHelpers {
  /** Returns awaiting manager action. */
  pending: PosReturn[];
  /** Resolved returns (PROCESSED or DECLINED), newest first, capped at 20. */
  resolved: PosReturn[];
  /** Push a freshly-built Return onto the pending queue. */
  enqueue: (returnItem: PosReturn) => void;
  /** Move a pending return to resolved with APPROVE override → PROCESSED. */
  approve: (id: string) => void;
  /** Move a pending return to resolved with DECLINE override → DECLINED. */
  decline: (id: string) => void;
  /** Wipe both arrays (settings "Clear demo data"). */
  clearAll: () => void;
}

export function useManagerQueue(): ManagerQueueHelpers {
  const ctx = useContext(ManagerQueueContext);
  if (!ctx) {
    throw new Error(
      "useManagerQueue must be used within ManagerQueueStoreProvider"
    );
  }

  const { state, dispatch } = ctx;

  return {
    pending: state.pending,
    resolved: state.resolved,
    enqueue: (returnItem) =>
      dispatch({ type: "ENQUEUE", payload: { returnItem } }),
    approve: (id) => dispatch({ type: "APPROVE", payload: { id } }),
    decline: (id) => dispatch({ type: "DECLINE", payload: { id } }),
    clearAll: () => dispatch({ type: "CLEAR_ALL" }),
  };
}
