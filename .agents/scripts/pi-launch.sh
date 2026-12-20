#!/usr/bin/env bash
# Use the canonical launcher for PATH resolution, working directory and caches.
set -uo pipefail

exec "$(dirname -- "${BASH_SOURCE[0]}")/../bin/pi" "$@"
