import { readFileSync } from "node:fs";

import { expect, test, type Page } from "@playwright/test";
import type { AxeResults } from "axe-core";

import { NO_SESSION, signIn } from "./sign-in.ts";

const AXE = readFileSync("node_modules/axe-core/axe.min.js", "utf8");
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const REPO_PAGE = "/repos/pirlruc/demo-consumer";
const PAGES = [
  "/guardrails",
  "/guardrails/PY-TEST-002",
  "/repos",
  REPO_PAGE,
  "/deviations",
  "/admin/import",
  "/no/such/page",
];
const THEMES = ["light", "dark"] as const;

/** Accessibility problems of the open page. The script runs through the debugger, as the CSP blocks tags. */
async function violations(page: Page): Promise<readonly string[]> {
  await page.evaluate(AXE);
  const results = await page.evaluate<AxeResults>(`axe.run({ runOnly: ${JSON.stringify(TAGS)} })`);
  return results.violations.map(
    (item) => `${item.id}: ${item.nodes.map((node) => node.target.join(" ")).join(", ")}`,
  );
}

for (const theme of THEMES) {
  test.describe(`${theme} theme`, () => {
    test.use({ colorScheme: theme });

    test.describe("signed out", () => {
      test.use({ storageState: NO_SESSION });

      test("the login page has no accessibility problem", async ({ page }) => {
        await page.goto("/login");
        await expect(page.getByTestId("login-username")).toBeFocused();
        expect(await violations(page)).toEqual([]);
      });
    });

    test("the report view has no accessibility problem", async ({ page }) => {
      await page.goto(`${REPO_PAGE}?report=1`);
      await expect(page.getByTestId("report-detail-table")).toBeVisible();
      expect(await violations(page)).toEqual([]);
    });

    test("every page fits a narrow screen and logs no error", async ({ page }) => {
      const problems: string[] = [];
      page.on("console", (message) => {
        if (message.type() === "error") {
          problems.push(`${page.url()} ${message.text()}`);
        }
      });
      page.on("pageerror", (error) => {
        problems.push(`${page.url()} ${error.message}`);
      });
      await page.setViewportSize({ width: 320, height: 640 });
      for (const path of PAGES) {
        await page.goto(path);
        await page.waitForLoadState("networkidle");
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        if (overflow > 0) {
          problems.push(`${path} is ${String(overflow)} px too wide`);
        }
        expect(await violations(page), path).toEqual([]);
      }
      expect(problems).toEqual([]);
    });
  });
}

test("the pages allow no inline code or style", async ({ request }) => {
  const policy = (await request.get("/guardrails")).headers()["content-security-policy"] ?? "";
  expect(policy).toContain("default-src 'self'");
  expect(policy).not.toContain("unsafe-inline");
  expect(policy).not.toContain("unsafe-eval");
});

test("an expired session leads back to the same page after sign-in", async ({ page }) => {
  await page.goto("/deviations?gid=PY-TEST-002");
  await expect(page.getByTestId("deviations-table")).toBeVisible();
  await page.context().clearCookies();
  await page.getByTestId("tab-review-due-30d").click();
  await expect(page.getByTestId("login-expired")).toBeVisible();
  await signIn(page);
  await expect(page).toHaveURL(/\/deviations\?tab=review_due_30d&gid=PY-TEST-002$/u);
  await expect(page.getByTestId("tab-review-due-30d")).toHaveAttribute("aria-selected", "true");
});

test("the filters of the catalog and the focus survive a visit to a rule", async ({ page }) => {
  await page.goto("/guardrails?q=coverage");
  await page.getByTestId("guardrail-link-PY-TEST-002").click();
  await expect(page.getByTestId("detail-gid")).toBeVisible();
  await expect(page.locator("main")).toBeFocused();
  await expect(page).toHaveTitle(/^PY-TEST-002/u);
  await page.getByTestId("detail-back").click();
  await expect(page).toHaveURL(/\/guardrails\?q=coverage$/u);
  await expect(page.getByTestId("search-input")).toHaveValue("coverage");
});
