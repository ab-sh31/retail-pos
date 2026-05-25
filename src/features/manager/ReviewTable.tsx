"use client";

import Button from "@/components/Button";
import MoneyDisplay from "@/components/MoneyDisplay";
import { findCurrencyOrUSD } from "@/data/catalog";
import { formatSaleDate } from "@/features/returns/ReceiptLookup";
import {
  useManagerQueue,
  type PosReturn,
} from "@/stores/manager-queue-store";

/**
 * ReviewTable — semantic <table> of returns awaiting a manager decision
 * (CONTEXT.md §8). Single consumer of `useManagerQueue().pending`; the page
 * passes in the row-level callbacks so it can wire toasts + the details modal.
 *
 * §15 invariants enforced here:
 *   - sharp corners on every cell + the verdict/risk chips
 *   - monochrome chrome only — `verdict.action` and `verdict.riskLevel` render
 *     as ink-soft chips on --surface-strong. The §15-permitted status color
 *     leak is the `destructive` Button on Decline (verdict-block red outline).
 *   - tabular numerals on timestamps + money
 *   - hairline borders, no shadows
 *
 * Each PosReturn carries its own `currency` code — we resolve per-row so
 * historical returns display in the currency they were submitted in.
 *
 * Empty state stays calm — no illustration, cashier-screen tone.
 */

export interface ReviewTableProps {
  onApprove: (id: string) => void;
  onDecline: (id: string) => void;
  onShowDetails: (returnItem: PosReturn) => void;
}

const REASON_MAX_CHARS = 80;

function truncate(value: string, max: number): string {
  if (value.length <= max) return value;
  return `${value.slice(0, max - 1).trimEnd()}…`;
}

function itemCountLabel(returnItem: PosReturn): string {
  const count = returnItem.lines.reduce((sum, l) => sum + l.qty, 0);
  return count === 1 ? "1 item" : `${count} items`;
}

/** Monochrome chip — sharp-cornered, ink-soft text on --surface-strong.
 *  Mirrors the risk chip in VerdictPanel. Stays off the verdict color
 *  palette by design: this table is chrome, not the brand moment. */
function MonoChip({ children }: { children: React.ReactNode }) {
  return (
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
      {children}
    </span>
  );
}

export default function ReviewTable({
  onApprove,
  onDecline,
  onShowDetails,
}: ReviewTableProps) {
  const { pending } = useManagerQueue();

  if (pending.length === 0) {
    return (
      <div
        className="
          border border-hairline
          bg-(--surface-soft)
          py-16 px-6
          flex flex-col items-center justify-center gap-1
          text-center
        "
      >
        <p className="text-sm text-ink-soft">
          No returns waiting for review.
        </p>
        <p className="text-xs text-(--ink-muted)">
          Submitted returns flagged for manual review will appear here.
        </p>
      </div>
    );
  }

  return (
    <div className="border border-hairline overflow-x-auto bg-(--surface)">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="bg-(--surface-soft) text-left">
            <Th>Time</Th>
            <Th>Customer</Th>
            <Th>Items</Th>
            <Th>Refund</Th>
            <Th>Verdict</Th>
            <Th>Risk</Th>
            <Th className="text-right">Actions</Th>
          </tr>
        </thead>
        <tbody>
          {pending.map((returnItem) => {
            const { verdict } = returnItem;
            const action = verdict?.action ?? "MANUAL_REVIEW";
            const reason = verdict?.reason ?? "";
            const riskLevel = verdict?.riskLevel;
            const returnCurrency = findCurrencyOrUSD(returnItem.currency);

            return (
              <tr
                key={returnItem.id}
                className="border-t border-hairline align-top"
              >
                <Td>
                  <span className="tabular-nums text-ink">
                    {formatSaleDate(returnItem.submittedAt)}
                  </span>
                </Td>
                <Td>
                  <div className="flex flex-col min-w-0">
                    <span className="text-ink font-medium truncate">
                      {returnItem.customerId}
                    </span>
                    <span className="text-xs text-ink-soft truncate">
                      {returnItem.customerEmail}
                    </span>
                  </div>
                </Td>
                <Td>
                  <span className="text-ink-soft tabular-nums">
                    {itemCountLabel(returnItem)}
                  </span>
                </Td>
                <Td>
                  <span className="text-ink">
                    <MoneyDisplay
                      amount={returnItem.refundAmount}
                      currency={returnCurrency}
                    />
                  </span>
                </Td>
                <Td>
                  <div className="flex flex-col gap-1 min-w-0 max-w-[280px]">
                    <MonoChip>{action}</MonoChip>
                    {reason ? (
                      <span
                        className="text-xs text-ink-soft leading-snug"
                        title={reason.length > REASON_MAX_CHARS ? reason : undefined}
                      >
                        {truncate(reason, REASON_MAX_CHARS)}
                      </span>
                    ) : null}
                  </div>
                </Td>
                <Td>
                  {riskLevel ? <MonoChip>{riskLevel}</MonoChip> : null}
                </Td>
                <Td className="text-right">
                  <div className="inline-flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="subtle"
                      onClick={() => onShowDetails(returnItem)}
                      aria-label={`Show details for return ${returnItem.id}`}
                    >
                      Details
                    </Button>
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => onApprove(returnItem.id)}
                      aria-label={`Approve return ${returnItem.id}`}
                    >
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => onDecline(returnItem.id)}
                      aria-label={`Decline return ${returnItem.id}`}
                    >
                      Decline
                    </Button>
                  </div>
                </Td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Tiny header/cell helpers — keeps the row markup readable.
// ---------------------------------------------------------------------------

function Th({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const base =
    "px-3 py-2 text-xs font-medium tracking-wide uppercase text-ink-soft";
  return (
    <th scope="col" className={className ? `${base} ${className}` : base}>
      {children}
    </th>
  );
}

function Td({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const base = "px-3 py-3 align-top";
  return <td className={className ? `${base} ${className}` : base}>{children}</td>;
}
