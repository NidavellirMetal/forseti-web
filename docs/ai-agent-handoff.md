# AI Agent Handoff

Living snapshot for the next agent. The authored backlog is [`docs/issues.yml`](issues.yml). Do not copy it here.

**Last updated:** 2026-12-28
**Last agent focus:** `FRW-MOVE-001`: owner references and workflows for the private repository in `NidavellirMetal`.

---

## What this repo is

Vite 8 / React 19 / TypeScript 6 frontend SPA (`NidavellirMetal/forseti-web`), released as a signed tarball (`forseti-web-dist.tar.gz`) consumed by [`NidavellirMetal/forseti-api`](https://github.com/NidavellirMetal/forseti-api).

**License:** proprietary since `v0.4.0`. `licenses.md` in the bundle has the third-party texts (`build.license` in `vite.config.ts`).

**Visibility rule (A1):** This repository was public, and its history can be in copies. NEVER commit real exported guardrails catalog files, guardrail text, or rationale here. All committed fixtures use synthetic placeholder versions (`0.0.0-synthetic`, `0.0.1-synthetic`).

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
| `FRW-WEB-004` New design, request and link fixes, proprietary licence (`v0.4.0`) | done, signed release |
| i18next security fix and the new owner (`v0.4.1`) | done, signed release |
| `FRW-MOVE-001` Owner references and private workflows | moved. `T2` is open until the repository is private |

## Verification

```bash
bash scripts/check-ci-local.sh
```

## Known pitfalls

- **Host Node 22 vs Node 24 (`NODE-RUN-001`):** Local hosts running Node 22 run `npm` / `node` commands inside digest-pinned `node:24-slim` via `scripts/check-ci-local.sh` so coverage and lockfile behavior match CI.
- **TypeScript 6 + `openapi-typescript@7.13.0`:** `.npmrc` sets `legacy-peer-deps=true` (matching `moneta-web`).
- **API image digest:** `api.lock`, `e2e/Dockerfile.api`, and `compose.e2e.yaml` hold the same digest, and `src/test/hygiene.test.ts` checks it. Change all three together. To test a local API build, set `FORSETI_API_IMAGE=forseti:local`.
- **Private CI images:** `secrets-sast` and `supply-chain` run in private images under `ghcr.io/pirlruc`. They need the secret `GHCR_READ_TOKEN` and `container_username: pirlruc`, because the token of a repository in another account cannot read those packages.
- **API image access:** the browser tests pull the private package `ghcr.io/nidavellirmetal/forseti-api` with the token of this repository. The package must give this repository read access (package settings, Manage Actions access).
- **Private repository:** CodeQL, dependency review, SARIF uploads, and attestations follow `github.event.repository.private`. They run only while the repository is public. Semgrep, Trivy, gitleaks, and the license gate always run.
- **E2E serves `dist/`:** `e2e/Dockerfile.api` copies this checkout's `dist/` over the SPA inside the API image. Run `npm run build` first. The first Playwright test fails when the served page is not that build.
- **npm `overrides`:** `package.json` raises `minimatch` for `@stryker-mutator/core` and `qs` for `typed-rest-client`, because both pin vulnerable versions. Remove an override once upstream moves.
- **Pages remount on navigation:** `App` gives each visit a new key, so a page reads its filters from the URL once. Do not add effects that copy the URL into state.
- **Coverage of JSX files:** `src/test/coverage-map.ts` corrects the source maps for `npm run test:coverage`. Without it, Node reports the lines above the first JSX element as not run. Keep it until Node or esbuild maps the generated import correctly.
- **Sign-ins in browser tests:** the API allows 5 per minute and address, and the seed uses one. `e2e/session.setup.ts` saves one session for all tests. Only a test that signs out uses `NO_SESSION` and its own sign-in.
- **Design:** colours are variables at the top of `src/styles.css`. The policy of the API blocks inline styles, web fonts, and other hosts, and `src/test/hygiene.test.ts` checks that. `DataTable` rows become blocks in a narrow panel, through a container query.
- **Suppression gate reads commits:** `scripts/check_suppressions.py` compares commits with `main`. Commit before you rely on its result.
- **Playwright:** `@playwright/test` and the browser image must have the same version. Dependabot raises only the npm package, so raise `playwright_image` in `ci.yml` in the same pull request. The local script reads that value.
- **fast-check:** since version 5, `fc.assert` returns a promise. Write `await fc.assert(...)` in an `async` test. Without it, the test ends before the property is checked.
- **License gate and the lock file:** the gate rejects this package itself when the root entry of `package-lock.json` has `"license": "UNLICENSED"`. npm and Dependabot add that line when they write the file again. Remove it until pirlruc/commondevops#633 is released. `package.json` keeps the license. The gate does not run on a Dependabot pull request, so look for the line before a merge.
- **Local parity and Docker Desktop:** Docker Desktop does not share `/tmp`, so `scripts/check-ci-local.sh` keeps the pinned gate scripts in a temporary folder below `~/.cache`.
- **Interrupted mutation run:** it leaves `.stryker-tmp/`, a copy of the repository. The link check then fails on it. Remove the folder.
- **StrykerJS:** The command runner needs `ps`, which `node:24-slim` lacks. Use the Playwright image.

## Suggested next work

- `FRW-FIX-001` and `FRW-FIX-002`: small open tasks from the review of 2026-12-24.
- ESLint 9 has reached its end of life. Two plugins do not support ESLint 10 yet, and Dependabot ignores it until 2027-03-31.

*Last updated: 2026-12-28 — release v0.4.1. The repositories stay public until the development is finished.*
