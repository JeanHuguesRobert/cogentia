#!/usr/bin/env bash
# Cogentia #330: reproducible isolated SDK + Core P0 probe. No live callback.
set -euo pipefail
cd "$(dirname "$0")/../.."
root=$(mktemp -d "${TMPDIR:-/tmp}/cogentia-events-sdk.XXXXXX")
trap 'rm -rf "$root"' EXIT
npm install --prefix "$root" --ignore-scripts --no-audit --no-fund --fetch-retries=1 --fetch-timeout=15000 \
  @modelcontextprotocol/server@2.6.0 @modelcontextprotocol/client@2.6.0 zod@4.6.7 standardwebhooks@1.4.2 >/dev/null
COGENTIA_MCP_EVENTS_SDK_ROOT="$root" node --test \
  scripts/lib/mcp-oauth-context.test.js scripts/lib/cogentia-mcp-continuation-result.test.js
