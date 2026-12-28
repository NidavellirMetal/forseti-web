import type { ReactNode } from "react";

import { translateFinding } from "../i18n/index.ts";

/** Localized badges for deviation findings: an upcoming review warns, everything else is a problem. */
export function FindingBadges({ findings }: { readonly findings: readonly string[] }): ReactNode {
  if (findings.length === 0) {
    return null;
  }
  return (
    <span className="badges">
      {findings.map((finding) => (
        <span
          key={finding}
          className={finding === "review_due_30d" ? "badge badge-warn" : "badge badge-danger"}
        >
          {translateFinding(finding)}
        </span>
      ))}
    </span>
  );
}
