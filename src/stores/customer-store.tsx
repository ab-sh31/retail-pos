"use client";

import {
  createContext,
  useContext,
  useEffect,
  useReducer,
  type Dispatch,
  type ReactNode,
} from "react";
import type { Customer } from "@seed/schema";
import { SEED_CUSTOMERS } from "@/data/customers";

const STORAGE_KEY = "pos-customer-store";

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

// We only persist the runtime additions. Seeds re-merge at read time so a
// future seed update is instantly visible to existing installs without a
// schema migration here.
interface CustomerState {
  runtime: Customer[];
}

const INITIAL_STATE: CustomerState = { runtime: [] };

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

type CustomerAction =
  | { type: "ADD_CUSTOMER"; payload: Customer }
  | { type: "HYDRATE"; payload: CustomerState };

function customerReducer(
  state: CustomerState,
  action: CustomerAction,
): CustomerState {
  switch (action.type) {
    case "ADD_CUSTOMER":
      return { runtime: [action.payload, ...state.runtime] };
    case "HYDRATE":
      return action.payload;
    default: {
      const _exhaustive: never = action;
      return _exhaustive;
    }
  }
}

// ---------------------------------------------------------------------------
// Context
// ---------------------------------------------------------------------------

interface CustomerContextValue {
  state: CustomerState;
  dispatch: Dispatch<CustomerAction>;
}

const CustomerContext = createContext<CustomerContextValue | null>(null);

// ---------------------------------------------------------------------------
// Provider
// ---------------------------------------------------------------------------

export function CustomerStoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(customerReducer, INITIAL_STATE);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as CustomerState;
        if (
          parsed !== null &&
          typeof parsed === "object" &&
          Array.isArray(parsed.runtime)
        ) {
          dispatch({ type: "HYDRATE", payload: parsed });
        }
      }
    } catch {
      // Corrupted localStorage — silently start fresh.
    }
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Storage quota exceeded or unavailable — ignore.
    }
  }, [state]);

  return (
    <CustomerContext.Provider value={{ state, dispatch }}>
      {children}
    </CustomerContext.Provider>
  );
}

// ---------------------------------------------------------------------------
// Public hook
// ---------------------------------------------------------------------------

export interface CustomerHelpers {
  /** Merged seed + runtime list. Runtime additions come first (newest first
   *  within runtime), seeds follow. */
  customers: Customer[];
  /** Resolve by id across both seed and runtime. */
  findCustomer: (id: string) => Customer | undefined;
  /** Create + persist a new customer. Returns the created Customer so the
   *  caller can immediately select it (e.g. in a picker). */
  addCustomer: (input: {
    name: string;
    email?: string;
    phone?: string;
  }) => Customer;
}

export function useCustomers(): CustomerHelpers {
  const ctx = useContext(CustomerContext);
  if (!ctx)
    throw new Error("useCustomers must be used within CustomerStoreProvider");

  const { state, dispatch } = ctx;

  // Runtime first so the most recent additions surface at the top.
  const customers = [...state.runtime, ...SEED_CUSTOMERS];

  return {
    customers,
    findCustomer: (id) => customers.find((c) => c.id === id),
    addCustomer: ({ name, email, phone }) => {
      const trimmedEmail = email?.trim();
      const trimmedPhone = phone?.trim();
      const customer: Customer = {
        id: crypto.randomUUID(),
        name: name.trim(),
        ...(trimmedEmail ? { email: trimmedEmail } : {}),
        ...(trimmedPhone ? { phone: trimmedPhone } : {}),
        createdAt: new Date().toISOString(),
      };
      dispatch({ type: "ADD_CUSTOMER", payload: customer });
      return customer;
    },
  };
}
