"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";

import { useRole } from "@/hooks/use-role";

/**
 * Client-side gate on the Sales screen — bounces managers to /manager.
 * Mirror of the cashier guard on /manager. Waits for role hydration so a
 * legitimate cashier doesn't see a redirect flash on hard refresh, and
 * suppresses the children entirely for non-cashiers so the manager never
 * briefly sees Sales content while the redirect resolves.
 */
export default function CashierOnlyGuard({ children }: { children: ReactNode }) {
  const { role, hydrated } = useRole();
  const router = useRouter();

  useEffect(() => {
    if (hydrated && role !== "cashier") {
      router.replace("/manager");
    }
  }, [hydrated, role, router]);

  if (!hydrated || role !== "cashier") return null;
  return <>{children}</>;
}
