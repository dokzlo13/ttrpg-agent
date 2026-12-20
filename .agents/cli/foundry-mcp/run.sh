#!/usr/bin/env bash
set -euo pipefail

CLI_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$CLI_DIR/../../.." && pwd)"

# Delegate dotenv parsing and path isolation to the canonical entrypoint.
if [[ "${TTRPG_ROOT:-}" != "$PROJECT_ROOT" ]]; then
  exec "$PROJECT_ROOT/.agents/bin/foundry-mcp" "$@"
fi

# Defaults must match .agents/env.sh. The upstream clone is a pinned vendor
# checkout under the cache root; the credential is durable agent state under
# .agents/state/ so no cleanup scope can destroy it.
UPSTREAM_DIR="${FOUNDRY_MCP_UPSTREAM_DIR:-$PROJECT_ROOT/.cache/vendor/foundry-vtt-mcp}"
CREDENTIALS_PATH="${FOUNDRY_CREDENTIALS:-$PROJECT_ROOT/.agents/state/foundry-credentials.json}"
mkdir -p "$(dirname "$CREDENTIALS_PATH")"
PRELOAD="$CLI_DIR/preload.cjs"
BOOTSTRAP="$CLI_DIR/bootstrap.cjs"
SERVER="$UPSTREAM_DIR/build/server.js"

resolve_endpoint() {
  local host="${FOUNDRY_MCP_HOST:-auto}"
  local port="${FOUNDRY_MCP_PORT:-30000}"

  if [[ ! "$port" =~ ^[0-9]+$ ]] || (( port < 1 || port > 65535 )); then
    printf '[foundry-vtt-mcp] FOUNDRY_MCP_PORT must be a number from 1 to 65535.\n' >&2
    return 1
  fi

  if [[ "$host" == "auto" ]]; then
    if ! grep -qi microsoft /proc/sys/kernel/osrelease 2>/dev/null; then
      printf '[foundry-vtt-mcp] FOUNDRY_MCP_HOST=auto is only supported under WSL. Set a hostname or IP address.\n' >&2
      return 1
    fi
    host="$(ip route show default | awk 'NR == 1 {print $3}')"
    if [[ -z "$host" ]]; then
      printf '[foundry-vtt-mcp] Could not detect the Windows host from WSL. Set FOUNDRY_MCP_HOST explicitly.\n' >&2
      return 1
    fi
  elif [[ "$host" == *://* || "$host" == *:* || "$host" == */* ]]; then
    printf '[foundry-vtt-mcp] FOUNDRY_MCP_HOST must be auto, a hostname, or an IP address; configure the port separately.\n' >&2
    return 1
  fi

  # The upstream adapter itself supports HTTPS/WSS only.
  printf 'https://%s:%s\n' "$host" "$port"
}

FOUNDRY_MCP_RESOLVED_ENDPOINT="$(resolve_endpoint)"
export FOUNDRY_MCP_RESOLVED_ENDPOINT

if [[ "${1:-}" == "--print-endpoint" ]]; then
  printf '%s\n' "$FOUNDRY_MCP_RESOLVED_ENDPOINT"
  exit 0
fi
export FOUNDRY_MCP_UPSTREAM_DIR="$UPSTREAM_DIR"
export FOUNDRY_CREDENTIALS="$CREDENTIALS_PATH"
export FOUNDRY_MCP_ALLOW_SELF_SIGNED="${FOUNDRY_MCP_ALLOW_SELF_SIGNED:-false}"

if [[ ! -f "$SERVER" ]]; then
  "$CLI_DIR/install.sh"
fi

# Validate the active world and prepare the native upstream credential file.
node "$BOOTSTRAP"

# Quoted: NODE_OPTIONS is re-split by node, so an unquoted path containing a
# space ("/home/me/my repo/...") becomes two bogus options.
export NODE_OPTIONS="--require=\"$PRELOAD\"${NODE_OPTIONS:+ $NODE_OPTIONS}"
exec node "$SERVER"
