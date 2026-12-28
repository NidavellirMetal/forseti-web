import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

/** Badge for a report that still waits for its catalog version. A normal report needs no badge. */
export function ReportStatus({ status }: { readonly status: string | null }): ReactNode {
  const { t } = useTranslation();
  if (status === null || status === "accepted") {
    return null;
  }
  return (
    <span className="badge badge-warn">
      {status === "pending_version" ? t("repos.statusPending") : status}
    </span>
  );
}
