import { useCallback, useRef, useState, type ReactNode, type SyntheticEvent } from "react";
import { useTranslation } from "react-i18next";

import type { ForsetiApi, GuardrailVersionItem, ImportVersionResponse } from "../api/client.ts";
import { DataTable, type Column } from "../components/DataTable.tsx";
import { ErrorAlert, Loading, Status } from "../components/Feedback.tsx";
import { PageHeader } from "../components/PageHeader.tsx";
import { formatTimestamp } from "../i18n/format.ts";
import { errorCodeOf, useAsyncData } from "../state/useAsyncData.ts";

function VersionsPanel({
  loading,
  versions,
}: {
  readonly loading: boolean;
  readonly versions: readonly GuardrailVersionItem[] | null;
}): ReactNode {
  const { t } = useTranslation();
  const columns: readonly Column<GuardrailVersionItem>[] = [
    {
      id: "tag",
      header: t("detail.columns.tag"),
      cell: (ver) => (
        <>
          <strong>{ver.tag}</strong>{" "}
          {ver.is_latest ? <span className="badge badge-ok">{t("import.latestBadge")}</span> : null}
        </>
      ),
    },
    {
      id: "commit",
      header: t("import.commitSha"),
      cell: (ver) => <span className="gid">{ver.commit_sha.slice(0, 7)}</span>,
    },
    {
      id: "index",
      header: t("import.indexSha"),
      cell: (ver) => <span className="gid">{ver.index_sha256.slice(0, 12)}</span>,
    },
    {
      id: "imported",
      header: t("import.importedAt"),
      cell: (ver) => formatTimestamp(ver.imported_at),
    },
  ];
  return (
    <section className="panel" data-testid="imported-versions">
      <h2>{t("import.versionsHeading")}</h2>
      <Status>{loading ? <Loading data-testid="versions-loading" /> : null}</Status>
      {versions?.length === 0 ? (
        <div data-testid="versions-empty">
          <p className="empty-title">{t("import.versionsEmpty")}</p>
          <ol className="steps">
            <li>{t("import.onboardingImport")}</li>
            <li>{t("import.onboardingBrowse")}</li>
            <li>{t("import.onboardingReports")}</li>
          </ol>
        </div>
      ) : null}
      {versions !== null && versions.length > 0 ? (
        <DataTable
          label={t("import.versionsHeading")}
          columns={columns}
          rows={versions}
          rowKey={(ver) => ver.id}
          rowTestId={(ver) => `version-row-${ver.tag}`}
        />
      ) : null}
    </section>
  );
}

function ImportResult({
  result,
  onDismiss,
}: {
  readonly result: ImportVersionResponse | null;
  readonly onDismiss: () => void;
}): ReactNode {
  const { t } = useTranslation();
  return (
    <Status>
      {result === null ? null : (
        <div className="alert alert-ok meta-row-between" data-testid="import-result">
          <span>
            {t(result.created ? "import.resultCreated" : "import.resultIdempotent", {
              tag: result.tag,
              count: result.guardrail_count,
              resolved: result.resolved_reports,
            })}
          </span>
          <button type="button" data-testid="import-result-dismiss" onClick={onDismiss}>
            {t("import.resetResult")}
          </button>
        </div>
      )}
    </Status>
  );
}

/** Admin view for fetching a guardrails release by tag or uploading a catalog JSON file. */
export function AdminImportPage({ api }: { readonly api: ForsetiApi }): ReactNode {
  const { t } = useTranslation();
  const [tag, setTag] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<ImportVersionResponse | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadVersions = useCallback((signal: AbortSignal) => api.listVersions(signal), [api]);
  const versionsRes = useAsyncData(loadVersions);

  async function runImport(action: () => Promise<ImportVersionResponse>): Promise<boolean> {
    setBusy(true);
    setActionError(null);
    setResult(null);
    try {
      const imported = await action();
      setResult(imported);
      versionsRes.reload();
      return true;
    } catch (err) {
      setActionError(errorCodeOf(err));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function handleFetch(event: SyntheticEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const targetTag = tag.trim();
    const ok = await runImport(() => api.fetchVersion(targetTag));
    if (ok) {
      setTag("");
    }
  }

  async function handleUpload(event: SyntheticEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (file !== null) {
      const ok = await runImport(() => api.uploadVersion(file));
      if (ok) {
        setFile(null);
        if (fileInputRef.current !== null) {
          fileInputRef.current.value = "";
        }
      }
    }
  }

  const errorCode = actionError ?? versionsRes.errorCode;

  return (
    <section>
      <PageHeader
        title={t("import.title")}
        intro={t("import.intro")}
        data-testid="import-heading"
      />
      <ErrorAlert errorCode={errorCode} data-testid="import-error" />
      <ImportResult
        result={result}
        onDismiss={() => {
          setResult(null);
        }}
      />
      <div className="panel">
        <h2>{t("import.fetchHeading")}</h2>
        <form className="controls-row" onSubmit={(e) => void handleFetch(e)}>
          <div className="field field-grow">
            <label htmlFor="fetch-tag">{t("import.tagLabel")}</label>
            <input
              id="fetch-tag"
              type="text"
              required
              data-testid="fetch-tag-input"
              placeholder={t("import.tagPlaceholder")}
              value={tag}
              onChange={(e) => {
                setTag(e.target.value);
              }}
            />
          </div>
          <button type="submit" className="primary" disabled={busy} data-testid="fetch-tag-submit">
            {busy ? t("import.importing") : t("import.fetchSubmit")}
          </button>
        </form>
      </div>
      <div className="panel">
        <h2>{t("import.uploadHeading")}</h2>
        <form className="controls-row" onSubmit={(e) => void handleUpload(e)}>
          <div className="field field-grow">
            <label htmlFor="upload-file">{t("import.fileLabel")}</label>
            <input
              ref={fileInputRef}
              id="upload-file"
              type="file"
              accept="application/json,.json"
              data-testid="upload-file-input"
              onChange={(e) => {
                setFile(e.target.files?.item(0) ?? null);
              }}
            />
          </div>
          <button
            type="submit"
            className="primary"
            disabled={busy || file === null}
            data-testid="upload-submit"
          >
            {busy ? t("import.importing") : t("import.uploadSubmit")}
          </button>
        </form>
      </div>
      <VersionsPanel loading={versionsRes.loading} versions={versionsRes.data} />
    </section>
  );
}
