# Source before any video command:  source scripts/env.sh
# Puts the right ffmpeg, Node 22 and Python 3.12 first and sets whisper model paths. Affects only this shell.
STUDIO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")/.." && pwd)"
export STUDIO_ROOT
if [ -d /opt/homebrew ]; then BREW=/opt/homebrew; elif [ -d /usr/local/Homebrew ]; then BREW=/usr/local; else BREW=""; fi
if [ -n "$BREW" ]; then
  export PATH="$BREW/opt/ffmpeg-full/bin:$BREW/opt/node@22/bin:$BREW/opt/python@3.12/libexec/bin:$BREW/bin:$PATH"
fi
export WHISPER_MODEL="$STUDIO_ROOT/Tools/whisper-models/ggml-base.en.bin"                  # fast, English only
export WHISPER_MODEL_MULTI="$STUDIO_ROOT/Tools/whisper-models/ggml-large-v3-turbo-q5_0.bin"  # accurate, 99 languages
# Remotion: use the installed Chrome if its bundled browser crashes on your machine
if [ -z "${REMOTION_CHROME:-}" ] && [ -x "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" ]; then
  export REMOTION_CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
fi
[ -f "$STUDIO_ROOT/scripts/env.local.sh" ] && . "$STUDIO_ROOT/scripts/env.local.sh"
true
