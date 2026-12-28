import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import type { ForsetiApi, RepoSummary } from "../api/client.ts";
import { AppLink } from "../components/AppLink.tsx";
import { DataTable, type Column } from "../components/DataTable.tsx";
import { EmptyState, ErrorAlert, Loading, Status } from "../components/Feedback.tsx";
import { KpiStrip, type Kpi } from "../components/KpiStrip.tsx";
import { PageHeader } from "../components/PageHeader.tsx";
import { ReportStatus } from "../components/ReportStatus.tsx";
import { formatTimestamp } from "../i18n/format.ts";
import { repoPath } from "../state/paths.ts";
import {
  parseReposQuery,
  parseRepoSort,
  serializeReposQuery,
  type RepoSort,
  type ReposState,
} from "../state/reducer.ts";
import { useAsyncData } from "../state/useAsyncData.ts";

const COMPARE: Record<RepoSort, (a: RepoSummary, b: RepoSummary) => number> = {
  name: (a, b) => a.full_name.localeCompare(b.full_name),
  deviations: (a, b) => b.deviation_count - a.deviation_count,
  findings: (a, b) => b.findings_count - a.findings_count,
  recent: (a, b) => (b.last_report_at ?? "").localeCompare(a.last_report_at ?? ""),
};

function visibleRepos(repos: readonly RepoSummary[], state: ReposState): readonly RepoSummary[] {
  const q = state.q.trim().toLowerCase();
  return repos
    .filter(
      (repo) =>
        repo.full_name.toLowerCase().includes(q) ||
        (repo.latest_tag ?? "").toLowerCase().includes(q),
    )
    .sort(COMPARE[state.sort]);
}

function ReposKpis({ repos }: { readonly repos: readonly RepoSummary[] }): ReactNode {
  const { t } = useTranslation();
  const sum = (pick: (repo: RepoSummary) => number): number =>
    repos.reduce((total, repo) => total + pick(repo), 0);
  const items: readonly Kpi[] = [
    { id: "repos", label: t("repos.kpiRepos"), value: repos.length },
    { id: "deviations", label: t("repos.deviations"), value: sum((r) => r.deviation_count) },
    {
      id: "affected",
      label: t("repos.kpiAffected"),
      value: repos.filter((r) => r.findings_count > 0).length,
      level: "danger",
    },
    {
      id: "findings",
      label: t("repos.findings"),
      value: sum((r) => r.findings_count),
      level: "danger",
    },
  ];
  return <KpiStrip data-testid="repos-kpis" items={items} />;
}

function ReposOnboarding(): ReactNode {
  const { t } = useTranslation();
  return (
    <EmptyState title={t("repos.empty")} data-testid="repos-empty">
      <ol className="steps">
        <li>{t("repos.onboardingAction")}</li>
        <li>{t("repos.onboardingUrl")}</li>
        <li>{t("repos.onboardingTag")}</li>
      </ol>
    </EmptyState>
  );
}

function ReposTable({
  repos,
  onNavigate,
}: {
  readonly repos: readonly RepoSummary[];
  readonly onNavigate: (path: string) => void;
}): ReactNode {
  const { t } = useTranslation();
  const columns: readonly Column<RepoSummary>[] = [
    {
      id: "repo",
      header: t("detail.columns.repo"),
      cell: (repo) => (
        <AppLink
          href={repoPath(repo.full_name)}
          className="strong"
          data-testid={`repo-link-${repo.full_name}`}
          onNavigate={onNavigate}
        >
          {repo.full_name}
        </AppLink>
      ),
    },
    {
      id: "tag",
      header: t("repos.latestTag"),
      cell: (repo) => (
        <>
          {repo.latest_tag ?? t("repos.emptyDash")} <ReportStatus status={repo.latest_status} />
        </>
      ),
    },
    {
      id: "deviations",
      header: t("repos.deviations"),
      cell: (repo) => <span className="number">{repo.deviation_count}</span>,
    },
    {
      id: "findings",
      header: t("repos.findings"),
      cell: (repo) => (
        <span className={repo.findings_count > 0 ? "badge badge-danger" : "badge badge-ok"}>
          {repo.findings_count}
        </span>
      ),
    },
    {
      id: "last",
      header: t("repos.lastReported"),
      cell: (repo) =>
        repo.last_report_at === null ? t("repos.emptyDash") : formatTimestamp(repo.last_report_at),
    },
  ];
  return (
    <div className="panel">
      <DataTable
        label={t("repos.title")}
        columns={columns}
        rows={repos}
        rowKey={(repo) => repo.id}
        rowTestId={(repo) => `repo-row-${repo.full_name}`}
        data-testid="repos-table"
      />
    </div>
  );
}

function ReposControls({
  state,
  onChange,
}: {
  readonly state: ReposState;
  readonly onChange: (next: ReposState) => void;
}): ReactNode {
  const { t } = useTranslation();
  return (
    <div className="controls-row">
      <div className="field field-grow">
        <label htmlFor="repos-search">{t("repos.searchLabel")}</label>
        <input
          id="repos-search"
          type="search"
          data-testid="repos-search"
          placeholder={t("repos.searchPlaceholder")}
          value={state.q}
          onChange={(e) => {
            onChange({ ...state, q: e.target.value });
          }}
        />
      </div>
      <div className="field">
        <label htmlFor="repos-sort">{t("repos.sortLabel")}</label>
        <select
          id="repos-sort"
          data-testid="repos-sort"
          value={state.sort}
          onChange={(e) => {
            onChange({ ...state, sort: parseRepoSort(e.target.value) });
          }}
        >
          <option value="name">{t("repos.sortName")}</option>
          <option value="deviations">{t("repos.sortDeviations")}</option>
          <option value="findings">{t("repos.sortFindings")}</option>
          <option value="recent">{t("repos.sortRecent")}</option>
        </select>
      </div>
    </div>
  );
}

function ReposBody({
  repos,
  initialSearch,
  onNavigate,
  onSyncUrl,
}: {
  readonly repos: readonly RepoSummary[];
  readonly initialSearch: string;
  readonly onNavigate: (path: string) => void;
  readonly onSyncUrl: ((search: string) => void) | undefined;
}): ReactNode {
  const { t } = useTranslation();
  const [state, setState] = useState(() => parseReposQuery(initialSearch));
  const visible = visibleRepos(repos, state);

  useEffect(() => {
    onSyncUrl?.(serializeReposQuery(state));
  }, [state, onSyncUrl]);

  return (
    <>
      <ReposKpis repos={repos} />
      <ReposControls state={state} onChange={setState} />
      <Status>
        <p className="muted">
          {t("repos.totalCount", { shown: visible.length, total: repos.length })}
        </p>
      </Status>
      {visible.length === 0 ? (
        <EmptyState title={t("repos.emptyFiltered")} data-testid="repos-empty-filtered" />
      ) : (
        <ReposTable repos={visible} onNavigate={onNavigate} />
      )}
    </>
  );
}

/** Overview table of repositories reporting guardrail deviations. */
export function ReposPage({
  api,
  initialSearch = "",
  onNavigate,
  onSyncUrl,
}: {
  readonly api: ForsetiApi;
  readonly initialSearch?: string;
  readonly onNavigate: (path: string) => void;
  readonly onSyncUrl?: (search: string) => void;
}): ReactNode {
  const { t } = useTranslation();
  const load = useCallback((signal: AbortSignal) => api.listRepos(signal), [api]);
  const { data: repos, loading, errorCode, reload } = useAsyncData(load);

  return (
    <section>
      <PageHeader title={t("repos.title")} intro={t("repos.intro")} data-testid="repos-heading" />
      <Status>{loading ? <Loading data-testid="repos-loading" /> : null}</Status>
      <ErrorAlert errorCode={errorCode} onRetry={reload} data-testid="repos-error" />
      {repos !== null && repos.length === 0 ? <ReposOnboarding /> : null}
      {repos !== null && repos.length > 0 ? (
        <ReposBody
          repos={repos}
          initialSearch={initialSearch}
          onNavigate={onNavigate}
          onSyncUrl={onSyncUrl}
        />
      ) : null}
    </section>
  );
}
