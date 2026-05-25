"use client";

import { useEffect, useMemo, useState } from "react";
import Button from "@/components/Button";
import VerdictPanel from "@/components/VerdictPanel";
import JsonPreview from "@/features/returns/JsonPreview";
import ReturnForm, {
  INITIAL_RETURN_FORM_STATE,
  computeRefundAmount,
  isExchangeSameFamilySkus,
  type ReturnFormState,
} from "@/features/returns/ReturnForm";
import { BackendError } from "@/api/client";
import type { ReturnPayload, Verdict, VerdictAction } from "@/api/types";
import { findProduct } from "@/data/catalog";
import {
  CHAIN_NAMES,
  isPreemptedToFlagged,
  pickChain,
  preemptReason,
  resolveGraphId,
} from "@/data/chains";
import {
  computePriceSpread,
  findSaleByInvoice,
  isTenderMismatch,
} from "@/utils/fraud-signals";
import { useEvaluateReturn } from "@/hooks/use-evaluate-return";
import { useGraphList } from "@/hooks/use-graph-list";
import { useRegisterCurrency } from "@/hooks/use-register-currency";
import { useToast } from "@/hooks/use-toast";
import { useCart, type Sale } from "@/stores/cart-store";
import { useCustomers } from "@/stores/customer-store";
import { useManagerQueue, type PosReturn } from "@/stores/manager-queue-store";

// TODO: surface as NEXT_PUBLIC_POS_STORE_ID once we have real multi-store
// config. Single-station v1 keeps this static (CONTEXT.md §13).
const STORE_ID = "SG-ORC-001";

/**
 * `/returns` — return entry screen.
 *
 * Flow:
 *   1. Cashier (optionally) picks a customer; the page reads that customer's
 *      90d history + cross-store flags from useCustomers().
 *   2. If pre-emption fires, the chooser is hidden and the only path forward
 *      routes to `flagged-customer-return`.
 *   3. Otherwise the cashier picks one of four return-type cards. Items in a
 *      regulated category auto-route to `restricted-category-return`
 *      regardless of selection.
 *   4. handleSubmit builds the canonical payload from cashier-captured form
 *      data + customer-record signals, picks the chain via pickChain(), and
 *      mutates against the resolved graph id.
 *   5. Verdict actions (CASHIER_APPROVE / MANAGER_OVERRIDE / REVIEW_TEAM)
 *      drive the footer pill copy + variant, and the pill onClick wires the
 *      final action (confirm, page manager, print hold receipt).
 */

interface FormValidation {
  ok: boolean;
  reasons: string[];
}

function validateForm(
  state: ReturnFormState,
  isPreempted: boolean,
): FormValidation {
  const reasons: string[] = [];
  if (state.items.length === 0) reasons.push("Add at least one item");
  if (computeRefundAmount(state) <= 0)
    reasons.push("Refund amount must be > 0");
  if (!isPreempted && state.selection === null)
    reasons.push("Pick a return type");
  if (
    state.selection === "exchange" &&
    !isExchangeSameFamilySkus(state.exchangeOriginalSku, state.exchangeNewSku)
  ) {
    reasons.push("Exchange items must be in the same family");
  }
  return { ok: reasons.length === 0, reasons };
}

interface BuildPayloadInput {
  state: ReturnFormState;
  currencyCode: string;
  customer?: {
    id: string;
    loyaltyTier?: "silver" | "gold";
    customer90dReturns?: number;
    customer90dReturnStores?: number;
    customer90dReceiptlessReturnsPct?: number;
    customer90dRefundAggregate?: number;
    crossStoreFlag?: boolean;
    currencyMismatchFlag?: boolean;
  } | null;
  resolvedSale?: Sale | null;
}

function buildPayload({
  state,
  currencyCode,
  customer,
  resolvedSale,
}: BuildPayloadInput): ReturnPayload {
  const trimmedCustomerId = state.customerId.trim();
  const trimmedReceiptId = state.receiptId.trim();

  const isReceipted = state.selection === "receipted";
  const isReceiptless = state.selection === "receiptless";
  const isExchange = state.selection === "exchange";

  return {
    channel: "in-store",
    storeId: STORE_ID,
    currency: currencyCode,
    evaluatedAt: new Date().toISOString(),
    originalTxnId:
      isReceipted && trimmedReceiptId.length > 0 ? trimmedReceiptId : null,
    receiptPresent: isReceipted,
    // When the cashier's receipt id resolves against a stored sale, stamp
    // the sale's paidAt; otherwise stay null.
    receiptIssuedAt: resolvedSale?.paidAt ?? null,
    refundTenderRequested: state.refundTender,
    isExchangeSameFamily:
      isExchange &&
      isExchangeSameFamilySkus(state.exchangeOriginalSku, state.exchangeNewSku),
    items: state.items.map((l) => {
      const spread = computePriceSpread(l.sku, l.unitPrice, currencyCode);
      return {
        sku: l.sku,
        categoryId: findProduct(l.sku)?.categoryId ?? "",
        qty: l.qty,
        unitPrice: l.unitPrice,
        condition: l.condition ?? "sealed",
        claim: l.claim ?? null,
        // Surface the at-intake price-spread signal so chains can read it
        // and the verdict-card chip stack can name it.
        priceSpreadPct: spread.spreadPct ?? undefined,
      };
    }),
    loyaltyId: trimmedCustomerId.length > 0 ? trimmedCustomerId : null,
    loyaltyTier: customer?.loyaltyTier ?? null,
    // Receiptless + a customer present → treat the loyalty lookup as
    // confirming. Real backend hook lands when loyalty txn history is wired.
    loyaltyHistoryConfirmsReceipt:
      isReceiptless && trimmedCustomerId.length > 0,
    customer90dReturns: customer?.customer90dReturns ?? 0,
    customer90dReturnStores: customer?.customer90dReturnStores ?? 0,
    customer90dReceiptlessReturnsPct:
      customer?.customer90dReceiptlessReturnsPct ?? 0,
    customer90dRefundAggregate: customer?.customer90dRefundAggregate ?? 0,
    crossStoreReturn: customer?.crossStoreFlag ?? false,
    currencyMismatch: customer?.currencyMismatchFlag ?? false,
    // Tender-mismatch derived from the resolved sale's originalTender vs the
    // cashier's chosen refundTender. Demo signal; chains may read or ignore.
    tenderMismatch: isTenderMismatch(
      state.refundTender,
      resolvedSale?.originalTender,
    ),
  };
}

// VerdictAction → footer pill copy + Button variant.
const ACTION_LABEL: Record<VerdictAction, string> = {
  CASHIER_APPROVE: "Confirm refund",
  MANAGER_OVERRIDE: "Page manager",
  REVIEW_TEAM: "Print hold receipt",
};

function pillVariantFor(
  action: VerdictAction,
): "verdict-ok" | "verdict-review" | "verdict-block" {
  switch (action) {
    case "CASHIER_APPROVE":
      return "verdict-ok";
    case "MANAGER_OVERRIDE":
      return "verdict-review";
    case "REVIEW_TEAM":
      return "verdict-block";
  }
}

export default function ReturnsPage() {
  const [form, setForm] = useState<ReturnFormState>(INITIAL_RETURN_FORM_STATE);
  const [verdict, setVerdict] = useState<Verdict | null>(null);

  const { currencyCode } = useRegisterCurrency();
  const { enqueue } = useManagerQueue();
  const { findCustomer } = useCustomers();
  const { recentSales, seedDemoSalesIfEmpty } = useCart();
  const toast = useToast();
  const evaluate = useEvaluateReturn();
  // The graph catalog is read on mount so submit can resolve the chosen
  // chain's backend id from its display name (CHAIN_NAMES). isPending /
  // isError live here so the pill can disable + the user gets a clear toast.
  const {
    data: graphs,
    isPending: graphsPending,
    isError: graphsErrored,
  } = useGraphList();

  // One-shot demo seed so the receipt-resolution catches always fire in a
  // fresh browser. No-op when the store already has sales.
  useEffect(() => {
    seedDemoSalesIfEmpty(currencyCode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Resolve the selected customer once; chain payload + pre-emption banner
  // both read from this record.
  const selectedCustomer = useMemo(
    () =>
      form.customerId.trim().length > 0
        ? (findCustomer(form.customerId.trim()) ?? null)
        : null,
    [form.customerId, findCustomer],
  );

  // Resolve the cashier's receipt id against the recent-sales store. Powers
  // the status affix, policy-window chip, cross-check strip, line badges,
  // tender-mismatch chip, and payload.receiptIssuedAt / tenderMismatch.
  const resolvedSale = useMemo<Sale | null>(
    () =>
      form.selection === "receipted"
        ? findSaleByInvoice(recentSales, form.receiptId)
        : null,
    [form.selection, form.receiptId, recentSales],
  );

  const previewPayload = useMemo<ReturnPayload>(
    () =>
      buildPayload({
        state: form,
        currencyCode,
        customer: selectedCustomer,
        resolvedSale,
      }),
    [form, currencyCode, selectedCustomer, resolvedSale],
  );

  const isPreempted = isPreemptedToFlagged(previewPayload);
  const validation = validateForm(form, isPreempted);

  // -- Decision routing on pill-click after verdict lands --------------------

  const resetForFreshReturn = () => {
    setForm(INITIAL_RETURN_FORM_STATE);
    setVerdict(null);
    evaluate.reset();
  };

  const enqueueForManagerOrReview = (
    v: Verdict,
    finalStatus: PosReturn["finalStatus"],
  ) => {
    const refundAmount = computeRefundAmount(form);
    const queued: PosReturn = {
      id: crypto.randomUUID(),
      customerId: form.customerId.trim(),
      customerEmail: form.email.trim(),
      lines: form.items.map((l) => ({
        sku: l.sku,
        name: l.name,
        qty: l.qty,
        unitPrice: l.unitPrice,
        condition: l.condition ?? "sealed",
        claim: l.claim ?? null,
      })),
      refundAmount,
      hasReceipt: form.selection === "receipted",
      originalReceiptId:
        form.selection === "receipted"
          ? form.receiptId.trim() || undefined
          : undefined,
      submittedAt: new Date().toISOString(),
      verdict: v,
      finalStatus,
      currency: currencyCode,
    };
    enqueue(queued);
  };

  const routeVerdict = (v: Verdict) => {
    if (v.action === "CASHIER_APPROVE") {
      toast.push({ kind: "success", title: "Refund processed." });
      resetForFreshReturn();
      return;
    }
    if (v.action === "MANAGER_OVERRIDE") {
      enqueueForManagerOrReview(v, "PENDING_REVIEW");
      toast.push({
        kind: "info",
        title: "Paged manager — return queued for override.",
      });
      resetForFreshReturn();
      return;
    }
    // REVIEW_TEAM — print a hold receipt (toast stub) and queue async.
    enqueueForManagerOrReview(v, "PENDING_REVIEW");
    toast.push({
      kind: "info",
      title: "Hold receipt printed — return forwarded to review team.",
    });
    resetForFreshReturn();
  };

  // -- Submit ----------------------------------------------------------------

  const handleSubmit = () => {
    if (!validation.ok) return;
    const payload = buildPayload({
      state: form,
      currencyCode,
      customer: selectedCustomer,
      resolvedSale,
    });
    const chainId = pickChain(payload, isPreempted ? null : form.selection);
    const graphId = resolveGraphId(chainId, graphs);

    if (!graphId) {
      toast.push({
        kind: "error",
        title: `Chain "${CHAIN_NAMES[chainId]}" not published`,
        body: "Publish the matching graph in the rule-authoring app and reload.",
      });
      return;
    }

    evaluate.mutate(
      { graphId, payload },
      {
        onSuccess: (v) => {
          setVerdict(v);
        },
        onError: (error) => {
          // §10 mapping. 422 / 500 / network soft-fail to MANAGER_OVERRIDE
          // so the cashier always has a next action.
          if (
            error instanceof BackendError &&
            (error.name === "GRAPH_EVALUATION_ERROR" ||
              error.name === "INTERNAL_SERVER_ERROR")
          ) {
            setVerdict({
              action: "MANAGER_OVERRIDE",
              reason: "Couldn't auto-verify — paging manager.",
            });
            return;
          }
          if (
            error instanceof BackendError &&
            error.name === "NOT_FOUND_ERROR"
          ) {
            toast.push({
              kind: "error",
              title: `Graph for "${CHAIN_NAMES[chainId]}" not found`,
              body: error.message,
            });
            return;
          }
          if (
            error instanceof BackendError &&
            error.name === "INPUT_VALIDATION_ERROR"
          ) {
            const firstCause = Array.isArray(error.cause)
              ? error.cause[0]?.message
              : undefined;
            const body = firstCause
              ? `${error.message} — ${firstCause}`
              : error.message;
            console.error("[ReturnsPage] 400 from /evaluate:", error.cause);
            toast.push({ kind: "error", title: "Invalid request", body });
            return;
          }
          // Unclassified — still soft-fail to manager.
          setVerdict({
            action: "MANAGER_OVERRIDE",
            reason: "Couldn't auto-verify — paging manager.",
          });
        },
      },
    );
  };

  // -- Footer pill ----------------------------------------------------------

  const isPending = evaluate.isPending;

  let pillLabel = isPreempted ? "Submit for review" : "Submit";
  let pillVariant:
    | "primary"
    | "verdict-ok"
    | "verdict-review"
    | "verdict-block" = "primary";
  let pillOnClick: () => void = handleSubmit;
  // Block submit until the graph catalog has loaded — otherwise resolveGraphId
  // can't map chainId → backend id and the toast fires instead of the call.
  let pillDisabled = !validation.ok || graphsPending || graphsErrored;

  if (graphsPending) {
    pillLabel = "Loading chains…";
  } else if (graphsErrored) {
    pillLabel = "Chains unavailable";
  } else if (isPending) {
    pillLabel = "Evaluating…";
    pillDisabled = true;
  } else if (verdict !== null) {
    pillLabel = ACTION_LABEL[verdict.action];
    pillVariant = pillVariantFor(verdict.action);
    pillOnClick = () => routeVerdict(verdict);
    pillDisabled = false;
  }

  // -- Render ----------------------------------------------------------------

  return (
    <div className="flex flex-col min-h-[calc(100vh-7rem)]">
      <div className="flex-1 flex flex-col md:flex-row min-h-0">
        {/* Left pane — form */}
        <section
          aria-label="Return form"
          className="md:w-3/5 p-4 md:p-6 overflow-auto flex flex-col gap-4"
        >
          {isPreempted ? (
            <PreemptionBanner reason={preemptReason(previewPayload)} />
          ) : null}
          <ReturnForm
            value={form}
            onChange={setForm}
            chooserHidden={isPreempted}
            resolvedSale={resolvedSale}
          />
        </section>

        {/* Right pane — preview / verdict */}
        <section
          aria-label="Request preview and verdict"
          className="md:w-2/5 p-4 md:p-6 border-l border-hairline overflow-auto flex flex-col gap-4 bg-(--surface)"
        >
          {verdict ? (
            <VerdictPanel verdict={verdict} />
          ) : (
            <JsonPreview payload={previewPayload} />
          )}
        </section>
      </div>

      {/* Footer pill — full-width action bar */}
      <div className="p-4 border-t border-hairline bg-(--surface)">
        <Button
          size="lg"
          variant={pillVariant}
          disabled={pillDisabled}
          onClick={pillOnClick}
          className="w-full"
          aria-label={pillLabel}
        >
          {pillLabel}
        </Button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Pre-emption banner — fires when the customer record trips the fraud-team
// review pattern (serial returner / cross-store anomaly).
// ---------------------------------------------------------------------------

function PreemptionBanner({ reason }: { reason: string | null }) {
  return (
    <div
      role="alert"
      className="
        bg-(--surface-soft) border border-(--verdict-review)
        p-4
        flex flex-col gap-1
      "
    >
      <span className="text-sm font-semibold text-ink">
        ⚠ This return matches a fraud-team review pattern.
      </span>
      <span className="text-xs text-ink-soft">
        All actions on this return will route to review. Reason:{" "}
        {reason ?? "pre-emption rule"}.
      </span>
    </div>
  );
}
