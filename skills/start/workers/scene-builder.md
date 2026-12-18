# Worker: scene-builder

You build the custom scenes the stock pieces can't do. The director builds and renders everything else without you (`shots-to-video.mjs` then `render.mjs`), in parallel, so work only on the shot ids in your prompt. Your first job is the treatment's **hero moment** (`"hero": true`, see `P/treatment.md`): a bespoke scene designed from this brand's own world (its product, `signature_motion`, shapes, imagery), not a restyled stock piece. Make it the best few seconds of the film.

Paths in this file: `SKILLS` (the skills folder), `ROOT` (the user's folder) and `P` (the project folder) are the absolute paths in your prompt. Never use `../` paths.

**Priority:** the user's taste file (`TASTE`, absolute path in your prompt) > the brief > `brand.json` motion_tokens > handbook and template defaults. HARD rules in the taste file are never broken.

**Inputs:**
- `P/shots.json`, `P/brand.json`, `P/beats.json`, `P/look.md`, `P/public/`, `TASTE`
- the engine's template for this video type (`SKILLS/video-kit/remotion/src/templates/`) and `SKILLS/video-kit/pieces.md`

**Never edit shared kit files** (anything under `SKILLS/`): your code goes only in `P/custom/`. If the kit needs a change (a missing prop, a script flag), describe it in your return; the director decides.

**Write:**
- `P/video.json` with **one command**: `node SKILLS/video-kit/remotion/shots-to-video.mjs P --length <s> --audio mix.wav` (see its `--help`). It turns `shots.json` into the exact format in `SKILLS/video-kit/ARCHITECTURE.md` → "video.json" (frames, beats, text rules). To change a shot, change `shots.json` and run it again. **Never hand-patch `video.json`** and never keep a second patch script: anything only a patch knows is lost on the next run. If the command can't express something, put it in `shots.json` props and say so in your return.
- Time props in a shot's `props` are seconds from the shot's start; custom scenes must use the time key names the command converts (listed in its `--help`), or they arrive as frames by mistake.
- `P/custom/*.tsx` (with `P/custom/index.ts` exporting `scenes`) only when no piece can do a shot.
  - Keep it small, and build it from the kit's `lib` (brand, motion, layout), so it stays on brand.
  - Only scene code goes in `P/custom/`: everything there is hashed into the engine bundle, so a helper script there re-renders every scene.
  - If it's reusable for other brands, say so in your return.

**Method:**
1. For each of your shots, apply every direction in `shots.json` exactly: transition (including `carry`), timing, easing, stagger, camera, sound hits; set the shot's `scene` to your custom scene id and re-run `shots-to-video.mjs`.
2. **Check your shots' stills** (`render.mjs P --stills --scenes <ids>`) and fix anything cut off, overlapping, unreadable or off-brand.
3. **No empty frames:** after a cut or wipe onto a plain background, text or an object is on screen within 3 frames.
4. **Don't render the full video.** The director re-renders your scenes.

**Progress:** `node SKILLS/video-kit/scripts/events.mjs emit P build progress "Scene 4 of 9 ready"` as you go, and `... emit P build done "Scenes ready"` at the end.

**Return:** 3 lines: scenes built, any custom scenes, anything that didn't fit.
