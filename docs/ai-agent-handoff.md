# AI Agent Handoff

Living snapshot for the next agent. The authored backlog is [`docs/issues.yml`](issues.yml). Do not copy it here.

**Last updated:** 2026-12-28
**Last agent focus:** `FRW-OPS-001` and `FRW-WEB-004-T1`: shared workflows, guardrails 1.23.0, and the axe gate.

---

## What this repo is

Public Vite 8 / React 19 / TypeScript 6 frontend SPA (`pirlruc/forseti-web`), released as a signed tarball (`forseti-web-dist.tar.gz`) consumed by [`pirlruc/forseti-api`](https://github.com/pirlruc/forseti-api).

**Visibility rule (A1):** This repository is **public**. NEVER commit real exported guardrails catalog files, guardrail text, or rationale here. All committed fixtures use synthetic placeholder versions (`0.0.0-synthetic`, `0.0.1-synthetic`).

## Pins

- `docs/guardrails`: annotated tag `1.23.0`; `scripts/check-submodule-pins.sh` holds the commit
- `.github/scaffold`: annotated tag `1.23.0`
- `nodedevops` `1.11.0`, `commondevops` `v6.33.0`, `containerdevops` `6.27.0`; the commits are in `.github/workflows/`
- `@playwright/test` and the browser image in `ci.yml` (`playwright_image`) have the same version

## Delivery status

| Item | Status |
|------|--------|
| Initial scaffold seed (`main`, `--archetype service`) | done |
| `FRW-WEB-001` SPA, generated OpenAPI client, 95/95 tests, Playwright E2E, CI/release | done (`v0.1.0` released) |
| `FRW-WEB-002` Wave 2 UI/UX overhaul, 13 bug fixes, `api.lock` `forseti-api` `v0.2.6` | done (`v0.2.0` + `v0.2.1` + `api.lock` `v0.2.6`) |
| `FRW-WEB-003` Wave 3 fixes, e2e against the checkout build, patched dev dependencies | done (`v0.3.0`) |
| `FRW-OPS-001` Shared `node-e2e`, `node-mutation`, `node-dist`, and axe | done |
| `FRW-WEB-004` New design, request and link fixes, proprietary licence (`v0.4.0`) | in progress |

## Verification

```bash
bash scripts/check-ci-local.sh
```

## Known pitfalls

- **Host Node 22 vs Node 24 (`NODE-RUN-001`):** Local hosts running Node 22 run `npm` / `node` commands inside digest-pinned `node:24-slim` via `scripts/check-ci-local.sh` so coverage and lockfile behavior match CI.
- **TypeScript 6 + `openapi-typescript@7.13.0`:** `.npmrc` sets `legacy-peer-deps=true` (matching `moneta-web`).
- **API image digest:** `api.lock`, `e2e/Dockerfile.api`, and `compose.e2e.yaml` hold the same digest, and `src/test/hygiene.test.ts` checks it. Change all three together. To test a local API build, set `FORSETI_API_IMAGE=forseti:local`.
- **E2E serves `dist/`:** `e2e/Dockerfile.api` copies this checkout's `dist/` over the SPA inside the API image. Run `npm run build` first. The first Playwright test fails when the served page is not that build.
- **npm `overrides`:** `package.json` raises `minimatch` for `@stryker-mutator/core` and `qs` for `typed-rest-client`, because both pin vulnerable versions. Remove an override once upstream moves.
- **Pages remount on navigation:** `App` gives each visit a new key, so a page reads its filters from the URL once. Do not add effects that copy the URL into state.
- **Suppression gate reads commits:** `scripts/check_suppressions.py` compares commits with `main`. Commit before you rely on its result.
- **Playwright:** `@playwright/test` and the browser image must have the same version. Dependabot raises only the npm package, so raise `playwright_image` in `ci.yml` in the same pull request. The local script reads that value.
- **Local parity and Docker Desktop:** Docker Desktop does not share `/tmp`, so `scripts/check-ci-local.sh` keeps the pinned gate scripts in a temporary folder below `~/.cache`.
- **Interrupted mutation run:** it leaves `.stryker-tmp/`, a copy of the repository. The link check then fails on it. Remove the folder.
- **StrykerJS:** The command runner needs `ps`, which `node:24-slim` lacks. Use the Playwright image.

## Suggested next work

- `FRW-WEB-004-T2` to `T4`. See the issue list.

*Last updated: 2026-12-28 — shared Node workflows, Prettier, and axe on every page behind the login.*
