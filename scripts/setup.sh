#!/usr/bin/env bash
# One-time setup. macOS with Homebrew is the tested path; on Linux install the same tools with your package manager.
#   ./scripts/setup.sh            core tools + English whisper model + Remotion starter
#   ./scripts/setup.sh --full     also the multilingual whisper model (~550 MB) and community motion skills
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; cd "$ROOT"
FULL=0; [ "${1:-}" = "--full" ] && FULL=1
say() { printf '\n\033[1m%s\033[0m\n' "$*"; }

if [ "$(uname)" = "Darwin" ]; then
  command -v brew >/dev/null || { echo "Install Homebrew first: https://brew.sh"; exit 1; }
  say "Installing tools with Homebrew"
  brew install ffmpeg-full whisper-cpp node@22 python@3.12 yt-dlp || brew install ffmpeg whisper-cpp node@22 python@3.12 yt-dlp
else
  say "Not macOS: install these yourself, then re-run with SKIP_TOOLS=1"
  echo "  ffmpeg (with libass, freetype), whisper.cpp (whisper-cli), node >= 22.19, python >= 3.10, yt-dlp"
  [ "${SKIP_TOOLS:-0}" = "1" ] || exit 1
fi

. "$ROOT/scripts/env.sh"

say "Downloading whisper models into Tools/whisper-models"
mkdir -p Tools/whisper-models
HF=https://huggingface.co/ggerganov/whisper.cpp/resolve/main
[ -f "$WHISPER_MODEL" ] || curl -L --fail -o "$WHISPER_MODEL" "$HF/ggml-base.en.bin"
if [ $FULL = 1 ] && [ ! -f "$WHISPER_MODEL_MULTI" ]; then
  curl -L --fail -o "$WHISPER_MODEL_MULTI" "$HF/ggml-large-v3-turbo-q5_0.bin"
fi

say "Installing the Remotion starter's node modules"
( cd templates/remotion-starter && npm install --no-fund --no-audit )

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
