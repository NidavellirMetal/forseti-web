#!/usr/bin/env bash
# Write one-time passwords for the browser test stack to the file in GITHUB_ENV.
# scripts/check-ci-local.sh passes a temporary file, and GitHub Actions passes its own.
set -euo pipefail

for name in POSTGRES_PASSWORD FORSETI_SESSION_SECRET FORSETI_E2E_PASS; do
	value="$(openssl rand -hex 32)"
	if [ "${GITHUB_ACTIONS:-}" = "true" ]; then
		echo "::add-mask::${value}"
	fi
	echo "${name}=${value}" >>"${GITHUB_ENV:?}"
done
