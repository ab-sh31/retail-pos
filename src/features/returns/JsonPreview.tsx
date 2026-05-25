"use client";

import type { ReturnPayload } from "@/api/types";

/**
 * JsonPreview — collapsible preview of the request body that will be POSTed
 * to `/api/evaluate/:graphId`. Shown in the right pane of `/returns` before
 * a verdict lands. Helps the analyst spot mismatched payload shape.
 *
 * Monochrome only — JSON is data, not a verdict. Sharp corners.
 */

export interface JsonPreviewProps {
  payload: ReturnPayload | null;
}

export default function JsonPreview({ payload }: JsonPreviewProps) {
  if (payload === null) {
    return (
      <div className="bg-(--surface-soft) border border-hairline p-4">
        <p className="text-sm text-(--ink-muted)">
          Fill the form to see the request preview.
        </p>
      </div>
    );
  }

  const body = JSON.stringify(payload, null, 2);

  return (
    <details className="bg-(--surface-soft) border border-hairline" open>
      <summary
        className="
          cursor-pointer
          px-4 py-2
          text-sm font-medium text-ink
          border-b border-hairline
          select-none
          focus-visible:outline-none
          focus-visible:ring-2 focus-visible:ring-(--accent)
          focus-visible:ring-inset
        "
      >
        POST body preview
      </summary>
      <pre
        className="
          font-mono text-xs leading-relaxed
          text-ink
          p-4
          overflow-auto
          max-h-80
          whitespace-pre
        "
      >
        {body}
      </pre>
    </details>
  );
}
