import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import type { ForsetiApi, ReportDiffResponse, ReportListItem } from "../api/client.ts";
import { AppLink } from "../components/AppLink.tsx";
import { DataTable, type Column } from "../components/DataTable.tsx";
import { ErrorAlert, Loading, Status } from "../components/Feedback.tsx";
import { GuardrailLink } from "../components/GuardrailLink.tsx";
import { Icon } from "../components/Icon.tsx";
import { LoadMore } from "../components/LoadMore.tsx";
import { ReportDetailDialog } from "../components/ReportDetailDialog.tsx";
import { ReportStatus } from "../components/ReportStatus.tsx";
import { formatTimestamp } from "../i18n/format.ts";
import { translateField } from "../i18n/index.ts";
import {
  parseRepoDetailQuery,
  serializeRepoDetailQuery,
  type RepoDetailState,
} from "../state/reducer.ts";
import { mergeCursorPage, useAsyncData, useCursorLoadMore } from "../state/useAsyncData.ts";

const NO_VALUE = "—";

function formatScalar(value: unknown): string {
  if (value === null || value === undefined) {
    return NO_VALUE;
  }
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  return JSON.stringify(value);
}

type DiffRow = ReportDiffResponse["added"][number];
type ChangedRow = ReportDiffResponse["changed"][number];

function ChangedFields({ change }: { readonly change: ChangedRow }): ReactNode {
  const { t } = useTranslation();
  const before: Record<string, unknown> = { ...change.before };
  const after: Record<string, unknown> = { ...change.after };
  return (
    <ul className="changes">
      {change.changed_fields.map((field) => (
        <li key={field}>
          <span className="muted">{translateField(field)}</span>{" "}
          {t("repos.diffValueChange", {
            before: formatScalar(before[field]),
            after: formatScalar(after[field]),
          })}
        </li>
      ))}
    </ul>
  );
}

function DiffGroup({
  title,
  kind,
  children,
}: {
  readonly title: string;
  readonly kind: "added" | "removed" | "changed";
  readonly children: readonly ReactNode[];
}): ReactNode {
  if (children.length === 0) {
    return null;
  }
  return (
    <section className={`diff-group diff-${kind}`} data-testid={`diff-${kind}`}>
      <h3>
        {title} <span className="count">{children.length}</span>
      </h3>
      <ul>{children}</ul>
    </section>
  );
}

function DiffSection({
  diff,
  versionOf,
  onNavigate,
}: {
  readonly diff: ReportDiffResponse;
  readonly versionOf: (reportId: number) => string | null | undefined;
  readonly onNavigate: (path: string) => void;
}): ReactNode {
  const { t } = useTranslation();
  if (diff.added.length + diff.removed.length + diff.changed.length === 0) {
    return (
      <p className="muted" data-testid="diff-empty">
        {t("repos.diffEmpty")}
      </p>
    );
  }
  const baseVersion = versionOf(diff.base_report_id);
  const targetVersion = versionOf(diff.target_report_id);
  const line = (row: DiffRow, version: string | null | undefined): ReactNode => (
    <li key={row.id}>
      <GuardrailLink
        gid={row.gid}
        version={version}
        findings={row.findings}
        onNavigate={onNavigate}
      />
      <span>{row.why}</span>
    </li>
  );
  return (
    <div className="diff" data-testid="diff-results">
      <DiffGroup title={t("repos.diffAdded")} kind="added">
        {diff.added.map((row) => line(row, targetVersion))}
      </DiffGroup>
      <DiffGroup title={t("repos.diffRemoved")} kind="removed">
        {diff.removed.map((row) => line(row, baseVersion))}
      </DiffGroup>
      <DiffGroup title={t("repos.diffChanged")} kind="changed">
        {diff.changed.map((change) => (
          // One guardrail can have several deviations with the same key.
          <li key={`${String(change.before.id)}:${String(change.after.id)}`}>
            <GuardrailLink
              gid={change.gid}
              version={targetVersion}
              findings={change.after.findings}
              onNavigate={onNavigate}
            />
            <ChangedFields change={change} />
          </li>
        ))}
      </DiffGroup>
    </div>
  );
}

function ReportSelect({
  id,
  label,
  value,
  reports,
  onChange,
}: {
  readonly id: string;
  readonly label: string;
  readonly value: number;
  readonly reports: readonly ReportListItem[];
  readonly onChange: (reportId: number) => void;
}): ReactNode {
  const { t } = useTranslation();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select
        id={id}
        data-testid={`${id}-select`}
        value={String(value)}
        onChange={(e) => {
          onChange(Number(e.target.value));
        }}
      >
        {reports.map((report) => (
          <option key={report.id} value={String(report.id)}>
            {t("repos.reportOption", { tag: report.tag, sha: report.sha.slice(0, 7) })}
          </option>
        ))}
      </select>
    </div>
  );
}

/** The chosen report when it is in the list, or the default. A shared link can name an old report. */
function pickReport(
  reports: readonly ReportListItem[],
  chosen: number | null,
  fallback: ReportListItem,
): number {
  return reports.some((report) => report.id === chosen) && chosen !== null ? chosen : fallback.id;
}

function RepoDiffCard({
  api,
  reports,
  latest,
  previous,
  state,
  onChange,
  onNavigate,
}: {
  readonly api: ForsetiApi;
  readonly reports: readonly ReportListItem[];
  readonly latest: ReportListItem;
  readonly previous: ReportListItem;
  readonly state: RepoDetailState;
  readonly onChange: (patch: Partial<RepoDetailState>) => void;
  readonly onNavigate: (path: string) => void;
}): ReactNode {
  const { t } = useTranslation();
  const baseId = pickReport(reports, state.base, previous);
  const targetId = pickReport(reports, state.target, latest);
  const loadDiff = useCallback(
    (signal: AbortSignal) => api.diffReports(targetId, baseId, signal),
    [api, targetId, baseId],
  );
  const { data: diff, loading, errorCode, reload } = useAsyncData(loadDiff);

  return (
    <section className="panel" data-testid="repo-diff-card">
      <h2>{t("repos.diffTitle")}</h2>
      <div className="controls-row">
        <ReportSelect
          id="diff-baseline"
          label={t("repos.baselineLabel")}
          value={baseId}
          reports={reports}
          onChange={(base) => {
            onChange({ base });
          }}
        />
        <ReportSelect
          id="diff-target"
          label={t("repos.targetLabel")}
          value={targetId}
          reports={reports}
          onChange={(target) => {
            onChange({ target });
          }}
        />
      </div>
      <Status>{loading ? <Loading /> : null}</Status>
      <ErrorAlert errorCode={errorCode} onRetry={reload} data-testid="repo-diff-error" />
      {diff === null ? null : (
        <DiffSection
          diff={diff}
          versionOf={(id) => reports.find((report) => report.id === id)?.guardrails_version_tag}
          onNavigate={onNavigate}
        />
      )}
    </section>
  );
}

function ReportsTable({
  reports,
  onInspect,
}: {
  readonly reports: readonly ReportListItem[];
  readonly onInspect: (reportId: number) => void;
}): ReactNode {
  const { t } = useTranslation();
  const columns: readonly Column<ReportListItem>[] = [
    {
      id: "tag",
      header: t("detail.columns.tag"),
      cell: (report) => (
        <>
          <strong>{report.tag}</strong> <ReportStatus status={report.status} />
          <span className="sub gid">{report.sha.slice(0, 7)}</span>
        </>
      ),
    },
    {
      id: "version",
      header: t("repos.guardrailsVersion"),
      cell: (report) => (
        <>
          {report.guardrails_version_tag ?? NO_VALUE}
          <span className="sub gid">{report.guardrails_commit?.slice(0, 7)}</span>
        </>
      ),
    },
    {
      id: "deviations",
      header: t("repos.deviations"),
      cell: (report) => <span className="number">{report.deviation_count}</span>,
    },
    {
      id: "findings",
      header: t("repos.findings"),
      cell: (report) => (
        <span className={report.findings_count > 0 ? "badge badge-danger" : "badge badge-ok"}>
          {report.findings_count}
        </span>
      ),
    },
    {
      id: "received",
      header: t("repos.receivedAt"),
      cell: (report) => formatTimestamp(report.received_at),
    },
    {
      id: "inspect",
      header: t("repos.report"),
      cell: (report) => (
        <button
          type="button"
          data-testid={`inspect-report-${String(report.id)}`}
          onClick={() => {
            onInspect(report.id);
          }}
        >
          {t("repos.viewReport")}
        </button>
      ),
    },
  ];
  return (
    <DataTable
      label={t("repos.reportsTitle")}
      columns={columns}
      rows={reports}
      rowKey={(report) => report.id}
      rowTestId={(report) => `report-row-${String(report.id)}`}
      data-testid="repo-reports-table"
    />
  );
}

function CompareSection({
  reports,
  ...rest
}: {
  readonly api: ForsetiApi;
  readonly reports: readonly ReportListItem[];
  readonly state: RepoDetailState;
  readonly onChange: (patch: Partial<RepoDetailState>) => void;
  readonly onNavigate: (path: string) => void;
}): ReactNode {
  const { t } = useTranslation();
  const [latest, previous] = reports;
  if (latest === undefined) {
    return null;
  }
  if (previous === undefined) {
    return (
      <p className="panel muted" data-testid="diff-single-report">
        {t("repos.diffSingleReport")}
      </p>
    );
  }
  return <RepoDiffCard reports={reports} latest={latest} previous={previous} {...rest} />;
}

/** Repository tag timeline, findings badges, and two-report deviation diff view. */
export function RepoDetailPage({
  api,
  owner,
  name,
  initialSearch = "",
  onNavigate,
  onSyncUrl,
}: {
  readonly api: ForsetiApi;
  readonly owner: string;
  readonly name: string;
  readonly initialSearch?: string;
  readonly onNavigate: (path: string) => void;
  readonly onSyncUrl?: (search: string) => void;
}): ReactNode {
  const { t } = useTranslation();
  const [state, setState] = useState(() => parseRepoDetailQuery(initialSearch));
  const [seenCursors, setSeenCursors] = useState<readonly string[]>([]);
  const load = useCallback(
    (signal: AbortSignal) => api.getRepo(owner, name, signal),
    [api, owner, name],
  );
  const { data: detail, loading, errorCode, reload } = useAsyncData(load);
  const pager = useCursorLoadMore(
    load,
    seenCursors,
    (cursor, signal) => api.listReports(owner, name, cursor, signal),
    (cursor) => {
      setSeenCursors((seen) => [...seen, cursor]);
    },
  );
  const merged = mergeCursorPage(
    detail?.reports.items,
    detail?.reports.next_cursor,
    pager.extraItems,
    pager.extraCursor,
    errorCode,
    pager.loadMoreError,
  );

  useEffect(() => {
    onSyncUrl?.(serializeRepoDetailQuery(state));
  }, [state, onSyncUrl]);

  const change = (patch: Partial<RepoDetailState>): void => {
    setState((prev) => ({ ...prev, ...patch }));
  };

  return (
    <section>
      <p>
        <AppLink
          href="/repos"
          className="with-icon"
          data-testid="repo-detail-back"
          onNavigate={onNavigate}
        >
          <Icon name="back" />
          {t("repos.back")}
        </AppLink>
      </p>
      <Status>{loading ? <Loading data-testid="repo-detail-loading" /> : null}</Status>
      <ErrorAlert errorCode={merged.errorCode} onRetry={reload} data-testid="repo-detail-error" />
      {detail === null ? null : (
        <>
          <h1 data-testid="repo-detail-heading">{detail.repo.full_name}</h1>
          <section className="panel">
            <h2>{t("repos.reportsTitle")}</h2>
            <ReportsTable
              reports={merged.items}
              onInspect={(report) => {
                change({ report });
              }}
            />
            <LoadMore
              cursor={merged.nextCursor}
              busy={pager.loadingMore}
              loading={loading}
              label={t("repos.loadMore")}
              onLoadMore={(cursor) => void pager.loadMore(cursor)}
              data-testid="reports-load-more"
            />
          </section>
          <CompareSection
            api={api}
            reports={merged.items}
            state={state}
            onChange={change}
            onNavigate={onNavigate}
          />
          {state.report === null ? null : (
            <ReportDetailDialog
              key={state.report}
              api={api}
              reportId={state.report}
              onClose={() => {
                change({ report: null });
              }}
              onNavigate={onNavigate}
            />
          )}
        </>
      )}
    </section>
  );
}
