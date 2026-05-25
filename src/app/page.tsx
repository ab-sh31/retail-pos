import CashierOnlyGuard from "@/features/sales/CashierOnlyGuard";
import CatalogPicker from "@/features/sales/CatalogPicker";
import Cart from "@/features/sales/Cart";
import PayButton from "@/features/sales/PayButton";

/**
 * Sales screen (`/`) — CONTEXT.md §8.
 *
 * Server-component shell. Three independent client children
 * (CatalogPicker, Cart, PayButton) each read `useCart()` from the same
 * provider, so no prop drilling.
 *
 * Layout — viewport-minus-chrome height (TopBar 56px + TabbedNav 56px = 7rem).
 * On `md+` the container is pinned to that exact height with `overflow-hidden`
 * so each pane manages its own scroll: catalog scrolls when product tiles
 * overflow; cart's line list scrolls only when there are more lines than fit;
 * the Pay footer stays anchored. Below `md` the panes stack and the page
 * grows naturally — the inner overflow-auto rules are no-ops there.
 */
export default function SalesPage() {
  return (
    <CashierOnlyGuard>
      <div className="flex flex-col md:flex-row min-h-[calc(100vh-7rem)] md:h-[calc(100vh-7rem)] md:overflow-hidden">
        {/* Left pane — catalog (scrolls when tiles overflow) */}
        <section
          aria-label="Product catalog"
          className="md:w-3/5 p-4 md:overflow-auto"
        >
          <CatalogPicker />
        </section>

        {/* Right pane — cart + pay footer (cart list scrolls only when many lines) */}
        <section
          aria-label="Cart"
          className="md:w-2/5 flex flex-col min-h-0"
        >
          <div className="flex-1 min-h-0">
            <Cart />
          </div>
          <div className="p-4 border-t border-hairline bg-(--surface)">
            <PayButton />
          </div>
        </section>
      </div>
    </CashierOnlyGuard>
  );
}
