// Runtime customer seed adapter. Mirrors src/data/catalog.ts:
// consumers import from here, never from @seed/* directly, so the seed shape
// is isolated to this one boundary.

import type { Customer } from "@seed/schema";
import CUSTOMERS_JSON from "@seed/customers.json";

export const SEED_CUSTOMERS: ReadonlyArray<Customer> =
  CUSTOMERS_JSON as unknown as Customer[];

/** Lookup against the seeded list only. Runtime-added customers live in the
 *  customer-store and are not visible here — use useCustomers() for that. */
export function findSeedCustomer(id: string): Customer | undefined {
  return SEED_CUSTOMERS.find((c) => c.id === id);
}
