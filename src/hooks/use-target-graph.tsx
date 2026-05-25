"use client";

// The cashier-selected fraud-detection graph id. Lookup order:
//   1. localStorage["pos-target-graph"]  — explicit settings-drawer choice
//   2. NEXT_PUBLIC_DEFAULT_FRAUD_GRAPH_ID — build-time default
//   3. null                              — caller renders "configure a graph"
//
// Exposed as a context + hook so the settings drawer's writes propagate to
// `/returns` (and anywhere else reading the value) reactively.

import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from "react";

const STORAGE_KEY = "pos-target-graph";

interface TargetGraphContextValue {
  graphId: string | null;
  setGraphId: (id: string | null) => void;
}

const TargetGraphContext = createContext<TargetGraphContextValue | null>(null);

function readInitialGraphId(): string | null {
  // SSR-safe: on the server pass, localStorage is unreachable, so we return
  // the build-time env default. On the initial client render the same
  // function runs again and reads localStorage; React keeps the client value
  // after hydration. Any consumer that renders DOM keyed on graphId during
  // the very first paint should expect a possible hydration warning — none
  // currently do (settings drawer is closed by default; /returns has its own
  // loading flow).
  const envDefault = process.env.NEXT_PUBLIC_DEFAULT_FRAUD_GRAPH_ID ?? null;
  if (typeof window === "undefined") return envDefault;
  const stored = window.localStorage.getItem(STORAGE_KEY);
  if (stored && stored.length > 0) return stored;
  return envDefault;
}

export function TargetGraphProvider({ children }: { children: ReactNode }) {
  const [graphId, setGraphIdState] = useState<string | null>(readInitialGraphId);

  const setGraphId = useCallback((id: string | null) => {
    setGraphIdState(id);
    if (typeof window === "undefined") return;
    if (id === null) {
      window.localStorage.removeItem(STORAGE_KEY);
    } else {
      window.localStorage.setItem(STORAGE_KEY, id);
    }
  }, []);

  return (
    <TargetGraphContext.Provider value={{ graphId, setGraphId }}>
      {children}
    </TargetGraphContext.Provider>
  );
}

export function useTargetGraph(): TargetGraphContextValue {
  const ctx = useContext(TargetGraphContext);
  if (!ctx) {
    throw new Error("useTargetGraph must be used within TargetGraphProvider");
  }
  return ctx;
}
