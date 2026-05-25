"use client";

import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from "react";
import type { Currency } from "@seed/schema";
import { DEFAULT_CURRENCY_CODE, findCurrency, getCurrency } from "@/data/catalog";

const STORAGE_KEY = "pos-register-currency";

interface RegisterCurrencyContextValue {
  currencyCode: string;
  currency: Currency;
  setCurrencyCode: (code: string) => void;
}

const RegisterCurrencyContext =
  createContext<RegisterCurrencyContextValue | null>(null);

function readInitialCode(): string {
  if (typeof window === "undefined") return DEFAULT_CURRENCY_CODE;
  const stored = window.localStorage.getItem(STORAGE_KEY);
  if (stored && findCurrency(stored)) return stored;
  return DEFAULT_CURRENCY_CODE;
}

export function RegisterCurrencyProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [currencyCode, setCode] = useState<string>(readInitialCode);

  const setCurrencyCode = useCallback((code: string) => {
    if (!findCurrency(code)) return; // ignore unknown codes
    setCode(code);
    if (typeof window === "undefined") return;
    window.localStorage.setItem(STORAGE_KEY, code);
  }, []);

  const currency = getCurrency(currencyCode);

  return (
    <RegisterCurrencyContext.Provider
      value={{ currencyCode, currency, setCurrencyCode }}
    >
      {children}
    </RegisterCurrencyContext.Provider>
  );
}

export function useRegisterCurrency(): RegisterCurrencyContextValue {
  const ctx = useContext(RegisterCurrencyContext);
  if (!ctx) {
    throw new Error(
      "useRegisterCurrency must be used within RegisterCurrencyProvider",
    );
  }
  return ctx;
}
