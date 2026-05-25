// The only two backend endpoints the POS consumes (CONTEXT.md §6).
// Both unwrap the wire envelope before returning so hooks/components
// receive domain values directly.

import { apiClient } from './client';
import type {
  EvaluateResponse,
  GraphListItem,
  ReturnPayload,
  Verdict,
  VerdictAction,
} from './types';

// Map every action string a chain might emit to our three-state UI union.
// Some chains still emit the legacy Zen set (ALLOW / MANUAL_REVIEW / BLOCK
// / FLAG); newer chains emit the tiered names directly. Anything we don't
// recognise soft-fails to MANAGER_OVERRIDE so the cashier always has a
// next action and VerdictPanel never blows up on an unknown key.
function normalizeAction(raw: unknown): VerdictAction {
  if (typeof raw !== 'string') return 'MANAGER_OVERRIDE';
  const v = raw.trim().toUpperCase();
  switch (v) {
    // New tiered union — pass through.
    case 'CASHIER_APPROVE':
    case 'MANAGER_OVERRIDE':
    case 'REVIEW_TEAM':
      return v;
    // Legacy Zen verdicts.
    case 'ALLOW':
    case 'APPROVE':
    case 'APPROVED':
    case 'OK':
      return 'CASHIER_APPROVE';
    case 'MANUAL_REVIEW':
    case 'REVIEW':
    case 'FLAG':
    case 'FLAGGED':
      return 'MANAGER_OVERRIDE';
    case 'BLOCK':
    case 'DENY':
    case 'DECLINE':
    case 'DECLINED':
    case 'HOLD':
      return 'REVIEW_TEAM';
    default:
      if (process.env.NODE_ENV !== 'production') {
        console.warn(
          '[evaluateGraph] unrecognised verdict.action',
          JSON.stringify(raw),
          '— treating as MANAGER_OVERRIDE',
        );
      }
      return 'MANAGER_OVERRIDE';
  }
}

/**
 * GET /graph — list every stored fraud-detection graph.
 *
 * Backend returns the array at the top level (no envelope). Used by the
 * settings drawer's graph picker.
 */
export async function listGraphs(): Promise<GraphListItem[]> {
  const response = await apiClient.get<GraphListItem[]>('/graph');
  return response.data;
}

/**
 * POST /evaluate/:graphId — run a return payload through the chosen graph.
 *
 * The backend wraps the verdict in `{ result, trace? }`; we unwrap once here
 * so callers see a `Verdict` directly. `graphId` is URL-encoded because graph
 * ids can contain arbitrary characters per the backend schema.
 *
 * Errors propagate as `BackendError` (see ./client.ts). The hooks layer
 * decides the UX — this function never swallows or maps errors.
 */
export async function evaluateGraph(
  graphId: string,
  payload: ReturnPayload,
): Promise<Verdict> {
  const response = await apiClient.post<EvaluateResponse>(
    `/evaluate/${encodeURIComponent(graphId)}`,
    { input: payload },
  );
  const raw = response.data.result as Verdict & {
    action: unknown;
    reasons?: unknown;
  };

  // The verdict-wire memo flagged that backend chains emit `reasons[]` plural
  // while the UI reads `signals[]`. Bridge them here so the rest of the app
  // sees one shape. If a chain ever emits `signals[]` directly, that wins.
  let signals: string[] | undefined = raw.signals;
  if (!signals && Array.isArray(raw.reasons)) {
    const fromReasons = raw.reasons.filter(
      (s): s is string => typeof s === 'string' && s.trim().length > 0,
    );
    if (fromReasons.length > 0) signals = fromReasons;
  }

  return {
    ...raw,
    action: normalizeAction(raw.action),
    signals,
  };
}
