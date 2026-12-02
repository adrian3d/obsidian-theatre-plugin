#!/bin/sh
set -eu

HERE=$(cd "$(dirname "$0")" && pwd)
REPO=$(cd "$HERE/../../.." && pwd)
WORK=${THEATRE_SITE_WORKDIR:-$HOME/.cache/theatre-site}
VAULT="$WORK/Théâtre"
PORT=${CDP_PORT:-9223}
export CDP_PORT=$PORT

cdp() { node "$HERE/cdp.mjs" "$@"; }

start() {
  [ -f "$REPO/main.js" ] || { echo "main.js absent : lancer make build" >&2; exit 1; }
  mkdir -p "$WORK/config/obsidian"
  rm -rf "$VAULT"
  mkdir -p "$VAULT/.obsidian/plugins/theatre-writer"
  cp -r "$HERE/../demo/." "$VAULT/"
  cp "$REPO/main.js" "$REPO/manifest.json" "$REPO/styles.css" "$VAULT/.obsidian/plugins/theatre-writer/"
  echo '["theatre-writer"]' > "$VAULT/.obsidian/community-plugins.json"
  echo '{"theme":"moonstone","accentColor":"#8a4fb0"}' > "$VAULT/.obsidian/appearance.json"
  echo '{"promptDelete":false,"alwaysUpdateLinks":true,"showInlineTitle":false}' > "$VAULT/.obsidian/app.json"
  echo '{"file-explorer":true,"global-search":true,"switcher":true,"graph":true,"backlink":true,"canvas":true,"outgoing-link":true,"tag-pane":true,"properties":true,"page-preview":true,"command-palette":true,"editor-status":true,"bookmarks":true,"outline":true,"word-count":true,"file-recovery":true,"bases":true}' > "$VAULT/.obsidian/core-plugins.json"
  printf '{"vaults":{"a1b2c3d4e5f60718":{"path":"%s","ts":%s000,"open":true}}}\n' "$VAULT" "$(date +%s)" > "$WORK/config/obsidian/obsidian.json"

  setsid ${OBSIDIAN_CMD:-flatpak run --nosocket=wayland --nosocket=fallback-x11 --nosocket=x11 --env=XDG_CONFIG_HOME="$WORK/config" md.obsidian.Obsidian} \
    --user-data-dir="$WORK/config/obsidian" --ozone-platform=headless --use-angle=swiftshader \
    --enable-unsafe-swiftshader --remote-debugging-port="$PORT" > "$WORK/obsidian.log" 2>&1 &

  for _ in $(seq 60); do
    curl -s "http://127.0.0.1:$PORT/json" | grep -q 'app://' && break
    sleep 1
  done
  sleep 3
  cdp evalfile "$HERE/prepare.js"
  cdp evalfile "$HERE/helpers.js"
}

stop() {
  pkill -f "[u]ser-data-dir=$WORK/config/obsidian" || true
}

shot() {
  name=$1; shift
  cdp shot "$WORK/$name.png" "$@"
  cwebp -quiet -q 82 "$WORK/$name.png" -o "$REPO/site/img/$name.webp"
  echo "site/img/$name.webp"
}

cmd=${1:-}
[ $# -gt 0 ] && shift
case "$cmd" in
  start) start ;;
  stop) stop ;;
  helpers) cdp evalfile "$HERE/helpers.js" ;;
  eval|evalfile|key|type|click|hover) cdp "$cmd" "$@" ;;
  shot) shot "$@" ;;
  *) echo "usage : $0 start|stop|helpers|eval JS|evalfile F|key K [modifs]|type TEXTE|click SEL [bouton]|shot NOM [SEL|@x,y,l,h] [marge]" >&2; exit 1 ;;
esac
