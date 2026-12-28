import { useCallback, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import type { ForsetiApi, GuardrailDetailResponse } from "../api/client.ts";
import { AppLink } from "../components/AppLink.tsx";
import { CopyButton } from "../components/CopyButton.tsx";
import { DataTable, type Column } from "../components/DataTable.tsx";
import { ErrorAlert, Loading, Status } from "../components/Feedback.tsx";
import { FindingBadges } from "../components/FindingBadges.tsx";
import { Icon } from "../components/Icon.tsx";
import { InlineCode } from "../components/InlineCode.tsx";
import { ValueChange } from "../components/ValueChange.tsx";
import { guardrailPath, httpsUrl, repoPath } from "../state/paths.ts";
import { useAsyncData } from "../state/useAsyncData.ts";

type Rule = GuardrailDetailResponse["guardrail"];

function ThresholdsTable({
  thresholds,
}: {
  readonly thresholds: GuardrailDetailResponse["thresholds"];
}): ReactNode {
  const { t } = useTranslation();
  if (thresholds.length === 0) {
    return <p className="muted">{t("detail.noThresholds")}</p>;
  }
  const columns: readonly Column<GuardrailDetailResponse["thresholds"][number]>[] = [
    {
      id: "key",
      header: t("detail.columns.key"),
      cell: (item) => <code>{item.key}</code>,
    },
    {
      id: "value",
      header: t("detail.columns.defaultValue"),
      cell: (item) => <span className="number">{item.default_value}</span>,
    },
  ];
  return (
    <DataTable
      label={t("detail.thresholds")}
      columns={columns}
      rows={thresholds}
      rowKey={(item) => `${item.pack_dir}:${item.key}`}
      data-testid="detail-thresholds"
    />
  );
}

function DeviationsTable({
  deviations,
  onNavigate,
}: {
  readonly deviations: GuardrailDetailResponse["current_deviations"];
  readonly onNavigate: (path: string) => void;
}): ReactNode {
  const { t } = useTranslation();
  if (deviations.length === 0) {
    return (
      <p className="muted" data-testid="detail-no-deviations">
        {t("detail.noDeviations")}
      </p>
    );
  }
  const columns: readonly Column<GuardrailDetailResponse["current_deviations"][number]>[] = [
    {
      id: "repo",
      header: t("detail.columns.repo"),
      cell: (dev) => (
        <>
          <AppLink
            href={repoPath(dev.repo_full_name)}
            data-testid={`deviating-repo-${dev.repo_full_name}`}
            onNavigate={onNavigate}
          >
            {dev.repo_full_name}
          </AppLink>
          <span className="sub">{dev.report_tag}</span>
        </>
      ),
    },
    {
      id: "value",
      header: t("detail.columns.change"),
      cell: (dev) => <ValueChange from={dev.org_default} to={dev.repo_value} />,
    },
    { id: "why", header: t("detail.columns.why"), cell: (dev) => dev.why },
    { id: "epic", header: t("detail.columns.epic"), cell: (dev) => dev.epic },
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
    <DataTable
      label={t("detail.deviations")}
      columns={columns}
      rows={deviations}
      rowKey={(dev, index) => `${String(dev.report_id)}:${String(index)}`}
      data-testid="detail-deviations"
    />
  );
}

function RuleArticle({ rule }: { readonly rule: Rule }): ReactNode {
  const { t } = useTranslation();
  const sourceHref = httpsUrl(rule.source_url);
  const tags = [rule.version_tag, rule.pack_dir, rule.kind, rule.category, ...rule.languages];
  return (
    <article className="panel rule-detail" data-testid="detail-main">
      <div className="meta-row-between">
        <h1 className="gid" data-testid="detail-gid">
          {rule.gid}
        </h1>
        <CopyButton value={rule.gid} />
      </div>
      <p className="badges">
        {[...new Set(tags)].map((tag) => (
          <span key={tag} className="badge">
            {tag}
          </span>
        ))}
        {rule.deprecated ? (
          <span className="badge badge-warn">{t("guardrails.deprecatedBadge")}</span>
        ) : null}
      </p>
      <p className="muted">{rule.section}</p>
      <p className="rule-text" data-testid="detail-text">
        <InlineCode text={rule.text} />
      </p>
      {rule.rationale === null ? null : (
        <>
          <h2>{t("detail.rationale")}</h2>
          <p data-testid="detail-rationale">
            <InlineCode text={rule.rationale} />
          </p>
        </>
      )}
      {sourceHref === null ? null : (
        <p>
          <a
            className="with-icon"
            href={sourceHref}
            target="_blank"
            rel="noreferrer"
            data-testid="guardrail-source-link"
          >
            {t("detail.sourceLink")}
            <Icon name="external" />
          </a>
        </p>
      )}
    </article>
  );
}

function HistoryList({
  gid,
  history,
  onNavigate,
}: {
  readonly gid: string;
  readonly history: GuardrailDetailResponse["history"];
  readonly onNavigate: (path: string) => void;
}): ReactNode {
  const { t } = useTranslation();
  return (
    <ol className="history">
      {history.map((entry) => (
        <li key={entry.version_tag}>
          <AppLink
            href={guardrailPath(gid, entry.version_tag)}
            className="strong"
            data-testid={`history-version-${entry.version_tag}`}
            onNavigate={onNavigate}
          >
            {entry.version_tag}
          </AppLink>{" "}
          {entry.deprecated ? (
            <span className="badge badge-warn">{t("guardrails.deprecatedBadge")}</span>
          ) : null}
          <p>
            <InlineCode text={entry.text} />
          </p>
        </li>
      ))}
    </ol>
  );
}

/** Detail page showing guardrail text, rationale, thresholds, deviating repos, and history. */
export function GuardrailDetailPage({
  api,
  gid,
  version,
  backHref = "/guardrails",
  onNavigate,
}: {
  readonly api: ForsetiApi;
  readonly gid: string;
  readonly version: string | null;
  readonly backHref?: string;
  readonly onNavigate: (path: string) => void;
}): ReactNode {
  const { t } = useTranslation();
  const load = useCallback(
    (signal: AbortSignal) => api.getGuardrail(gid, version, signal),
    [api, gid, version],
  );
  const { data: detail, loading, errorCode, reload } = useAsyncData(load);

  return (
    <section>
      <p>
        <AppLink
          href={backHref}
          className="with-icon"
          data-testid="detail-back"
          onNavigate={onNavigate}
        >
          <Icon name="back" />
          {t("detail.back")}
        </AppLink>
      </p>
      <Status>{loading ? <Loading data-testid="detail-loading" /> : null}</Status>
      <ErrorAlert errorCode={errorCode} onRetry={reload} data-testid="detail-error" />
      {detail === null ? null : (
        <>
          <RuleArticle rule={detail.guardrail} />
          <section className="panel">
            <h2>{t("detail.deviations")}</h2>
            <DeviationsTable deviations={detail.current_deviations} onNavigate={onNavigate} />
          </section>
          <section className="panel">
            <h2>{t("detail.thresholds")}</h2>
            <ThresholdsTable thresholds={detail.thresholds} />
          </section>
          <section className="panel" data-testid="detail-history">
            <h2>{t("detail.history")}</h2>
            <HistoryList
              gid={detail.guardrail.gid}
              history={detail.history}
              onNavigate={onNavigate}
            />
          </section>
        </>
      )}
    </section>
  );
}
