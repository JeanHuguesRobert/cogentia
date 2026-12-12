#!/usr/bin/env bash
# Super Agile: qualify the canonical checkout, never build a duplicate release.
# No restart or privileged effect is performed here.
set -euo pipefail
REPO=/srv/cogentia/repos/cogentia
APP="$REPO/apps/contributive-service"
UNIT=cogentia-contributive.service
SHA="${1:-}"
MODE="${2:---verify}"
if [[ ! "$SHA" =~ ^[a-f0-9]{40}$ ]] || [[ "$MODE" != --preflight && "$MODE" != --verify ]] || (( $# > 2 )); then
  echo "Usage: upgrade-fracta2.sh <checkout SHA> [--preflight|--verify]" >&2
  exit 64
fi
test "$(git -C "$REPO" branch --show-current)" = main
test "$(git -C "$REPO" rev-parse HEAD)" = "$SHA"
test -z "$(git -C "$REPO" status --porcelain -- apps/contributive-service)"
cd "$APP"
/usr/local/bin/node --check server.mjs
/usr/local/bin/node --check public/marche.js
/usr/local/bin/node --input-type=module -e "import QRCode from 'qrcode'; if (typeof QRCode.toDataURL !== 'function') process.exit(1)"
printf 'PREFLIGHT_OK=%s\n' "$SHA"
if [[ "$MODE" == --preflight ]]; then exit 0; fi
systemctl is-active --quiet "$UNIT"
test "$(systemctl show "$UNIT" -p WorkingDirectory --value)" = "$APP"
test "$(systemctl show "$UNIT" -p MainPID --value)" -gt 0
for asset in app.js marche.js style.css; do
  local_digest="$(sha256sum "public/$asset" | cut -d' ' -f1)"
  public_digest="$(curl -fsS --max-time 10 "https://services.acorsica.org/3code/$asset" | sha256sum | cut -d' ' -f1)"
  test "$local_digest" = "$public_digest" || { echo "STATIC_MISMATCH=$asset" >&2; exit 84; }
done
curl -fsS --max-time 10 https://services.acorsica.org/3code/api/health |
  /usr/local/bin/node -e 'let s="";process.stdin.on("data",c=>s+=c);process.stdin.on("end",()=>{const j=JSON.parse(s);if(j.ok!==true||j.db!==true||j.service!=="contributive-campaigns")process.exit(1)})'
printf 'STATIC_AND_HEALTH_VERIFIED=%s\n' "$SHA"
echo 'Backend loaded revision is not proved by static hashes; use a managed restart receipt when backend code changes.'
