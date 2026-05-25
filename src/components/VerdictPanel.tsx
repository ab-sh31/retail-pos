"use client";

import type { CSSProperties } from "react";
import type { Verdict, VerdictAction } from "@/api/types";

/**
 * VerdictPanel — the brand-moment card on `/returns` (CONTEXT.md §15).
 *
 * §15 invariants this component enforces:
 *   - soft corners (`--radius-card`)
 *   - level-e3 shadow
 *   - background = status color at ~8% opacity
 *   - border = status color at full opacity, 2px
 *   - large action label in the status color
 *   - optional `riskLevel` chip (sharp-cornered; ink-soft text on `--surface-strong`)
 *
 * The footer action pill lives on the page (Confirm refund / Page manager /
 * Print hold receipt), so this component renders the card only.
 */

interface VerdictPresentation {
  /** CSS variable name (without `--`) for the verdict status color. */
  colorVar: string;
  /** Top-row label shown in big type. */
  label: string;
}

const PRESENTATION: Record<VerdictAction, VerdictPresentation> = {
  CASHIER_APPROVE: {
    colorVar: "--verdict-ok",
    label: "Refund at the lane",
  },
  MANAGER_OVERRIDE: {
    colorVar: "--verdict-review",
    label: "Manager approval required",
  },
  REVIEW_TEAM: {
    colorVar: "--verdict-block",
    label: "Hold for review team",
  },
};

export interface VerdictPanelProps {
  verdict: Verdict;
}

export default function VerdictPanel({ verdict }: VerdictPanelProps) {
  // Defensive fallback: if a chain ever emits an action we haven't normalized
  // at the API boundary, render the manager state instead of crashing.
  const pres =
    PRESENTATION[verdict.action] ?? PRESENTATION.MANAGER_OVERRIDE;

  // Tailwind v4's bg-(--var)/10 slash syntax with CSS vars is flaky across
  // builds — use inline color-mix() so the 8% tint reads exactly from the
  // CSS var token in both themes.
  const cardStyle: CSSProperties = {
    backgroundColor: `color-mix(in srgb, var(${pres.colorVar}) 8%, var(--surface))`,
    borderColor: `var(${pres.colorVar})`,
  };

  const labelStyle: CSSProperties = {
    color: `var(${pres.colorVar})`,
  };

  return (
    <section
      aria-label={`Verdict: ${pres.label}`}
      className="
        rounded-(--radius-card)
        shadow-(--shadow-e3)
        border-2
        p-6 md:p-8
        flex flex-col gap-4
      "
      style={cardStyle}
    >
      <div className="flex items-start justify-between gap-3">
        <h2
          className="text-2xl font-semibold leading-tight"
          style={labelStyle}
        >
          {pres.label}
        </h2>
        {verdict.riskLevel ? (
          <span
            className="
              shrink-0
              text-xs font-medium tracking-wide uppercase
              text-ink-soft
              bg-(--surface-strong)
              border border-hairline
              px-2 py-1
            "
            aria-label={`Risk level ${verdict.riskLevel}`}
          >
            {verdict.riskLevel}
          </span>
        ) : null}
      </div>

      <p className="text-base text-ink-soft leading-relaxed">{verdict.reason}</p>

      {verdict.signals && verdict.signals.length > 0 ? (
        <div className="flex flex-col gap-2 pt-1">
          <span className="text-[10px] uppercase tracking-wide text-ink-soft">
            Signals tripped
          </span>
          <div className="flex flex-wrap gap-1.5">
            {verdict.signals.map((signal, idx) => (
              <span
                key={`${signal}-${idx}`}
                className="
                  inline-flex items-center
                  text-xs font-medium tabular-nums
                  text-ink-soft
                  bg-(--surface-strong)
                  border border-hairline
                  px-2 py-1
                "
              >
                {signal}
              </span>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}
