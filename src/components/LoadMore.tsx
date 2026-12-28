import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

/** Button for the next page of a list. It is gone after the last page. */
export function LoadMore({
  cursor,
  busy,
  loading,
  label,
  onLoadMore,
  "data-testid": testId,
}: {
  readonly cursor: string | null;
  readonly busy: boolean;
  readonly loading: boolean;
  readonly label?: string;
  readonly onLoadMore: (cursor: string) => void;
  readonly "data-testid": string;
}): ReactNode {
  const { t } = useTranslation();
  if (cursor === null) {
    return null;
  }
  return (
    <button
      type="button"
      className="load-more"
      data-testid={testId}
      disabled={busy || loading}
      onClick={() => {
        onLoadMore(cursor);
      }}
    >
      {busy ? t("app.loadingMore") : (label ?? t("app.loadMore"))}
    </button>
  );
}
