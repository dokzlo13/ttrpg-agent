#!/usr/bin/env bash
set -euo pipefail

CLI_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$CLI_DIR/../../.." && pwd)"

if [[ ! -f "$PROJECT_ROOT/.cache/vendor/foundry-vtt-mcp/build/server.js" ]]; then
  "$CLI_DIR/install.sh"
fi

exec node "$CLI_DIR/smoke-test.mjs" "$@"
