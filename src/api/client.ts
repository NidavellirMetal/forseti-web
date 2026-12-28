/** Typed openapi-fetch client for forseti-api with CSRF header injection and RFC 9457 errors. */

import createClient from "openapi-fetch";

import type { components, paths } from "../generated/schema.ts";
import { resolveNextCursor } from "../state/reducer.ts";

/** Authenticated user profile returned by `/api/v1/auth/me`. */
export type UserView = components["schemas"]["UserView"];
/** Imported guardrails version metadata. */
export type GuardrailVersionItem = components["schemas"]["GuardrailVersionItem"];
/** Guardrail pack metadata item. */
type PackItem = components["schemas"]["PackItem"];
/** Guardrail category metadata item. */
type CategoryItem = components["schemas"]["CategoryItem"];
/** Paginated guardrails search page. */
export type GuardrailSearchPage = components["schemas"]["GuardrailSearchPage"];
/** Single guardrail row. */
export type GuardrailListItem = components["schemas"]["GuardrailListItem"];
/** Guardrail facet counts payload. */
export type FacetsResponse = components["schemas"]["FacetsResponse"];
/** Guardrail detail payload. */
export type GuardrailDetailResponse = components["schemas"]["GuardrailDetailResponse"];
/** Repository summary item. */
export type RepoSummary = components["schemas"]["RepoSummary"];
/** Repository report list row. */
export type ReportListItem = components["schemas"]["ReportListItem"];
/** Full report detail payload including deviations. */
export type ReportDetailResponse = components["schemas"]["ReportDetail"];
/** One page of the tag reports of a repository, newest first. */
interface ReportsPage {
  readonly items: readonly ReportListItem[];
  readonly next_cursor: string | null;
}
/** Combined repository detail and the first page of its tag reports. */
export interface RepoDetailResponse {
  readonly repo: RepoSummary;
  readonly reports: ReportsPage;
}
/** Report diff response between two tags. */
export type ReportDiffResponse = components["schemas"]["ReportDiffResponse"];
/** Paginated current deviations payload. */
export type DeviationsPage = components["schemas"]["DeviationsPage"];
/** Import version summary payload. */
export type ImportVersionResponse = components["schemas"]["ImportVersionResponse"];

/** Typed error raised when an API call returns a non-2xx RFC 9457 Problem response. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  /** Construct an ApiError from HTTP status, machine code, and optional title. */
  constructor(status: number, code: string, message?: string) {
    super(message ?? code);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

/** Tell whether a rejection comes from an AbortSignal and not from the server or the network. */
export function isAbortError(err: unknown): boolean {
  return err instanceof Error && err.name === "AbortError";
}

function decodeCookieValue(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/** Extract the active Forseti CSRF cookie value from a `document.cookie` string. */
export function readCsrfToken(cookieHeader: string): string | null {
  const names = ["__Host-forseti_csrf", "forseti_csrf"];
  for (const part of cookieHeader.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1) {
      continue;
    }
    const name = part.slice(0, eq).trim();
    if (names.includes(name)) {
      return decodeCookieValue(part.slice(eq + 1).trim());
    }
  }
  return null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function toApiError(status: number, errorBody: unknown): ApiError {
  if (isRecord(errorBody) && typeof errorBody.code === "string") {
    const title = typeof errorBody.title === "string" ? errorBody.title : errorBody.code;
    return new ApiError(status, errorBody.code, title);
  }
  return new ApiError(status, "unknown");
}

function unwrap<T>(result: {
  readonly data?: T | undefined;
  readonly error?: unknown;
  readonly response: Response;
}): T {
  if (!result.response.ok || result.data === undefined) {
    throw toApiError(result.response.status, result.error);
  }
  return result.data;
}

/** Query parameters for `/api/v1/guardrails`. */
interface GuardrailQueryParams {
  readonly q?: string;
  readonly pack?: string | null;
  readonly kind?: string | null;
  readonly language?: string | null;
  readonly category?: string | null;
  readonly version?: string | null;
  readonly deprecated?: "all" | "active" | "deprecated";
  readonly cursor?: string | null;
  readonly limit?: number;
}

/** Query parameters for `/api/v1/guardrails/facets`. */
interface FacetQueryParams {
  readonly version?: string | null;
  readonly q?: string;
  readonly pack?: string | null;
  readonly kind?: string | null;
  readonly language?: string | null;
  readonly category?: string | null;
  readonly deprecated?: "all" | "active" | "deprecated";
}

/** Query parameters for `/api/v1/deviations`. */
interface DeviationQueryParams {
  readonly gid?: string | null;
  readonly repo?: string | null;
  readonly finding?: string | null;
  readonly review_after?: string | null;
  readonly review_before?: string | null;
  readonly sort?: string | null;
  readonly cursor?: string | null;
  readonly limit?: number;
}

/** Contract implemented by the Forseti API client (mockable in tests). A signal cancels a read. */
export interface ForsetiApi {
  me(signal?: AbortSignal): Promise<UserView>;
  login(username: string, password: string): Promise<UserView>;
  logout(): Promise<void>;
  listVersions(signal?: AbortSignal): Promise<readonly GuardrailVersionItem[]>;
  listPacks(version: string | null, signal?: AbortSignal): Promise<readonly PackItem[]>;
  listCategories(version: string | null, signal?: AbortSignal): Promise<readonly CategoryItem[]>;
  searchGuardrails(
    params: GuardrailQueryParams,
    signal?: AbortSignal,
  ): Promise<GuardrailSearchPage>;
  getFacets(params: FacetQueryParams, signal?: AbortSignal): Promise<FacetsResponse>;
  getGuardrail(
    gid: string,
    version: string | null,
    signal?: AbortSignal,
  ): Promise<GuardrailDetailResponse>;
  listRepos(signal?: AbortSignal): Promise<readonly RepoSummary[]>;
  getRepo(owner: string, name: string, signal?: AbortSignal): Promise<RepoDetailResponse>;
  listReports(
    owner: string,
    name: string,
    cursor: string | null,
    signal?: AbortSignal,
  ): Promise<ReportsPage>;
  getReportDetail(reportId: number, signal?: AbortSignal): Promise<ReportDetailResponse>;
  diffReports(reportId: number, against: number, signal?: AbortSignal): Promise<ReportDiffResponse>;
  listDeviations(params: DeviationQueryParams, signal?: AbortSignal): Promise<DeviationsPage>;
  fetchVersion(tag: string): Promise<ImportVersionResponse>;
  uploadVersion(file: File): Promise<ImportVersionResponse>;
}

/** Options for constructing a browser or test Forseti API client. */
export interface ClientOptions {
  readonly baseUrl?: string;
  readonly fetchImpl?: typeof fetch;
  readonly getCookie?: () => string;
  readonly onUnauthorized?: () => void;
}

function deprecatedBool(value: "all" | "active" | "deprecated" | undefined): boolean | null {
  if (value === "deprecated") {
    return true;
  }
  if (value === "active") {
    return false;
  }
  return null;
}

function notifyUnauthorized(status: number, url: string, onUnauthorized?: () => void): void {
  if (status === 401 && !url.includes("/api/v1/auth/")) {
    onUnauthorized?.();
    if (typeof window !== "undefined") {
      window.dispatchEvent(new window.Event("forseti:unauthorized"));
    }
  }
}

function buildCsrfFetch(
  fetchFn: typeof fetch,
  cookieFn: () => string,
  onUnauthorized?: () => void,
): typeof fetch {
  return async (input, init) => {
    const req = input instanceof Request ? input : new Request(input, init);
    const headers = new Headers(req.headers);
    if (req.method !== "GET" && req.method !== "HEAD") {
      const token = readCsrfToken(cookieFn());
      if (token !== null) {
        headers.set("x-csrf-token", token);
      }
    }
    try {
      const res = await fetchFn(new Request(req, { headers, credentials: "same-origin" }));
      notifyUnauthorized(res.status, req.url, onUnauthorized);
      return res;
    } catch (err) {
      // A cancelled request is not a network problem. The caller asked for it.
      if (isAbortError(err)) {
        throw err;
      }
      throw new ApiError(0, "network_error");
    }
  };
}

function cleanQuery(
  raw: Record<string, string | number | boolean | null | undefined>,
): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (value !== null && value !== undefined && value !== "") {
      out[key] = value;
    }
  }
  return out;
}

const NEXT_CURSOR_HEADER = "x-next-cursor";

function withSignal(signal: AbortSignal | undefined): { readonly signal?: AbortSignal } {
  return signal === undefined ? {} : { signal };
}

function searchQuery(p: GuardrailQueryParams): Record<string, string | number | boolean> {
  return cleanQuery({ ...p, deprecated: deprecatedBool(p.deprecated) });
}

/** Create a CSRF-aware typed Forseti API client backed by openapi-fetch. */
export function createForsetiApi(options: ClientOptions = {}): ForsetiApi {
  const fetchFn = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
  const cookieFn = options.getCookie ?? (() => document.cookie);
  const baseUrl = options.baseUrl ?? window.location.origin;
  const wrappedFetch = buildCsrfFetch(fetchFn, cookieFn, options.onUnauthorized);
  const client = createClient<paths>({ baseUrl, fetch: wrappedFetch });

  async function listReports(
    owner: string,
    name: string,
    cursor: string | null,
    signal?: AbortSignal,
  ): Promise<ReportsPage> {
    const result = await client.GET("/api/v1/repos/{owner}/{name}/reports", {
      params: { path: { owner, name }, query: cleanQuery({ cursor }) },
      ...withSignal(signal),
    });
    return { items: unwrap(result), next_cursor: result.response.headers.get(NEXT_CURSOR_HEADER) };
  }

  // The page filters and sorts in the browser, so it needs every repository (APP-PAGE-001).
  async function listRepos(signal?: AbortSignal): Promise<readonly RepoSummary[]> {
    const repos: RepoSummary[] = [];
    let page: { readonly cursor: string | null; readonly seenCursors: readonly string[] } = {
      cursor: null,
      seenCursors: [],
    };
    do {
      const result = await client.GET("/api/v1/repos", {
        params: { query: cleanQuery({ cursor: page.cursor }) },
        ...withSignal(signal),
      });
      repos.push(...unwrap(result));
      const next = result.response.headers.get(NEXT_CURSOR_HEADER);
      page = resolveNextCursor(page.cursor, page.seenCursors, next);
    } while (page.cursor !== null);
    return repos;
  }

  return {
    me: async (signal) => unwrap(await client.GET("/api/v1/auth/me", withSignal(signal))),
    login: async (username, password) => {
      const data = unwrap(
        await client.POST("/api/v1/auth/login", { body: { username, password } }),
      );
      return data.user;
    },
    logout: async () => {
      const result = await client.POST("/api/v1/auth/logout");
      if (!result.response.ok) {
        throw toApiError(result.response.status, result.error);
      }
    },
    listVersions: async (signal) =>
      unwrap(await client.GET("/api/v1/guardrail-versions", withSignal(signal))),
    listPacks: async (version, signal) =>
      unwrap(
        await client.GET("/api/v1/packs", {
          params: { query: cleanQuery({ version }) },
          ...withSignal(signal),
        }),
      ),
    listCategories: async (version, signal) =>
      unwrap(
        await client.GET("/api/v1/categories", {
          params: { query: cleanQuery({ version }) },
          ...withSignal(signal),
        }),
      ),
    searchGuardrails: async (params, signal) =>
      unwrap(
        await client.GET("/api/v1/guardrails", {
          params: { query: searchQuery(params) },
          ...withSignal(signal),
        }),
      ),
    getFacets: async (params, signal) =>
      unwrap(
        await client.GET("/api/v1/guardrails/facets", {
          params: { query: searchQuery(params) },
          ...withSignal(signal),
        }),
      ),
    getGuardrail: async (gid, version, signal) =>
      unwrap(
        await client.GET("/api/v1/guardrails/{gid}", {
          params: { path: { gid }, query: cleanQuery({ version }) },
          ...withSignal(signal),
        }),
      ),
    listRepos,
    getRepo: async (owner, name, signal) => {
      const [repoRes, reports] = await Promise.all([
        client.GET("/api/v1/repos/{owner}/{name}", {
          params: { path: { owner, name } },
          ...withSignal(signal),
        }),
        listReports(owner, name, null, signal),
      ]);
      return { repo: unwrap(repoRes), reports };
    },
    listReports,
    getReportDetail: async (reportId, signal) =>
      unwrap(
        await client.GET("/api/v1/reports/{report_id}", {
          params: { path: { report_id: reportId } },
          ...withSignal(signal),
        }),
      ),
    diffReports: async (reportId, against, signal) =>
      unwrap(
        await client.GET("/api/v1/reports/{report_id}/diff", {
          params: { path: { report_id: reportId }, query: { against } },
          ...withSignal(signal),
        }),
      ),
    listDeviations: async (params, signal) =>
      unwrap(
        await client.GET("/api/v1/deviations", {
          params: { query: cleanQuery({ ...params }) },
          ...withSignal(signal),
        }),
      ),
    fetchVersion: async (tag) =>
      unwrap(
        await client.POST("/api/v1/admin/guardrail-versions/fetch", {
          body: { tag },
        }),
      ),
    uploadVersion: async (file) => {
      const form = new FormData();
      form.append("file", file);
      const response = await wrappedFetch(`${baseUrl}/api/v1/admin/guardrail-versions`, {
        method: "POST",
        body: form,
      });
      if (!response.ok) {
        const errBody: unknown = await response.json().catch(() => null);
        throw toApiError(response.status, errBody);
      }
      return (await response.json()) as ImportVersionResponse;
    },
  };
}
