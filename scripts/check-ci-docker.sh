#!/usr/bin/env bash
# Containerized workflow lint, shellcheck, zizmor, and secret scanning (CI-008).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "${ROOT}"

CI_LINT_IMAGE="ghcr.io/pirlruc/ci-lint@sha256:2794301842c92ac6c63b75bdae7ca4f833f4cc4d20ca28b23664bf0414af38b3"
KICS_IMAGE="checkmarx/kics@sha256:8e8a29583e0185388ca0f5b934a322d9626d1f919c843e1a67b0a50b08e9c69e"

docker run --rm -v "${ROOT}:/work" -w /work "${CI_LINT_IMAGE}" sh -eu -c '
  actionlint
  shellcheck scripts/*.sh e2e/*.sh
  zizmor --offline .github/workflows
  gitleaks dir --no-banner --redact --verbose .
  semgrep scan --metrics=off --quiet --error --config p/default --config p/typescript \
    --config p/react --config p/dockerfile --config p/github-actions \
    src scripts e2e compose.e2e.yaml .github/workflows
'

# The same scan as the container-iac job. Submodules and dependencies are not in a CI checkout.
docker run --rm -v "${ROOT}:/src:ro" "${KICS_IMAGE}" /app/bin/kics scan -p /src -o /tmp --fail-on high,medium --no-progress \
	-e /src/node_modules -e /src/docs/guardrails -e /src/.github/scaffold
