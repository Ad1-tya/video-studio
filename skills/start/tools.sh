#!/usr/bin/env bash
# The tools the video skills need, checked and installed. Safe to run any time: anything already installed is skipped.
#
#   bash tools.sh check      list what's there and what's missing (exit 1 if anything is missing)
#   bash tools.sh install    install only what's missing (macOS with Homebrew; prints the commands on Linux)
#   bash tools.sh env        print the line to source before video commands
#
# Works both in the full studio (uses its scripts/env.sh and Tools/) and with the skills alone
# (npx skills add), where models and settings live in ~/.video-studio (or $VIDEO_STUDIO_HOME).
set -uo pipefail
MODE="${1:-check}"
SKILL_DIR="$(cd "$(dirname "$0")" && pwd)"
STUDIO_ENV="$(cd "$SKILL_DIR/../.." 2>/dev/null && pwd)/scripts/env.sh"

if [ -f "$STUDIO_ENV" ]; then
  # Full studio: its env.sh already knows the model paths.
  ENV_FILE="$STUDIO_ENV"
  MODELS="$(cd "$SKILL_DIR/../.." && pwd)/Tools/whisper-models"
else
  HOME_DIR="${VIDEO_STUDIO_HOME:-$HOME/.video-studio}"
  ENV_FILE="$HOME_DIR/env.sh"
  MODELS="$HOME_DIR/whisper-models"
fi

write_env() {
  [ "$ENV_FILE" = "$STUDIO_ENV" ] && return
  mkdir -p "$(dirname "$ENV_FILE")"
  cat > "$ENV_FILE" <<EOF
# Written by the video skills (start/tools.sh). Source before video commands: . "$ENV_FILE"
if [ -d /opt/homebrew ]; then B=/opt/homebrew; elif [ -d /usr/local/Homebrew ]; then B=/usr/local; else B=""; fi
[ -n "\$B" ] && export PATH="\$B/opt/ffmpeg-full/bin:\$B/opt/node@22/bin:\$B/opt/python@3.12/libexec/bin:\$B/bin:\$PATH"
export WHISPER_MODEL="$MODELS/ggml-base.en.bin"
export WHISPER_MODEL_MULTI="$MODELS/ggml-large-v3-turbo-q5_0.bin"
if [ -z "\${REMOTION_CHROME:-}" ] && [ -x "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" ]; then
  export REMOTION_CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
fi
true
EOF
}

[ -f "$ENV_FILE" ] || write_env
# A model path the caller already set (e.g. a personal env.sh) wins over the default one.
PRESET_MODEL="${WHISPER_MODEL:-}"
# shellcheck disable=SC1090
. "$ENV_FILE"
[ -n "$PRESET_MODEL" ] && [ -f "$PRESET_MODEL" ] && WHISPER_MODEL="$PRESET_MODEL"
: "${WHISPER_MODEL:=$MODELS/ggml-base.en.bin}"

# name | test | brew formula (empty: not a formula)
TOOLS=(
  "ffmpeg with captions and text|ffmpeg -hide_banner -filters 2>/dev/null | grep -q drawtext && ffmpeg -hide_banner -filters 2>/dev/null | grep -q subtitles|ffmpeg-full"
  "whisper.cpp (transcripts)|command -v whisper-cli|whisper-cpp"
  "whisper English model|test -f \"$WHISPER_MODEL\"|"
  "Node 22 or newer|node -e 'process.exit(+process.versions.node.split(\".\")[0]>=22?0:1)'|node@22"
  "Python 3.10 or newer|python3 -c 'import sys; sys.exit(sys.version_info<(3,10))'|python@3.12"
  "yt-dlp (reference videos)|command -v yt-dlp|yt-dlp"
)

missing=()
check() {
  missing=()
  for t in "${TOOLS[@]}"; do
    IFS='|' read -r name test formula <<<"$t"
    if eval "$test" >/dev/null 2>&1; then printf '  ok       %s\n' "$name"; else printf '  missing  %s\n' "$name"; missing+=("$t"); fi
  done
}

case "$MODE" in
  env) echo ". \"$ENV_FILE\"" ;;
  check)
    echo "Video tools:"
    check
    echo "Before video commands: . \"$ENV_FILE\""
    if [ ${#missing[@]} -gt 0 ]; then echo "${#missing[@]} missing. Install with: bash \"$SKILL_DIR/tools.sh\" install"; exit 1; fi
    echo "All set." ;;
  install)
    check >/dev/null
    if [ ${#missing[@]} -eq 0 ]; then echo "Everything is already installed."; exit 0; fi
    formulae=()
    for t in "${missing[@]}"; do IFS='|' read -r _ _ f <<<"$t"; [ -n "$f" ] && formulae+=("$f"); done
    if [ ${#formulae[@]} -gt 0 ]; then
      if [ "$(uname)" = "Darwin" ]; then
        if ! command -v brew >/dev/null; then
          echo "Homebrew is needed first. Install it from https://brew.sh (it asks for your password), then run this again."; exit 1
        fi
        echo "Installing: ${formulae[*]}"
        brew install "${formulae[@]}" || { echo "brew install failed"; exit 1; }
      else
        echo "Install these with your package manager, then run this again: ${formulae[*]}"
        echo "  (Debian/Ubuntu: sudo apt install ffmpeg nodejs python3 yt-dlp; whisper.cpp: https://github.com/ggml-org/whisper.cpp)"
      fi
    fi
    if [ ! -f "$WHISPER_MODEL" ]; then
      echo "Downloading the English whisper model (~150 MB)"
      mkdir -p "$(dirname "$WHISPER_MODEL")"
      curl -L --fail -o "$WHISPER_MODEL" "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.en.bin" || { echo "model download failed"; exit 1; }
    fi
    write_env
    . "$ENV_FILE"
    echo; "$0" check ;;
  *) echo "usage: tools.sh check|install|env"; exit 2 ;;
esac
