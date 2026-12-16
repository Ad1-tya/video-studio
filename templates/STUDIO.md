# Studio setup

Read by every video skill. Keep it factual.

## Folders
- Raw footage: `Assets/` (never modify)
- Working projects: `Projects/<slug>/` (one per video; storyboard.md and build scripts live here)
- Finished renders: `Output/<project>-<ratio>-v<N>.mp4` (bump N, never overwrite); tests in `Output/_tests/`
- Brand kits: `brands/<brand>/BRAND.md`
- Taste: `taste/<name>.md` (default: <name>; until it exists, `taste/starter.md`)
- Music downloads: `Projects/<slug>/music/`

## Environment
- Run before every shell command: `<e.g. source Tools/env.sh>`
- ffmpeg: `<path>`  whisper.cpp model(s): `<path>`  Remotion project: `<path>`  HyperFrames: `npx hyperframes@<ver>`

## Delivery defaults
- H.264 + AAC, 30 fps, bt709
- Default ratio(s): 9:16 1080x1920 / 4:5 1080x1350 / 16:9 1920x1080
- Loudness: -14 LUFS, -1 dBTP

## Known gotchas
- 
