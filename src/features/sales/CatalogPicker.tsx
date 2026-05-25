"use client";

import { useMemo, useState } from "react";

import MoneyDisplay, { formatAmount } from "@/components/MoneyDisplay";
import { findCategory, getCatalogItemsForCurrency } from "@/data/catalog";
import { useRegisterCurrency } from "@/hooks/use-register-currency";
import { useCart } from "@/stores/cart-store";

const ALL = "__all__";

/**
 * CatalogPicker — left pane of the Sales screen (CONTEXT.md §8).
 *
 * Grid of SKU tiles. Each tile is a comfortable cashier tap target (≥96px).
 * Sharp corners per §15 ("data tables and registers"); pill shape is reserved
 * for the Button primitive. No status colors — this is monochrome chrome.
 *
 * Reads catalog + cart directly via imports; no props.
 */
export default function CatalogPicker() {
  const { addLine } = useCart();
  const { currencyCode, currency } = useRegisterCurrency();
  const allItems = getCatalogItemsForCurrency(currencyCode);
  const [activeCategoryId, setActiveCategoryId] = useState<string>(ALL);

  // Categories present in the current currency's catalog, in §5 sortOrder.
  const categoryChips = useMemo(() => {
    const seen = new Set<string>();
    const chips: Array<{ id: string; name: string; sortOrder: number }> = [];
    for (const item of allItems) {
      if (seen.has(item.categoryId)) continue;
      seen.add(item.categoryId);
      const cat = findCategory(item.categoryId);
      if (!cat) continue;
      chips.push({ id: cat.id, name: cat.name, sortOrder: cat.sortOrder });
    }
    chips.sort((a, b) => a.sortOrder - b.sortOrder);
    return chips;
  }, [allItems]);

  const items =
    activeCategoryId === ALL
      ? allItems
      : allItems.filter((i) => i.categoryId === activeCategoryId);

  return (
    <div className="flex flex-col gap-3">
      <div
        role="tablist"
        aria-label="Filter products by category"
        className="
          sticky top-0 z-10 -mx-4 px-4 py-3
          bg-(--surface)
          border-b border-hairline
          flex gap-2 overflow-x-auto
          [scrollbar-width:none] [-ms-overflow-style:none]
          [&::-webkit-scrollbar]:hidden
        "
      >
        <CategoryChip
          label="All"
          active={activeCategoryId === ALL}
          onClick={() => setActiveCategoryId(ALL)}
        />
        {categoryChips.map((c) => (
          <CategoryChip
            key={c.id}
            label={c.name}
            active={activeCategoryId === c.id}
            onClick={() => setActiveCategoryId(c.id)}
          />
        ))}
      </div>

      <div
        className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4"
        role="list"
        aria-label="Product catalog"
      >
        {items.map((item) => {
          const formattedPrice = `${currency.symbol}${formatAmount(
            item.price,
            currency.decimalDigits,
          )}`;
          const categoryName = findCategory(item.categoryId)?.name;
          return (
            <button
              key={item.sku}
              type="button"
              role="listitem"
              onClick={() => addLine(item.sku, item.name, item.price)}
              aria-label={`${item.name}, ${formattedPrice}, add to cart`}
              className="
                min-h-28 flex flex-col items-start justify-between gap-2
                p-4 text-left
                bg-(--surface-soft) border border-hairline
                active:bg-(--surface-strong)
                transition-colors
                focus-visible:outline-none
                focus-visible:ring-2 focus-visible:ring-(--accent)
                focus-visible:ring-offset-2 focus-visible:ring-offset-(--surface)
              "
            >
              {categoryName ? (
                <span className="inline-block max-w-full truncate bg-(--surface-strong) text-ink-soft text-[10px] font-medium tracking-wide px-1.5 py-0.5">
                  {categoryName}
                </span>
              ) : null}
              <span className="text-sm font-medium text-ink line-clamp-2">
                {item.name}
              </span>
              <MoneyDisplay
                amount={item.price}
                currency={currency}
                className="text-ink-soft"
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}

interface CategoryChipProps {
  label: string;
  active: boolean;
  onClick: () => void;
}

function CategoryChip({ label, active, onClick }: CategoryChipProps) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={
        active
          ? "shrink-0 min-h-10 px-3 text-sm font-medium border border-(--accent) bg-(--accent) text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--accent) focus-visible:ring-offset-2 focus-visible:ring-offset-(--surface)"
          : "shrink-0 min-h-10 px-3 text-sm font-medium border border-hairline bg-(--surface-soft) text-ink active:bg-(--surface-strong) transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--accent) focus-visible:ring-offset-2 focus-visible:ring-offset-(--surface)"
      }
    >
      {label}
    </button>
  );
}
