# Video studio: the contract

How the studio's parts fit: file formats, script arguments and where things live. The director (`/start`), its workers, the scripts and both engines all follow this file. It ships with the skills, so read it from here: `SKILLS/video-kit/ARCHITECTURE.md`.

## Paths

`npx skills add` installs every skill folder as a sibling (for example `.claude/skills/video-kit`). The director writes three absolute paths into every worker prompt, and every skill file uses them as placeholders:
- `SKILLS`: the folder that holds the skills (`<this skill>/..`). The kit is `SKILLS/video-kit`.
- `ROOT`: the folder the user runs Claude in. Brand kits live in `ROOT/brands/<slug>/`, projects in `ROOT/Projects/<slug>/`.
- `P`: the project folder, `ROOT/Projects/<slug>`.

Workers don't share the director's working folder, so never use `../..` paths in a brief. Scripts find the kit themselves (`import.meta.url`) and accept absolute project paths.

```
skills/
  start/                  the director: SKILL.md, workers/ (worker briefs), reference/ (handbook, chat mode), ui/ (studio page)
  brand/ storyboard/ music/ inspo/ make-video/ review/ feedback/ taste/ learn-taste/   still usable on their own
  video-kit/              shared kit, not user-invocable
    ARCHITECTURE.md       this file
    SKILL.md              what's here and how to call it
    scripts/*.mjs         Node scripts (below); scripts/lib/ shared helpers; scripts/test/ tests
    music/library.json    track catalogue (links and analysis, no audio)
    remotion/             the main engine: src/{lib,pieces,templates,custom}
    hyperframes/          the fallback engine: build.mjs + lib/
    pieces.md             every piece in plain words: what it is, props, which video types use it
```

## Per-machine state: `~/.video-studio/`

Override the folder with `$VIDEO_STUDIO_HOME`.

| File | What |
|---|---|
| `settings.json` | the user's step-0 answers (below). **Missing means first run.** |
| `tools.json` | what's installed and where (ffmpeg, engine, whisper, yt-dlp), plus `remotion.concurrency` from the one-time benchmark |
| `engine/remotion/` | the kit's `remotion/package.json` with its `node_modules`, installed once and shared by every project |
| `bundles/` | cached Remotion bundles, keyed by kit source plus a hash of the project's custom scenes (the newest 3 are kept) |
| `music/` | cached track MP3s, `used.json` (tracks used per brand) |
| `models/`, `bin/`, `ffmpeg/` | whisper models, compiled helpers (matte), ffmpeg-static |
| `studio-port` | the port of the running studio page, for the notification hook |
| `brands/<slug>/` | every approved brand kit (a copy of `ROOT/brands/<slug>/`), so a fresh folder knows the user's brands. The director looks here before scouting. |
| `taste/<name>.md` | a copy of the user's taste file (`/learn-taste` saves it), found when `ROOT/taste/` has none |
| `history.jsonl` | one line per final video: `{ date, brand, type, treatment, shots, output }` (`treatment` is the text of `treatment.md`, `shots` the path or the shots), read by look-scout and the director for that brand |

**`settings.json`:**
```json
{ "engine": "remotion", "company4plus": false, "mode": "studio", "asked": { "install": "2026-12-18T10:00:00Z", "licence": "2026-12-18T10:00:00Z" } }
```
- `engine`: `"remotion"` (default) or `"hyperframes"`. `render.mjs` hands everything to `render-hf.mjs` when it is `"hyperframes"`.
- `company4plus`: the user makes videos for a company of 4 or more people without a Remotion licence. `true` means `engine: "hyperframes"`.
- `mode`: `"studio"` (the page) or `"chat"`, once the user has chosen.
- `asked`: when each step-0 question was answered.
- Read and write it with `tools.mjs settings get [key]` and `tools.mjs settings set key=value ...`. Set merges, dotted keys nest (`asked.install=...`), and `true`/`false`/numbers are typed. Older files may carry other keys; leave them.

## A project: `P/`

| File | Written by | What |
|---|---|---|
| `brief.json` | studio page | what, brand, brand_source, type, ratios, length_s, voice, footage, references |
| `brand.json` | brand-scout, or copied from `ROOT/brands/<b>/` | the brand (below) plus `motion_tokens` |
| `look.md` | look-scout | style brief, at most 15 lines (always written) |
| `treatment.md` | director | the creative treatment, written before any shot: one concept derived from this brand, the bespoke hero moment, big idea, signature move, motif, 2 or 3 carries, pacing curve, borrowed real-film moves, how the taste file shapes it |
| `shots-lint.json` | shots-lint | `{ pass, problems, stats }`; the director builds only on a pass |
| `review.json` | taste-check | Claude's notes on a preview, shown on the feedback page: `{ version, pass, notes: [{ t, t2, shot, must_fix, kind: creative\|taste\|checklist\|technical, text }] }` |
| `directions.json` | story-writer | `[{ id, name, logline, hook, beats: [string], tone, why, risk, recommended: bool }]`, exactly 3, exactly one recommended |
| `script.json` | story-writer | the script (below) |
| `shots.json` | director | the shot list in handbook vocabulary (below) |
| `music/track.json` | music-pick | `{ id, title, artist, url, file, content_id_checked, bpm, end_hit_s, duration_s, reason, fit, fits, moods_matched, alternatives: [{ id, title, artist, url, bpm, duration_s, fit, moods_matched }] }` |
| `beats.json` | beats / music-fit | `{ bpm, offset_s, beats: [s], bars: [s], hits: [s], end_hit_s, duration_s }` |
| `sfx.json` | director | `[{ t_s: seconds, kind: tap\|tick\|pop\|whoosh\|hit, db?, pan? }]` for `mix.mjs` |
| `video.json` | `remotion/shots-to-video.mjs` (run by scene-builder) | everything the engine needs (below). Always regenerated from `shots.json`, never hand-patched |
| `custom/` | scene-builder | `index.ts` exporting `scenes`, plus `*.tsx`, only when no piece can do a shot |
| `public/` | assets, music-fit, mix | images, screenshots, logos, fonts, `music.wav`, `mix.wav`, cut-outs; the engine's public folder |
| `events.jsonl` | everyone, via `events.mjs` | progress for the studio page (below) |
| `timeline.json` | `events.mjs` | `[{ step, who: "claude"\|"user", start, end }]` |
| `state.json` | director, at every step | where the run is (below) |
| `answers/<page>.json` | studio page | the user's answers: brief, brand, feedback, final; `script` whenever the user edits the script on the build page (no stop) |
| `out/` | render | `preview-v<N>.mp4`, `final-<ratio>-v<N>.mp4`, `segments/`, `stills/`, `renders.jsonl`, `contact.jpg` |
| `checks.json`, `review.md` | checks, taste-check | the automatic checks; the fresh-eyes review in words |

**`script.json`** (story-writer; the Script page shows and edits it; the director turns it into `shots.json`):
```json
{ "title": "Acme launch", "slug": "acme-launch", "direction": "d2", "template": "launch", "ratio": "16x9", "length_s": 25, "voice": "text",
  "beats": [ { "id": 1, "start": 0, "end": 2.5, "scene": "statement", "story": "One plain sentence: what happens",
               "onScreen": "Say what you need", "visual": "How it looks and moves", "media": "images/start.png",
               "voice": "", "sound": "Music bed, soft key clicks" } ] }
```
`start`/`end` in seconds, back to back from 0 to `length_s`; `scene` is a scene id (`pieces.md`); `onScreen` is the exact on-screen words (`\n` for a line break); `media` is a path in `public/` or empty.

**`state.json`** (the director writes it at each step, so a context reset can carry on; the page reads `step`):
```json
{ "step": "brand", "engine": "remotion", "brand": "acme", "direction_id": "d2", "track_id": "554832",
  "files": { "brief": "brief.json", "brand": "brand.json", "script": "script.json", "video": "video.json", "preview": "out/preview-v1.mp4" },
  "choices": { "music": true },
  "updated": "2026-12-18T10:00:00Z" }
```
`step` is one of `brief`, `brand`, `script`, `preview`, `feedback`, `final`. `choices.music: false` means the user wants no music. Always set `updated`.

**Events** (`events.jsonl`, one JSON object per line):
```json
{ "ts": "2026-12-18T10:00:00.000Z", "step": "brand", "kind": "progress", "msg": "Found 6 colours", "pct": 40, "eta": 30, "who": "claude" }
```
- `kind`: start, progress, done, error, wait, ask. The page server also writes answered, notification and clear.
- `who`: `claude` (default), `user` (a user stop: the page shows it as the user's turn, not as work), `chat` (a question asked in chat; the page shows a banner).
- Older lines used `t` instead of `ts`; readers accept both (`readEvents()` in `scripts/lib/events.mjs`).
- Write events only through `events.mjs` (never by hand). Workers use step names the page maps to its steps: `brand-scout`, `directions`, `look`, `music` (brand step); `story-writer` (script step); `build`, `checks` (preview step). The director marks a user stop with `events.mjs start P <brief|brand|feedback|final> --who user` (the script is no longer a stop).

## brand.json

The brand skill's format, plus these keys the engines read:
```json
{ "name": "Acme", "url": "acme.com",
  "colors": [ { "name": "Paper", "hex": "#f4f1ea", "role": "bg" }, { "name": "Ink", "hex": "#161616", "role": "fg" }, { "name": "Violet", "hex": "#6b4eff", "role": "accent" } ],
  "roles": { "bg": "Paper", "fg": "Ink", "accent": "Violet", "secondary": "#e9e4ff", "on_dark": "Paper", "on_light": "Ink" },
  "fonts": [ { "family": "Inter", "role": "display", "weights": [400, 600], "file": "fonts/Inter.woff2", "google": false } ],
  "type_scale": [ { "name": "display", "size": 96, "weight": 600, "tracking": -0.02 } ],
  "logos": [ { "file": "logos/logo-dark.svg", "on": "light" }, { "file": "logos/logo-light.svg", "on": "dark" } ],
  "logo_build": { "h": 910, "parts": [ { "src": "logos/mark.svg", "w": 600, "keep": true }, { "src": "logos/word.svg", "w": 1400 } ] },
  "devices": { "laptop": { "shape": "illustrations/laptop.svg", "screen": [120, 80, 1680, 1050], "radius": 12 } },
  "radius": 12,
  "signature_motion": "pretty ambitious closes up into preamb; paper shapes drop and settle at a 2° lean, 640 ms ease-out",
  "motion_tokens": { }, "notes": { "hide": [], "missing": [] } }
```
- `roles`: role name to a colour name or hex. Roles the engine asks for: `bg`, `fg`, `accent`, `secondary`, `on_dark`, `on_light`. Without `roles`, `colors[].role` is used, then a guess from luminance and saturation.
- `url`: shown on the end card.
- `logo_build`: the logo in parts for the LogoBuild piece; `h` is the parts' common height in their own units, `w` each part's width, `keep` the part that stays when the logo closes.
- `devices`: the brand's own device drawings; `screen` is `[x, y, w, h]` in the SVG's viewBox units. Without them, a clean frame is drawn in brand colours.
- All file paths are relative to the brand folder, and so to `P/public/`: `assets.mjs P` copies the brand folder's files there with the same paths.
- `signature_motion`: the site's own signature animation in a sentence or two (loaders, hero, hover, `@keyframes`, GSAP/Framer configs), with timings. The first candidate for the video's signature move.
- `wordmark`: `{ text, font, weight, style }` when the logo is the name set in type; `logos` then lists only real files (or none).
- `images`: product screenshots (`[{ file, label }]` or paths).
- `notes.hide`: screenshots showing test or personal data, for the assets script to blur or relabel. `notes.missing`: what brand-scout looked for and didn't find.

**`motion_tokens`** (brand-scout derives them with `SKILLS/start/reference/handbook/brand-motion.md`; anything missing falls back to the engine defaults):
```json
{ "personality": ["calm","premium"],
  "ease": { "enter": [0.16,1,0.3,1], "exit": [0.7,0,0.84,0], "move": [0.65,0,0.35,1], "drop": [0.3,0,0.2,1] },
  "spring": { "damping": 18, "stiffness": 140 },
  "dur_ms": { "micro": 150, "base": 450, "slow": 750, "hero": 1100 },
  "distance_px": 40, "stagger_ms": 60, "overshoot": 0,
  "cut_pace_s": [1.5, 3], "transition": "wipe-linear", "transitions_ok": ["push","match-cut","cut"],
  "type_reveal": "mask-up", "texture": "none", "grain": 0.06,
  "shapes": ["shapes/arc.svg"], "shape_colors": ["accent","secondary"], "tilt_deg": 0,
  "dont": ["glitch","crossfade"] }
```
- `texture`: `none`, `grain`, `paper` or `noise`. `grain` is the grain's strength (0 to 1, default 0.06), used only when texture is not `none`.
- `shapes`: the brand's own SVGs (paths in `public/`); `shape_colors`: colours (role, name or hex) shapes may take, default every brand colour that stands out against `bg`.
- `tilt_deg`: the brand's resting tilt for stamped type and cards (0 = straight).

## shots.json

The director's shot list, written after `treatment.md` and checked by `shots-lint.mjs`; `remotion/shots-to-video.mjs` turns it into `video.json`.
```json
{ "fps": 30, "ratio": "16x9", "template": "launch",
  "shots": [ { "id": 3, "scene": "device", "beats": 8, "text": "Legal research for Nepali lawyers",
               "media": "public/app.png", "props": { "device": "laptop", "bg": "secondary" },
               "in": { "type": "match-cut", "on": "laptop-screen", "ms": 600 },
               "type": { "reveal": "word-stagger", "stagger_ms": 60 }, "camera": { "push": 1.045 },
               "sound": ["tap@in"], "note": "screen fills as the background snaps to indigo",
               "carry": { "id": "laptop", "to": "screen-fill" }, "signature": true, "layout": "device-center" } ] }
```
- `start_s`/`end_s` (or `beats`) time the shot. `carry`: an object that survives the cut into this shot; it must name an object defined with a `kind` (top-level `"carry": [{ id, kind: shape|device|word|image, ... }]` or inline), e.g. `{ "id": "laptop", "to": "screen-fill" }` (see `pieces.md`). A string is the **id** of a carry object defined with a `kind` (hold it through the shot); a transition name such as `"match-cut"` is not a carry id: the build skips it and the lint fails it. Object-led *transitions* go in `in.type` (`match-cut`, `object`, `zoom-through`, `morph`); choreographed moves are scenes (`pile-sweep`, `screen-fill`, `drop-flip`, `team-pop`, `tagline-closeup`). A custom shot names its stock `fallback`. `signature: true` marks the shot(s) that carry the treatment's signature move; `hero: true` the one bespoke hero moment (a custom scene). Top level: `"brand": "<slug>"`, and `"series": true` only when the brief asks for a series. `layout` (optional) names the composition, for the lint; without it the lint uses scene + text position + device.
- **shots-lint** fails when more than half the shots share one reveal or one camera move, shot lengths are near-uniform (stddev under 25% of the mean), a launch of 15 s or more has fewer than 2 carries or object-led transitions, no shot is `signature`, one layout repeats more than twice in a row, or the end card holds more than 2.5 s after the later of its last element landing and the music end hit (`beats.json` `end_hit_s`), or no shot is `hero`, a carry has no kind, more than 2 shots need custom scenes, or sizes are too small (from numeric props, px at a 1080-high frame: a device's `size` (its width) under 45% of the frame width, a phone's height (2.05 x size) under 45% of the frame height, a non-text hero's `size` under 45% of the short side, `textSize`/`titleSize` under 6% of the height, a statement's `size` under 8% or its `fill` under 0.5). It exits 1 on any problem. **Originality** (against `~/.video-studio/history.jsonl`, `--history` to override): it fails when the ordered scene-and-transition sequence overlaps more than 60% (longest common subsequence over the longer list) with a video of a different brand, or reuses another brand's hero or signature shot; it notes an over-60% overlap with an earlier video of the same brand unless `series` is true.

## video.json

The engine's whole input: complete and self-contained, times in frames. Both engines read the same file.
```json
{ "fps": 30, "width": 1920, "height": 1080, "duration": 900,
  "brand": { "...": "brand.json incl. motion_tokens, file paths relative to public/" },
  "template": "launch",
  "scenes": [ { "id": 3, "scene": "device", "from": 243, "dur": 100, "props": {},
                "in": { "type": "match-cut", "dur": 18, "props": {} }, "type": {}, "camera": { "push": 1.045 } } ],
  "beats": { "beats": [0, 16, 32], "bars": [0, 64], "hits": [243] },
  "text": { "noPeriods": true },
  "audio": { "src": "mix.wav" },
  "sfx": [ { "t": 243, "kind": "tap" } ],
  "quality": "preview" }
```
- `scenes[].props` are exactly the props of the scene named by `scene` (see `pieces.md`). Unknown keys are ignored. Every scene renders with only `brand` plus its props.
- `scenes[].in`: the transition into the scene, run over its first `dur` frames while the previous scene keeps playing underneath. Types: `cut`, `color-flip`, `wipe-linear`, `wipe-radial`, `wipe-iris`, `iris`, `wipe-shape`, `wipe-torn`, `push`, `soft-push`, `match-cut`, `object`, `zoom-through`, `morph`, `mask-reveal`, `light-streak`, `whip`, `flip`, `glitch`, `over`. `over`: the new scene simply draws over the old one, which keeps playing for `dur` (the new scene's own pieces do the entrance; use it with shape wipes). HyperFrames supports `cut`, `match-cut`, `over`, `wipe-linear`, `wipe-torn`, `wipe-radial`, `iris`, `wipe-shape`, `push`, `soft-push`, `mask-reveal`, `morph`; the others are drawn as the nearest of these, with a warning in `out/hf-render.json`.
- `beats`: the music grid in frames (from `beats.json`), for pieces that move on the beat.
- `text`: on-screen text rules from the taste file. `noPeriods` drops sentence periods (decimals and addresses stay).
- `audio.src` is relative to `public/`; it is muxed after the picture.

## Scripts (`SKILLS/video-kit/scripts`)

Call them as `node SKILLS/video-kit/scripts/<name>.mjs ...`. Each has `--help`, prints one `ok <what>: <facts>` line on success (stills also list their paths, one per line), or `error: ...` and exit code 1. Unknown flags are errors in the render scripts.

| Script | Args | Output |
|---|---|---|
| `tools.mjs` | `check` \| `install [--need captions,footage,refs] [--yes]` \| `which <ffmpeg\|ffprobe\|whisper\|yt-dlp>` \| `settings get [key]` \| `settings set key=value ...` | `tools.json`, `settings.json`. `check` says `first run yes` when settings.json is missing. Install: engine npm install, ffmpeg (system with the needed filters, else ffmpeg-static), the browser. brew/winget commands are printed, never run. |
| `events.mjs` | `emit P <step> <kind> "<msg>" [--pct n] [--eta s] [--who claude\|user\|chat]`; `start P <step> [--who user]`; `end P <step>` | `events.jsonl`, `timeline.json` |
| `shots-lint.mjs` | `P` or `shots.json` | the creativity lint above; `ok shots-lint: ...` or `error: shots-lint: N problems: ...`; `shots-lint.json` |
| `music-pick.mjs` | `--type launch --length 30 --mood calm,warm [--genre funk] --brand x [--exclude ids] [--project P] [--reuse]` | `P/music/track.json`. Prints `fit 0.6, fits yes`. `fits: false` means no library track matches even one requested mood: then run music-search. Tracks that match a mood always rank above those that don't. `--genre` is a hard filter (the taste file's HARD music rules); nothing in that genre is an `error:`. |
| `music-fetch.mjs` | `<track id> --project P` | cached MP3, copy in `P/music/` |
| `beats.mjs` | `<audio> --out beats.json` | tempo, beats, bars, hits, end hit |
| `music-fit.mjs` | `<track.json> --length 30 --out P/public/music.wav [--beats beats.json]` | fitted WAV (whole bars cut, the track's own ending on the end hit, tempo within 8 %) + `beats.json` for the new timeline |
| `mix.mjs` | `--music public/music.wav --sfx sfx.json [--voice voice.wav] --out public/mix.wav` | synthesised SFX, voice ducking, -14 LUFS / -1 dBTP, `credits.txt` |
| `assets.mjs` | `P [--brand dir]` | creates `public/`, copies every file brand.json names and every sub-folder of the brand kit (from `ROOT/brands/<slug>/`, except `refs/`) into it with the same paths, shrinks images to 2400 px, webp/heic to png; `assets.json` `{ brand: { dir, copied, missing }, files }` |
| `render.mjs` | `P [--quality preview\|final] [--scenes 3,4] [--ratio 16x9] [--fresh] [--frames a-b]` | `out/preview-v<N>.mp4` or `out/final-<ratio>-v<N>.mp4`. Segments cached per scene, only changed scenes re-render. Preview 720p crf 26, final full size crf 17. Emits `render` progress. |
| | `[P] --warm` | bundle, browser and the one-time concurrency benchmark, with a built-in sample (no video.json needed). Prints `warm skipped` if the engine isn't installed yet. Silent on the page. |
| | `P --stills [--at mid,transitions] [--scenes ids]` | PNGs at each scene's middle and each transition's midpoint in `out/stills/` (cleared first), named `scene-<id>-mid.png` and `scene-<id>-in-<type>.png` (the page reads the first number as the scene). Prints the paths. |
| `render-hf.mjs` | the same arguments, plus `--out file.mp4 --keep` | HyperFrames fallback: builds HTML/GSAP from `video.json` in a temp folder and renders with the pinned `hyperframes` CLI, audio muxed last, same output names. `--warm` fetches the CLI; `--stills` uses `hyperframes snapshot`. `--frames` is Remotion only. Needs Node 22+. |
| `checks.mjs` | `<video.mp4> [--expect-duration s] [--expect-size WxH] [--static-threshold 1] --out checks.json` | black and empty frames, frozen stretches, near-static stretches (under the threshold one second apart for more than 2 s, outside the last 3 s; a slow push on a still counts), one-frame glitches, audio, loudness, specs, `contact.jpg` |
| `matte.mjs` | `<video> --out public/presenter.webm` | alpha cut-out (macOS Vision); elsewhere an `error:` and the template uses a framed presenter |
| `transcribe.mjs` | `<audio> --out words.json [--lang en]` | word timings via whisper.cpp, or an `error:` with the install hint |

Tests: `node SKILLS/video-kit/scripts/test/run-tests.mjs` (plain `node --test <dir>` fails on Node 22). Fixtures are generated with ffmpeg; no binary fixtures.

## The Remotion engine (`video-kit/remotion`)

- Entry `src/index.ts` registers one composition, `Video`, sized by `calculateMetadata` from the `video.json` passed as input props. The public folder is the project's `public/`.
- `src/lib`: `brand.ts` (`useBrand()`: colours by role or name, fonts, tokens with defaults, shapes, devices, logo build), `motion.ts` (`ease()`, `dur()`, `enter()`, `exit()`, `springIn()`, `stagger()`, `useBeat()`), `layout.ts` (safe areas and type scale per ratio), `text.ts` (the `text` rules).
- `src/pieces`: type, objects, screens, transitions, people, endings, texture. Each has a comment header with its props and the video types that use it; `pieces.md` lists them in plain words.
- `src/templates`: `launch`, `feature`, `explainer`, `talking-head`, `testimonial`, `reel`, plus shared scenes (`pile`, `statement`, `device`, `flip`, `cards`, `number`, `team`, `logo-build`, `end-card`, `quote`, `step`). Every scene takes `{ brand, props, dur, enter, spec }`. Lookup order: the project's custom scenes, the template, the shared scenes.
- `src/custom/index.ts`: an empty registry. A project adds scenes in `P/custom/index.ts`; `render.mjs` points the `@project` alias at it, and only then builds a new bundle.
- **Everything reads brand and motion tokens.** No hard-coded colours, fonts or durations outside the defaults in `lib`. A brand's look comes from its `brand.json`, never from brand-specific code.

## The HyperFrames fallback (`video-kit/hyperframes`)

Reads the same `video.json`, covers the templates with a smaller piece set (statement, line reveal, device, wipes, push, captions, presenter, end card, pile, logo build) and the transitions listed above. Used when `settings.json` says `hyperframes`, or when Remotion can't install or render.

## The studio page (`start/ui`)

- `node SKILLS/start/ui/studio.mjs serve --project P [--port n] [--no-open]`: one page for the whole video. Writes `P/.studio.json {port, pid, url}` and `~/.video-studio/studio-port`, streams `events.jsonl`, `state.json` and the project files over SSE. A second `serve` for the same project prints the running URL.
- `node SKILLS/start/ui/studio.mjs wait <brief|brand|script|feedback|final> --project P [--timeout min]`: exits 0 with a summary of `P/answers/<page>.json`, or 2 on timeout (run it again; answers are kept). An answer sent before the wait still counts. Run it in the background.
- `POST /api/notify` takes a Claude Code hook payload, or `{clear: true}`.
- The one-shot modes (`start|brand|script|feedback`) still work for the standalone skills.

## The director

`SKILLS/start/SKILL.md`, with worker briefs in `SKILLS/start/workers/` and the handbook in `SKILLS/start/reference/handbook/`.

## Changing the kit

- No runtime dependencies in scripts beyond Node 18+ built-ins (the engines have their own).
- Scripts print one short line, or `error:` and exit 1. Details go into the output file.
- Keep test renders small and clean temp files. Run the tests before committing.
- No AI-slop copy in anything a viewer sees: no em dashes, no hype words, no periods in on-screen text.
