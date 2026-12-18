---
name: make-video
description: Build and render a video from an approved storyboard. Probes and transcribes footage, builds motion graphics in Remotion or HyperFrames or edits footage with ffmpeg, mixes audio, and renders versioned files. Use when the user types /make-video, approves a storyboard, or asks to cut, edit, animate or render a video.
argument-hint: "[project slug] [ratio] [draft|final]"
---

# /make-video

Never start without a storyboard the user has picked and a script they approved (`script.json` with
`"approved": true`, or a clear yes in chat). If there isn't one, run `/storyboard` first. Never build on a draft brand.

## 0. Load
- `STUDIO.md` / `CLAUDE.md`: folders, delivery defaults, gotchas. `/taste` in **load** mode and the approved brand kit.
- Tools: `node <skills>/video-kit/scripts/tools.mjs check`. If something is missing, ask once, then
  `tools.mjs install` (never Homebrew unless the user asks).
- The script, the music beat map from `/music` and the style brief from `/inspo`.
- `KIT` = `<skills>/video-kit`. Pieces and ids: `KIT/pieces.md`. Contract: `KIT/ARCHITECTURE.md`.

## 1. Inputs
- `ffprobe` every source (duration, fps, resolution, rotation, audio). Never modify `Assets/`; write new files.
- Speech that drives cuts or captions: `node KIT/scripts/transcribe.mjs`. Images: `node KIT/scripts/assets.mjs <project>`.
- Check facts on screen (names, titles, numbers) against the website, not memory.

## 2. Build
1. **Shot list:** write `Projects/<slug>/shots.json` from the approved script in the handbook vocabulary
   (`start/reference/handbook/`), timed to the beat map.
2. **Scenes:** turn it into `video.json` (the scene-builder worker in `start/workers/scene-builder.md` does this).
   Only the brand's colours, fonts and `motion_tokens`; the script's words exactly; flat colour unless
   `gradients: true`.
3. **Sound:** `node KIT/scripts/mix.mjs --music public/music.wav --sfx sfx.json --out public/mix.wav` (add `--voice`).
4. **Render:** a preview first, then the final:
   ```bash
   node KIT/scripts/render.mjs Projects/<slug> --quality preview
   node KIT/scripts/render.mjs Projects/<slug> --quality final [--ratio 9x16]
   ```
   Remotion is the default engine; HyperFrames only if Remotion cannot run. Only changed scenes re-render.
   Real footage cut-only jobs can use ffmpeg directly.

Each ratio gets its own layout pass; never just crop 16:9 to 9:16.

## 4. Render
- Default: H.264 (`-pix_fmt yuv420p -movflags +faststart`), AAC 48 kHz, 30 fps, tagged bt709, at the
  resolution in `STUDIO.md` (1920x1080, 1080x1920, 1080x1350).
- Name `<project>-<ratio>-v<N>.mp4`. **Bump N on every revision; never overwrite.** Tests go in `Output/_tests/`.
- Each ratio gets its own layout pass (re-frame, re-place captions); never just crop 16:9 to 9:16.
- Check free disk space (`df -h ~`) before big renders.

## 5. Hand off
Run `/review` (`checks.mjs`) on every render before showing it to anyone. Then share the file and, in one or two lines, what
changed since the last version, and offer `/feedback` so the user can leave timestamped notes.
