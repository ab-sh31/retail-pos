"use client";

import { forwardRef, type ButtonHTMLAttributes } from "react";

/**
 * Button — primitive for the cashier surface.
 *
 * Shape: pill (rounded-full) — DESIGN.md borrow.
 * Sizes follow CONTEXT.md §15: lg=56px is the register-CTA floor.
 * Status colors ONLY on the three verdict variants — never on primary/subtle/destructive.
 */

export type ButtonVariant =
  | "primary"
  | "subtle"
  | "destructive"
  | "verdict-ok"
  | "verdict-review"
  | "verdict-block";

export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

// Tiny local class composer — no clsx dependency.
function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

const SIZE_CLASSES: Record<ButtonSize, string> = {
  // 36px tall — secondary chrome (filters, row actions)
  sm: "h-9 px-4 text-sm",
  // 48px tall — mid-weight actions
  md: "h-12 px-5 text-base",
  // 56px tall — register CTAs (Pay, Submit return, Approve)
  lg: "h-14 px-7 text-base font-medium",
};

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: cn(
    "bg-(--accent) text-white",
    "active:bg-(--accent-press)",
    "border border-transparent"
  ),
  subtle: cn(
    "bg-transparent text-ink",
    "border border-hairline",
    "active:bg-(--surface-strong)"
  ),
  destructive: cn(
    "bg-transparent text-(--verdict-block)",
    "border border-(--verdict-block)",
    "active:bg-(--verdict-block) active:text-white"
  ),
  "verdict-ok": cn(
    "bg-(--verdict-ok) text-white",
    "border border-transparent",
    "active:brightness-90"
  ),
  "verdict-review": cn(
    "bg-(--verdict-review) text-white",
    "border border-transparent",
    "active:brightness-90"
  ),
  "verdict-block": cn(
    "bg-(--verdict-block) text-white",
    "border border-transparent",
    "active:brightness-90"
  ),
};

const BASE_CLASSES = cn(
  "inline-flex items-center justify-center",
  "rounded-full", // pill — DESIGN.md borrow
  "select-none whitespace-nowrap",
  "transition-colors",
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--accent) focus-visible:ring-offset-2 focus-visible:ring-offset-(--surface)",
  "disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none"
);

const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "primary", size = "md", type = "button", className, ...rest },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        BASE_CLASSES,
        SIZE_CLASSES[size],
        VARIANT_CLASSES[variant],
        className
      )}
      {...rest}
    />
  );
});

export default Button;
