#!/usr/bin/env bash
# Containerized workflow lint, shellcheck, zizmor, and secret scanning (CI-008).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "${ROOT}"

CI_LINT_IMAGE="ghcr.io/pirlruc/ci-lint@sha256:2794301842c92ac6c63b75bdae7ca4f833f4cc4d20ca28b23664bf0414af38b3"

docker run --rm -v "${ROOT}:/work" -w /work "${CI_LINT_IMAGE}" sh -eu -c '
  actionlint
  shellcheck scripts/*.sh e2e/*.sh
  zizmor --offline .github/workflows
  gitleaks dir --no-banner --redact --verbose .
  semgrep scan --metrics=off --quiet --error --config p/default --config p/typescript \
    --config p/react --config p/dockerfile --config p/github-actions \
    src scripts e2e compose.e2e.yaml .github/workflows
'
