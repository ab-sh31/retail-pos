"use client";

import { useState } from "react";
import SettingsDrawer from "@/components/SettingsDrawer";

/**
 * TopBar — fixed 56px chrome strip across the top of the cashier surface.
 *
 * Stays monochrome + accent. No status colors, no shadow, hairline only.
 * Owns the SettingsDrawer open/close state (lifted no higher than necessary).
 *
 * Wordmark reads like a real till-receipt header: brand · register · cashier.
 * No image asset — just type, tracking-tight on the brand, tabular-nums on the
 * register code. Real multi-register support would replace the register slug
 * with a switcher dropdown.
 */

const STORE_BRAND = "NORTHWIND MARKET";
const REGISTER_CODE = "Reg 01";
const CASHIER_LABEL = "Cashier 1";

export default function TopBar() {
  const [settingsOpen, setSettingsOpen] = useState(false);

  return (
    <>
      <header className="h-14 bg-surface border-b border-hairline flex items-center justify-between px-6">
        {/* Left cluster — store wordmark · register · cashier */}
        <div className="flex items-baseline gap-3">
          <span className="text-sm font-semibold text-ink tracking-tight">
            {STORE_BRAND}
          </span>
          <span className="text-xs text-ink-soft">·</span>
          <span className="text-xs text-ink-soft tabular-nums">
            {REGISTER_CODE}
          </span>
          <span className="text-xs text-ink-soft">·</span>
          <span className="text-xs text-ink-soft">{CASHIER_LABEL}</span>
        </div>

        {/* Right cluster — settings cog */}
        <div className="flex items-center">
          <button
            type="button"
            aria-label="Open settings"
            onClick={() => setSettingsOpen(true)}
            className="inline-flex items-center justify-center w-10 h-10 -mr-2 text-ink-soft hover:text-ink transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--accent) focus-visible:ring-offset-2 focus-visible:ring-offset-(--surface) rounded-full"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
          </button>
        </div>
      </header>

      <SettingsDrawer
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
      />
    </>
  );
}
