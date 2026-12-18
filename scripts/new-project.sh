#!/usr/bin/env bash
# Start a new video project:  ./scripts/new-project.sh <slug>
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; slug="${1:?usage: new-project.sh <slug>}"
P="$ROOT/Projects/$slug"; [ -e "$P" ] && { echo "$P already exists"; exit 1; }
mkdir -p "$P/music"
cp "$ROOT/templates/beat-sheet.md" "$P/storyboard.md"
echo "Created $P. Next: /start in Claude Code."
