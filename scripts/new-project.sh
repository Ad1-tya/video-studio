#!/usr/bin/env bash
# Start a new video project:  ./scripts/new-project.sh <slug> [remotion]
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; slug="${1:?usage: new-project.sh <slug> [remotion]}"
P="$ROOT/Projects/$slug"; [ -e "$P" ] && { echo "$P already exists"; exit 1; }
mkdir -p "$P/music"
cp "$ROOT/templates/beat-sheet.md" "$P/storyboard.md"
if [ "${2:-}" = "remotion" ]; then
  mkdir -p "$P/remotion"
  (cd "$ROOT/templates/remotion-starter" && tar --exclude node_modules -cf - .) | (cd "$P/remotion" && tar -xf -)
  ln -s "$ROOT/templates/remotion-starter/node_modules" "$P/remotion/node_modules"
fi
echo "Created $P. Next: /storyboard in Claude Code."
