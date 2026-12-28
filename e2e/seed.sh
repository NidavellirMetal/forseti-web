#!/usr/bin/env bash
# Create the test admin and load synthetic data into the running stack.
# docker compose finds the stack through COMPOSE_FILE and COMPOSE_PROJECT_NAME.
set -euo pipefail

docker compose exec -T api forseti create-admin \
	--username admin --display-name "E2E Admin" --password "${FORSETI_E2E_PASS:?}"
# The local parity script passes a container, because a workstation can have an older Node.
${E2E_NODE:-node} e2e/seed-e2e.mjs
