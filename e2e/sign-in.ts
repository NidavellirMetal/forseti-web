import { expect, type Page } from "@playwright/test";

/** Session that the setup saves. No test may sign it out, because the others still use it. */
export const SESSION_FILE = ".auth/session.json";

/** State of a browser that nobody has signed in with. */
export const NO_SESSION = { cookies: [], origins: [] };

/** Fill in the login form that is on the page. */
export async function signIn(page: Page): Promise<void> {
  await page.getByTestId("login-username").fill(process.env.FORSETI_E2E_USER ?? "admin");
  await page.getByTestId("login-password").fill(process.env.FORSETI_E2E_PASS ?? "");
  await page.getByTestId("login-submit").click();
  await expect(page.getByTestId("login-heading")).toBeHidden();
}
