#!/usr/bin/env bash
# Keep Pi's user settings, login and session store separate from ~/.pi/agent.
# This persistent agent directory does not isolate the process from the host.
set -uo pipefail

PROJECT_ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd -P)" || exit 1
export PI_CODING_AGENT_DIR="$PROJECT_ROOT/.pi-home"
mkdir -p "$PI_CODING_AGENT_DIR" || exit 1

exec "$PROJECT_ROOT/.agents/bin/pi" "$@"
