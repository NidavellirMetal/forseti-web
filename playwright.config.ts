import { defineConfig } from "@playwright/test";

import { SESSION_FILE } from "./e2e/sign-in.ts";

export default defineConfig({
  testDir: "./e2e",
  timeout: 30_000,
  retries: process.env.CI === "true" ? 1 : 0,
  use: {
    baseURL: process.env.BASE_URL ?? "http://127.0.0.1:8090",
    headless: true,
  },
  projects: [
    { name: "session", testMatch: /session\.setup\.ts$/u },
    {
      name: "browser",
      testMatch: /\.spec\.ts$/u,
      dependencies: ["session"],
      use: { storageState: SESSION_FILE },
    },
  ],
});
