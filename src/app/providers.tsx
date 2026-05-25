"use client";

import { useState, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "@/hooks/use-theme";
import { RoleProvider } from "@/hooks/use-role";
import { TargetGraphProvider } from "@/hooks/use-target-graph";
import { RegisterCurrencyProvider } from "@/hooks/use-register-currency";
import { ToastProvider } from "@/hooks/use-toast";
import { CartStoreProvider } from "@/stores/cart-store";
import { CustomerStoreProvider } from "@/stores/customer-store";
import { ManagerQueueStoreProvider } from "@/stores/manager-queue-store";

function makeQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: (failureCount, error) => {
          const status = (error as { status?: number } | null)?.status ?? 0;
          return status >= 500 && failureCount < 2;
        },
        refetchOnWindowFocus: false,
        staleTime: 30_000,
      },
    },
  });
}

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(makeQueryClient);

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <RoleProvider>
          <TargetGraphProvider>
            <RegisterCurrencyProvider>
              <CustomerStoreProvider>
                <CartStoreProvider>
                  <ManagerQueueStoreProvider>
                    <ToastProvider>{children}</ToastProvider>
                  </ManagerQueueStoreProvider>
                </CartStoreProvider>
              </CustomerStoreProvider>
            </RegisterCurrencyProvider>
          </TargetGraphProvider>
        </RoleProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
