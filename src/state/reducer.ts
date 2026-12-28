/** Pure UI state model for Forseti routing, filters, pagination, and deviation tabs. */

import type {
  AppRoute,
  DeprecatedFilter,
  DeviationSort,
  DeviationsAction,
  DeviationsState,
  DeviationTab,
  FacetKey,
  GuardrailsAction,
  GuardrailsState,
  RepoDetailState,
  RepoSort,
  ReposState,
} from "./types.ts";

export type {
  AppRoute,
  DeprecatedFilter,
  DeviationSort,
  DeviationsAction,
  DeviationsState,
  DeviationTab,
  FacetKey,
  GuardrailsAction,
  GuardrailsState,
  RepoDetailState,
  RepoSort,
  ReposState,
};

/** Initial guardrails filter state. */
export const INITIAL_GUARDRAILS_STATE: GuardrailsState = {
  q: "",
  pack: null,
  kind: null,
  language: null,
  category: null,
  version: null,
  deprecated: "all",
  cursor: null,
  seenCursors: [],
};

/** Initial deviations dashboard state. */
export const INITIAL_DEVIATIONS_STATE: DeviationsState = {
  tab: "all",
  finding: null,
  repo: "",
  gid: "",
  sort: "",
  cursor: null,
  seenCursors: [],
};

/** Enforce APP-PAGE-001: stop advancing when the cursor repeats or is empty. */
export function resolveNextCursor(
  current: string | null,
  seen: readonly string[],
  candidate: string | null,
): { readonly cursor: string | null; readonly seenCursors: readonly string[] } {
  if (candidate === null || candidate === "" || candidate === current || seen.includes(candidate)) {
    return { cursor: null, seenCursors: seen };
  }
  return { cursor: candidate, seenCursors: [...seen, candidate] };
}

function resetPagination(state: GuardrailsState, patch: Partial<GuardrailsState>): GuardrailsState {
  return { ...state, ...patch, cursor: null, seenCursors: [] };
}

function toggleFacetValue(state: GuardrailsState, key: FacetKey, value: string): GuardrailsState {
  const next = state[key] === value ? null : value;
  return resetPagination(state, { [key]: next });
}

/** Pure reducer for `/guardrails` filter and cursor state. */
export function guardrailsReducer(
  state: GuardrailsState,
  action: GuardrailsAction,
): GuardrailsState {
  if (action.type === "setQuery") {
    return resetPagination(state, { q: action.value });
  }
  if (action.type === "setVersion") {
    return resetPagination(state, { version: action.value });
  }
  if (action.type === "setDeprecated") {
    return resetPagination(state, { deprecated: action.value });
  }
  if (action.type === "toggleFacet") {
    return toggleFacetValue(state, action.key, action.value);
  }
  if (action.type === "clearFilters") {
    return { ...INITIAL_GUARDRAILS_STATE, version: state.version };
  }
  const paged = resolveNextCursor(state.cursor, state.seenCursors, action.nextCursor);
  return { ...state, ...paged };
}

function resetDevPagination(
  state: DeviationsState,
  patch: Partial<DeviationsState>,
): DeviationsState {
  return { ...state, ...patch, cursor: null, seenCursors: [] };
}

/**
 * A review finding is a tab, so it is never a second filter that can contradict the tab.
 * An explicit review tab wins over the finding.
 */
function separateReviewFinding(
  tab: DeviationTab,
  finding: string | null,
): { readonly tab: DeviationTab; readonly finding: string | null } {
  const asTab = parseDeviationTab(finding);
  if (asTab === "all") {
    return { tab, finding };
  }
  return { tab: tab === "all" ? asTab : tab, finding: null };
}

/** Pure reducer for `/deviations` tab, filters, sort, and cursor state. */
export function deviationsReducer(
  state: DeviationsState,
  action: DeviationsAction,
): DeviationsState {
  if (action.type === "setTab") {
    return resetDevPagination(state, { tab: action.tab });
  }
  if (action.type === "setFinding") {
    return resetDevPagination(state, separateReviewFinding(state.tab, action.finding));
  }
  if (action.type === "setRepo") {
    return resetDevPagination(state, { repo: action.value });
  }
  if (action.type === "setGid") {
    return resetDevPagination(state, { gid: action.value });
  }
  if (action.type === "setSort") {
    return resetDevPagination(state, { sort: action.value });
  }
  const paged = resolveNextCursor(state.cursor, state.seenCursors, action.nextCursor);
  return { ...state, ...paged };
}

function readOptionalParam(params: URLSearchParams, key: string): string | null {
  const value = params.get(key);
  if (value === null || value.trim() === "") {
    return null;
  }
  return value.trim();
}

function parseDeprecatedParam(raw: string | null): DeprecatedFilter {
  if (raw === "true") {
    return "deprecated";
  }
  if (raw === "false") {
    return "active";
  }
  return "all";
}

/** Parse `/guardrails` URL search params into a filter state snapshot. */
export function parseGuardrailsQuery(search: string): GuardrailsState {
  const params = new URLSearchParams(search);
  return {
    q: params.get("q") ?? "",
    pack: readOptionalParam(params, "pack"),
    kind: readOptionalParam(params, "kind"),
    language: readOptionalParam(params, "language"),
    category: readOptionalParam(params, "category"),
    version: readOptionalParam(params, "version"),
    deprecated: parseDeprecatedParam(params.get("deprecated")),
    cursor: null,
    seenCursors: [],
  };
}

function setOptionalParam(params: URLSearchParams, key: string, value: string | null): void {
  if (value !== null && value.trim() !== "") {
    params.set(key, value.trim());
  }
}

/** Serialize guardrails filter state into a shareable URL query string. */
export function serializeGuardrailsQuery(state: GuardrailsState): string {
  const params = new URLSearchParams();
  setOptionalParam(params, "q", state.q);
  setOptionalParam(params, "pack", state.pack);
  setOptionalParam(params, "kind", state.kind);
  setOptionalParam(params, "language", state.language);
  setOptionalParam(params, "category", state.category);
  setOptionalParam(params, "version", state.version);
  if (state.deprecated === "deprecated") {
    params.set("deprecated", "true");
  } else if (state.deprecated === "active") {
    params.set("deprecated", "false");
  }
  const encoded = params.toString();
  return encoded === "" ? "" : `?${encoded}`;
}

/** Format a UTC Date as an ISO calendar date (`YYYY-MM-DD`). */
export function formatIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function parseDeviationTab(raw: string | null): DeviationTab {
  if (raw === "review_expired" || raw === "review_due_30d") {
    return raw;
  }
  return "all";
}

function parseDeviationSort(raw: string | null): DeviationSort {
  if (raw === "review_asc" || raw === "review_desc") {
    return raw;
  }
  return "";
}

/** Parse `/deviations` URL search params into a filter state snapshot. */
export function parseDeviationsQuery(search: string): DeviationsState {
  const params = new URLSearchParams(search);
  return {
    ...separateReviewFinding(
      parseDeviationTab(params.get("tab")),
      readOptionalParam(params, "finding"),
    ),
    repo: params.get("repo") ?? "",
    gid: params.get("gid") ?? "",
    sort: parseDeviationSort(params.get("sort")),
    cursor: null,
    seenCursors: [],
  };
}

/** Serialize deviations filter state into a shareable URL query string. */
export function serializeDeviationsQuery(state: DeviationsState): string {
  const params = new URLSearchParams();
  if (state.tab !== "all") {
    params.set("tab", state.tab);
  }
  setOptionalParam(params, "finding", state.finding);
  setOptionalParam(params, "repo", state.repo);
  setOptionalParam(params, "gid", state.gid);
  setOptionalParam(params, "sort", state.sort === "" ? null : state.sort);
  const encoded = params.toString();
  return encoded === "" ? "" : `?${encoded}`;
}

const DAY_MS = 86_400_000;

/** Compute the `review_after`, `review_before`, and `finding` API parameters for a deviation tab. */
export function deviationQueryForState(
  state: DeviationsState,
  today: Date,
): {
  readonly finding: string | null;
  readonly review_after: string | null;
  readonly review_before: string | null;
} {
  if (state.tab === "review_expired") {
    return {
      finding: state.finding ?? "review_expired",
      review_after: null,
      // The API bound is inclusive, and a review due today has not expired.
      review_before: formatIsoDate(new Date(today.getTime() - DAY_MS)),
    };
  }
  if (state.tab === "review_due_30d") {
    const due = new Date(today.getTime() + 30 * DAY_MS);
    return {
      finding: state.finding,
      review_after: formatIsoDate(today),
      review_before: formatIsoDate(due),
    };
  }
  return { finding: state.finding, review_after: null, review_before: null };
}

function safeDecode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

const REPO_SORTS: readonly RepoSort[] = ["name", "deviations", "findings", "recent"];

/** Read a repository sort order, or the default for an unknown value. */
export function parseRepoSort(raw: string | null): RepoSort {
  return REPO_SORTS.find((sort) => sort === raw) ?? "name";
}

/** Parse `/repos` URL search params. */
export function parseReposQuery(search: string): ReposState {
  const params = new URLSearchParams(search);
  return { q: params.get("q") ?? "", sort: parseRepoSort(params.get("sort")) };
}

/** Serialize the repository filter into a shareable URL query string. */
export function serializeReposQuery(state: ReposState): string {
  const params = new URLSearchParams();
  setOptionalParam(params, "q", state.q);
  setOptionalParam(params, "sort", state.sort === "name" ? null : state.sort);
  const encoded = params.toString();
  return encoded === "" ? "" : `?${encoded}`;
}

function readIdParam(params: URLSearchParams, key: string): number | null {
  const raw = params.get(key) ?? "";
  return /^[1-9]\d{0,14}$/u.test(raw) ? Number(raw) : null;
}

/** Parse the open report and the compared reports of `/repos/:owner/:name`. */
export function parseRepoDetailQuery(search: string): RepoDetailState {
  const params = new URLSearchParams(search);
  return {
    report: readIdParam(params, "report"),
    base: readIdParam(params, "base"),
    target: readIdParam(params, "target"),
  };
}

/** Serialize the open report and the compared reports into a shareable URL query string. */
export function serializeRepoDetailQuery(state: RepoDetailState): string {
  const params = new URLSearchParams();
  for (const key of ["report", "base", "target"] as const) {
    setOptionalParam(params, key, state[key] === null ? null : String(state[key]));
  }
  const encoded = params.toString();
  return encoded === "" ? "" : `?${encoded}`;
}

const NOT_FOUND: AppRoute = { page: "notFound" };

function parseRepoPath(segments: readonly string[]): AppRoute {
  const [, owner, name] = segments;
  if (segments.length === 1) {
    return { page: "repos" };
  }
  if (segments.length === 3 && owner !== undefined && name !== undefined) {
    return { page: "repoDetail", owner: safeDecode(owner), name: safeDecode(name) };
  }
  return NOT_FOUND;
}

function parseGuardrailPath(segments: readonly string[], search: string): AppRoute {
  const [, gid] = segments;
  if (gid === undefined) {
    return { page: "guardrails" };
  }
  if (segments.length === 2) {
    const version = readOptionalParam(new URLSearchParams(search), "version");
    return { page: "guardrailDetail", gid: safeDecode(gid), version };
  }
  return NOT_FOUND;
}

const FIXED_ROUTES: ReadonlyMap<string, AppRoute> = new Map([
  ["", { page: "guardrails" }],
  ["login", { page: "login" }],
  ["deviations", { page: "deviations" }],
  ["admin/import", { page: "adminImport" }],
]);

/** Parse a browser pathname and query string into a typed SPA route. */
export function parseRoute(pathname: string, search = ""): AppRoute {
  const segments = pathname.split("/").filter((part) => part !== "");
  if (segments[0] === "repos") {
    return parseRepoPath(segments);
  }
  if (segments[0] === "guardrails") {
    return parseGuardrailPath(segments, search);
  }
  return FIXED_ROUTES.get(segments.join("/")) ?? NOT_FOUND;
}
