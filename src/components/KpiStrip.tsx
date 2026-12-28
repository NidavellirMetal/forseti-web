import type { ReactNode } from "react";

/** One number of the strip. A problem is highlighted only when the number is not zero. */
export interface Kpi {
  readonly id: string;
  readonly label: string;
  readonly value: number;
  readonly level?: "warn" | "danger";
}

function kpiClass({ value, level }: Kpi): string {
  return value > 0 && level !== undefined ? `kpi kpi-${level}` : "kpi";
}

/** Row of key numbers above a list. */
export function KpiStrip({
  items,
  "data-testid": testId,
}: {
  readonly items: readonly Kpi[];
  readonly "data-testid": string;
}): ReactNode {
  return (
    <dl className="panel kpis" data-testid={testId}>
      {items.map((item) => (
        <div key={item.id} className={kpiClass(item)}>
          <dt>{item.label}</dt>
          <dd data-testid={`kpi-${item.id}`}>{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
