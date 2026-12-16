#!/usr/bin/env bash
# Checks that every tool the skills use is installed. Safe to run any time.
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; . "$ROOT/scripts/env.sh"
ok=0; bad=0
check() { if eval "$2" >/dev/null 2>&1; then printf '  \033[32mok\033[0m   %s\n' "$1"; ok=$((ok+1)); else printf '  \033[31mmissing\033[0m %s  (%s)\n' "$1" "$3"; bad=$((bad+1)); fi; }
echo "video-studio doctor"
check "ffmpeg"                 "command -v ffmpeg"                         "brew install ffmpeg-full"
check "ffmpeg drawtext"        "ffmpeg -hide_banner -filters | grep -q drawtext"  "needs a build with freetype: brew install ffmpeg-full"
check "ffmpeg subtitles"       "ffmpeg -hide_banner -filters | grep -q subtitles" "needs libass: brew install ffmpeg-full"
check "ffprobe"                "command -v ffprobe"                        "comes with ffmpeg"
check "whisper-cli"            "command -v whisper-cli"                    "brew install whisper-cpp"
check "whisper model (en)"     "test -f \"\$WHISPER_MODEL\""               "./scripts/setup.sh"
check "node >= 22"             "node -e 'process.exit(+process.versions.node.split(\".\")[0]>=22?0:1)'" "brew install node@22"
check "python >= 3.10"         "python3 -c 'import sys; sys.exit(sys.version_info<(3,10))'" "brew install python@3.12"
check "yt-dlp"                 "command -v yt-dlp"                         "brew install yt-dlp"
check "Remotion starter deps"  "test -d \"$ROOT/templates/remotion-starter/node_modules\"" "cd templates/remotion-starter && npm install"
check "studio skills"          "test -f \"$ROOT/.claude/skills/storyboard/SKILL.md\""  "./scripts/setup.sh (links skills/ into .claude/skills)"
check "STUDIO.md"              "test -f \"$ROOT/STUDIO.md\""               "cp templates/STUDIO.md STUDIO.md"
echo "  free disk: $(df -h "$ROOT" | awk 'NR==2{print $4}')"
echo "$ok ok, $bad missing"; [ $bad = 0 ]
