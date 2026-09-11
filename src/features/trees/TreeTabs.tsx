"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type TreeTab = { href: string; label: string };

export function TreeTabs({
  tabs,
  ariaLabel,
  activeHref,
}: {
  tabs: TreeTab[];
  ariaLabel: string;
  activeHref?: string;
}) {
  const pathname = usePathname();
  const current = activeHref ?? pathname;

  return (
    <nav className="tree-tabs" aria-label={ariaLabel}>
      {tabs.map((tab) => {
        const active = current === tab.href;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={active ? "tree-tab tree-tab-active" : "tree-tab"}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
