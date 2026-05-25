"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import ReturnDetailsModal from "@/features/manager/ReturnDetailsModal";
import ReviewTable from "@/features/manager/ReviewTable";
import { useRole } from "@/hooks/use-role";
import { useToast } from "@/hooks/use-toast";
import {
  useManagerQueue,
  type PosReturn,
} from "@/stores/manager-queue-store";

/**
 * `/manager` — review queue (CONTEXT.md §8 lines 320–325).
 *
 * Owns:
 *   - row-action handlers (Approve/Decline → store + toast)
 *   - details-modal state (which PosReturn, open/closed)
 *
 * Reads `useManagerQueue().pending` here only to derive the header count;
 * ReviewTable consumes the same hook directly for its rows. Single source
 * of truth, no prop drilling.
 */

export default function ManagerPage() {
  const { pending, approve, decline } = useManagerQueue();
  const { role, hydrated } = useRole();
  const router = useRouter();
  const toast = useToast();

  // Client-side gate: cashiers get bounced back to /. Wait for hydration so
  // legitimate managers don't see a redirect flash on hard refresh.
  useEffect(() => {
    if (hydrated && role !== "manager") {
      router.replace("/");
    }
  }, [hydrated, role, router]);

  const [selectedReturn, setSelectedReturn] = useState<PosReturn | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const pendingCount = useMemo(() => pending.length, [pending]);
  const countLabel =
    pendingCount === 1
      ? "1 return awaiting decision"
      : `${pendingCount} returns awaiting decision`;

  // TODO(post-v1): confirm-before-act on Approve/Decline (or a 5s undo toast).
  // Currently these mutate the queue immediately.
  const handleApprove = (id: string) => {
    approve(id);
    toast.push({
      kind: "success",
      title: "Return approved — recorded as processed.",
    });
  };

  const handleDecline = (id: string) => {
    decline(id);
    // Toast convention: manager-initiated decline is "info", not "error" —
    // the manager intended this outcome; it isn't a system failure.
    toast.push({
      kind: "info",
      title: "Return declined — recorded as declined.",
    });
  };

  const handleShowDetails = (returnItem: PosReturn) => {
    setSelectedReturn(returnItem);
    setModalOpen(true);
  };

  const handleCloseModal = () => {
    setModalOpen(false);
    // Leave selectedReturn in place so the closing transition (if any later)
    // doesn't blank the modal content mid-animation.
  };

  // Don't render the manager content for cashiers (or pre-hydration, when we
  // don't know the role yet). The useEffect above does the actual redirect;
  // returning null here avoids a content flash.
  if (!hydrated || role !== "manager") return null;

  return (
    <div className="mx-auto max-w-7xl px-4 md:px-6 py-6 flex flex-col gap-4 min-h-[calc(100vh-7rem)]">
      <header className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold text-ink">Manager review</h1>
        <p className="text-sm text-ink-soft tabular-nums">{countLabel}</p>
      </header>

      <ReviewTable
        onApprove={handleApprove}
        onDecline={handleDecline}
        onShowDetails={handleShowDetails}
      />

      <ReturnDetailsModal
        open={modalOpen}
        returnItem={selectedReturn}
        onClose={handleCloseModal}
      />
    </div>
  );
}
