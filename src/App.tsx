import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import type { ForsetiApi, UserView } from "./api/client.ts";
import { AppShell, isAdmin } from "./components/AppShell.tsx";
import { ErrorBoundary } from "./components/ErrorBoundary.tsx";
import { ErrorAlert, Loading, Status } from "./components/Feedback.tsx";
import { ensureI18n } from "./i18n/index.ts";
import { AdminImportPage } from "./pages/AdminImportPage.tsx";
import { DeviationsPage } from "./pages/DeviationsPage.tsx";
import { GuardrailDetailPage } from "./pages/GuardrailDetailPage.tsx";
import { GuardrailsPage } from "./pages/GuardrailsPage.tsx";
import { LoginPage } from "./pages/LoginPage.tsx";
import { NotFoundPage } from "./pages/NotFoundPage.tsx";
import { RepoDetailPage } from "./pages/RepoDetailPage.tsx";
import { ReposPage } from "./pages/ReposPage.tsx";
import { parseRoute, type AppRoute } from "./state/reducer.ts";
import { errorCodeOf, useAsyncData } from "./state/useAsyncData.ts";
import { useTheme } from "./state/useTheme.ts";

ensureI18n();

const FORBIDDEN = "forbidden";
const LOGIN_ROUTE: AppRoute = { page: "login" };
const CATALOG_PATH = "/guardrails";

function currentUrl(): string {
  return `${window.location.pathname}${window.location.search}`;
}

/** Return the address to reopen after sign-in, or null when there is nothing worth keeping. */
function resumableUrl(url: string): string | null {
  return url.startsWith("/login") || url === "/" ? null : url;
}

/** Split an in-app address. The root shows the catalog, so it has the address of the catalog. */
function splitUrl(url: string): { readonly pathname: string; readonly search: string } {
  const [path = "", ...rest] = url.split("?");
  return {
    pathname: path === "/" ? CATALOG_PATH : path,
    search: rest.length === 0 ? "" : `?${rest.join("?")}`,
  };
}

interface PageProps {
  readonly route: AppRoute;
  readonly api: ForsetiApi;
  readonly user: UserView;
  readonly initialSearch: string;
  readonly catalogSearch: string;
  readonly debounceMs: number;
  readonly onNavigate: (path: string) => void;
  readonly onSyncUrl: (nextSearch: string) => void;
}

/** Page of a route. The import page is only for admins, and the API checks that again. */
function RoutedPage({ route, user, catalogSearch, debounceMs, ...common }: PageProps): ReactNode {
  const { api, onNavigate } = common;
  const admin = isAdmin(user);
  switch (route.page) {
    case "guardrailDetail":
      return (
        <GuardrailDetailPage
          api={api}
          gid={route.gid}
          version={route.version}
          backHref={`${CATALOG_PATH}${catalogSearch}`}
          onNavigate={onNavigate}
        />
      );
    case "repos":
      return <ReposPage {...common} />;
    case "repoDetail":
      return <RepoDetailPage {...common} owner={route.owner} name={route.name} />;
    case "deviations":
      return <DeviationsPage {...common} debounceMs={debounceMs} />;
    case "adminImport":
      return admin ? (
        <AdminImportPage api={api} />
      ) : (
        <ErrorAlert errorCode={FORBIDDEN} data-testid="import-forbidden" />
      );
    case "notFound":
      return <NotFoundPage onNavigate={onNavigate} />;
    default:
      return <GuardrailsPage {...common} canImport={admin} debounceMs={debounceMs} />;
  }
}

/** Name of the page in the browser tab, which also names each entry of the history. */
function usePageTitle(route: AppRoute): void {
  const { t } = useTranslation();
  const title = titleForRoute(route, t);
  useEffect(() => {
    document.title = title;
  }, [title]);
}

const TITLE_KEYS = {
  login: "app.titles.login",
  guardrails: "app.titles.guardrails",
  repos: "app.titles.repos",
  deviations: "app.titles.deviations",
  adminImport: "app.titles.adminImport",
  notFound: "app.titles.notFound",
} as const;

function titleForRoute(route: AppRoute, t: ReturnType<typeof useTranslation>["t"]): string {
  if (route.page === "guardrailDetail") {
    return t("app.titles.guardrailDetail", { gid: route.gid });
  }
  if (route.page === "repoDetail") {
    return t("app.titles.repoDetail", { repo: `${route.owner}/${route.name}` });
  }
  return t(TITLE_KEYS[route.page]);
}

function isAuthUnavailable(
  overrideUser: UserView | null | undefined,
  errorCode: string | null,
): boolean {
  return overrideUser === undefined && errorCode !== null && errorCode !== "unauthenticated";
}

/** Address of the page. The visit number remounts it, so each navigation starts from its URL. */
function useLocation(initialPath: string | undefined): {
  readonly url: string;
  readonly visit: number;
  readonly navigate: (nextUrl: string) => void;
} {
  const [location, setLocation] = useState(() => ({ url: initialPath ?? currentUrl(), visit: 0 }));

  const navigate = useCallback((nextUrl: string) => {
    if (nextUrl === currentUrl()) {
      window.history.replaceState(null, "", nextUrl);
    } else {
      window.history.pushState(null, "", nextUrl);
    }
    document.documentElement.scrollTop = 0;
    setLocation((prev) => ({ url: nextUrl, visit: prev.visit + 1 }));
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setLocation((prev) => ({ url: currentUrl(), visit: prev.visit + 1 }));
    };
    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener("popstate", onPopState);
    };
  }, []);

  return { ...location, navigate };
}

interface Session {
  readonly user: UserView | null;
  readonly loading: boolean;
  /** Set when the API gave no answer about the session. */
  readonly unavailable: string | null;
  readonly expired: boolean;
  readonly logoutFailed: boolean;
  readonly retry: () => void;
  readonly signIn: (profile: UserView) => void;
  readonly signOut: () => Promise<void>;
}

/** Session of the user, with the address to reopen after the next sign-in. */
function useSession(api: ForsetiApi, url: string, navigate: (nextUrl: string) => void): Session {
  const [overrideUser, setOverrideUser] = useState<UserView | null | undefined>(undefined);
  const [intendedUrl, setIntendedUrl] = useState<string | null>(() => resumableUrl(url));
  const [expired, setExpired] = useState(false);
  const [logoutFailed, setLogoutFailed] = useState(false);
  const signedOut = useRef(false);
  const loadMe = useCallback((signal: AbortSignal) => api.me(signal), [api]);
  const me = useAsyncData(loadMe);

  useEffect(() => {
    const onUnauthorized = () => {
      // Parallel requests report the same expired session, and only the first still sees the page.
      if (signedOut.current) {
        return;
      }
      signedOut.current = true;
      setIntendedUrl(resumableUrl(currentUrl()));
      setExpired(true);
      setOverrideUser(null);
      navigate("/login");
    };
    window.addEventListener("forseti:unauthorized", onUnauthorized);
    return () => {
      window.removeEventListener("forseti:unauthorized", onUnauthorized);
    };
  }, [navigate]);

  const signIn = useCallback(
    (profile: UserView) => {
      signedOut.current = false;
      setExpired(false);
      setOverrideUser(profile);
      setIntendedUrl(null);
      navigate(intendedUrl ?? CATALOG_PATH);
    },
    [intendedUrl, navigate],
  );

  async function signOut(): Promise<void> {
    setLogoutFailed(false);
    try {
      await api.logout();
    } catch (err) {
      if (errorCodeOf(err) !== "unauthenticated") {
        setLogoutFailed(true);
        return;
      }
    }
    signedOut.current = true;
    setIntendedUrl(null);
    setOverrideUser(null);
    navigate("/login");
  }

  return {
    user: overrideUser === undefined ? me.data : overrideUser,
    loading: me.loading,
    unavailable: isAuthUnavailable(overrideUser, me.errorCode) ? me.errorCode : null,
    expired,
    logoutFailed,
    retry: me.reload,
    signIn,
    signOut,
  };
}

/** Shown before the session is known. */
function StartScreen({ session }: { readonly session: Session }): ReactNode {
  return (
    <main className="login-shell">
      <Status>{session.loading ? <Loading data-testid="app-loading" /> : null}</Status>
      <ErrorAlert
        errorCode={session.unavailable}
        onRetry={session.retry}
        data-testid="auth-error"
      />
    </main>
  );
}

function LogoutError({ failed }: { readonly failed: boolean }): ReactNode {
  const { t } = useTranslation();
  return (
    <div role="alert">
      {failed ? (
        <p className="alert alert-error" data-testid="logout-error">
          {t("app.logoutFailed")}
        </p>
      ) : null}
    </div>
  );
}

/** Root Forseti SPA router handling session bootstrap, navigation, and views. */
export function App({
  api,
  initialPath,
  debounceMs = 150,
}: {
  readonly api: ForsetiApi;
  readonly initialPath?: string;
  readonly debounceMs?: number;
}): ReactNode {
  const { theme, toggleTheme } = useTheme();
  const { url, visit, navigate } = useLocation(initialPath);
  const session = useSession(api, url, navigate);
  const { user, unavailable } = session;
  // The filters of the last catalog view, so that a rule leads back to the same list.
  const [catalogSearch, setCatalogSearch] = useState("");
  const { pathname, search } = splitUrl(url);
  const route = parseRoute(pathname, search);
  const showLogin = user === null && unavailable === null;
  usePageTitle(showLogin ? LOGIN_ROUTE : route);

  const syncUrl = useCallback(
    (nextSearch: string) => {
      window.history.replaceState(null, "", `${pathname}${nextSearch}`);
      if (pathname === CATALOG_PATH) {
        setCatalogSearch(nextSearch);
      }
    },
    [pathname],
  );

  useEffect(() => {
    if (user !== null && route.page === "login") {
      navigate(CATALOG_PATH);
    }
  }, [navigate, route.page, user]);

  if (session.loading || unavailable !== null) {
    return <StartScreen session={session} />;
  }

  if (user === null || route.page === "login") {
    return (
      <LoginPage api={api} sessionExpired={session.expired} onAuthenticated={session.signIn} />
    );
  }

  return (
    <AppShell
      user={user}
      route={route}
      visit={visit}
      theme={theme}
      onToggleTheme={toggleTheme}
      onNavigate={navigate}
      onLogout={() => void session.signOut()}
    >
      <LogoutError failed={session.logoutFailed} />
      <ErrorBoundary key={visit}>
        <RoutedPage
          route={route}
          api={api}
          user={user}
          initialSearch={search}
          catalogSearch={catalogSearch}
          debounceMs={debounceMs}
          onNavigate={navigate}
          onSyncUrl={syncUrl}
        />
      </ErrorBoundary>
    </AppShell>
  );
}
