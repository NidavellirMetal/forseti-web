import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { GuardrailDetailResponse, ReportDiffResponse } from "../api/client.ts";
import {
  DEMO_REPO,
  DETAIL_DATA,
  DEVIATIONS_PAGE,
  DIFF_DATA,
  makeApi,
  REPO_DETAIL,
  RULE_ITEM,
} from "../test/fixtures.ts";
import {
  byTestId,
  clickElement,
  flushUi,
  inputByTestId,
  renderElement,
  selectByTestId,
  setInputValue,
  type RenderHandle,
} from "../test/render.ts";
import { AdminImportPage } from "./AdminImportPage.tsx";
import { DeviationsPage } from "./DeviationsPage.tsx";
import { GuardrailDetailPage } from "./GuardrailDetailPage.tsx";
import { GuardrailsPage } from "./GuardrailsPage.tsx";
import { RepoDetailPage } from "./RepoDetailPage.tsx";
import { ReposPage } from "./ReposPage.tsx";

const noop = () => undefined;
const GID = RULE_ITEM.gid;
const OWNER = "pirlruc";
const NAME = "demo";
const NO_SEARCH = "";
const REPOS_SEARCH = "?q=demo&sort=findings";
const REPORT_SEARCH = "?report=2&base=2&target=1";
const STALE_SEARCH = "?base=999&target=998";

function query(root: ParentNode, testId: string): Element | null {
  return root.querySelector(`[data-testid="${testId}"]`);
}

type Rule = GuardrailDetailResponse["guardrail"];

function renderRule(guardrail: Partial<Rule>): Promise<RenderHandle> {
  const api = makeApi({
    getGuardrail: () =>
      Promise.resolve({ ...DETAIL_DATA, guardrail: { ...DETAIL_DATA.guardrail, ...guardrail } }),
  });
  return renderElement(
    <GuardrailDetailPage api={api} gid={GID} version={null} onNavigate={noop} />,
  );
}

void describe("a rule", () => {
  void it("links to its source only when the API gives an https address", async () => {
    for (const source_url of [null, "javascript:alert(1)"]) {
      const view = await renderRule({ source_url });
      assert.equal(query(view.container, "guardrail-source-link"), null);
      await view.unmount();
    }
    const view = await renderRule({});
    assert.equal(
      byTestId(view.container, "guardrail-source-link").getAttribute("href"),
      RULE_ITEM.source_url,
    );
    await view.unmount();
  });

  void it("shows code spans as code and markup as text", async () => {
    const view = await renderRule({ text: "Use `npm ci`, not <img src=x onerror=alert(1)>." });
    const text = byTestId(view.container, "detail-text");
    assert.equal(text.querySelector("code")?.textContent, "npm ci");
    assert.equal(text.querySelector("img"), null);
    assert.ok(text.textContent.includes("<img src=x"));
    await view.unmount();
  });

  void it("copies its ID and says when the browser refuses", async () => {
    const copied: string[] = [];
    let refuse = false;
    Object.defineProperty(window.navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: (value: string) => {
          copied.push(value);
          return refuse ? Promise.reject(new Error("denied")) : Promise.resolve();
        },
      },
    });
    const view = await renderRule({});
    const button = byTestId(view.container, "copy-gid");
    const idle = button.textContent;
    await clickElement(button);
    const done = button.textContent;
    refuse = true;
    await clickElement(button);
    assert.deepEqual(copied, [GID, GID]);
    assert.equal(new Set([idle, done, button.textContent]).size, 3);
    Reflect.deleteProperty(window.navigator, "clipboard");
    await view.unmount();
  });
});

void describe("the repository list", () => {
  const other = {
    ...DEMO_REPO,
    id: 2,
    full_name: "pirlruc/other",
    deviation_count: 4,
    findings_count: 0,
    latest_status: "pending_version",
  };

  void it("sums up all repositories, whatever the filter", async () => {
    const synced: string[] = [];
    const view = await renderElement(
      <ReposPage
        api={makeApi({ listRepos: () => Promise.resolve([DEMO_REPO, other]) })}
        initialSearch={REPOS_SEARCH}
        onNavigate={noop}
        onSyncUrl={(search) => {
          synced.push(search);
        }}
      />,
    );
    const kpi = (id: string) => byTestId(view.container, `kpi-${id}`).textContent;
    assert.deepEqual(["repos", "deviations", "affected", "findings"].map(kpi), [
      "2",
      "5",
      "1",
      "1",
    ]);
    assert.equal(query(view.container, "repo-row-pirlruc/other"), null);
    await setInputValue(inputByTestId(view.container, "repos-search"), "other");
    assert.ok(byTestId(view.container, "repo-row-pirlruc/other").textContent.includes("Waiting"));
    assert.equal(synced.at(-1), "?q=other&sort=findings");
    await view.unmount();
  });

  void it("explains the first steps when nothing has reported", async () => {
    const view = await renderElement(
      <ReposPage api={makeApi({ listRepos: () => Promise.resolve([]) })} onNavigate={noop} />,
    );
    assert.equal(byTestId(view.container, "repos-empty").querySelectorAll("li").length, 3);
    assert.equal(query(view.container, "repos-table"), null);
    await view.unmount();
  });
});

void describe("the deviations dashboard", () => {
  void it("shows totals that do not follow the filters", async () => {
    const totals = new Map<string | null, number>([
      [null, 9],
      ["review_expired", 2],
      ["review_due_30d", 3],
      ["unknown_id", 1],
    ]);
    const api = makeApi({
      listDeviations: (p) =>
        Promise.resolve(
          p.limit === 1
            ? { items: [], next_cursor: null, total: totals.get(p.finding ?? null) ?? 0 }
            : DEVIATIONS_PAGE,
        ),
    });
    const view = await renderElement(<DeviationsPage api={api} debounceMs={0} onNavigate={noop} />);
    const kpi = (id: string) => byTestId(view.container, `kpi-${id}`).textContent;
    assert.deepEqual(["open", "expired", "due", "unknown"].map(kpi), ["9", "2", "3", "1"]);
    await view.unmount();
  });

  void it("offers no finding that a tab already selects", async () => {
    const view = await renderElement(
      <DeviationsPage api={makeApi()} debounceMs={0} onNavigate={noop} />,
    );
    const values = [...selectByTestId(view.container, "finding-select").options].map(
      (option) => option.value,
    );
    assert.equal(
      values.some((value) => value.startsWith("review_")),
      false,
    );
    await view.unmount();
  });
});

void describe("a repository", () => {
  function render(api = makeApi(), search = NO_SEARCH, sync = noop as (s: string) => void) {
    return renderElement(
      <RepoDetailPage
        api={api}
        owner={OWNER}
        name={NAME}
        initialSearch={search}
        onNavigate={noop}
        onSyncUrl={sync}
      />,
    );
  }
  const selected = (view: RenderHandle, id: string) => selectByTestId(view.container, id).value;

  void it("opens the reports that the address names", async () => {
    const synced: string[] = [];
    const view = await render(makeApi(), REPORT_SEARCH, (search) => synced.push(search));
    assert.ok(byTestId(view.container, "report-detail-modal"));
    assert.equal(selected(view, "diff-baseline-select"), "2");
    assert.equal(selected(view, "diff-target-select"), "1");
    await clickElement(byTestId(view.container, "close-report-detail"));
    assert.equal(synced.at(-1), "?base=2&target=1");
    await view.unmount();
  });

  void it("compares the two newest reports when the address names unknown ones", async () => {
    const view = await render(makeApi(), STALE_SEARCH);
    assert.equal(selected(view, "diff-baseline-select"), "1");
    assert.equal(selected(view, "diff-target-select"), "2");
    await view.unmount();
  });

  void it("loads older reports", async () => {
    const [latest] = REPO_DETAIL.reports.items;
    assert.ok(latest !== undefined);
    const cursors: (string | null)[] = [];
    const api = makeApi({
      getRepo: () =>
        Promise.resolve({ ...REPO_DETAIL, reports: { ...REPO_DETAIL.reports, next_cursor: "c" } }),
      listReports: (_owner, _name, cursor) => {
        cursors.push(cursor);
        return Promise.resolve({ items: [{ ...latest, id: 77 }], next_cursor: null });
      },
    });
    const view = await render(api);
    await clickElement(byTestId(view.container, "reports-load-more"));
    assert.ok(byTestId(view.container, "report-row-77"));
    assert.equal(query(view.container, "reports-load-more"), null);
    assert.deepEqual(cursors, ["c"]);
    await view.unmount();
  });

  void it("shows two changes of one guardrail, each with its own key", async () => {
    const [change] = DIFF_DATA.changed;
    assert.ok(change !== undefined);
    const second = {
      ...change,
      before: { ...change.before, id: 70 },
      after: { ...change.after, id: 71 },
    };
    const diff: ReportDiffResponse = { ...DIFF_DATA, changed: [change, second] };
    const errors: string[] = [];
    const original = console.error;
    console.error = (...args: unknown[]) => {
      errors.push(String(args[0]));
    };
    try {
      const view = await render(makeApi({ diffReports: () => Promise.resolve(diff) }));
      const changed = byTestId(view.container, "diff-changed");
      assert.equal(changed.querySelectorAll("a").length, 2);
      assert.equal(
        changed.querySelector("a")?.getAttribute("href"),
        `/guardrails/${GID}?version=0.0.0-synthetic`,
      );
      await view.unmount();
    } finally {
      console.error = original;
    }
    assert.deepEqual(
      errors.filter((line) => line.includes("same key")),
      [],
    );
  });

  void it("does not link an ID that the catalog does not know", async () => {
    const [added] = DIFF_DATA.added;
    assert.ok(added !== undefined);
    const diff = {
      ...DIFF_DATA,
      added: [{ ...added, findings: ["unknown_id"] }],
      removed: [],
      changed: [],
    };
    const view = await render(makeApi({ diffReports: () => Promise.resolve(diff) }));
    assert.equal(byTestId(view.container, "diff-added").querySelector("a"), null);
    await view.unmount();
  });
});

void describe("requests", () => {
  void it("cancels a search that a newer one replaces, without an error", async () => {
    const signals: AbortSignal[] = [];
    const api = makeApi({
      searchGuardrails: (_params, signal) => {
        assert.ok(signal !== undefined);
        signals.push(signal);
        return new Promise((_resolve, reject) => {
          signal.addEventListener("abort", () => {
            reject(new window.DOMException("superseded", "AbortError"));
          });
        });
      },
    });
    const view = await renderElement(
      <GuardrailsPage
        api={api}
        initialSearch={NO_SEARCH}
        debounceMs={0}
        onNavigate={noop}
        onSyncUrl={noop}
      />,
    );
    await setInputValue(inputByTestId(view.container, "search-input"), "a");
    await flushUi();
    assert.equal(signals.at(0)?.aborted, true);
    assert.equal(signals.at(-1)?.aborted, false);
    assert.equal(query(view.container, "guardrails-error"), null);
    await view.unmount();
    assert.equal(
      signals.every((signal) => signal.aborted),
      true,
    );
  });

  void it("tries again after an error", async () => {
    let calls = 0;
    const api = makeApi({
      listRepos: () => {
        calls += 1;
        return calls === 1 ? Promise.reject(new Error("offline")) : Promise.resolve([DEMO_REPO]);
      },
    });
    const view = await renderElement(<ReposPage api={api} onNavigate={noop} />);
    await clickElement(byTestId(view.container, "repos-error-retry"));
    assert.ok(byTestId(view.container, "repos-table"));
    assert.equal(query(view.container, "repos-error"), null);
    await view.unmount();
  });
});

void describe("the import page", () => {
  void it("explains the first steps when no version is imported", async () => {
    const view = await renderElement(
      <AdminImportPage api={makeApi({ listVersions: () => Promise.resolve([]) })} />,
    );
    assert.equal(byTestId(view.container, "versions-empty").querySelectorAll("li").length, 3);
    await view.unmount();
  });
});
