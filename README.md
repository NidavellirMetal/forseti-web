# forseti-web

Frontend Single Page Application for **Forseti** — the internal engineering guardrails catalog browser and tag-time deviation dashboard served by [`NidavellirMetal/forseti-api`](https://github.com/NidavellirMetal/forseti-api).

## Features

- **Guardrails catalog (`/guardrails`, `/guardrails/:gid`):** Debounced full-text search, live facet sidebar (`kind`, `pack`, `language`, `category`), version and deprecated filters synced with URL query parameters, cursor pagination (`APP-PAGE-001`), numeric thresholds, deviating repository links, and cross-version text history. The API supplies the link to the source of a rule, and the page shows none when the API has no source repository.
- **Repositories & tag diffs (`/repos`, `/repos/:owner/:name`):** Totals, search, and sort over all repositories, a tag report timeline per repository, and a comparison of any two tag reports (`added`, `removed`, `changed`). The address holds the open report and the compared reports, so a view can be shared.
- **Deviations dashboard (`/deviations`):** Totals and a filterable table of active deviations with **All**, **Review expired**, and **Due in 30 days** tabs plus finding-type filtering.
- **Admin import (`/admin/import`):** Trigger GitHub Release catalog fetches by tag or upload exported catalog JSON files directly. Only accounts with the `admin` role see this page.

## Development & Verification

Requires Node.js 24+ (or Docker with `node:24-slim`).

```bash
# Regenerate typed OpenAPI client from a local forseti-api checkout
# (without it, the script downloads the public release that api.lock names)
FORSETI_API_SPEC=../forseti-api/openapi.json npm run generate:api

# Run full local CI parity (lint, typecheck, 95/95 coverage, bundle budget, Docker lint, Playwright E2E, axe)
bash scripts/check-ci-local.sh
```

## Release Artifacts

Tagged releases (`vX.Y.Z`) publish a deterministic `forseti-web-dist.tar.gz` bundle accompanied by a `.sha256` checksum, Sigstore `.sigstore.json` bundle, and SPDX and CycloneDX SBOMs (`SC-SIGN-001`). A release from a public repository also has a GitHub build provenance attestation (`SC-PROV-001`). The plan of a private repository does not include it.

When this repository is private, a consumer needs a token to download a release: a fine-grained token with read access to the contents of this repository only. `forseti-api` reads it from the secret `FORSETI_WEB_READ_TOKEN` and passes it to its image build as a BuildKit secret. Never pass it as a build argument or an environment variable of an image, because both stay in the image.

## License

Proprietary — All Rights Reserved. See [`LICENSE`](LICENSE) and [`NOTICE`](NOTICE).
