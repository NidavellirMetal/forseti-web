import type { ReactNode } from "react";

/** Default value and the value of the repository, such as `95 → 90`. */
export function ValueChange({
  from,
  to,
}: {
  readonly from: string | null;
  readonly to: string | null;
}): ReactNode {
  if (from === null && to === null) {
    return null;
  }
  return (
    <span className="value-change">
      {from === null ? null : (
        <>
          <span>{from}</span>
          <span aria-hidden="true">→</span>
        </>
      )}
      <strong>{to}</strong>
    </span>
  );
}
