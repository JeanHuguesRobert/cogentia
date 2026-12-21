#!/usr/bin/env bash
# Cogentia #330: reproducible isolated SDK + Core P0 probe. No live callback.
set -euo pipefail
cd "$(dirname "$0")/../.."
root=$(mktemp -d "${TMPDIR:-/tmp}/cogentia-events-sdk.XXXXXX")
trap 'rm -rf "$root"' EXIT
cp deploy/mcp-events-runtime/package*.json "$root/"
npm ci --prefix "$root" --ignore-scripts --no-audit --no-fund --fetch-retries=1 --fetch-timeout=15000 >/dev/null
COGENTIA_MCP_EVENTS_SDK_ROOT="$root" node --test \
  scripts/lib/mcp-oauth-context.test.js scripts/lib/cogentia-mcp-continuation-result.test.js scripts/lib/mcp-events-runtime.test.mjs
