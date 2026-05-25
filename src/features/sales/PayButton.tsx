"use client";

import { useEffect, useState } from "react";
import Button from "@/components/Button";
import CustomerPicker from "@/components/CustomerPicker";
import { formatAmount } from "@/components/MoneyDisplay";
import { computeLineTotals } from "@/data/catalog";
import { useRegisterCurrency } from "@/hooks/use-register-currency";
import { useToast } from "@/hooks/use-toast";
import { useCart } from "@/stores/cart-store";

/**
 * PayButton — the big register CTA at the bottom of the cart pane.
 * Tapping it opens PayModal (cash/card stub). Either tender records the sale
 * via `useCart().recordSale` and fires a success toast.
 *
 * Status colors are NOT used here: cash and card are payment methods, not
 * verdicts. §15 reserves green/amber/red for the verdict surface.
 */

function formatTotal(
  amount: number,
  symbol: string,
  decimalDigits: number,
): string {
  return `${symbol}${formatAmount(amount, decimalDigits)}`;
}

export default function PayButton() {
  const { lines } = useCart();
  const { currencyCode, currency } = useRegisterCurrency();
  const [open, setOpen] = useState(false);

  const total = computeLineTotals(lines, currencyCode).total;
  const disabled = lines.length === 0;
  const totalLabel = formatTotal(total, currency.symbol, currency.decimalDigits);
  const label = disabled ? "Pay" : `Pay ${totalLabel}`;

  return (
    <>
      <Button
        size="lg"
        variant="primary"
        disabled={disabled}
        onClick={() => setOpen(true)}
        className="w-full"
        aria-label={disabled ? "Pay (cart is empty)" : `Pay ${totalLabel}`}
      >
        {label}
      </Button>
      <PayModal
        open={open}
        totalLabel={totalLabel}
        currencyCode={currencyCode}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

// ---------------------------------------------------------------------------
// Modal
// ---------------------------------------------------------------------------

interface PayModalProps {
  open: boolean;
  totalLabel: string;
  currencyCode: string;
  onClose: () => void;
}

export function PayModal({
  open,
  totalLabel,
  currencyCode,
  onClose,
}: PayModalProps) {
  const { recordSale } = useCart();
  const toast = useToast();
  const [customerId, setCustomerId] = useState("");

  // Esc-to-close. Same pattern as SettingsDrawer. Focus-trap is v1 out-of-scope.
  // Also clears the customer selection on Esc so a stray entry doesn't leak
  // into the next sale.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setCustomerId("");
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  // Click-path helper for backdrop / X / completed sale. Each closes the
  // modal AND resets the customer selection so the next sale starts blank.
  const closeAndReset = () => {
    setCustomerId("");
    onClose();
  };

  const completeSale = (originalTender: "CASH" | "ORIGINAL") => {
    recordSale(currencyCode, {
      customerId: customerId.length > 0 ? customerId : undefined,
      originalTender,
    });
    closeAndReset();
    toast.push({
      kind: "success",
      title: `Sale recorded — ${totalLabel}`,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pay-modal-title"
    >
      {/* Backdrop */}
      <button
        type="button"
        aria-label="Close payment dialog"
        onClick={closeAndReset}
        className="absolute inset-0 bg-black/40"
      />

      {/* Panel */}
      <div
        className="
          relative w-full max-w-[420px] mx-4
          bg-(--surface)
          rounded-(--radius-modal)
          shadow-(--shadow-e4)
          p-6
          flex flex-col gap-5
        "
      >
        <div className="flex items-start justify-between gap-3">
          <h2
            id="pay-modal-title"
            className="text-xl font-semibold text-ink tabular-nums"
          >
            Pay {totalLabel}
          </h2>
          <button
            type="button"
            onClick={closeAndReset}
            aria-label="Close"
            className="
              shrink-0 w-8 h-8 -mt-1 -mr-1
              flex items-center justify-center
              text-ink-soft hover:text-ink
              rounded-full
              focus-visible:outline-none
              focus-visible:ring-2 focus-visible:ring-(--accent)
            "
          >
            <CloseIcon />
          </button>
        </div>

        <p className="text-sm text-ink-soft">
          Choose a tender. This is a v1 stub — both options simply record the sale.
        </p>

        {/* Customer — optional. Same picker used on /returns; selecting from
            the list or adding a new customer inline keeps the cashier in
            this modal. The chosen id is captured into Sale.customerId so the
            return flow's "Pull from recent sale" affordance can match it. */}
        <CustomerPicker
          value={customerId}
          onSelect={(customer) => setCustomerId(customer ? customer.id : "")}
        />

        <div className="grid grid-cols-2 gap-3">
          <Button
            size="lg"
            variant="primary"
            onClick={() => completeSale("CASH")}
            className="w-full"
          >
            Cash
          </Button>
          <Button
            size="lg"
            variant="primary"
            onClick={() => completeSale("ORIGINAL")}
            className="w-full"
          >
            Card
          </Button>
        </div>
      </div>
    </div>
  );
}

function CloseIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M4 4l8 8" />
      <path d="M12 4l-8 8" />
    </svg>
  );
}
