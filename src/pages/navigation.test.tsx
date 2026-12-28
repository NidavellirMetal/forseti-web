import assert from "node:assert/strict";
import { act } from "react";
import { beforeEach, describe, it } from "node:test";

import { App } from "../App.tsx";
import { ApiError } from "../api/client.ts";
import { DETAIL_DATA, makeApi, RULE_ITEM, VIEWER_USER } from "../test/fixtures.ts";
import {
  anchorByTestId,
  byTestId,
  clickElement,
  flushUi,
  inputByTestId,
  renderElement,
  setInputValue,
} from "../test/render.ts";

const CATALOG = "/guardrails";
const IMPORT = "/admin/import";
const UNKNOWN_PAGE = "/no/such/page";
const FILTERED = "/guardrails?q=coverage";
const LOGIN = "/login";

function query(root: ParentNode, testId: string): Element | null {
  return root.querySelector(`[data-testid="${testId}"]`);
}

async function reportUnauthorized(times: number): Promise<void> {
  await act(async () => {
    for (let i = 0; i < times; i += 1) {
      window.dispatchEvent(new window.Event("forseti:unauthorized"));
    }
    await Promise.resolve();
  });
  await flushUi();
}

void describe("an expired session", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", CATALOG);
  });

  void it("adds one history entry and says why the login page shows", async () => {
    const view = await renderElement(<App api={makeApi()} initialPath={CATALOG} debounceMs={0} />);
    const entries = window.history.length;
    await reportUnauthorized(4);
    await reportUnauthorized(1);
    assert.equal(window.history.length, entries + 1);
    assert.ok(byTestId(view.container, "login-expired"));
    await setInputValue(inputByTestId(view.container, "login-username"), "admin");
    await setInputValue(inputByTestId(view.container, "login-password"), "secret");
    await clickElement(byTestId(view.container, "login-submit"));
    assert.ok(byTestId(view.container, "guardrails-heading"));
    // The next session can expire too.
    await reportUnauthorized(1);
    assert.ok(byTestId(view.container, "login-expired"));
    await view.unmount();
  });

  void it("is not claimed on a first visit or after a sign-out", async () => {
    const api = makeApi({ me: () => Promise.reject(new ApiError(401, "unauthenticated")) });
    const first = await renderElement(<App api={api} initialPath={LOGIN} debounceMs={0} />);
    assert.equal(query(first.container, "login-expired"), null);
    assert.equal(document.activeElement, byTestId(first.container, "login-username"));
    await first.unmount();

    const second = await renderElement(
      <App api={makeApi()} initialPath={CATALOG} debounceMs={0} />,
    );
    await clickElement(byTestId(second.container, "nav-logout"));
    await reportUnauthorized(1);
    assert.equal(query(second.container, "login-expired"), null);
    await second.unmount();
  });
});

void describe("the import page", () => {
  void it("is offered only to admins", async () => {
    const admin = await renderElement(<App api={makeApi()} initialPath={CATALOG} />);
    assert.ok(byTestId(admin.container, "nav-admin-import"));
    await admin.unmount();

    const api = makeApi({ me: () => Promise.resolve(VIEWER_USER) });
    const viewer = await renderElement(<App api={api} initialPath={IMPORT} />);
    assert.equal(query(viewer.container, "nav-admin-import"), null);
    assert.equal(query(viewer.container, "import-heading"), null);
    assert.ok(byTestId(viewer.container, "import-forbidden").textContent.length > 0);
    await viewer.unmount();
  });

  void it("is the next step of an empty catalog, for an admin", async () => {
    const empty = {
      listVersions: () => Promise.resolve([]),
      searchGuardrails: () =>
        Promise.resolve({ version_tag: null, items: [], next_cursor: null, total: 0 }),
    };
    const admin = await renderElement(<App api={makeApi(empty)} initialPath={CATALOG} />);
    await clickElement(byTestId(admin.container, "guardrails-go-import"));
    assert.ok(byTestId(admin.container, "import-heading"));
    await admin.unmount();

    const api = makeApi({ ...empty, me: () => Promise.resolve(VIEWER_USER) });
    const viewer = await renderElement(<App api={api} initialPath={CATALOG} />);
    assert.ok(byTestId(viewer.container, "guardrails-no-catalog"));
    assert.equal(query(viewer.container, "guardrails-go-import"), null);
    await viewer.unmount();
  });

  void it("differs from a search without a match", async () => {
    const api = makeApi({
      searchGuardrails: () =>
        Promise.resolve({ version_tag: "x", items: [], next_cursor: null, total: 0 }),
    });
    const view = await renderElement(<App api={api} initialPath={FILTERED} debounceMs={0} />);
    assert.ok(byTestId(view.container, "guardrails-empty"));
    await view.unmount();
  });
});

void describe("moving between pages", () => {
  void it("returns from a rule to the same filtered list", async () => {
    window.history.replaceState(null, "", FILTERED);
    const view = await renderElement(<App api={makeApi()} initialPath={FILTERED} debounceMs={0} />);
    await clickElement(byTestId(view.container, "facet-language-python"));
    await clickElement(byTestId(view.container, `guardrail-link-${RULE_ITEM.gid}`));
    const back = anchorByTestId(view.container, "detail-back");
    assert.equal(back.getAttribute("href"), "/guardrails?q=coverage&language=python");
    await clickElement(back);
    assert.equal(inputByTestId(view.container, "search-input").value, "coverage");
    assert.equal(
      byTestId(view.container, "facet-language-python").getAttribute("aria-pressed"),
      "true",
    );
    await view.unmount();
  });

  void it("moves the focus to the new page and names it in the tab", async () => {
    window.history.replaceState(null, "", CATALOG);
    const view = await renderElement(<App api={makeApi()} initialPath={CATALOG} />);
    const main = view.container.querySelector("main");
    assert.notEqual(document.activeElement, main);
    await clickElement(byTestId(view.container, "nav-repos"));
    assert.equal(document.activeElement, view.container.querySelector("main"));
    assert.match(document.title, /^Repositories/u);
    await view.unmount();
  });

  void it("says that an unknown address has no page", async () => {
    const view = await renderElement(<App api={makeApi()} initialPath={UNKNOWN_PAGE} />);
    assert.match(document.title, /^Page not found/u);
    await clickElement(byTestId(view.container, "not-found-home"));
    assert.ok(byTestId(view.container, "guardrails-heading"));
    await view.unmount();
  });

  void it("opens another version of a rule from its history", async () => {
    const versions: (string | null)[] = [];
    const [entry] = DETAIL_DATA.history;
    assert.ok(entry !== undefined);
    const api = makeApi({
      getGuardrail: (_gid, version) => {
        versions.push(version ?? null);
        return Promise.resolve({
          ...DETAIL_DATA,
          history: [{ ...entry, version_tag: "0.0.2-synthetic", deprecated: true }],
        });
      },
    });
    const path = `/guardrails/${RULE_ITEM.gid}`;
    const view = await renderElement(<App api={api} initialPath={path} />);
    await clickElement(byTestId(view.container, "history-version-0.0.2-synthetic"));
    assert.deepEqual(versions, [null, "0.0.2-synthetic"]);
    await view.unmount();
  });
});
