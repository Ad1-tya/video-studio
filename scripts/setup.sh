#!/usr/bin/env bash
# Full studio setup. Safe to run again: anything already installed is skipped.
#   ./scripts/setup.sh            core tools (engine, ffmpeg, browser) and the skill links
#   ./scripts/setup.sh --full     also community motion skills (kinetic type, lower thirds, b-roll, ads)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; cd "$ROOT"
FULL=0; [ "${1:-}" = "--full" ] && FULL=1
say() { printf '\n\033[1m%s\033[0m\n' "$*"; }

say "Installing the core tools (about 400 MB, no password)"
node skills/video-kit/scripts/tools.mjs install --yes

if [ $FULL = 1 ]; then
  say "Installing community motion skills (iart-ai) into .claude/skills"
  for pack in motion-design-skills kinetic-typography-skills tiktok-video-skills ad-video-skills b-roll-skills lower-thirds-skills; do
    npx --yes skills add "iart-ai/$pack" --skill '*' --agent claude-code -y --copy || echo "  skipped $pack"
  done
fi

say "Linking the studio skills into .claude/skills"
mkdir -p .claude/skills
for s in start brand storyboard music inspo make-video review feedback learn-taste taste video-kit; do
  [ -e ".claude/skills/$s" ] || ln -s "../../skills/$s" ".claude/skills/$s"
done

say "Your files"
[ -f STUDIO.md ] || cp templates/STUDIO.md STUDIO.md
mkdir -p taste Projects Output Assets
"$ROOT/scripts/doctor.sh" || true
say "Done. Open this folder in Claude Code and type /start"
