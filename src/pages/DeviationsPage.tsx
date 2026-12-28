import { useCallback, useEffect, useReducer, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import type { DeviationsPage as DeviationsResponse, ForsetiApi } from "../api/client.ts";
import { AppLink } from "../components/AppLink.tsx";
import { DataTable, type Column } from "../components/DataTable.tsx";
import { EmptyState, ErrorAlert, Loading, Status } from "../components/Feedback.tsx";
import { FindingBadges } from "../components/FindingBadges.tsx";
import { GuardrailLink } from "../components/GuardrailLink.tsx";
import { KpiStrip, type Kpi } from "../components/KpiStrip.tsx";
import { LoadMore } from "../components/LoadMore.tsx";
import { PageHeader } from "../components/PageHeader.tsx";
import { Tabs } from "../components/Tabs.tsx";
import { ValueChange } from "../components/ValueChange.tsx";
import { translateFinding } from "../i18n/index.ts";
import { repoPath } from "../state/paths.ts";
import {
  deviationQueryForState,
  deviationsReducer,
  parseDeviationsQuery,
  serializeDeviationsQuery,
  type DeviationSort,
  type DeviationTab,
} from "../state/reducer.ts";
import { mergeCursorPage, useAsyncData, useCursorLoadMore } from "../state/useAsyncData.ts";

// The two review findings are tabs, so they are no options of this filter.
const FINDING_OPTIONS = [
  "unknown_id",
  "deprecated_id",
  "missing_epic",
  "threshold_mismatch",
] as const;

const TABS_ID = "deviations";

type DeviationRow = DeviationsResponse["items"][number];

function DeviationsTable({
  items,
  onNavigate,
}: {
  readonly items: readonly DeviationRow[];
  readonly onNavigate: (path: string) => void;
}): ReactNode {
  const { t } = useTranslation();
  const columns: readonly Column<DeviationRow>[] = [
    {
      id: "repo",
      header: t("detail.columns.repo"),
      cell: (item) => (
        <>
          <AppLink href={repoPath(item.repo_full_name)} onNavigate={onNavigate}>
            {item.repo_full_name}
          </AppLink>
          <span className="sub">{item.report_tag}</span>
        </>
      ),
    },
    {
      id: "gid",
      header: t("detail.columns.guardrail"),
      cell: (item) => (
        <>
          <GuardrailLink gid={item.gid} findings={item.findings} onNavigate={onNavigate} />
          <span className="sub">{item.key}</span>
        </>
      ),
    },
    {
      id: "value",
      header: t("detail.columns.change"),
      cell: (item) => <ValueChange from={item.org_default} to={item.repo_value} />,
    },
    { id: "why", header: t("detail.columns.why"), cell: (item) => item.why },
    {
      id: "owner",
      header: t("detail.columns.ownerEpic"),
      cell: (item) => (
        <>
          {item.owner}
          <span className="sub">{item.epic}</span>
        </>
      ),
    },
    {
      id: "review",
      header: t("detail.columns.review"),
      cell: (item) => (
        <>
          <span className="date">{item.review}</span>
          <FindingBadges findings={item.findings} />
        </>
      ),
    },
  ];
  return (
    <div className="panel">
      <DataTable
        label={t("deviations.title")}
        columns={columns}
        rows={items}
        rowKey={(item) => item.id}
        rowTestId={(item) => `deviation-row-${String(item.id)}`}
        data-testid="deviations-table"
      />
    </div>
  );
}

function DeviationsBody({
  loading,
  loadingMore,
  items,
  total,
  nextCursor,
  onNavigate,
  onLoadMore,
}: {
  readonly loading: boolean;
  readonly loadingMore: boolean;
  readonly items: readonly DeviationRow[];
  readonly total: number | null;
  readonly nextCursor: string | null;
  readonly onNavigate: (path: string) => void;
  readonly onLoadMore: (cursor: string) => void;
}): ReactNode {
  const { t } = useTranslation();
  return (
    <div aria-busy={loading}>
      <Status>
        {total === null ? null : (
          <p className="muted" data-testid="deviations-total">
            {t("deviations.totalCount", { shown: items.length, total })}
          </p>
        )}
        {loading && total === null ? <Loading data-testid="deviations-loading" /> : null}
      </Status>
      {total === 0 ? (
        <EmptyState title={t("deviations.empty")} data-testid="deviations-empty" />
      ) : null}
      {items.length > 0 ? <DeviationsTable items={items} onNavigate={onNavigate} /> : null}
      <LoadMore
        cursor={nextCursor}
        busy={loadingMore}
        loading={loading}
        onLoadMore={onLoadMore}
        data-testid="deviations-load-more"
      />
    </div>
  );
}

const KPI_FINDINGS = [null, "review_expired", "review_due_30d", "unknown_id"] as const;

/** Totals over all repositories. They do not follow the filters, so they stay comparable. */
function DeviationKpis({ api }: { readonly api: ForsetiApi }): ReactNode {
  const { t } = useTranslation();
  const load = useCallback(
    async (signal: AbortSignal) => {
      const pages = await Promise.all(
        KPI_FINDINGS.map((finding) => api.listDeviations({ finding, limit: 1 }, signal)),
      );
      return pages.map((page) => page.total);
    },
    [api],
  );
  const { data } = useAsyncData(load);
  if (data === null) {
    // The list below reports an error of the API. The totals are an extra.
    return null;
  }
  const [open = 0, expired = 0, due = 0, unknown = 0] = data;
  const items: readonly Kpi[] = [
    { id: "open", label: t("deviations.kpiOpen"), value: open },
    { id: "expired", label: t("deviations.tabExpired"), value: expired, level: "danger" },
    { id: "due", label: t("deviations.tabDue30d"), value: due, level: "warn" },
    { id: "unknown", label: t("deviations.kpiUnknown"), value: unknown, level: "danger" },
  ];
  return <KpiStrip data-testid="deviations-kpis" items={items} />;
}

function toDeviationSort(value: string): DeviationSort {
  if (value === "review_asc" || value === "review_desc") {
    return value;
  }
  return "";
}

function DeviationsControls({
  finding,
  repo,
  gid,
  sort,
  onSelectFinding,
  onRepoChange,
  onGidChange,
  onSortChange,
}: {
  readonly finding: string | null;
  readonly repo: string;
  readonly gid: string;
  readonly sort: DeviationSort;
  readonly onSelectFinding: (nextFinding: string | null) => void;
  readonly onRepoChange: (value: string) => void;
  readonly onGidChange: (value: string) => void;
  readonly onSortChange: (value: DeviationSort) => void;
}): ReactNode {
  const { t } = useTranslation();
  return (
    <div className="controls-row">
      <div className="field">
        <label htmlFor="finding-select">{t("deviations.findingLabel")}</label>
        <select
          id="finding-select"
          data-testid="finding-select"
          value={finding ?? ""}
          onChange={(e) => {
            onSelectFinding(e.target.value === "" ? null : e.target.value);
          }}
        >
          <option value="">{t("deviations.findingAll")}</option>
          {FINDING_OPTIONS.map((code) => (
            <option key={code} value={code}>
              {translateFinding(code)}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor="deviations-repo">{t("deviations.repoLabel")}</label>
        <input
          id="deviations-repo"
          type="search"
          data-testid="deviations-repo-input"
          placeholder={t("deviations.repoPlaceholder")}
          value={repo}
          onChange={(e) => {
            onRepoChange(e.target.value);
          }}
        />
      </div>
      <div className="field">
        <label htmlFor="deviations-gid">{t("deviations.gidLabel")}</label>
        <input
          id="deviations-gid"
          type="search"
          data-testid="deviations-gid-input"
          placeholder={t("deviations.gidPlaceholder")}
          value={gid}
          onChange={(e) => {
            onGidChange(e.target.value);
          }}
        />
      </div>
      <div className="field">
        <label htmlFor="deviations-sort">{t("deviations.sortLabel")}</label>
        <select
          id="deviations-sort"
          data-testid="deviations-sort-select"
          value={sort}
          onChange={(e) => {
            onSortChange(toDeviationSort(e.target.value));
          }}
        >
          <option value="">{t("deviations.sortDefault")}</option>
          <option value="review_asc">{t("deviations.sortReviewAsc")}</option>
          <option value="review_desc">{t("deviations.sortReviewDesc")}</option>
        </select>
      </div>
    </div>
  );
}

function buildDeviationRequest(
  tab: DeviationTab,
  finding: string | null,
  repo: string,
  gid: string,
  sort: DeviationSort,
  todayStamp: string,
  cursor: string | null,
) {
  const query = deviationQueryForState(
    { tab, finding, repo, gid, sort, cursor: null, seenCursors: [] },
    new Date(`${todayStamp}T00:00:00Z`),
  );
  return {
    ...query,
    repo: repo === "" ? null : repo,
    gid: gid === "" ? null : gid,
    sort: sort === "" ? null : sort,
    cursor,
  };
}

function useDeviationsSync(
  tab: DeviationTab,
  finding: string | null,
  repo: string,
  gid: string,
  sort: DeviationSort,
  onSyncUrl: ((search: string) => void) | undefined,
): void {
  useEffect(() => {
    if (onSyncUrl !== undefined) {
      onSyncUrl(
        serializeDeviationsQuery({
          tab,
          finding,
          repo,
          gid,
          sort,
          cursor: null,
          seenCursors: [],
        }),
      );
    }
  }, [tab, finding, repo, gid, sort, onSyncUrl]);
}

/** Filterable, cursor-paginated dashboard of active repository deviations. */
export function DeviationsPage({
  api,
  initialSearch = "",
  debounceMs = 150,
  today = new Date(),
  onNavigate,
  onSyncUrl,
}: {
  readonly api: ForsetiApi;
  readonly initialSearch?: string;
  readonly debounceMs?: number;
  readonly today?: Date;
  readonly onNavigate: (path: string) => void;
  readonly onSyncUrl?: (search: string) => void;
}): ReactNode {
  const { t } = useTranslation();
  const [state, dispatch] = useReducer(deviationsReducer, initialSearch, parseDeviationsQuery);
  const [debouncedRepo, setDebouncedRepo] = useState(state.repo);
  const [debouncedGid, setDebouncedGid] = useState(state.gid);
  const todayStamp = today.toISOString().slice(0, 10);
  const { tab, finding, sort } = state;

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedRepo(state.repo);
      setDebouncedGid(state.gid);
    }, debounceMs);
    return () => {
      clearTimeout(timer);
    };
  }, [state.repo, state.gid, debounceMs]);

  useDeviationsSync(tab, finding, debouncedRepo, debouncedGid, sort, onSyncUrl);

  const loadPage = useCallback(
    (signal: AbortSignal) =>
      api.listDeviations(
        buildDeviationRequest(tab, finding, debouncedRepo, debouncedGid, sort, todayStamp, null),
        signal,
      ),
    [api, tab, finding, debouncedRepo, debouncedGid, sort, todayStamp],
  );
  const pageRes = useAsyncData(loadPage, { keepPrevious: true });
  const pager = useCursorLoadMore(
    loadPage,
    state.seenCursors,
    (cursor, signal) =>
      api.listDeviations(
        buildDeviationRequest(tab, finding, debouncedRepo, debouncedGid, sort, todayStamp, cursor),
        signal,
      ),
    (cursor) => {
      dispatch({ type: "advanceCursor", nextCursor: cursor });
    },
  );

  const firstPage = pageRes.data;
  const merged = mergeCursorPage(
    firstPage === null ? undefined : firstPage.items,
    firstPage === null ? undefined : firstPage.next_cursor,
    pager.extraItems,
    pager.extraCursor,
    pageRes.errorCode,
    pager.loadMoreError,
  );
  const totalCount = firstPage === null ? null : firstPage.total;

  const tabs = [
    { id: "all", label: t("deviations.tabAll"), testId: "tab-all" },
    { id: "review_expired", label: t("deviations.tabExpired"), testId: "tab-review-expired" },
    { id: "review_due_30d", label: t("deviations.tabDue30d"), testId: "tab-review-due-30d" },
  ] as const;

  return (
    <section>
      <PageHeader
        title={t("deviations.title")}
        intro={t("deviations.intro")}
        data-testid="deviations-heading"
      />
      <DeviationKpis api={api} />
      <Tabs
        idPrefix={TABS_ID}
        tabs={tabs}
        selected={tab}
        onSelect={(nextTab) => {
          dispatch({ type: "setTab", tab: nextTab });
        }}
      >
        <DeviationsControls
          finding={finding}
          repo={state.repo}
          gid={state.gid}
          sort={sort}
          onSelectFinding={(nextFinding) => {
            dispatch({ type: "setFinding", finding: nextFinding });
          }}
          onRepoChange={(value) => {
            dispatch({ type: "setRepo", value });
          }}
          onGidChange={(value) => {
            dispatch({ type: "setGid", value });
          }}
          onSortChange={(value) => {
            dispatch({ type: "setSort", value });
          }}
        />
        <ErrorAlert
          errorCode={merged.errorCode}
          onRetry={pageRes.reload}
          data-testid="deviations-error"
        />
        <DeviationsBody
          loading={pageRes.loading}
          loadingMore={pager.loadingMore}
          items={merged.items}
          total={totalCount}
          nextCursor={merged.nextCursor}
          onNavigate={onNavigate}
          onLoadMore={(cursor) => {
            void pager.loadMore(cursor);
          }}
        />
      </Tabs>
    </section>
  );
}
