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
| `treatment.md` | director | the creative treatment, written before any shot: one concept derived from this brand, the bespoke hero moment, big idea, signature move, the motif and its job in every shot, the cut plan (each cut's named transition and shared element), pacing curve, borrowed real-film moves, how the taste file shapes it |
| `shots-lint.json` | shots-lint | `{ pass, problems, stats }`; the director builds only on a pass |
| `review.json` | taste-check; statuses by the director via `events.mjs review` | Claude's review of the cut, shown on the feedback page under "Claude review" (below) |
| `directions.json` | story-writer | `[{ id, name, logline, hook, beats: [string], tone, why, risk, recommended: bool }]`, exactly 3, exactly one recommended |
| `script.json` | story-writer | the script (below) |
| `shots.json` | director | the shot list in handbook vocabulary (below) |
| `music/track.json` | music-pick; `preview` by `music-fetch --options` | `{ id, title, artist, url, file, preview, content_id_checked, bpm, end_hit_s, duration_s, reason, fit, fits, moods_matched, alternatives: [{ id, title, artist, url, preview, bpm, duration_s, fit, moods_matched }] }`. `preview` is a playable file in the project (`music/<id>.mp3`) on the pick and on every alternative, or `null` with `preview_error` when it could not be fetched |
| `beats.json` | beats / music-fit | `{ bpm, offset_s, beats: [s], bars: [s], hits: [s], end_hit_s, duration_s }` |
| `sfx.json` | director | `[{ t_s: seconds, kind: tap\|tick\|pop\|whoosh\|hit, db?, pan? }]` for `mix.mjs` |
| `video.json` | `remotion/shots-to-video.mjs` (run by the director) | everything the engine needs (below). Always regenerated from `shots.json`, never hand-patched |
| `custom/` | scene-builders | **every shot's scene**: one file per shot in `custom/scenes/<scene>.tsx`, checked and registered by `shots-to-video.mjs` (`remotion/TOOLKIT.md`). Only scene code (everything here is hashed into the engine bundle; dot folders are not) |
| `custom/cast/<Name>.tsx` | cast-builders | **the cast**: one shared component per recurring object of the site (its device, cards, logo lockup), built once from the saved source and imported by every scene that shows it (`import Device from "../cast/Device"`). A cast file changes only the cached segments of the scenes that import it, directly or through another file in `custom/` |
| `cast.json` | `check-cast.mjs` (never by hand) | `{ members: [{ name, file, import, what, source, size: [w, h], site_motion: [ids], props: { <prop>: { type, meaning, default?, role?, site_value? } }, text_props: [{ prop, role, site_value?, list? }] }] }`: the built cast, from each component's own `export const cast` description. A component that failed is not listed (`logs/cast-<Name>.broken.tsx`); its object is then drawn by the scenes |
| `site-source.json` | `site-source.mjs --project P` | `{ url, scanned, mode: browser\|static, brand_dir, cast_candidates: [... with source_abs] }` |
| `drafts/script-<direction>.json` | story-writer (mode `script`, before the user picks) | the script drafted for the recommended direction while the user is on the brand page; copied to `script.json` when that direction is approved, else ignored |
| `answers/music-request.json` | studio page | `{ id, query }`: the user typed the music they want on the brand page |
| `public/` | assets, music-fit, mix | images, screenshots, logos, fonts, `music.wav`, `mix.wav`, cut-outs; the engine's public folder |
| `events.jsonl` | everyone, via `events.mjs` | progress for the studio page (below) |
| `timeline.json` | `events.mjs` | `[{ step, who: "claude"\|"user", start, end }]` |
| `state.json` | director, through `events.mjs stage`, `build` and `state` | the stage, the build's steps and percent, and where the run is (below). The page only reads it |
| `answers/brief-prefill.json` | director, via `brief.mjs prefill` (before the Brief page opens) | `{ idea?, url?, brand?, type?, format?, length_s?, sound?, references?: [..], footage? }`: what the user already said with `/start` or in chat; the page shows the brief filled in |
| `answers/<page>.json` | studio page | the user's answers: brief, brand, feedback, final; `script` whenever the user edits the script on the build page (no stop) |
| `out/` | render | `preview-v<N>.mp4`, `final-<ratio>-v<N>.mp4`, `segments/`, `stills/`, `renders.jsonl`, `contact.jpg` |
| `scene-pack.md`, `pack/shot-<id>.md` | `scene-pack.mjs` | all a scene-builder reads: the shared pack (hard rules, brand tokens, treatment, look, taste rules, toolkit cheat-sheet, craft digest) and one file per shot (spec, words, beats, both cuts' hand-off specs, its file, one example) |
| `logs/timing.jsonl` | every script, `events.mjs` | the development log (below) |
| `logs/text-edits.jsonl` | studio page | each change the user made in the Text editor: `{ ts, shot, field, from, to }`. The director reads it before changing a shot |
| `checks.json`, `review.md` | checks, taste-check | the automatic checks; the fresh-eyes review in words |

**`script.json`** (story-writer; the build page shows the story as prose and the titles behind a Timeline button, and edits both; the director turns it into `shots.json`):
```json
{ "title": "Acme launch", "slug": "acme-launch", "direction": "d2", "template": "launch", "ratio": "16x9", "length_s": 25, "voice": "text",
  "story": "Three to five plain sentences: what the video says and how it flows from start to end.",
  "shots": [ { "id": 1, "start": 0, "end": 2.5, "story": "One plain sentence: what happens",
               "titles": [ { "text": "Say what you need", "t_s": 0.4 } ],
               "visual": "The subject and what it does", "media": "images/start.png",
               "voice": "", "sound": "Music bed, soft key clicks" } ] }
```
- `story` (string): the whole film as prose, 3 to 5 sentences, no shot numbers or times.
- `shots[].titles`: `[{ text, t_s }]`, every on-screen text of the shot in order; `text` is the exact words (`\n` for a line break), `t_s` the time it appears in seconds from the start of the film. `[]` for a shot without words.
- `start`/`end` in seconds, back to back from 0 to `length_s`; `media` is a path in `public/` or empty.
- Scripts written before this had `beats[]` with `onScreen` and `scene` in place of `shots[]` with `titles`; readers accept `beats` when `shots` is missing.

**`state.json`** (the director writes it only through `events.mjs`; the page reads it; a context reset carries on from it):
```json
{ "stage": "build", "step": "build",
  "build": { "kind": "first", "percent": 51,
             "scenes": [ { "id": "1", "label": "The ring rolls in", "status": "compiled", "pct": 90 },
                         { "id": "2", "label": "The comb opens", "status": "writing", "pct": 70 } ],
             "steps": [ { "id": "script", "label": "Script", "status": "done" },
                        { "id": "shots", "label": "Shot list", "status": "done" },
                        { "id": "scenes", "label": "Scenes", "status": "active", "n": 1, "of": 2 },
                        { "id": "cut", "label": "First cut", "status": "pending" },
                        { "id": "review", "label": "Claude's review", "status": "pending" },
                        { "id": "fixes", "label": "Fixes", "status": "pending" },
                        { "id": "preview", "label": "Preview", "status": "pending" } ] },
  "engine": "remotion", "brand": "acme", "direction_id": "d2", "track_id": "554832",
  "files": { "brief": "brief.json", "brand": "brand.json", "script": "script.json", "video": "video.json", "preview": "out/preview-v1.mp4" },
  "choices": { "music": true },
  "music_search": { "id": "m1", "query": "dreamy lo-fi with soft piano", "status": "searching", "added": ["240482"] },
  "updated": "2026-12-18T10:00:00Z" }
```
- `stage`: `brief`, `brand`, `build`, `feedback` or `final` (`events.mjs stage P <stage>`). **The page shows Feedback only when `stage` is `feedback`.** The stage only moves forward: a call for a stage behind the current one changes nothing and prints `ok stage: kept <stage>` (`--force` goes back). The script refuses `feedback` until every step in `build.steps` is `done` and, for a first build, `review.json` has a `round`. `step` is the old key and mirrors `stage`.
- `build.steps`: `[{ id, label, status: pending|active|done, n?, of?, pct? }]`, in order. Ids: `script`, `shots`, `scenes`, `cut`, `review`, `fixes`, `preview`. On `scenes`, `n`/`of` are the scenes compiled and the scene count (kept from `build.scenes`). `pct` is an active step's own progress (`render.mjs` sets it on `cut`, `fixes` or `preview` while it renders). Setting a step `active` or `done` marks the earlier ones `done`.
- `script_requests` (`events.mjs script-request P <id> <sent|working|done|failed> [--text] [--note] [--shots ids]`): script changes the user asked for in words on the build page, `[{ id, text, status, note?, shots?, ts }]`, upserted by id. The director picks each up between steps, a story-writer in mode `change` edits only the affected shots (never an `edited` text field), and those shots are rebuilt (before the cut by fix workers, after it as a revision). Timing marks `script-request <id>`.
- `music_search` (`events.mjs music-search P <id> <searching|done|none|failed> [--query] [--added ids] [--note]`): the user's own music request on the brand page. `added`: the track ids appended to `music/track.json` → `alternatives` (library matches from `music-pick --query`, then Pixabay finds from music-search mode `query`, each with `source`: `query` or `search`, and `preview`). `note`: why nothing was found, in plain words. Timing marks `music search-<id>`.
- A round of scene or fix workers ends only when all are back: `events.mjs build` refuses `scenes done`, `fixes done`, `cut active` and `preview active|done`, and `render.mjs` refuses to render, while `logs/timing.jsonl` has a `scene` or `fix` start without its end (a scene set aside as `logs/<scene>.broken.*` counts as ended). `--force` only for a worker that died. `events.mjs heartbeat P --watch` tells the page who is still writing whenever it has been quiet for 60 s.
- `build.scenes`: `[{ id, label, status, pct }]`, one per shot (`id` is the shot id as a string; `scene-pack.mjs` lists them). `status` → `pct`: `pending` 0, `reading` 25, `writing` 70, `compiled` 90, `rendered` 100. Scene-builders report `reading` and `writing` (`events.mjs build P scene <id> <status>`, safe from parallel workers), `check-scene.mjs` sets `compiled`, `render.mjs` sets `rendered`. A scene being fixed goes back to `writing`.
- `build.percent`: 0 to 100, computed on every change from the step weights (script 8, shots 7, scenes 45, cut 12, review 10, fixes 13, preview 5): a done step counts whole, the scenes step by the mean of the scenes' `pct`, another active step by its `pct` or `n/of`, else a tenth. It is at least 1 once anything has started and never runs backwards inside one build. 100 means the build is over and the page stops its loader.
- `build.kind`: `first` (the seven steps) or `revision` (after the user's notes: `shots` labelled "Your notes", `scenes`, `cut` labelled "New cut", `preview`; `events.mjs build P start --kind revision [--steps ...]`). During a revision `stage` stays `feedback`.
- `choices.music: false` means the user wants no music. `updated` is set on every write. Other keys: `events.mjs state P key=value ...` (dotted keys nest).

**`logs/timing.jsonl`** (development log; one JSON object per line, written without anyone having to remember):
```json
{ "ts": "2026-12-18T10:00:00.000Z", "what": "script", "id": "render", "phase": "end", "ms": 41200, "mode": "render", "quality": "preview",
  "bundle_ms": 21000, "render_ms": 17800, "frames": 900, "fps": 50.6, "concurrency": 6, "segments": 11, "cache_hits": 0, "cache_misses": [1, 2, 3], "scene_ms": { "1": 1500 } }
```
- `{ ts, what, id, phase: start|end, ms }`; an `end` carries `ms` since its `start`. `who: "user"` marks the user's own time.
- `what`: `stage` (id = the stage), `build` (a build step; `first`/`revision` for the build itself), `stop` (a user stop: `who: "user"`, from `events.mjs start/end --who user`), `step` (an event step's start and done), `worker` (each worker's first and last command: `events.mjs time P worker <name> start|end`), `scene` and `fix` (one per shot id, from the scene statuses), `script` (every kit script logs its own run through `cli()` in `lib/json.mjs`; `render`, `render-stills`, `render-warm` with the facts above; a failed run has `error`), `bundle` (id `engine`; `cached: true` when reused).
- `timing.mjs P` prints the total, machine against user time, the time per stage, every task sorted by time and a `repeat:` line for anything run twice; it also writes one line per run to `~/.video-studio/timings.jsonl`: `{ run, date, project (a hash), shots, video_s, total_ms, machine_ms, user_ms, stages, build, scripts, workers, scenes_ms, bundle_ms, repeats }`, with no names in it.
- `remotion/shots-to-video.mjs` is the one script outside `scripts/` and logs through `scriptTimer()` in `scripts/lib/timing.mjs`.

**`review.json`** (taste-check writes it; the director sets `status` with `events.mjs review P fixed <ids|must|all>`):
```json
{ "round": 1, "version": "preview-v1", "pass": false,
  "notes": [ { "id": "r1-1", "t0": 3.9, "t1": 5.2, "shot": 2, "text": "The ring is 8% lower after the cut, so it jumps", "status": "fixed",
               "must_fix": true, "kind": "transition" } ] }
```
- `round`: 1 is the review inside the first build; each revision adds one. A new round keeps earlier `fixed` notes and replaces the open ones.
- `notes[]`: `id` (unique), `t0`/`t1` (seconds on the cut; equal for a moment), `shot` (shot id), `text` (one concrete change, plain words), `status`: `open` (still to do; listed for the user) or `fixed` (dealt with in the fix round). Also `must_fix` and `kind` (`slideshow`, `transition`, `motif`, `generic`, `taste`, `checklist`, `technical`).
- `pass`: no must-fix note is open. `events.mjs review P normalize` brings an older file (`t`, `t2`, no ids) to this shape.
- While the review runs, taste-check's events are on step `checks` (`start` ... `done`); in a first build `build.steps` → `review` is `active`.

**Events** (`events.jsonl`, one JSON object per line):
```json
{ "ts": "2026-12-18T10:00:00.000Z", "step": "brand", "kind": "progress", "msg": "Found 6 colours", "pct": 40, "eta": 30, "who": "claude" }
```
- `kind`: start, progress, done, error, wait, ask. The page server also writes answered, notification and clear.
- `who`: `claude` (default), `user` (a user stop: the page shows it as the user's turn, not as work), `chat` (a question asked in chat; the page shows a banner).
- Older lines used `t` instead of `ts`; readers accept both (`readEvents()` in `scripts/lib/events.mjs`).
- Write events only through `events.mjs` (never by hand). Workers use step names the page maps to its steps: `brand-scout`, `directions`, `look`, `music` (brand step); `story-writer`, `build`, `checks` (build step). No event says a preview is ready: the page moves to Feedback on `state.json` → `stage` alone. The director marks a user stop with `events.mjs start P <brief|brand|feedback|final> --who user` (the script is no longer a stop).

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
  "site_motion": [ { "id": "kf-marquee", "what": "a marquee of client logos under the hero", "where": { "url": "https://acme.com", "selector": ".logos__row" },
                     "trigger": "loop", "duration_ms": 18000, "easing": "linear", "properties": ["transform"], "impact": "high",
                     "frames": ["refs/motion/kf-marquee-1.png"], "recreate": "a row of the real logos moving sideways at a constant speed, two copies end to end" } ],
  "cast_candidates": [ { "id": "device", "name": "Device", "what": "the handheld console", "kind": "html", "source_dir": "refs/source/device",
                         "size": [360, 600], "motion": ["kf-idle", "device-tilt"], "texts": ["Press start"], "selector": ".device" } ],
  "motion_tokens": { }, "notes": { "hide": [], "missing": [] } }
```
- `roles`: role name to a colour name or hex. Roles the engine asks for: `bg`, `fg`, `accent`, `secondary`, `on_dark`, `on_light`. Without `roles`, `colors[].role` is used, then a guess from luminance and saturation.
- `url`: shown on the end card.
- `logo_build`: the logo in parts for the LogoBuild piece; `h` is the parts' common height in their own units, `w` each part's width, `keep` the part that stays when the logo closes.
- `devices`: the brand's own device drawings; `screen` is `[x, y, w, h]` in the SVG's viewBox units. Without them, a clean frame is drawn in brand colours.
- All file paths are relative to the brand folder, and so to `P/public/`: `assets.mjs P` copies the brand folder's files there with the same paths.
- `signature_motion`: the site's own signature animation in a sentence or two (loaders, hero, hover, `@keyframes`, GSAP/Framer configs), with timings. The first candidate for the video's signature move.
- `site_motion`: how the site itself moves, as data, strongest first (at most 8; `[]` when nothing is worth using). `id`; `what` in plain words; `where` (`url`, `selector`); `trigger` (`load`, `loop`, `scroll`, `hover`, `pointer`); `duration_ms`; `easing`; `properties`; `impact` (`high`, `medium`, `low`); `frames` (optional screenshots across the animation, in the brand folder's `refs/motion/`, which is not copied into `public/`); `recreate` (how to rebuild it in Remotion); `keyframes` (optional, the CSS). brand-scout builds it from `site-motion.mjs` plus what it sees in the browser. The story pass casts the `high` ones into shots (`shots.json` → `"site_motion": "<id>"`), `scene-pack.mjs` puts the list in the pack and the full entry in the cast shot's file, the scene-builder rebuilds it in code, taste-check fails a flat screenshot where the site moves. `signature_motion` is its one-line summary.
- `kit_version`: `2` for a kit with `site_motion` and `cast_candidates` (`brand-kit.mjs stamp`). `brand-kit.mjs check` reports what an older approved kit lacks; the director tops it up in the background (brand-scout mode `top-up`: only those fields, never the approved colours, fonts or logo) and does not ask the user to approve it again.
- `cast_candidates`: the site's 3 to 6 most important visual objects, saved as source by `site-source.mjs` so cast-builders can rebuild each once as a shared component (`P/custom/cast/<name>.tsx`). `id`; `name` (the component name); `what` in plain words (brand-scout corrects it); `kind` (`html`, `svg`, `image`, or `canvas` for canvas, WebGL and video, which get only a screenshot and a note); `source_dir` (in the brand folder: `element.html` with every node tagged `data-cs`, `styles.css` the author rules that match it with the variables and keyframes they use, `computed.css` the computed style per node, `notes.md`, `shot.png`, `assets/`; under `refs/`, so not copied into `public/`); `size` on the page at a 1440 px window; `motion` (the `site_motion` ids it carries); `texts` (its words, which become text props); `selector`.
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

The director's shot list, written after `treatment.md` and checked by `shots-lint.mjs`; `remotion/shots-to-video.mjs` turns it into `video.json`. **Every shot is a custom scene and every cut a named transition with a shared hand-off element.**
```json
{ "fps": 30, "ratio": "16x9", "template": "launch", "brand": "acme",
  "shots": [ { "id": 3, "scene": "acme-screen-opens", "fallback": "device", "start_s": 5.5, "end_s": 8.2,
               "text": { "headline": { "value": "Legal research\nfor Nepali lawyers", "role": "headline",
                                       "max_chars": 34, "hard_max_chars": 48, "max_lines": 2, "box_px": [960, 300], "size_px": 120 } },
               "media": "public/app.png", "props": { "bg": "secondary" },
               "in": { "move": "object-carry", "ms": 600 },
               "handoff": { "id": "laptop", "rect": [560, 230, 800, 540], "r": 24, "color": "fg" },
               "type": { "reveal": "word-stagger", "stagger_ms": 60 }, "camera": { "push": 1.045 },
               "sound": ["tap@in"], "note": "the laptop lands from shot 2, its screen fills the frame as the ground turns indigo",
               "signature": true } ] }
```
- `scene`: the shot's own scene id, written by a scene-builder in `P/custom/` (never a stock piece). `fallback`: the stock piece (`pieces.md`) drawn only when that scene fails to compile.
- `in.move` (from the second shot on): the designed transition, one of `object-carry`, `match-cut`, `push-shared`, `colour-wipe`, `mask-reveal`, `camera-through`. `shots-to-video` picks the engine transition it runs on (`in.type` overrides it; `ms` its length).
- `handoff` (on the incoming shot): the element both shots share and where it sits on the cut frame: `{ id, rect: [x, y, w, h] | "full", r?, rotate?, color? }` (frame px, top-left corner; a list for several elements). The outgoing shot ends with the element in that rect and the incoming shot starts from it; the engine gives it to the outgoing scene as `handoff.out` and the incoming one as `handoff.in` (`remotion/TOOLKIT.md`). The scene-builders on both sides of the cut get this one spec.
- A hard cut or cross-fade has no `in.move` and says why in `in.props.why`, only where the treatment asks for it.
- `text`: **every word the shot shows, as data**: `{ <field>: { value, role, max_chars, hard_max_chars, max_lines, box_px?, size_px?, original?, edited? } }`; `{}` for a shot without words. Words are never a plain string, `title`, `subtitle` or `props`.
  - `value` (a line break is `\n`) and `role` (`headline`, `sub`, `label`, `ui`, `number`, `url`, `caption`) are written by the story pass.
  - `max_chars` (the longest text that renders exactly as designed: the recommended maximum the editor shows), `hard_max_chars` (the most the box takes at the role's smallest size; the editor blocks beyond it), `max_lines`, and optionally `box_px` `[w, h]` and `size_px` (the designed size at a 1080 frame) come from the scene: it declares `export const text = { <field>: { ... } }` and `check-scene.mjs` writes them here (under a lock; parallel workers never edit `shots.json` themselves).
  - `original` and `edited: true` are set by the page's Text editor on the first change. **A field with `edited: true` is the user's: no revision, fix round or review note changes its words.** The page appends each change to `P/logs/text-edits.jsonl` (`{ ts, shot, field, from, to }`); the director reads it before changing a shot.
  - Scenes read fields with the toolkit's `useText(field)` and `<FitText field>` and never type words (`remotion/TOOLKIT.md` → "Text is data").
- **Text sizes depend on the kind of video** (`scripts/lib/text-rules.mjs`; the type is `shots.json` → `template`, else `brief.json` → `type`). A launch film or other voiceless piece sizes text by the design, down to the engine's `<FitText>` minimum per role (share of the frame's short side: headline and number 6 %, sub 3.7 %, caption 3.4 %, url 3 %, label 2.6 %, ui 2.2 %); nothing forces supporting text large. Voice-led videos (`talking-head`, `testimonial`, `reel`, shorts) need it big: headline and number 6.5 %, sub 4.5 %, caption 5 %, url 3.2 %, label 3 %, ui 2.6 %, a statement 8 %. The taste file wins over both.
- `cast` (optional): the cast members the shot shows (`["Device"]`, names from `cast.json` or `brand.json` → `cast_candidates`). The scene imports them instead of drawing them; `scene-pack.mjs` lists them in the shot's file (or says to draw one that was not built), `check-scene.mjs` and `shots-lint.mjs --built` note a listed member the scene does not import, and `shots-lint.mjs` fails a name that is neither built nor planned.
- `site_motion` (optional): the id (or ids) of a `brand.json` → `site_motion` entry this shot rebuilds in code. shots-lint notes when the brand has `high` entries and no shot uses one, and fails an id that is not there. (`shots-to-video` copies the field into the scene's props.)
- `start_s`/`end_s` (or `beats`) time the shot. `signature: true` marks the shot(s) that carry the treatment's signature move; `hero: true` the one bespoke hero moment. Top level: `"brand": "<slug>"`, and `"series": true` when the brief asks for a series.
- `carry` (optional, the kit's continuity layer): an object that survives the cut into this shot; it must name an object defined with a `kind` (top-level `"carry": [{ id, kind: shape|device|word|image, ... }]` or inline), or be one of the named moves (`pieces.md`).
- **shots-lint** fails when on-screen words sit outside `text`, a text field has no `value` or `role`, with `--built` (after the scenes are written) a field lacks `max_chars`, `hard_max_chars` or `max_lines` or its words pass the hard limit, a shot is not custom (a stock `scene`, or no `fallback`), a cut has no `in.move` from the list or its shot no complete `handoff` (a plain cut without `in.props.why`), more than half the shots share one camera move or have no motion, shot lengths are near-uniform (stddev under 25% of the mean), a launch of 15 s or more has fewer than 2 carries or hand-offs, no shot is `signature`, no shot is `hero`, one layout repeats more than twice in a row, the end card holds more than 2.5 s after the later of its last element landing and the music end hit (`beats.json` `end_hit_s`), a carry has no kind, or sizes are too small for the kind of video (from numeric props and `text.<field>.size_px`, judged as the shot's `fallback` kind, px at a 1080-high frame: a device's `size` (its width) under 45% of the frame width, a phone's height (2.05 x size) under 45% of the frame height, a non-text hero's `size` under 45% of the short side, text under its role's floor above; in a voice-led video also a statement's `size` under 8% or its `fill` under 0.5). It exits 1 on any problem. **Originality** (against `~/.video-studio/history.jsonl`, `--history` to override): it fails when the ordered scene-and-transition sequence overlaps more than 60% (longest common subsequence over the longer list) with a video of a different brand, or reuses another brand's hero or signature shot; it notes an over-60% overlap with an earlier video of the same brand unless `series` is true.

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
| `tools.mjs` | `check` \| `install [--need captions,footage,refs] [--yes]` \| `which <ffmpeg\|ffprobe\|whisper\|yt-dlp>` \| `settings get [key]` \| `settings set key=value ...` | `tools.json`, `settings.json`. `check` says `first run yes` when settings.json is missing. Install: the engine (`npm ci` when `remotion/package-lock.json` exists, else `npm install`), ffmpeg (a system one with the needed filters, looked for on PATH and in `/opt/homebrew/opt/ffmpeg-full/bin`, `/opt/homebrew/bin`, `/usr/local/bin`; only without one, ffmpeg-static), ffprobe (the one beside ffmpeg, the system's, then Remotion's own; ffprobe-static is installed only when the Remotion engine is absent), the browser. brew/winget commands are printed, never run. |
| `site-source.mjs` | `<url> --brand-dir DIR [--project P] [--pick id=selector ...] [--max 6] [--budget 60] [--scheme light\|dark] [--static]` | the real source of the site's key objects under `DIR/refs/source/<id>/` and `cast_candidates` in both `brand.json` files (above). A headless browser (the engine's headless shell, else Chrome) over the DevTools protocol: picks from `--pick`, the `site_motion` selectors, the hero visual, the logo lockup and repeated cards; a part inside a kept object (a device's screen) is folded into it with its motion. Without a browser, a static pass for simple selectors. About 5 s on a real site |
| `brief.mjs` | `prefill P [--idea] [--url] [--brand] [--type] [--format 16x9] [--length 30] [--sound] [--reference url]... [--footage]` | `answers/brief-prefill.json`, only the fields given, merged; `--x ""` removes one |
| `brand-kit.mjs` | `check <brand.json>`; `stamp <brand.json> [...]` | `ok brand-kit: current`, or `needs site_motion,cast_candidates (url ...)` / `(no url: skip)`; `stamp` sets `kit_version` |
| `check-cast.mjs` | `P <Name> [--give-up]` | compiles `custom/cast/<Name>.tsx`; fails on typed words, a brand colour typed as hex, a network URL, a missing `export const cast` (props need `type` and `meaning`; a `text` prop needs a `role`); on a pass writes the entry in `cast.json` under a lock. `--give-up` sets the file aside and drops it from `cast.json` |
| `site-motion.mjs` | `<url> [--project P] [--out file] [--budget 45]` | `P/site-motion.json`: `{ url, libraries, keyframes, animations, transitions, hovers, eases, media, site_motion }` from one fetch of the page, its stylesheets and scripts (each request 8 s at most, the pass 45 s). `site_motion` is the candidate list in brand.json's shape |
| `timing.mjs` | `P [--json] [--no-save]` | where the time went (above); one line per run in `~/.video-studio/timings.jsonl` |
| `scene-pack.mjs` | `P [--taste file]` | `scene-pack.md` and `pack/shot-<id>.md`; lists `build.scenes`. Run after the lint passes and whenever `shots.json` changes |
| `check-scene.mjs` | `P <scene> [--no-mark]` | fails a text field whose `size_px` is under the role's smallest size for the kind of video; warns about a listed cast member the scene does not import; compiles `custom/scenes/<scene>.tsx` with esbuild alone (about a second; no bundle, no render), checks the default export, fails on words typed into the scene (`findLiteralText` from `remotion/custom-scenes.mjs`) and on a text field without limits, writes the scene's declared limits (`export const text`) into the shot's `text` fields, warns about hard-coded colours, marks the scene `compiled`. The only check a scene-builder runs |
| `events.mjs` | `emit P <step> <kind> "<msg>" [--pct n] [--eta s] [--who claude\|user\|chat]`; `start P <step> [--who user]`; `end P <step>` | `events.jsonl`, `timeline.json` |
| | `stage P <brief\|brand\|build\|feedback\|final>`; `build P start [--kind first\|revision] [--steps ids]`; `build P <step id> <pending\|active\|done> [--n 3 --of 9] [--pct 40]`; `build P scene <id> <reading\|writing\|compiled\|rendered> [--label ..]`; `state P key=value ...`; `time P <what> <id> <start\|end>` | `state.json` (above). `stage feedback` errors until the build and the review round are done |
| | `review P <fixed\|open> <ids\|must\|all>`; `review P normalize` | `review.json` note statuses and shape |
| `shots-lint.mjs` | `P` or `shots.json`, `[--built] [--type launch]` | the lint above (custom scenes, named cuts with hand-offs, variety, originality); `ok shots-lint: ...` or `error: shots-lint: N problems: ...`; `shots-lint.json` |
| `music-pick.mjs` | `--type launch --length 30 --mood calm,warm [--genre funk] --brand x [--exclude ids] [--project P] [--reuse]`; `--query "<the user's words>" --project P [--max 3]` | `P/music/track.json`. `--query`: up to 3 library tracks that share words with the request (moods and genres weigh most; Content ID and tracks already offered left out) appended to `alternatives` with `source: "query"`; the pick is kept. Prints `fit 0.6, fits yes`. `fits: false` means no library track matches even one requested mood: then run music-search. Tracks that match a mood always rank above those that don't. `--genre` is a hard filter (the taste file's HARD music rules); nothing in that genre is an `error:`. |
| `music-fetch.mjs` | `<track id> --project P`; `--options --project P` | cached MP3, copy in `P/music/`. `--options` fetches the pick and every alternative in `music/track.json` and writes `preview` on each, so every track offered can be played |
| `beats.mjs` | `<audio> --out beats.json` | tempo, beats, bars, hits, end hit |
| `music-fit.mjs` | `<track.json> --length 30 --out P/public/music.wav [--beats beats.json]` | fitted WAV (whole bars cut, the track's own ending on the end hit, tempo within 8 %) + `beats.json` for the new timeline |
| `mix.mjs` | `--music public/music.wav --sfx sfx.json [--voice voice.wav] --out public/mix.wav` | synthesised SFX, voice ducking, -14 LUFS / -1 dBTP, `credits.txt` |
| `assets.mjs` | `P [--brand dir]` | creates `public/`, copies every file brand.json names and every sub-folder of the brand kit (from `ROOT/brands/<slug>/`, except `refs/`) into it with the same paths, shrinks images to 2400 px, webp/heic to png; `assets.json` `{ brand: { dir, copied, missing }, files }` |
| `render.mjs` | `P [--quality preview\|final] [--scenes 3,4] [--ratio 16x9] [--fresh] [--frames a-b]` | `out/preview-v<N>.mp4` or `out/final-<ratio>-v<N>.mp4`. Segments cached per scene, only changed scenes re-render. Preview 720p crf 26, final full size crf 17. Emits `render` progress ("Preparing the engine" once per new bundle, then scenes; it ends with "Cut rendered", never "preview ready") and moves the page's build bar (`build.steps[].pct`, scenes `rendered`). |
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

**While the user is on the brand page:** brand-scout saves the site's key objects (`site-source.mjs` → `cast_candidates`) and one cast-builder per candidate (sonnet, all at once) builds the cast (`custom/cast/`, `cast.json`); the story-writer drafts the script for the recommended direction (`drafts/`).

**Build order** (after the brand stop; nothing is shown to the user until the last step): the script (the draft when its direction was picked, else a short story-writer pass) → `music-fit` and one story-writer pass for `treatment.md` and the shot list (every shot custom, every cut a named move with its hand-off, shots naming their cast members; it lints once and repairs once) → at most 60 s more for cast-builders still running → `scene-pack.mjs` (with the cast) → **one scene-builder per shot, all at once** (sonnet; each reads the pack, its shot file and one example, writes one file and runs `check-scene.mjs`; **workers never render or bundle**) → the director's advise step (Opus reads each `check-scene` summary line, never the code, and sends a scene with a static problem back once, then to an Opus worker) → the director's single chain `shots-to-video` → `render` (one bundle) → stills and checks → taste-check on the stills (`review.json`, round 1, must-fix notes only) → **one** fix round, one scene-builder per affected shot, then one re-render from the per-scene cache; with no must-fix notes the first cut goes straight to feedback → `stage feedback`. Stock pieces reach a film only when a scene fails to compile. After the user's notes: `build.kind` `revision`, steps `scenes`, `cut`, `preview` (plus `shots` only when the shot list's structure changes): notes mapped to shots by time, one worker per affected scene with all its notes, one render of the changed scenes, no review round unless the user asks. Target: under 3 minutes for one scene.

**Bundles:** the engine bundle is keyed by the kit source and the project's `custom/` folder, so it is built once per cut (first cut, after fixes, after each revision); `--stills` after a render reuses it. More than that shows up as a `repeat:` line in `timing.mjs`.

## Changing the kit

- No runtime dependencies in scripts beyond Node 18+ built-ins (the engines have their own).
- Scripts print one short line, or `error:` and exit 1. Details go into the output file.
- Keep test renders small and clean temp files. Run the tests before committing.
- No AI-slop copy in anything a viewer sees: no em dashes, no hype words, no periods in on-screen text.
