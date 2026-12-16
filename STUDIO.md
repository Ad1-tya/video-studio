# Studio setup

Read by every video skill. Edit it to match your machine and habits.

## Folders
- Raw footage: `Assets/` (never modified by the skills; git-ignored)
- Working projects: `Projects/<slug>/` (storyboard.md, music/, build scripts). Start one with `scripts/new-project.sh <slug>`.
- Finished renders: `Output/<project>-<ratio>-v<N>.mp4` (bump N, never overwrite); tests in `Output/_tests/`
- Brand kits: `brands/<brand>/BRAND.md`
- Taste: `taste/<name>.md`, your own file (git-ignored, so it stays on your machine). Until you have one, the skills use `taste/starter.md`.

## Environment
- Run `source scripts/env.sh` before every shell command.
- Remotion starter: `templates/remotion-starter` (node_modules shared with new projects).
- whisper.cpp: `whisper-cli -m $WHISPER_MODEL -f audio.wav -ojf` (16 kHz mono wav; `$WHISPER_MODEL_MULTI` for non-English).

## Delivery defaults
- H.264 + AAC 48 kHz, 30 fps, bt709, -14 LUFS / -1 dBTP
- 9:16 1080x1920 for Reels/TikTok/Shorts, 4:5 1080x1350 for feeds, 16:9 1920x1080 for web/YouTube

## Known gotchas
- Remotion's bundled browser can crash on macOS: `scripts/env.sh` sets `REMOTION_CHROME` to installed Chrome.
- Remotion can capture blank frames with several tabs: final renders with `--concurrency=1`, then `/review`.
- If the folder is in iCloud Drive, keep `node_modules` in a `*.nosync` folder and symlink it.
