# Studio v2: build contract

The shared contract for everyone building studio v2. If you're a helper agent, build only your part, stay inside your files, and follow the formats here exactly so the parts fit together. Plan: `/Users/adi/Desktop/Vid/Projects/studio-upgrade/PLAN.md`.

## Rules for everyone

- **No new runtime dependencies** in scripts beyond Node 18+ built-ins, except inside the engine projects.
- **Scripts print one short line** on success (`ok <what>: <key facts>`), or a line starting with `error:` plus exit code 1. Details go into the output file.
- **Never touch** `/Users/adi/Desktop/Vid/Assets` (read only), Half's other projects, or `~/.claude`. Work only inside your listed folders, `~/.video-studio`, `/tmp`, and `/Users/adi/Desktop/Vid/Output/studio-upgrade/`.
- **Commits:** no `Co-Authored-By` line. Commit only your own files. Never push. The director pushes.
- **Disk is tight** (about 13 GB free). Clean temp files as you go and keep test renders small.
- **No AI-slop copy:** no em dashes in on-screen text, no hype words, no periods in on-screen text.

## Layout

```
skills/
  start/                  the director (/start): SKILL.md (short), reference/ (handbook, worker briefs), ui/ (studio page)
  brand/ storyboard/ music/ inspo/ make-video/ review/ feedback/ taste/ learn-taste/   still usable on their own
  video-kit/              shared kit; not user-invocable
    SKILL.md              what's here and how to call it (user-invocable: false)
    scripts/*.mjs         Node scripts (below)
    scripts/lib/*.mjs     shared helpers: ffmpeg.mjs (resolve binary), events.mjs, paths.mjs, json.mjs
    scripts/test/         fixtures + run-tests.mjs (node --test)
    music/library.json    track catalogue (no audio files)
    remotion/             the engine project: package.json, remotion.config.ts, src/{lib,pieces,templates,custom}
    hyperframes/          fallback engine: templates/*.html + render wrapper
    pieces.md             every piece in plain words: what it is, props, which video types use it
```

**Installed paths:**
- `npx skills add` installs every skill folder as a sibling, for example `.claude/skills/video-kit`. Skills find the kit at `<this skill>/../video-kit`. Scripts locate themselves with `import.meta.url`.

**Per-machine state:** `~/.video-studio/` (override with `$VIDEO_STUDIO_HOME`):
- `engine/remotion/`: a copy of `video-kit/remotion/package.json`, with its `node_modules` installed once and shared by every project. The kit's `src` is used in place; see the bundling notes below.
- `tools.json`: what's installed and where (ffmpeg path, engine, whisper)
- `settings.json`: `{ engine: "remotion"|"hyperframes", company4plus: bool, ... }`
- `music/`: cached track MP3s
- `models/`: whisper models
- `bundles/`: cached Remotion bundles, keyed by kit version plus a hash of the project's custom code

## A project

A project lives at `Projects/<slug>/`, relative to where the user runs Claude.

| File | Written by | What |
|---|---|---|
| `brief.json` | studio page | what, brand, type, ratios, length_s, voice, footage, references |
| `brand.json` | brand-scout, or copied from `brands/<b>/` | existing brand format **plus** `motion_tokens` (below) |
| `directions.json` | story-writer | `[{ id, name, logline, hook, beats: [string], tone, why, risk, recommended }]` |
| `script.json` | story-writer | existing format; each beat also has `scene` (a template scene id) and `story` (one plain sentence) |
| `shots.json` | director (scene-builder fills in) | the shot list in handbook vocabulary (below) |
| `music/track.json` | music-pick | `{ id, title, artist, url, file, content_id_checked, bpm, end_hit_s, reason }` |
| `beats.json` | beats / music-fit | `{ bpm, offset_s, beats: [s], bars: [s], hits: [s], end_hit_s, duration_s }` |
| `video.json` | scene-builder | everything the engine needs (below) |
| `public/` | assets | images, screenshots, logos, fonts, audio, cut-outs, used by the engine as its public dir |
| `events.jsonl` | everyone, via `events.mjs` | progress for the studio page |
| `state.json` | director | `{ step, choices: {...}, files: {...}, updated }` |
| `timeline.json` | `events.mjs` | `[{ step, who: "claude"\|"user", start, end, tokens? }]` |
| `out/` | render | `preview-v<N>.mp4`, `final-<ratio>-v<N>.mp4`, segments/ |
| `checks.json` | checks | the results of the checks script |

**`motion_tokens`** (in `brand.json`; brand-scout derives them, using the handbook's personality table):
```json
{ "personality": ["calm","premium"],
  "ease": { "enter": [0.16,1,0.3,1], "exit": [0.7,0,0.84,0], "move": [0.65,0,0.35,1] },
  "spring": { "damping": 18, "stiffness": 140 },
  "dur_ms": { "micro": 150, "base": 450, "slow": 750, "hero": 1100 },
  "distance_px": 40, "stagger_ms": 60, "overshoot": 0,
  "cut_pace_s": [1.5, 3], "transition": "wipe-linear", "transitions_ok": ["push","object","cut"],
  "type_reveal": "mask-up", "texture": "none", "shapes": ["brand/shapes/arc.svg"], "dont": ["glitch","crossfade"] }
```

**`shots.json`** (the director's shot list; the scene-builder turns it into `video.json`):
```json
{ "fps": 30, "ratio": "16x9", "template": "launch",
  "shots": [ { "id": 3, "scene": "device", "beats": 8, "text": "Legal research for Nepali lawyers",
               "media": "public/firad.png", "props": { "device": "laptop", "bg": "secondary" },
               "in": { "type": "match-cut", "on": "laptop-screen", "ms": 600 },
               "type": { "reveal": "word-stagger", "stagger_ms": 60 }, "camera": { "push": 1.045 },
               "sound": ["tap@in"], "note": "screen fills as the background snaps to indigo" } ] }
```

**`video.json`** (the engine's input; complete and self-contained; times are in frames):
```json
{ "fps": 30, "width": 1920, "height": 1080, "duration": 900,
  "brand": { ...brand.json incl. motion_tokens, file paths relative to public/ },
  "template": "launch",
  "scenes": [ { "id": 3, "scene": "device", "from": 243, "dur": 100, "props": {...},
                "in": { "type": "match-cut", "dur": 18, "props": {} }, "type": {...}, "camera": {...} } ],
  "audio": { "src": "mix.wav" },
  "sfx": [ { "t": 243, "kind": "tap" } ],
  "quality": "preview" }
```
`scenes[].props` are exactly the props of the scene component named by `scene`. Unknown keys are ignored. Every scene must render with only `brand` plus its props.

## Scripts (`skills/video-kit/scripts`)

Call them as `node <kit>/scripts/<name>.mjs …`.

| Script | Args | Output | Notes |
|---|---|---|---|
| `tools.mjs` | `check` \| `install [--need captions,footage,refs]` \| `which ffmpeg` | `~/.video-studio/tools.json` | Engine npm install into `~/.video-studio/engine/remotion`. ffmpeg order: `$FFMPEG_PATH`, system `ffmpeg` with the needed filters, Remotion's bundled ffmpeg, `ffmpeg-static` installed into `~/.video-studio/ffmpeg`. Homebrew only as a printed command. |
| `events.mjs` | `emit <project> <step> <kind> "<msg>" [--pct n] [--eta s]`; `start <project> <step> [--who user]`; `end <project> <step>` | `events.jsonl`, `timeline.json` | `kind`: start, progress, done, error, wait, ask. Also exports `emit()` for other scripts. |
| `beats.mjs` | `<audio> --out beats.json` | `beats.json` | onset autocorrelation and phase fit (port of Preamb `beats.py`/`grid.py`), pure JS over ffmpeg-decoded PCM |
| `music-pick.mjs` | `--type launch --length 30 --mood funky,groovy --brand preamb [--exclude id,id]` | `music/track.json` (+ 3 alternatives) | library first; records use per brand in `~/.video-studio/music/used.json` |
| `music-fetch.mjs` | `<track id> --project dir` | cached MP3 + copy in `P/music/` (only the mix goes into `public/`) | downloads once to `~/.video-studio/music/` |
| `music-fit.mjs` | `<track.json> --length 30 --out public/music.wav [--beats beats.json]` | fitted WAV + updated `beats.json` | splice on bar lines, cut out the middle, `atempo` within ±8 %, the track's own ending on the end hit, 12 ms crossfade on the downbeat |
| `mix.mjs` | `--music public/music.wav --sfx sfx.json [--voice voice.wav] --out public/mix.wav` | `mix.wav` | Built-in SFX: synthesised taps, ticks, pops and soft whooshes, so no files are needed. Voice ducking. Two-pass loudness to -14 LUFS, -1 dBTP. Writes `credits.txt`. |
| `assets.mjs` | `<project>` | `public/*`, `assets.json` | probe and resize large images (max 2400 px), webp/heic to png, list sizes |
| `render.mjs` | `<project> [--quality preview\|final] [--scenes 3,4] [--ratio 16x9]` | `out/*.mp4` | Remotion with a cached bundle. Concurrency from a one-time benchmark stored in `tools.json`. Scene segments are cached by a hash of their props, re-rendered only when changed, then concatenated, with audio muxed last. Preview: 720p, crf 26. Final: full size, crf 17. Emits progress events with a percentage. |
| `checks.mjs` | `<video> [--expect-duration 30] [--expect-size 1920x1080] --out checks.json` | `checks.json`, `contact.jpg` | blackdetect, frozen stretches, single-frame glitches, audio present, loudness, specs, contact sheet (1 frame per second) |
| `matte.mjs` | `<video> --out public/presenter.webm` | alpha cut-out | macOS: Apple Vision person segmentation (port of `ep1-counsellors/segment.swift`, compiled once into `~/.video-studio/bin`). Elsewhere: an `error:` line, so the template falls back to a framed presenter. |
| `transcribe.mjs` | `<audio> --out words.json [--lang en]` | word timings | whisper.cpp if present; otherwise an `error:` with the install hint |

**Tests:** `node skills/video-kit/scripts/test/run-tests.mjs` (plain `node --test <dir>` fails on Node 22). Fixtures are generated by the tests with ffmpeg (a click track at a known BPM, a silent file, a file with a black frame), so no binary fixtures are committed.

## The Remotion engine (`skills/video-kit/remotion`)

**Entry and props:**
- The entry is `src/index.ts`. It registers one composition, `Video`, using `calculateMetadata` from the `video.json` passed in as `--props`.
- `--public-dir` is the project's `public/`.

**`src/lib`:**
- `brand.ts`: `useBrand()` and `BrandProvider`; colour roles (`bg`, `fg`, `accent`, `secondary…`) resolved from `brand.colors[].role`; fonts loaded from the brand's files or Google CSS; `motion_tokens` with defaults.
- `motion.ts`: `ease(tokenName)`, `dur(name)` in frames, `enter()`, `exit()`, `springIn()`, `stagger(i)`, `useBeat()` (frames of beats and bars from `video.json`).
- `layout.ts`: safe areas per ratio, type scale relative to frame height.

**`src/pieces`:** small composable components, each with a short comment header listing props and the video types that use it:
- type: WordStamp, LineReveal, BigStatement, KaraokeCaptions, NumberRoll, Highlight
- objects: DropSettle, ShapeMotif
- screens: Device (laptop, phone, browser), CardFlip, ScrollPage, PushIn
- transitions: Wipe (linear, radial, iris, shape, torn), Push, MatchCut, ZoomThrough, SoftPush, MaskReveal, Morph
- people: Presenter, FaceWindow, TeamGrid
- endings: LogoBuild, EndCard
- texture: Grain (off unless `motion_tokens.texture` says so)

**`src/templates`:**
- `launch`, `feature`, `explainer`, `talking-head`, `testimonial`, `reel`.
- A template is a map of scene ids to scene components, plus a default shot-list generator, `defaultShots(script, brand, beats)`.
- Scene components compose pieces. Every scene takes `{ brand, props, dur }`.

**`src/custom/index.ts`:** an empty registry. A project can add its own scenes by pointing the bundler alias `@project` at `Projects/<slug>/custom` (`render.mjs` passes this). Only projects with custom scenes trigger a new bundle.

**Look and feel:**
- **Everything reads brand and motion tokens.** No hard-coded colours, fonts or durations, except fallbacks in `lib`.
- **The Preamb look must come out of** `brand.json` (Preamb's kit, with `texture: paper`, `shapes`: its illustrations, `transition: wipe-torn`). It must not come from Preamb-specific code.

## The HyperFrames fallback (`skills/video-kit/hyperframes`)

- It reads the same `video.json` and renders with `npx hyperframes render`.
- It covers the six templates with a smaller piece set (statement, line reveal, device, wipe, push, captions, presenter, end card).
- It uses the registry blocks where they fit.

## The director and the studio page

**The studio page:**
- `node skills/start/ui/studio.mjs serve --project P [--port] [--no-open]` runs one page for the whole video.
  - It writes `P/.studio.json {port,pid,url}` and `~/.video-studio/studio-port`.
  - It streams `events.jsonl` and `state.json` over SSE.
- `studio.mjs wait <brief|brand|script|feedback|final> --project P` exits 0 with a summary of `P/answers/<page>.json`, or 2 on timeout. An answer sent before the wait still counts.
- **Events:** `{ts, step, kind, msg, pct?, eta?, who?}`. Kinds: start, progress, done, error, wait, ask, answered, notification, clear.
- `POST /api/notify` takes a Claude Code hook payload, or `{clear:true}`.
- The old one-shot modes (`start|brand|script|feedback`) still work for the standalone skills.

**The director:** `skills/start/SKILL.md`, with worker briefs in `skills/start/workers/` and the handbook in `skills/start/reference/handbook/`.
