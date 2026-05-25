// Axios instance + BackendError class. The only module in the codebase that
// knows the backend's base URL or wire envelope shape. Hooks and components
// read typed values; they should never touch `apiClient` directly except
// through the helpers in `./graphs.ts`.

import axios, { AxiosError, AxiosResponse } from 'axios';
import type {
  BackendErrorCause,
  BackendErrorEnvelope,
  BackendErrorName,
} from './types';

const BASE_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL ?? 'http://localhost:3456/api';

/**
 * Carries every field of the backend's error envelope so React can
 * pattern-match on `error.name === 'GRAPH_EVALUATION_ERROR'` etc.
 *
 * Per CONTEXT.md §10, the UX mapping is:
 *   - INPUT_VALIDATION_ERROR (400) → toast (treated as a POS-side bug)
 *   - NOT_FOUND_ERROR (404)       → banner with a link to the graph picker
 *   - GRAPH_EVALUATION_ERROR (422) → soft-fail to manager review
 *   - INTERNAL_SERVER_ERROR (500 / network) → soft-fail to manager review
 *
 * The mapping itself lives in hooks/components — this class just preserves
 * the four envelope fields end-to-end.
 */
export class BackendError extends Error {
  public readonly status: number;
  public readonly name: BackendErrorName;
  public readonly message: string;
  public readonly cause?: BackendErrorCause;

  constructor(envelope: BackendErrorEnvelope) {
    super(envelope.message);
    this.status = envelope.status;
    this.name = envelope.name;
    this.message = envelope.message;
    this.cause = envelope.cause;
    // Restore prototype chain (lost when extending Error with downlevel TS).
    Object.setPrototypeOf(this, BackendError.prototype);
  }
}

/**
 * Type guard: does `value` quack like the backend's error envelope?
 * The four required fields are status (number), name (one of the union
 * literals), and message (string). `cause` is optional.
 */
function isBackendErrorEnvelope(value: unknown): value is BackendErrorEnvelope {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  if (typeof v.status !== 'number') return false;
  if (typeof v.message !== 'string') return false;
  if (typeof v.name !== 'string') return false;
  const validNames: ReadonlyArray<BackendErrorName> = [
    'INPUT_VALIDATION_ERROR',
    'NOT_FOUND_ERROR',
    'GRAPH_EVALUATION_ERROR',
    'INTERNAL_SERVER_ERROR',
  ];
  return (validNames as ReadonlyArray<string>).includes(v.name);
}

export const apiClient = axios.create({
  baseURL: BASE_URL,
  timeout: 10_000,
  headers: { 'Content-Type': 'application/json' },
});

// Map every axios failure (HTTP non-2xx, network, timeout, CORS) into a
// thrown BackendError. Downstream hooks rely on `error.name` and `error.status`
// being present on every rejection — including the network-failure case where
// the server never replied at all.
apiClient.interceptors.response.use(
  (response: AxiosResponse) => response,
  (error: unknown) => {
    if (axios.isAxiosError(error)) {
      const axErr = error as AxiosError<unknown>;
      const body = axErr.response?.data;

      if (isBackendErrorEnvelope(body)) {
        // Happy path: backend spoke the envelope dialect.
        throw new BackendError(body);
      }

      // Got a response but body didn't match the envelope — synthesize one
      // from the HTTP status so callers still get a usable BackendError.
      const status = axErr.response?.status ?? 0;
      throw new BackendError({
        status,
        name: 'INTERNAL_SERVER_ERROR',
        message: axErr.message || 'Unexpected backend response',
      });
    }

    // Non-axios error (shouldn't happen from inside axios, but be safe).
    const fallbackMessage =
      error instanceof Error ? error.message : 'Network error';
    throw new BackendError({
      status: 0,
      name: 'INTERNAL_SERVER_ERROR',
      message: fallbackMessage,
    });
  },
);
