import { useEffect, useRef, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import type { UserView } from "../api/client.ts";
import type { AppRoute } from "../state/reducer.ts";
import type { Theme } from "../state/useTheme.ts";
import { AppLink } from "./AppLink.tsx";
import { Icon, type IconName } from "./Icon.tsx";
import { Logo } from "./Logo.tsx";

interface NavItem {
  readonly href: string;
  readonly testId: string;
  readonly label: string;
  readonly icon: IconName;
  readonly pages: readonly AppRoute["page"][];
}

/** Tell whether the account can import a catalog. The API checks it again. */
export function isAdmin(user: UserView): boolean {
  return user.role === "admin";
}

function MainNav({
  user,
  route,
  onNavigate,
}: {
  readonly user: UserView;
  readonly route: AppRoute;
  readonly onNavigate: (path: string) => void;
}): ReactNode {
  const { t } = useTranslation();
  const items: readonly NavItem[] = [
    {
      href: "/guardrails",
      testId: "nav-guardrails",
      label: t("app.nav.guardrails"),
      icon: "book",
      pages: ["guardrails", "guardrailDetail"],
    },
    {
      href: "/repos",
      testId: "nav-repos",
      label: t("app.nav.repos"),
      icon: "repo",
      pages: ["repos", "repoDetail"],
    },
    {
      href: "/deviations",
      testId: "nav-deviations",
      label: t("app.nav.deviations"),
      icon: "flag",
      pages: ["deviations"],
    },
    {
      href: "/admin/import",
      testId: "nav-admin-import",
      label: t("app.nav.adminImport"),
      icon: "upload",
      pages: ["adminImport"],
    },
  ];
  const visible = isAdmin(user) ? items : items.filter((item) => item.href !== "/admin/import");
  return (
    <nav className="main-nav" aria-label={t("app.navLabel")} data-testid="main-nav">
      {visible.map((item) => (
        <AppLink
          key={item.href}
          href={item.href}
          className="nav-link"
          data-testid={item.testId}
          {...(item.pages.includes(route.page) ? { ariaCurrent: "page" as const } : {})}
          onNavigate={onNavigate}
        >
          <Icon name={item.icon} />
          <span>{item.label}</span>
        </AppLink>
      ))}
    </nav>
  );
}

/** Navigation, account controls, and page container for authenticated Forseti views. */
export function AppShell({
  user,
  route,
  visit,
  theme,
  onToggleTheme,
  onNavigate,
  onLogout,
  children,
}: {
  readonly user: UserView;
  readonly route: AppRoute;
  readonly visit: number;
  readonly theme: Theme;
  readonly onToggleTheme: () => void;
  readonly onNavigate: (path: string) => void;
  readonly onLogout: () => void;
  readonly children: ReactNode;
}): ReactNode {
  const { t } = useTranslation();
  const mainRef = useRef<HTMLElement | null>(null);

  // A route change is no page load, so the focus moves to the new content (WEB-A11Y-005).
  useEffect(() => {
    if (visit > 0) {
      mainRef.current?.focus({ preventScroll: true });
    }
  }, [visit]);

  return (
    <div className="shell">
      <a href="#main-content" className="skip-link">
        {t("app.skipToContent")}
      </a>
      <header className="rail">
        <AppLink
          href="/guardrails"
          className="brand"
          data-testid="brand-link"
          onNavigate={onNavigate}
        >
          <Logo />
          <span>{t("app.brand")}</span>
        </AppLink>
        <MainNav user={user} route={route} onNavigate={onNavigate} />
        <div className="account">
          <p className="account-name" data-testid="current-user">
            {user.display_name}
          </p>
          <button
            type="button"
            className="quiet"
            data-testid="theme-toggle"
            onClick={onToggleTheme}
          >
            <Icon name={theme === "dark" ? "sun" : "moon"} />
            <span className="account-label">
              {theme === "dark" ? t("app.themeLight") : t("app.themeDark")}
            </span>
          </button>
          <button type="button" className="quiet" data-testid="nav-logout" onClick={onLogout}>
            <Icon name="signOut" />
            <span className="account-label">{t("app.logout")}</span>
          </button>
        </div>
      </header>
      <main id="main-content" className="content" ref={mainRef} tabIndex={-1}>
        {children}
      </main>
    </div>
  );
}
