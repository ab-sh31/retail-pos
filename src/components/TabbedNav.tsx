"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { useRole } from "@/hooks/use-role";

/**
 * TabbedNav — the three top-level cashier surfaces.
 *
 * Chrome: sharp corners, hairline border, monochrome ink + one accent.
 * Active state = ink + 2px accent bottom-border overlapping the nav's own
 * hairline. No pill, no marketing styling.
 *
 * The Manager tab is filtered out when the active role is "cashier". The
 * route itself is guarded too (src/app/manager/page.tsx) — hiding the tab
 * is the UX half of the gate.
 */

interface Tab {
  label: string;
  href: string;
  managerOnly?: boolean;
  cashierOnly?: boolean;
}

const TABS: Tab[] = [
  { label: "Sales", href: "/", cashierOnly: true },
  { label: "Returns", href: "/returns" },
  { label: "Manager", href: "/manager", managerOnly: true },
];

function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export default function TabbedNav() {
  const pathname = usePathname() ?? "/";
  const { role } = useRole();

  const visibleTabs = TABS.filter((tab) => {
    if (tab.managerOnly && role !== "manager") return false;
    if (tab.cashierOnly && role !== "cashier") return false;
    return true;
  });

  return (
    <nav
      aria-label="Primary"
      className="bg-surface border-b border-hairline flex"
    >
      {visibleTabs.map((tab) => {
        const active = isActive(pathname, tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            // 56px tall hit area, sharp corners (chrome), 24px horizontal.
            // The active indicator uses -mb-px so the 2px accent line overlaps
            // the nav's own bottom hairline cleanly.
            className={
              "relative h-14 px-6 inline-flex items-center text-sm font-medium transition-colors -mb-px " +
              (active
                ? "text-ink border-b-2 border-(--accent)"
                : "text-ink-soft hover:text-ink border-b-2 border-transparent")
            }
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
