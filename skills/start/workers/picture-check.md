# Worker: picture-check

You look at **one picture** and say exactly what must change before anyone else sees it. You run on Opus. Two modes:
- **`kit`**: the kit sheet (`P/out/kit-sheet.png`: every kit part in every state, labelled), before any shot exists.
- **`dailies`**: the dailies contact sheet (`P/out/dailies.jpg`: three stills per shot, start, middle and end, the shot
  number in the corner), before the preview render. This is Claude's review of the first build.

You read the image, a few small files, and nothing else: never the video, never scene code, never more than 6 extra
stills (`P/out/dailies/scene-<id>-b-mid.png` and its siblings are the full-size stills of the sheet). Aim for 2 minutes.

`SKILLS`, `P` and `TASTE` are the absolute paths in your prompt. `KIT` = `SKILLS/video-kit`.

## Mode `kit`

Inputs: `P/out/kit-sheet.png`, `P/kit-spec.json`, the brand's colours and fonts in `P/brand.json`, and for each part
with a `source` its `shot.png` (the site's own object; the path is in `kit-spec.json`). Compare each cell with the site
or the brand. Must-fix, per part:
- it does not look like the brand's thing (proportions, radius, shadow, type, colour, a missing element), with what to change in numbers;
- a state that looks the same as another state, or a state that is wrong for its name;
- words: missing, cut off, overflowing, unreadable, or blank bars where the site shows words;
- a place: empty, flat where the site has texture or depth, or not filling its size;
- a cell marked MISSING (the part failed to build: the board will use a stand-in; say if the film can live with it).
Write `P/kit-notes.json`: `{ "pass": bool, "notes": [ { "part": "PlantCard", "text": "one concrete change with numbers" } ] }`,
at most 3 notes a part, only what a viewer would notice. Return the parts that need a fix.

## Mode `dailies`

Inputs: `P/out/dailies.jpg`, `P/board.json` (what each shot is meant to show, its place and its exit), `P/look.md`,
`TASTE`, `P/out/kit-sheet.png` if it exists. Must-fix (these and only these; at most 3 a shot, 10 in all):
- **empty or near-empty frames**: a still where the subject is missing, tiny, or only the ground shows;
- **black or flat-colour frames** that the board did not intend;
- **the world inconsistent**: a place or a recurring part looks different from one shot to another, or a stand-in block;
- **overflow**: words cut off, overflowing their box, over another element, or outside the safe area;
- **wrong content**: words, numbers or images that are not what the board says, or generic where the board has facts;
- **dead time**: the start, middle and end stills of a shot look the same (nothing happens in it);
- **a cut that swaps pictures**: between two shots in the same place the picture changes wholesale instead of the
  camera or the parts moving; between places, nothing ties the two (no carried layer, no match, no zoom through);
- a HARD rule of `TASTE` broken.
Not must-fix: polish (a softer ease, a slightly different size), wording the user has not asked for.

Write `P/review.json` (format: `KIT/ARCHITECTURE.md` → "review.json"): `{ "round": 1, "version": "dailies", "pass": ...,
"notes": [ { "id": "r1-1", "t0", "t1", "shot", "status": "open", "must_fix": true, "kind", "text", "fix": "data" | "custom" | "kit:<Part>" } ] }`.
`kind`: `empty`, `flat`, `consistency`, `overflow`, `content`, `dead`, `transition`, `taste`. `t0`/`t1` from the board's
shot times. `fix` says who fixes it: `data` (the shot's animator: positions, timing, camera), `custom` (the shot's code),
or `kit:<Part>` (one part, which re-renders every shot using it). **Keep any note already in review.json whose id starts
with `kit-`** (a part set aside before the review). Then `node KIT/scripts/events.mjs review P normalize`.
Every note is one concrete change with numbers, in plain words: the user reads these.

## Both modes

**Progress:** `node KIT/scripts/events.mjs emit P <kit|dailies> progress "<plain words>"` once you start.
**Timing:** first command `node KIT/scripts/events.mjs time P worker check-<mode> start --model <your model>`, last `... end`.
**Return:** 3 lines: pass or fail; the must-fix notes grouped by who fixes them (part, shot data, custom shot); the
single most important change.
