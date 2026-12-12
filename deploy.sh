#!/usr/bin/env bash
# Build and upload to the live VPS. Usage: ./deploy.sh server|client|clientweb|all
set -euo pipefail

VPS="root@72.61.226.71"
DIR="/var/www/pos_billing_erp"
ROOT="$(cd "$(dirname "$0")" && pwd)"

deploy() {
  local app="$1"
  echo "==> $app: build"
  (cd "$ROOT/$app" && npm run build)
  echo "==> $app: upload to $VPS:$DIR/$app"
  scp -r "$ROOT/$app/dist" "$VPS:$DIR/$app"
  if [ "$app" = "server" ]; then
    echo "==> server: restart pm2"
    ssh "$VPS" "pm2 restart pos_server"
  fi
  echo "==> $app: done"
}

case "${1:-}" in
  server|client|clientweb) apps=("$1") ;;
  all) apps=(server client clientweb) ;;
  *) echo "Usage: ./deploy.sh server|client|clientweb|all"; exit 1 ;;
esac

# Live server: always confirm, so nothing goes up by accident.
read -r -p "Deploy ${apps[*]} to LIVE ($VPS)? [y/N] " ok
[ "$ok" = "y" ] || [ "$ok" = "Y" ] || { echo "Cancelled."; exit 0; }

for app in "${apps[@]}"; do deploy "$app"; done
