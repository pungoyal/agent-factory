#!/usr/bin/env bash
# systemd instance helper: factory-role@market-scout:alpha.service -> run-role market-scout alpha
set -euo pipefail
instance="$1"
cd "$(dirname "$0")/.."
exec node src/run-role.ts "${instance%%:*}" "${instance#*:}"
