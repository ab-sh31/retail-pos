"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useReducer,
  type ReactNode,
} from "react";

export type Role = "cashier" | "manager";

interface RoleContextValue {
  role: Role;
  /** True once we've hydrated from localStorage (post-mount on the client).
   *  Use this to gate route guards / Manager-tab visibility so the cashier
   *  default doesn't flash a redirect for users who are legitimately managers. */
  hydrated: boolean;
  /** Attempts to switch into manager mode. Returns false on bad PIN. */
  switchToManager: (pin: string) => boolean;
  /** Steps down to cashier. No PIN required (anyone can downgrade). */
  switchToCashier: () => void;
}

const RoleContext = createContext<RoleContextValue | null>(null);

const STORAGE_KEY = "pos-role";
// Visual gate only (CONTEXT.md §13 — no real auth in v1). The PIN lives in
// NEXT_PUBLIC_* so it's bundled into the browser anyway; treat it as a UX
// speed-bump, not a security control.
const MANAGER_PIN = process.env.NEXT_PUBLIC_MANAGER_PIN ?? "1234";

interface RoleState {
  role: Role;
  hydrated: boolean;
}

type RoleAction =
  | { type: "HYDRATE"; payload: Role }
  | { type: "SET_ROLE"; payload: Role };

const INITIAL_STATE: RoleState = { role: "cashier", hydrated: false };

function roleReducer(state: RoleState, action: RoleAction): RoleState {
  switch (action.type) {
    case "HYDRATE":
      return { role: action.payload, hydrated: true };
    case "SET_ROLE":
      return { ...state, role: action.payload };
    default:
      return state;
  }
}

export function RoleProvider({ children }: { children: ReactNode }) {
  // Always start as cashier on the server / first paint so SSR markup is
  // stable. The HYDRATE action lands the real value after mount.
  const [state, dispatch] = useReducer(roleReducer, INITIAL_STATE);

  useEffect(() => {
    let next: Role = "cashier";
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (stored === "cashier" || stored === "manager") next = stored;
    } catch {
      // localStorage unavailable — stay cashier.
    }
    dispatch({ type: "HYDRATE", payload: next });
  }, []);

  useEffect(() => {
    if (!state.hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, state.role);
    } catch {
      // Quota / private mode — non-fatal.
    }
  }, [state.role, state.hydrated]);

  const switchToManager = useCallback((pin: string): boolean => {
    if (pin !== MANAGER_PIN) return false;
    dispatch({ type: "SET_ROLE", payload: "manager" });
    return true;
  }, []);

  const switchToCashier = useCallback(() => {
    dispatch({ type: "SET_ROLE", payload: "cashier" });
  }, []);

  return (
    <RoleContext.Provider
      value={{
        role: state.role,
        hydrated: state.hydrated,
        switchToManager,
        switchToCashier,
      }}
    >
      {children}
    </RoleContext.Provider>
  );
}

export function useRole(): RoleContextValue {
  const ctx = useContext(RoleContext);
  if (!ctx) throw new Error("useRole must be used within RoleProvider");
  return ctx;
}
