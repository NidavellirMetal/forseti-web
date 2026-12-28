import { useCallback, useEffect, useRef, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import type { ForsetiApi, ReportDetailResponse } from "../api/client.ts";
import { formatTimestamp } from "../i18n/format.ts";
import { useAsyncData } from "../state/useAsyncData.ts";
import { DataTable, type Column } from "./DataTable.tsx";
import { ErrorAlert, Loading, Status } from "./Feedback.tsx";
import { FindingBadges } from "./FindingBadges.tsx";
import { GuardrailLink } from "./GuardrailLink.tsx";
import { Icon } from "./Icon.tsx";
import { ValueChange } from "./ValueChange.tsx";

const TITLE_ID = "report-detail-title";

function ReportDetailBody({
  detail,
  onNavigate,
}: {
  readonly detail: ReportDetailResponse;
  readonly onNavigate: (path: string) => void;
}): ReactNode {
  const { t } = useTranslation();
  const columns: readonly Column<ReportDetailResponse["deviations"][number]>[] = [
    {
      id: "gid",
      header: t("detail.columns.guardrail"),
      cell: (dev) => (
        <>
          <GuardrailLink
            gid={dev.gid}
            version={detail.guardrails_version_tag}
            findings={dev.findings}
            onNavigate={onNavigate}
          />
          <span className="sub">{dev.key}</span>
        </>
      ),
    },
    {
      id: "value",
      header: t("detail.columns.change"),
      cell: (dev) => <ValueChange from={dev.org_default} to={dev.repo_value} />,
    },
    { id: "why", header: t("detail.columns.why"), cell: (dev) => dev.why },
    {
      id: "owner",
      header: t("detail.columns.ownerEpic"),
      cell: (dev) => (
        <>
          {dev.owner}
          <span className="sub">{dev.epic}</span>
        </>
      ),
    },
    {
      id: "review",
      header: t("detail.columns.review"),
      cell: (dev) => (
        <>
          <span className="date">{dev.review}</span>
          <FindingBadges findings={dev.findings} />
        </>
      ),
    },
  ];
  return (
    <>
      <p className="muted">
        {t("repos.receivedAt")}: {formatTimestamp(detail.received_at)} · {t("repos.deviations")}:{" "}
        {detail.deviations.length}
      </p>
      {detail.deviations.length === 0 ? (
        <p className="muted">{t("repos.reportNoDeviations")}</p>
      ) : (
        <DataTable
          label={t("repos.reportDetailTitle", { tag: detail.tag })}
          columns={columns}
          rows={detail.deviations}
          rowKey={(dev) => dev.id}
          data-testid="report-detail-table"
        />
      )}
    </>
  );
}

/** Modal report view. The native dialog supplies the focus trap, Escape, and focus return. */
export function ReportDetailDialog({
  api,
  reportId,
  onClose,
  onNavigate,
}: {
  readonly api: ForsetiApi;
  readonly reportId: number;
  readonly onClose: () => void;
  readonly onNavigate: (path: string) => void;
}): ReactNode {
  const { t } = useTranslation();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const load = useCallback(
    (signal: AbortSignal) => api.getReportDetail(reportId, signal),
    [api, reportId],
  );
  const { data: detail, loading, errorCode } = useAsyncData(load);

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => {
      dialog?.close();
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="modal-panel"
      aria-labelledby={TITLE_ID}
      data-testid="report-detail-modal"
      onClose={onClose}
    >
      <div className="meta-row-between">
        <h2 id={TITLE_ID}>
          {detail !== null
            ? t("repos.reportDetailTitle", { tag: detail.tag })
            : t("repos.reportDetailHeading")}
        </h2>
        <button
          type="button"
          className="quiet"
          data-testid="close-report-detail"
          onClick={() => dialogRef.current?.close()}
        >
          <Icon name="close" />
          {t("repos.closeDetail")}
        </button>
      </div>
      <Status>{loading ? <Loading /> : null}</Status>
      <ErrorAlert errorCode={errorCode} data-testid="report-detail-error" />
      {detail !== null ? <ReportDetailBody detail={detail} onNavigate={onNavigate} /> : null}
    </dialog>
  );
}
