#!/usr/bin/env bash
# Local CI parity runner for forseti-web (CI-008).
# ci-jobs: node-quality e2e container-iac docs pins secrets-sast supply-chain suppressions scaffold-verify codeql dependency-review required
# CodeQL and dependency review run only on GitHub.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "${ROOT}"

NODE_IMAGE="node:24-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202"
# The browser image has one pin, in ci.yml.
PLAYWRIGHT_IMAGE="$(sed -n 's/^ *playwright_image: *//p' .github/workflows/ci.yml)"

# Below the home folder, because Docker Desktop does not share /tmp with containers.
CACHE_DIR="${XDG_CACHE_HOME:-${HOME}/.cache}"
mkdir -p "${CACHE_DIR}"
TMP_DIR="$(mktemp -d "${CACHE_DIR}/forseti-web-ci.XXXXXX")"
trap 'rm -rf "${TMP_DIR}"' EXIT

# The shared scripts at the commits that ci.yml pins, so both run the same check (CI-034).
fetch() {
	local repo="$1" workflow="$2" ref name
	shift 2
	ref="$(sed -n "s/.*${workflow}@\([0-9a-f]\{40\}\).*/\1/p" .github/workflows/ci.yml | head -n 1)"
	for name in "$@"; do
		mkdir -p "$(dirname "${TMP_DIR}/${repo}/scripts/${name}")"
		curl -fsSL --retry 3 -o "${TMP_DIR}/${repo}/scripts/${name}" \
			"https://raw.githubusercontent.com/pirlruc/${repo}/${ref}/scripts/${name}"
	done
}
fetch nodedevops node-quality.yml check-complexity.mjs check-coverage.mjs check-strict-tsc.mjs \
	is-main.mjs e2e-stack.sh in-browser-image.sh run-command.sh \
	browser/axe.mjs browser/shared.mjs browser/package.json browser/package-lock.json
fetch containerdevops container-iac.yml check-compose-gates.sh read-thresholds.sh docker.profile.thresholds.yml
export GATES="${TMP_DIR}/nodedevops/scripts"

# A1 public repository hygiene check: zero exported catalog index references.
A1_TOKEN="guardrails""-index"
if git grep -n "${A1_TOKEN}" -- ':!docs/guardrails' ':!.github/scaffold'; then
	echo "A1 violation: banned token found in tracked files" >&2
	exit 1
fi

python3 scripts/lint-doc-links.py
python3 scripts/validate-yaml.py \
	.syft.yaml compose.e2e.yaml docs/issues.yml docs/guardrail-deviations.yml \
	docs/issues-sync-targets.yml .github/dependabot.yml .github/workflows/*.yml
python3 .github/scaffold/scripts/check-reusable-callers.py .github/workflows/*.yml
python3 scripts/check_suppressions.py --base origin/main
sh scripts/check-submodule-pins.sh
sh .github/scaffold/scripts/check-tag-format.sh .
python3 .github/scaffold/scripts/check-dependabot-from.py .
python3 .github/scaffold/scripts/check-guardrails-packs.py --root .
bash "${TMP_DIR}/containerdevops/scripts/check-compose-gates.sh" compose.e2e.yaml

# The floors come from the profile, as in CI.
threshold() {
	sed -n "s/^$1: *\([0-9]*\).*/\1/p" docs/guardrails/node/profile.thresholds.yml
}
in_node() {
	docker run --rm --memory 4g --user "$(id -u):$(id -g)" -e HOME=/tmp \
		-e "STATEMENTS=$(threshold statement_coverage)" -e "BRANCHES=$(threshold branch_coverage)" \
		-v "${ROOT}:/work" -v "${GATES}:/gates" -w /work "${NODE_IMAGE}" "$@"
}

in_node sh -euc 'npm ci --no-fund --no-audit && npm ci --no-fund --no-audit --prefix /gates/browser'

# The steps of node-quality that do not depend on each other run at the same time.
pids=()
step() {
	local name="$1"
	shift
	in_node "$@" >"${TMP_DIR}/${name}.log" 2>&1 &
	pids+=("$!:${name}")
}
finish() {
	local entry failed=0
	for entry in "${pids[@]}"; do
		if wait "${entry%%:*}"; then
			echo "ok: ${entry#*:}"
		else
			failed=1
			echo "FAILED: ${entry#*:}" >&2
			cat "${TMP_DIR}/${entry#*:}.log" >&2
		fi
	done
	pids=()
	return "${failed}"
}
step format npm run format
step lint npm run lint
step types sh -euc 'npm run typecheck && node /gates/check-strict-tsc.mjs tsconfig.json'
step test sh -euc 'rm -f coverage/lcov.info && npm run test:coverage && node /gates/check-coverage.mjs coverage/lcov.info'
finish
step complexity node /gates/check-complexity.mjs "$(threshold max_cyclomatic_complexity)"
step unused npm run knip
step translations npm run i18n
step audit npm audit --audit-level=high
step build sh -euc 'npm run build && npm run budget'
finish

bash scripts/check-ci-docker.sh

# The browser tests run against the API image in api.lock, or in FORSETI_API_IMAGE.
export WORKSPACE="${ROOT}" PLAYWRIGHT_IMAGE BASE_URL="http://127.0.0.1:8090"
export COMPOSE_FILES=compose.e2e.yaml COMPOSE_FILE=compose.e2e.yaml COMPOSE_PROJECT_NAME=forseti-e2e
export GITHUB_ENV="${TMP_DIR}/env"
bash e2e/prepare.sh
set -a
# shellcheck source=/dev/null
. "${GITHUB_ENV}"
set +a
trap 'bash "${GATES}/e2e-stack.sh" down >/dev/null 2>&1 || true; rm -rf "${TMP_DIR}"' EXIT
bash "${GATES}/e2e-stack.sh" up
export E2E_NODE="docker run --rm --network host -e BASE_URL -e FORSETI_E2E_PASS -v ${ROOT}:/work:ro -w /work ${NODE_IMAGE} node"
bash e2e/seed.sh
PASS_ENV=FORSETI_E2E_PASS COMMAND="npx --no-install playwright test --reporter=list,html" \
	bash "${GATES}/in-browser-image.sh" bash "${GATES}/run-command.sh" test_command
AXE_PAGES="$(sed -n '/axe_pages:/,/^$/{/^ *\//p;}' .github/workflows/ci.yml | xargs)" \
	STORAGE_STATE=.auth/session.json PASS_ENV="AXE_PAGES STORAGE_STATE" COMMAND="" \
	bash "${GATES}/in-browser-image.sh" node "${GATES}/browser/axe.mjs"

echo "forseti-web local CI ok"
