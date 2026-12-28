import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { AppLink } from "../components/AppLink.tsx";

/** Shown for an address that is no page of the app, instead of an unrelated page. */
export function NotFoundPage({
  onNavigate,
}: {
  readonly onNavigate: (path: string) => void;
}): ReactNode {
  const { t } = useTranslation();
  return (
    <section className="panel empty">
      <h1 data-testid="not-found-heading">{t("notFound.title")}</h1>
      <p className="muted">{t("notFound.body")}</p>
      <AppLink href="/guardrails" data-testid="not-found-home" onNavigate={onNavigate}>
        {t("notFound.home")}
      </AppLink>
    </section>
  );
}
