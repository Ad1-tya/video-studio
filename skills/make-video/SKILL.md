---
name: make-video
description: Build and render a video from an approved storyboard. Probes and transcribes footage, builds motion graphics in Remotion or HyperFrames or edits footage with ffmpeg, mixes audio, and renders versioned files. Use when the user types /make-video, approves a storyboard, or asks to cut, edit, animate or render a video.
argument-hint: "[project slug] [ratio] [draft|final]"
---

# /make-video

Never start without a storyboard the user has picked and a script they approved (`script.json` with
`"approved": true`, or a clear yes in chat). If there isn't one, run `/storyboard` first. Never build on a draft brand.

## 0. Load
- `STUDIO.md` / `CLAUDE.md`: folder layout, tool paths, environment setup (for example a `source env.sh` line that
  must run before every shell command), delivery defaults, known gotchas. Follow them exactly.
- `/taste` in **load** mode, and the brand kit if any.
- Tools: if ffmpeg, whisper.cpp or Node is missing, run `bash <skills>/start/tools.sh check` and offer
  `tools.sh install` (ask first). Source the env file it prints before every shell command.
- The beat sheet, the music beat map from `/music`, the style brief from `/inspo`.

## 1. Inputs
- `ffprobe` every source: duration, fps, resolution, rotation, audio channels. Phone footage is often stored rotated.
- **Never modify source files** (`Assets/` or equivalent). Write everything new.
- Read file names: users often write instructions in them.
- Transcribe speech with whisper.cpp (`-ojf` for word timings; a multilingual model for non-English) when cuts or
  captions depend on words.
- Check facts on screen (names, job titles, numbers) against the website or repo, not memory.

## 2. Choose the tool
| Job | Tool |
|---|---|
| Cutting real footage, audio cleanup, grain, captions burn-in | ffmpeg (filter graphs written to a script file) |
| UI animation, kinetic type, product scenes, end cards | Remotion (React) or HyperFrames (HTML/GSAP) |
| Mixed: footage + titles | Render graphics with alpha (ProRes 4444 `.mov`) and composite in ffmpeg |

Keep a build script in `Projects/<slug>/` so every version can be re-rendered.

## 3. Build in passes
1. **Animatic / rough** at low resolution: timing only. Lock the timing to the music beat map.
2. **Picture**: motion, type, transitions per the style brief and taste file. Only the brand's colours, fonts and
   shapes; flat colour unless the brand kit says `gradients: true`. Use the approved script's words exactly.
3. **Sound**: dialogue cleanup (denoise, de-ess, EQ, compress; noisier skit audio needs more), music ducking,
   sound effects. Leave untouchable audio exactly as given.
4. **Finish**: texture (e.g. grain) and any final look the taste file asks for.

Show the user a complete cut, not a plan, when the taste file says they judge by watching.

## 4. Render
- Default: H.264 (`-pix_fmt yuv420p -movflags +faststart`), AAC 48 kHz, 30 fps, tagged bt709, at the
  resolution in `STUDIO.md` (1920x1080, 1080x1920, 1080x1350).
- Name `<project>-<ratio>-v<N>.mp4`. **Bump N on every revision; never overwrite.** Tests go in `Output/_tests/`.
- Each ratio gets its own layout pass (re-frame, re-place captions); never just crop 16:9 to 9:16.
- Remotion on some machines captures blank or half-drawn frames with several tabs: final renders with
  concurrency 1 and a software GL backend, then run the blank-frame check in `/review`.
- Check free disk space before big renders.

## 5. Hand off
Run `/review` on every render before showing it to anyone. Then share the file and, in one or two lines, what
changed since the last version, and offer `/feedback` so the user can leave timestamped notes.
