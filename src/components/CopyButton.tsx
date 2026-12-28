import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { Icon } from "./Icon.tsx";

type CopyResult = "idle" | "copied" | "failed";

const RESULT_KEYS: Record<CopyResult, string> = {
  idle: "detail.copyGid",
  copied: "detail.copyDone",
  failed: "detail.copyFailed",
};

async function copyText(value: string): Promise<CopyResult> {
  try {
    // The clipboard is missing on a page without HTTPS, and a browser policy can refuse it.
    await navigator.clipboard.writeText(value);
    return "copied";
  } catch {
    return "failed";
  }
}

/** Button that copies a guardrail ID and says whether that worked. */
export function CopyButton({ value }: { readonly value: string }): ReactNode {
  const { t } = useTranslation();
  const [result, setResult] = useState<CopyResult>("idle");
  return (
    <button
      type="button"
      className="quiet"
      data-testid="copy-gid"
      onClick={() => {
        void copyText(value).then(setResult);
      }}
    >
      <Icon name="copy" />
      <span role="status" aria-live="polite">
        {t(RESULT_KEYS[result])}
      </span>
    </button>
  );
}
