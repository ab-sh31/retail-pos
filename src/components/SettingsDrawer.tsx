"use client";

import { useEffect, useState, type FormEvent } from "react";
import Button from "@/components/Button";
import { useTheme } from "@/hooks/use-theme";
import { useRole } from "@/hooks/use-role";
import { useCart } from "@/stores/cart-store";
import { useManagerQueue } from "@/stores/manager-queue-store";
import { useToast } from "@/hooks/use-toast";
import { useRegisterCurrency } from "@/hooks/use-register-currency";
import { CURRENCIES } from "@/data/catalog";

/**
 * SettingsDrawer — slide-in panel from the right edge.
 *
 * CONTEXT.md §15:
 *   - Modals use `--shadow-e4` and `--radius-modal` (12px).
 *   - Chrome stays monochrome + accent. The only status color permitted here
 *     is the `destructive` Button (red outline), which is itself an §15
 *     exception for destructive affordances.
 */

interface SettingsDrawerProps {
  open: boolean;
  onClose: () => void;
}

export default function SettingsDrawer({ open, onClose }: SettingsDrawerProps) {
  const { theme, setTheme } = useTheme();
  const { role, switchToManager, switchToCashier } = useRole();
  const { lines, clearAll: clearCart } = useCart();
  const { clearAll: clearQueue } = useManagerQueue();
  const { currencyCode, setCurrencyCode } = useRegisterCurrency();
  const toast = useToast();

  const cartHasLines = lines.length > 0;

  // Close on Esc while open. Focus-trap is out of scope for v1 (per spec).
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleStepDown = () => {
    switchToCashier();
    toast.push({ kind: "info", title: "Switched to cashier mode." });
  };

  // TODO(post-v1): replace browser confirm() with a styled in-app modal —
  // confirm() is jarring on a cashier kiosk surface.
  const handleClearDemoData = () => {
    const ok = window.confirm(
      "Clear all demo data? Sales history and manager queue will be wiped. This can't be undone."
    );
    if (!ok) return;
    clearCart();
    clearQueue();
    toast.push({ kind: "success", title: "Demo data cleared." });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50"
      role="dialog"
      aria-modal="true"
      aria-label="Settings"
    >
      {/* Backdrop — rgba black 40%, click to close. */}
      <button
        type="button"
        aria-label="Close settings"
        onClick={onClose}
        className="absolute inset-0 bg-black/40 cursor-default"
      />

      {/* Panel — anchored to the right edge. radius-modal + shadow-e4. */}
      <aside
        className="absolute right-0 top-0 h-full w-full md:w-[380px] bg-surface border-l border-hairline flex flex-col md:rounded-l-(--radius-modal) shadow-(--shadow-e4) overflow-y-auto"
      >
        {/* 1. Header */}
        <header className="flex items-center justify-between px-6 h-14 border-b border-hairline">
          <h2 className="text-base font-semibold text-ink">Settings</h2>
          <button
            type="button"
            aria-label="Close settings"
            onClick={onClose}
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
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </header>

        {/* 2. Role */}
        <section className="px-6 py-5 border-b border-hairline">
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm font-medium text-ink-soft">Role</span>
            <span
              className={
                "text-[10px] uppercase tracking-wide px-2 py-0.5 border " +
                (role === "manager"
                  ? "border-(--accent) text-(--accent)"
                  : "border-hairline text-ink-soft bg-(--surface-soft)")
              }
            >
              {role}
            </span>
          </div>

          {role === "manager" ? (
            <Button size="sm" variant="subtle" onClick={handleStepDown}>
              Switch to cashier
            </Button>
          ) : (
            <ManagerPinSwitch
              onSuccess={() =>
                toast.push({
                  kind: "success",
                  title: "Manager mode unlocked.",
                })
              }
              switchToManager={switchToManager}
            />
          )}
        </section>

        {/* 3. Theme */}
        <section className="px-6 py-5 border-b border-hairline">
          <label className="block text-sm font-medium text-ink-soft mb-3">
            Theme
          </label>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant={theme === "light" ? "primary" : "subtle"}
              onClick={() => setTheme("light")}
              aria-pressed={theme === "light"}
            >
              Light
            </Button>
            <Button
              size="sm"
              variant={theme === "dark" ? "primary" : "subtle"}
              onClick={() => setTheme("dark")}
              aria-pressed={theme === "dark"}
            >
              Dark
            </Button>
          </div>
        </section>

        {/* 3. Register currency */}
        <section className="px-6 py-5 border-b border-hairline">
          <label className="block text-sm font-medium text-ink-soft mb-3">
            Register currency
          </label>
          {cartHasLines && (
            <p className="text-xs text-ink-soft mb-3">
              Finish current sale to change currency.
            </p>
          )}
          <div
            className="border border-hairline grid grid-cols-2"
            role="radiogroup"
            aria-label="Active register currency"
          >
            {CURRENCIES.map((c, idx) => {
              const checked = c.code === currencyCode;
              const isLeftCol = idx % 2 === 0;
              const isLastRow = idx >= CURRENCIES.length - 2;
              return (
                <label
                  key={c.code}
                  className={[
                    "flex items-start gap-2 px-3 py-2",
                    isLeftCol ? "border-r border-hairline" : "",
                    isLastRow ? "" : "border-b border-hairline",
                    checked
                      ? "bg-(--surface-soft)"
                      : cartHasLines
                        ? ""
                        : "hover:bg-(--surface-soft)",
                    cartHasLines
                      ? "opacity-50 cursor-not-allowed"
                      : "cursor-pointer",
                  ].join(" ")}
                >
                  <input
                    type="radio"
                    name="register-currency"
                    value={c.code}
                    checked={checked}
                    disabled={cartHasLines}
                    onChange={() => setCurrencyCode(c.code)}
                    className="mt-1 accent-(--accent) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--accent)"
                  />
                  <span className="flex-1 min-w-0 flex flex-col">
                    <span className="flex items-center gap-1.5 min-w-0">
                      <span className="text-sm font-medium text-ink tabular-nums">
                        {c.code}
                      </span>
                      <span className="text-xs text-ink-soft tabular-nums">
                        {c.symbol}
                      </span>
                    </span>
                    <span className="text-xs text-ink-soft truncate">
                      {c.name}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        </section>

        {/* 4. Footer */}
        <footer className="px-6 py-5 mt-auto">
          <Button
            size="md"
            variant="destructive"
            onClick={handleClearDemoData}
          >
            Clear demo data
          </Button>
        </footer>
      </aside>
    </div>
  );
}

interface ManagerPinSwitchProps {
  switchToManager: (pin: string) => boolean;
  onSuccess: () => void;
}

/**
 * Cashier→manager switch with a PIN gate.
 *
 * Kept as a subcomponent so the local PIN state lives here and is naturally
 * reset whenever the parent stops rendering us — either because the drawer
 * closes (parent returns null) or because role flips to "manager" (the
 * parent renders the step-down button instead). Avoids a setState-in-effect
 * reset.
 */
function ManagerPinSwitch({
  switchToManager,
  onSuccess,
}: ManagerPinSwitchProps) {
  const [promptOpen, setPromptOpen] = useState(false);
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);

  if (!promptOpen) {
    return (
      <Button size="sm" variant="subtle" onClick={() => setPromptOpen(true)}>
        Switch to manager
      </Button>
    );
  }

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (switchToManager(pin)) {
      onSuccess();
      // The parent will unmount us on success (role flips to "manager"); no
      // need to reset local state.
      return;
    }
    setError("Incorrect PIN.");
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-col gap-2"
      aria-label="Manager PIN entry"
    >
      <input
        type="password"
        inputMode="numeric"
        pattern="[0-9]*"
        autoFocus
        value={pin}
        onChange={(e) => {
          setPin(e.target.value);
          if (error) setError(null);
        }}
        placeholder="Manager PIN"
        aria-label="Manager PIN"
        aria-invalid={error !== null}
        className="h-10 px-3 bg-(--surface-soft) border border-hairline text-ink tabular-nums tracking-widest text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--accent)"
      />
      {error && (
        <p className="text-xs text-(--verdict-block)" role="alert">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button size="sm" variant="primary" type="submit">
          Unlock
        </Button>
        <Button
          size="sm"
          variant="subtle"
          type="button"
          onClick={() => {
            setPromptOpen(false);
            setPin("");
            setError(null);
          }}
        >
          Cancel
        </Button>
      </div>
    </form>
  );
}
