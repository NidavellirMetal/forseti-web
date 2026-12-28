import { test } from "@playwright/test";

import { SESSION_FILE, signIn } from "./sign-in.ts";

// The API limits sign-ins per minute, so the tests and the axe check of CI share this session.
test("sign in through the form and save the session", async ({ page }) => {
  await page.goto("/login");
  await signIn(page);
  await page.context().storageState({ path: SESSION_FILE });
});
