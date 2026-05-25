"use client";

// Read-only query for the settings drawer's graph picker. Returns the bare
// `UseQueryResult` so callers can destructure `.data`, `.error`, `.isLoading`
// themselves — the inline "couldn't load graphs" UX lives at the component
// layer, not here.
//
// Retry policy comes from the QueryClient default in `src/app/providers.tsx`
// (no retry on 4xx, twice on 5xx). Do not override per-hook.

import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { listGraphs } from "@/api/graphs";
import type { BackendError } from "@/api/client";
import type { GraphListItem } from "@/api/types";

export function useGraphList(): UseQueryResult<GraphListItem[], BackendError> {
  return useQuery<GraphListItem[], BackendError>({
    queryKey: ["graphs"],
    queryFn: listGraphs,
  });
}
