#!/usr/bin/env bash
# Setup. Safe to run again: anything already installed or downloaded is skipped. macOS with Homebrew is the tested path; on Linux install the same tools with your package manager.
#   ./scripts/setup.sh            core tools + English whisper model + Remotion starter
#   ./scripts/setup.sh --full     also the multilingual whisper model (~550 MB) and community motion skills
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; cd "$ROOT"
FULL=0; [ "${1:-}" = "--full" ] && FULL=1
say() { printf '\n\033[1m%s\033[0m\n' "$*"; }

# Tools: installs only what's missing (the same check /start runs for people who installed just the skills).
say "Checking tools (anything already installed is skipped)"
bash "$ROOT/skills/start/tools.sh" install || { [ "${SKIP_TOOLS:-0}" = "1" ] || exit 1; }

. "$ROOT/scripts/env.sh"

if [ $FULL = 1 ] && [ ! -f "$WHISPER_MODEL_MULTI" ]; then
  say "Downloading the multilingual whisper model"
  curl -L --fail -o "$WHISPER_MODEL_MULTI" "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-large-v3-turbo-q5_0.bin"
fi

say "Installing the Remotion starter's node modules"
[ -d templates/remotion-starter/node_modules ] || ( cd templates/remotion-starter && npm install --no-fund --no-audit )

if [ $FULL = 1 ]; then
  say "Installing community motion skills (iart-ai) into .claude/skills"
  for pack in motion-design-skills kinetic-typography-skills tiktok-video-skills ad-video-skills b-roll-skills lower-thirds-skills; do
    npx --yes skills add "iart-ai/$pack" --skill '*' --agent claude-code -y --copy || echo "  skipped $pack"
  done
fi

say "Linking the studio skills into .claude/skills"
mkdir -p .claude/skills
for s in start brand storyboard music inspo make-video review feedback learn-taste taste; do
  [ -e ".claude/skills/$s" ] || ln -s "../../skills/$s" ".claude/skills/$s"
done

say "Your files"
[ -f STUDIO.md ] || cp templates/STUDIO.md STUDIO.md
mkdir -p taste
[ -n "$(ls taste | grep -v TEMPLATE.md || true)" ] || echo "  Tip: run /learn-taste after your first feedback round to create taste/<you>.md"

"$ROOT/scripts/doctor.sh"
say "Done. Open this folder in Claude Code (terminal or VS Code) and type /start"
