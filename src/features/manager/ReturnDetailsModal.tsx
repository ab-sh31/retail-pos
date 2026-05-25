"use client";

import { useEffect } from "react";
import Button from "@/components/Button";
import MoneyDisplay from "@/components/MoneyDisplay";
import { findCurrencyOrUSD } from "@/data/catalog";
import type { PosReturn } from "@/stores/manager-queue-store";

/**
 * ReturnDetailsModal — read-only inspector for a queued return. Opened from
 * the Details button in ReviewTable. v1 stand-in for the real Zen per-node
 * trace: we render the emitted Verdict object as JSON so any extra graph
 * fields (returnRate, customerScore, etc.) stay visible to the analyst.
 *
 * Decision surface is intentionally elsewhere — Approve/Decline live in the
 * table row, never in this modal. Keeps the modal a pure read view and
 * prevents accidental double-acts on the same row.
 *
 * Shell mirrors PayModal: backdrop click + Esc-to-close, --radius-modal,
 * --shadow-e4, max-w 560px, bg-(--surface).
 *
 * Each PosReturn carries its own `currency` code — amounts are displayed in
 * the currency the return was submitted in, not the current register currency.
 */

export interface ReturnDetailsModalProps {
  open: boolean;
  returnItem: PosReturn | null;
  onClose: () => void;
}

export default function ReturnDetailsModal({
  open,
  returnItem,
  onClose,
}: ReturnDetailsModalProps) {
  // Esc-to-close. Same pattern as PayModal/SettingsDrawer.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open || returnItem === null) return null;

  const { verdict } = returnItem;
  const returnCurrency = findCurrencyOrUSD(returnItem.currency);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="return-details-title"
    >
      {/* Backdrop */}
      <button
        type="button"
        aria-label="Close return details"
        onClick={onClose}
        className="absolute inset-0 bg-black/40"
      />

      {/* Panel */}
      <div
        className="
          relative w-full max-w-[560px] mx-4
          max-h-[90vh] overflow-auto
          bg-(--surface)
          rounded-(--radius-modal)
          shadow-(--shadow-e4)
          p-6
          flex flex-col gap-4
        "
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-0.5 min-w-0">
            <h2
              id="return-details-title"
              className="text-xl font-semibold text-ink"
            >
              Return details
            </h2>
            <span className="text-xs text-ink-soft tabular-nums truncate">
              {returnItem.id}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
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

        {/* Customer */}
        <section className="border-t border-hairline pt-4 flex flex-col gap-2">
          <h3 className="text-xs font-medium tracking-wide uppercase text-ink-soft">
            Customer
          </h3>
          <div className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            <span className="text-sm text-ink-soft">ID</span>
            <span className="text-sm text-ink tabular-nums">
              {returnItem.customerId}
            </span>
            <span className="text-sm text-ink-soft">Email</span>
            <span className="text-sm text-ink break-all">
              {returnItem.customerEmail}
            </span>
          </div>
        </section>

        {/* Items */}
        <section className="border-t border-hairline pt-4 flex flex-col gap-2">
          <h3 className="text-xs font-medium tracking-wide uppercase text-ink-soft">
            Items
          </h3>
          <ul className="flex flex-col">
            {returnItem.lines.map((line, idx) => {
              const lineTotal = line.qty * line.unitPrice;
              return (
                <li
                  key={`${line.sku}-${idx}`}
                  className="
                    flex items-center justify-between gap-3
                    py-1.5
                    border-b border-hairline last:border-b-0
                  "
                >
                  <div className="flex flex-col min-w-0 flex-1">
                    <span className="text-sm text-ink truncate">
                      {line.name}
                    </span>
                    <span className="text-xs text-ink-soft tabular-nums truncate">
                      {line.sku} · qty {line.qty}
                    </span>
                  </div>
                  <span className="shrink-0 text-ink">
                    <MoneyDisplay
                      amount={lineTotal}
                      currency={returnCurrency}
                    />
                  </span>
                </li>
              );
            })}
          </ul>
        </section>

        {/* Refund */}
        <section className="border-t border-hairline pt-4 flex items-center justify-between gap-3">
          <h3 className="text-xs font-medium tracking-wide uppercase text-ink-soft">
            Refund
          </h3>
          <span className="text-ink font-semibold">
            <MoneyDisplay
              amount={returnItem.refundAmount}
              currency={returnCurrency}
              size="lg"
            />
          </span>
        </section>

        {/* Verdict — monochrome only here. */}
        <section className="border-t border-hairline pt-4 flex flex-col gap-2">
          <h3 className="text-xs font-medium tracking-wide uppercase text-ink-soft">
            Verdict (graph emitted this)
          </h3>
          {verdict ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="
                    inline-flex items-center
                    text-[11px] font-medium tracking-wide uppercase
                    text-ink-soft
                    bg-(--surface-strong)
                    border border-hairline
                    px-2 py-0.5
                  "
                >
                  {verdict.action}
                </span>
                {verdict.riskLevel ? (
                  <span
                    className="
                      inline-flex items-center
                      text-[11px] font-medium tracking-wide uppercase
                      text-ink-soft
                      bg-(--surface-strong)
                      border border-hairline
                      px-2 py-0.5
                    "
                  >
                    {verdict.riskLevel}
                  </span>
                ) : null}
              </div>
              {verdict.reason ? (
                <p className="text-sm text-ink-soft leading-relaxed">
                  {verdict.reason}
                </p>
              ) : null}
              {/* TODO(post-v1): replace this Verdict-JSON view with the real
                  per-node Zen trace. Requires plumbing EvaluateResponse.trace
                  through the API layer → mutation hook → PosReturn storage. */}
              <pre
                className="
                  font-mono text-xs leading-relaxed
                  text-ink
                  bg-(--surface-soft)
                  border border-hairline
                  p-3
                  overflow-auto
                  max-h-60
                  whitespace-pre
                "
              >
                {JSON.stringify(verdict, null, 2)}
              </pre>
            </>
          ) : (
            <p className="text-sm text-ink-soft">
              No verdict recorded for this return.
            </p>
          )}
        </section>

        {/* Footer — read view only, no Approve/Decline here. */}
        <div className="border-t border-hairline pt-4 flex justify-end">
          <Button size="sm" variant="subtle" onClick={onClose}>
            Close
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
