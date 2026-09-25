import type { ReactNode } from "react";

export function StatChip({
  icon,
  count,
  label,
  variant,
}: {
  icon: ReactNode;
  count: number;
  label: string;
  variant: "new" | "review" | "identical";
}) {
  return (
    <div className={`gedcom-merge-stat-chip gedcom-merge-stat-chip--${variant}`}>
      {icon}
      <div>
        <strong>{count}</strong> <span>{label}</span>
      </div>
    </div>
  );
}
