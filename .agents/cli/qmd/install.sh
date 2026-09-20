#!/usr/bin/env bash
# Install only the locked project runtime; qmd's index and models are untouched.
set -uo pipefail
TTRPG_ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../../.." && pwd -P)"
export TTRPG_ROOT
unset TTRPG_ENV_DUMP
# shellcheck disable=SC1091
source "$TTRPG_ROOT/.agents/env.sh"
export npm_config_logs_dir="$npm_config_cache/_logs"
exec npm ci --prefix "$TTRPG_CLI_DIR/qmd" --no-audit --no-fund
