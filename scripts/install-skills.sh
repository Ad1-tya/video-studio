#!/usr/bin/env bash
# Optional: make the studio skills available in every folder, not only inside this repo.
# Links skills/<skill> into ~/.claude/skills. Re-run after pulling updates (links follow the repo).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
mkdir -p "$HOME/.claude/skills"
for s in start brand storyboard music inspo make-video review feedback learn-taste taste video-kit; do
  dest="$HOME/.claude/skills/$s"
  if [ -e "$dest" ] && [ ! -L "$dest" ]; then echo "skip $s: $dest exists and is not a link"; continue; fi
  ln -sfn "$ROOT/skills/$s" "$dest" && echo "linked /$s"
done
