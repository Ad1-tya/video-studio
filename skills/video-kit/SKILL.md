---
name: video-kit
description: Shared scripts, music library and engines used by the video studio skills. Not meant to be called directly.
user-invocable: false
---

# video-kit

The shared toolbox behind `/start`, `/make-video`, `/review` and the other studio skills. Scripts are plain Node (18+) with no extra packages. Call them as `node <kit>/scripts/<name>.mjs ...`, where `<kit>` is this folder (a sibling of the other skills). Every script has `--help`, prints one `ok ...` line on success, or `error: ...` and exit code 1.

Per-machine state lives in `~/.video-studio` (override with `$VIDEO_STUDIO_HOME`): the shared engine install, `tools.json`, cached music, models.

## Scripts

- `tools.mjs check | install [--need captions,footage,refs] [--yes] | which ffmpeg` : see what is installed, install the engine, ffmpeg (ffmpeg-static if no full ffmpeg) and the browser for Remotion. Prints the brew or winget command for whisper.cpp and yt-dlp, never runs it.
- `events.mjs emit <project> <step> <kind> "<msg>" [--pct n] [--eta s]`, `start <project> <step> [--who user]`, `end <project> <step>` : progress lines for the studio page (`events.jsonl`, `timeline.json`).
- `beats.mjs <audio> --out beats.json` : tempo, beats, bars, hits and end hit of a track.
- `music-pick.mjs --type launch --length 30 --mood funky,groovy --brand x [--exclude ids]` : pick from `music/library.json`, write `music/track.json` plus 3 alternatives.
- `music-fetch.mjs <track id> --project dir` : download a library track once (cached), copy it to `<project>/music/<id>.mp3`.
- `music-fit.mjs <track.json> --length 30 --out public/music.wav [--beats beats.json]` : cut whole bars so the track's own ending lands at the end, crossfade 12 ms on the downbeat, tempo within 8 %. Writes the beat map for the new timeline.
- `mix.mjs --music public/music.wav --sfx sfx.json [--voice voice.wav] --out public/mix.wav` : built-in synthesised sounds (tap, tick, pop, whoosh, hit), voice ducking, -14 LUFS and -1 dBTP, `credits.txt`.
- `assets.mjs <project>` : shrink big images in `public/`, convert webp and heic to png, write `assets.json`.
- `checks.mjs <video> [--expect-duration s] [--expect-size WxH] --out checks.json` : black frames, frozen stretches, one-frame glitches, silent or missing audio, loudness, specs, `contact.jpg`.
- `render.mjs`, `matte.mjs`, `transcribe.mjs` : see `ARCHITECTURE.md`.

Tests: `node scripts/test/run-tests.mjs` (about 15 s of ffmpeg work at most).

Folders: `scripts/` code, `music/` catalogue (links and analysis only, no audio), `remotion/` and `hyperframes/` engines, `pieces.md` the piece list.
