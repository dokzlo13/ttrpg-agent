#!/usr/bin/env bash
# The manifest owns the repository, pin and build. Keep install logs off MCP stdout.
set -euo pipefail
PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
exec "$PROJECT_ROOT/.agents/harness" vendor sync foundry-vtt-mcp >&2
