#!/usr/bin/env bash
set -euo pipefail

CLI_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$CLI_DIR/../../.." && pwd)"

# `npm ci` below must not leak into the user's ~/.npm. When this script is run
# outside the env contract (i.e. not via .agents/bin/foundry-mcp), apply it.
if [ -z "${TTRPG_ROOT:-}" ]; then
  export TTRPG_ROOT="$PROJECT_ROOT"
  # shellcheck disable=SC1091
  source "$PROJECT_ROOT/.agents/env.sh"
fi

UPSTREAM_DIR="${FOUNDRY_MCP_UPSTREAM_DIR:-$PROJECT_ROOT/.cache/vendor/foundry-vtt-mcp}"
# Fallback pin, used only when this script is run directly. The AUTHORITATIVE
# pin is the [[vendor]] block for foundry-vtt-mcp in .agents/manifest.toml —
# move it with `.agents/harness vendor update foundry-vtt-mcp <ref>` and keep
# the two in sync (`.agents/harness vendor status` compares them).
UPSTREAM_REF="${FOUNDRY_MCP_REF:-66a764fb0837e437e955bf2746ccda307f84d61c}"
REPOSITORY="https://github.com/TheStranjer/foundry-vtt-mcp.git"

if [[ ! -d "$UPSTREAM_DIR/.git" ]]; then
  if [[ -e "$UPSTREAM_DIR" ]] && [[ ! -d "$UPSTREAM_DIR" || -n "$(ls -A "$UPSTREAM_DIR")" ]]; then
    printf '[foundry-vtt-mcp] Refusing to replace non-empty upstream destination.\n' >&2
    exit 1
  fi
  mkdir -p "$(dirname "$UPSTREAM_DIR")"
  git clone "$REPOSITORY" "$UPSTREAM_DIR"
fi

if [[ -n "$(git -C "$UPSTREAM_DIR" status --porcelain)" ]]; then
  printf '[foundry-vtt-mcp] Refusing to update modified upstream checkout.\n' >&2
  exit 1
fi
git -C "$UPSTREAM_DIR" fetch --quiet origin "$UPSTREAM_REF"
git -C "$UPSTREAM_DIR" checkout --quiet --detach FETCH_HEAD

(
  cd "$UPSTREAM_DIR"
  npm ci
  npm run build
  # Build tools are not needed by the running stdio server.
  npm prune --omit=dev --audit=false --no-save
  # Keep the upstream source/lock untouched while replacing vulnerable ws
  # 8.18.x with a tested, API-compatible runtime. Apply AFTER prune, which
  # restores locked versions. Keep lockfile reads enabled to avoid updating
  # unrelated dependencies. SDK 1.x requires an upstream TypeScript migration.
  npm install --no-save --omit=dev --ignore-scripts ws@8.21.3
)

printf '[foundry-vtt-mcp] Installed upstream revision %s\n' "$(git -C "$UPSTREAM_DIR" rev-parse HEAD)" >&2
