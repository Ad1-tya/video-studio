# Optional. Only needed for your own commands outside the studio (the skills find their tools themselves).
# Puts a Homebrew ffmpeg-full first if you have one, and sets whisper model paths.
STUDIO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")/.." && pwd)"
export STUDIO_ROOT
if [ -d /opt/homebrew ]; then BREW=/opt/homebrew; elif [ -d /usr/local/Homebrew ]; then BREW=/usr/local; else BREW=""; fi
[ -n "$BREW" ] && export PATH="$BREW/opt/ffmpeg-full/bin:$BREW/bin:$PATH"
export WHISPER_MODEL="${WHISPER_MODEL:-$HOME/.video-studio/models/ggml-base.en.bin}"
[ -f "$STUDIO_ROOT/scripts/env.local.sh" ] && . "$STUDIO_ROOT/scripts/env.local.sh"
true
