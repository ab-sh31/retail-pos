"use client";

// Mutation wrapper around `evaluateGraph`. Components handle decision routing
// per CONTEXT.md §10 — this hook only preserves the typed `BackendError` so
// `error.name` pattern-matching works at the component layer.
//
// No retry: mutations don't retry in TanStack Query by default and that's the
// right policy because the backend doesn't guarantee evaluation idempotency.

import { useMutation, type UseMutationResult } from "@tanstack/react-query";
import { evaluateGraph } from "@/api/graphs";
import { BackendError } from "@/api/client";
import type { ReturnPayload, Verdict } from "@/api/types";

interface EvaluateReturnVariables {
  graphId: string;
  payload: ReturnPayload;
}

export function useEvaluateReturn(): UseMutationResult<
  Verdict,
  BackendError,
  EvaluateReturnVariables
> {
  return useMutation<Verdict, BackendError, EvaluateReturnVariables>({
    mutationFn: ({ graphId, payload }) => evaluateGraph(graphId, payload),
    onError: (error) => {
      // Per §10: log cause.nodeId so an analyst can debug the failing graph
      // in the rule-authoring app. `cause` can be the Joi array (400) or the
      // Zen object (422); only the object has nodeId, so narrow defensively.
      if (
        error instanceof BackendError &&
        error.name === "GRAPH_EVALUATION_ERROR" &&
        error.cause &&
        !Array.isArray(error.cause) &&
        typeof error.cause === "object" &&
        "nodeId" in error.cause
      ) {
        console.warn(
          "[useEvaluateReturn] graph evaluation failed at node",
          error.cause.nodeId,
          "—",
          error.message,
        );
      }
    },
  });
}
