"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

export interface Toast {
  id: string;
  kind: "info" | "success" | "error";
  title: string;
  body?: string;
  ttl?: number;
}

const DEFAULT_TTL = 4000;

interface ToastContextValue {
  toasts: Toast[];
  push: (toast: Omit<Toast, "id">) => string;
  dismiss: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const timers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const dismiss = useCallback((id: string) => {
    const timer = timers.current.get(id);
    if (timer !== undefined) {
      clearTimeout(timer);
      timers.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const push = useCallback(
    (toast: Omit<Toast, "id">): string => {
      const id = crypto.randomUUID();
      const ttl = toast.ttl ?? DEFAULT_TTL;
      setToasts((prev) => [...prev, { ...toast, id }]);
      const timer = setTimeout(() => dismiss(id), ttl);
      timers.current.set(id, timer);
      return id;
    },
    [dismiss]
  );

  // Clear all timers on unmount
  useEffect(() => {
    const map = timers.current;
    return () => {
      map.forEach((timer) => clearTimeout(timer));
      map.clear();
    };
  }, []);

  return (
    <ToastContext.Provider value={{ toasts, push, dismiss }}>
      {children}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used within ToastProvider");
  return ctx;
}

const KIND_BORDER: Record<Toast["kind"], string> = {
  info: "border-l-[var(--accent)]",
  success: "border-l-[var(--verdict-ok)]",
  error: "border-l-[var(--verdict-block)]",
};

export function ToastViewport() {
  const { toasts, dismiss } = useToast();

  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 flex flex-col gap-2 max-w-[360px] z-50">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`bg-(--surface-strong) text-(--ink) border border-(--hairline) border-l-4 ${KIND_BORDER[toast.kind]} rounded-md p-3 shadow-md`}
        >
          <div className="flex items-start justify-between gap-2">
            <span className="font-semibold text-sm">{toast.title}</span>
            <button
              onClick={() => dismiss(toast.id)}
              className="text-(--ink-soft) hover:text-(--ink) leading-none shrink-0"
              aria-label="Dismiss"
            >
              &times;
            </button>
          </div>
          {toast.body && (
            <p className="text-xs text-(--ink-soft) mt-1">{toast.body}</p>
          )}
        </div>
      ))}
    </div>
  );
}
