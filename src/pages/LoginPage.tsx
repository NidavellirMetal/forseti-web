import { useEffect, useRef, useState, type ReactNode, type SyntheticEvent } from "react";
import { useTranslation } from "react-i18next";

import type { ForsetiApi, UserView } from "../api/client.ts";
import { ErrorAlert } from "../components/Feedback.tsx";
import { Logo } from "../components/Logo.tsx";
import { errorCodeOf } from "../state/useAsyncData.ts";

/** Username and password sign-in form for interactive Forseti sessions. */
export function LoginPage({
  api,
  sessionExpired = false,
  onAuthenticated,
}: {
  readonly api: ForsetiApi;
  readonly sessionExpired?: boolean;
  readonly onAuthenticated: (user: UserView) => void;
}): ReactNode {
  const { t } = useTranslation();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const usernameRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    usernameRef.current?.focus();
  }, []);

  async function handleSubmit(event: SyntheticEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setSubmitting(true);
    setErrorCode(null);
    try {
      const user = await api.login(username.trim(), password);
      onAuthenticated(user);
    } catch (err) {
      setErrorCode(errorCodeOf(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="login-shell">
      <section className="panel login-card">
        <Logo />
        <h1 data-testid="login-heading">{t("login.title")}</h1>
        <p className="muted">{t("login.subtitle")}</p>
        {sessionExpired ? (
          <p className="alert alert-warn" role="status" data-testid="login-expired">
            {t("login.expired")}
          </p>
        ) : null}
        <ErrorAlert errorCode={errorCode} data-testid="login-error" />
        <form className="stack" onSubmit={(e) => void handleSubmit(e)}>
          <div className="field">
            <label htmlFor="login-username">{t("login.username")}</label>
            <input
              ref={usernameRef}
              id="login-username"
              name="username"
              type="text"
              autoComplete="username"
              required
              data-testid="login-username"
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
              }}
            />
          </div>
          <div className="field">
            <label htmlFor="login-password">{t("login.password")}</label>
            <input
              id="login-password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              data-testid="login-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
              }}
            />
          </div>
          <button
            type="submit"
            className="primary"
            disabled={submitting}
            data-testid="login-submit"
          >
            {submitting ? t("login.submitting") : t("login.submit")}
          </button>
        </form>
      </section>
    </main>
  );
}
