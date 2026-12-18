# Studio setup

Read by every video skill. Edit it to match your machine and habits.

## Folders
- Raw footage: `Assets/` (never modified by the skills; git-ignored)
- Working projects: `Projects/<slug>/` (script.json, shots.json, video.json, music/). Created by `/start`.
- Finished renders: `Output/<project>-<ratio>-v<N>.mp4` (bump N, never overwrite); tests in `Output/_tests/`
- Brand kits: `brands/<brand>/BRAND.md`
- Taste: `taste/<name>.md`, your own file (git-ignored, so it stays on your machine). Until you have one, the skills use the starter taste in `skills/taste/starter.md`.

## Environment
- Tools and engine: `node skills/video-kit/scripts/tools.mjs check`. Per-machine state lives in `~/.video-studio`.
- Engine: Remotion (default), HyperFrames if Remotion is not available.
- whisper.cpp (captions from speech): `whisper-cli -m $WHISPER_MODEL -f audio.wav -ojf` (16 kHz mono wav).

## Delivery defaults
- H.264 + AAC 48 kHz, 30 fps, bt709, -14 LUFS / -1 dBTP
- 9:16 1080x1920 for Reels/TikTok/Shorts, 4:5 1080x1350 for feeds, 16:9 1920x1080 for web/YouTube

## Known gotchas
- If the folder is in iCloud Drive, keep `node_modules` in a `*.nosync` folder and symlink it.
