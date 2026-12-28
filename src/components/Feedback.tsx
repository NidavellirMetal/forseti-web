import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { translateError } from "../i18n/index.ts";

/** Loading note. It fades in late, so a fast answer does not flicker. */
export function Loading({ "data-testid": testId }: { readonly "data-testid"?: string }): ReactNode {
  const { t } = useTranslation();
  return (
    <p className="loading" data-testid={testId}>
      {t("app.loading")}
    </p>
  );
}

/** Live region that is always on the page, so a screen reader hears each change (WEB-A11Y-003). */
export function Status({ children }: { readonly children: ReactNode }): ReactNode {
  return (
    <div className="status" role="status" aria-live="polite">
      {children}
    </div>
  );
}

/** Live region for an API error, with an optional retry. The region stays when there is no error. */
export function ErrorAlert({
  errorCode,
  onRetry,
  "data-testid": testId,
}: {
  readonly errorCode: string | null;
  readonly onRetry?: () => void;
  readonly "data-testid": string;
}): ReactNode {
  const { t } = useTranslation();
  return (
    <div role="alert">
      {errorCode === null ? null : (
        <div className="alert alert-error meta-row-between" data-testid={testId}>
          <span>{translateError(errorCode)}</span>
          {onRetry === undefined ? null : (
            <button type="button" data-testid={`${testId}-retry`} onClick={onRetry}>
              {t("app.retry")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** Explains an empty list and, when there is one, the next step. */
export function EmptyState({
  title,
  children,
  "data-testid": testId,
}: {
  readonly title: string;
  readonly children?: ReactNode;
  readonly "data-testid": string;
}): ReactNode {
  return (
    <div className="panel empty" data-testid={testId}>
      <p className="empty-title">{title}</p>
      {children}
    </div>
  );
}
