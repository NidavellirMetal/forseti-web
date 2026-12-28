import type { ReactNode } from "react";

import { guardrailPath } from "../state/paths.ts";
import { AppLink } from "./AppLink.tsx";

/** Guardrail ID that opens the rule. An ID that the catalog does not know has no page to open. */
export function GuardrailLink({
  gid,
  version = null,
  findings = [],
  onNavigate,
}: {
  readonly gid: string;
  readonly version?: string | null | undefined;
  readonly findings?: readonly string[];
  readonly onNavigate: (path: string) => void;
}): ReactNode {
  if (findings.includes("unknown_id")) {
    return <span className="gid">{gid}</span>;
  }
  return (
    <AppLink href={guardrailPath(gid, version)} className="gid" onNavigate={onNavigate}>
      {gid}
    </AppLink>
  );
}
