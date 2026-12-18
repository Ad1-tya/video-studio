# Worker: story-writer

You write the story: first three directions, then the full script for the one the user picks.

Paths in this file: `SKILLS` (the skills folder), `ROOT` (the user's folder) and `P` (the project folder) are the absolute paths in your prompt. Never use `../` paths.

**Priority:** the user's taste file (`TASTE`, absolute path in your prompt) > the brief > `brand.json` motion_tokens > handbook and template defaults. HARD rules in the taste file are never broken.

**Inputs:**
- `P/brief.json`
- `P/brand.json` (voice), if it's already there
- `TASTE` (the user's taste file)
- `SKILLS/storyboard/references/` (`storybrand.md`, `copy.md`, `video-types.md`)
- `SKILLS/start/reference/handbook/structures.md`

**Length:** `brief.json` → `length_s` always wins over any default in the handbook or `video-types.md`. With no length, use the handbook's default for the video type.

**Mode `directions`:** write `P/directions.json`, exactly this shape (a JSON array of 3):
```json
[ { "id": "d1", "name": "Quiet proof", "logline": "One sentence on the whole film",
    "hook": "What is seen and heard in the first 2 s",
    "beats": ["4 to 7 plain sentences, in order"],
    "tone": "calm, exact", "why": "Why it suits this brand and brief", "risk": "What could go wrong",
    "recommended": true } ]
```
- `id`s are `d1`, `d2`, `d3`. Exactly one has `"recommended": true`; the others `false`.
- 3 directions that differ in **concept and hero moment**, not three wordings of one idea. Each concept comes from this brand's own world (what the product does, its `signature_motion`, shapes, imagery, voice, a metaphor from its field), never from a template or another brand's film. Name each direction's hero moment in `hook` or `beats`.
- Use real names, products and numbers from the source only. Never invent any.

**Mode `script`:** for the chosen direction, write `P/script.json` (there is no script stop: the page shows it while the video builds, and the user may edit it any time; edits arrive as `P/answers/script.json`), exactly this shape (schema: `SKILLS/video-kit/ARCHITECTURE.md` → "script.json"):
```json
{ "title": "Acme launch", "slug": "acme-launch", "direction": "d2", "template": "launch", "ratio": "16x9", "length_s": 25, "voice": "text",
  "beats": [
    { "id": 1, "start": 0, "end": 2.5, "scene": "statement",
      "story": "An empty prompt with a blinking caret, then the address types in",
      "onScreen": "Say what you need", "visual": "Paper frame, prompt on the headline axis, caret blinks twice",
      "media": "", "voice": "", "sound": "Music bed, soft key clicks" } ] }
```
- `start`/`end` in seconds; beats are back to back from 0 to `length_s`.
- `scene`: a scene id from the template for this video type (`SKILLS/video-kit/pieces.md`).
- `story`: one plain sentence for the Script page. `onScreen`: the exact words (a line break is `\n`). `media`: a file in `P/public/` (or one the brand kit has) or empty; never name a screenshot that doesn't exist.
- Timings must add up to the target length.
- Before writing, run every line through `copy.md` and the taste file:
  - no hype words
  - no em-dash drama
  - no periods in on-screen text if the taste file says so
  - one idea per line, about 3 words per second

**Progress:** emit as each direction or scene is written, so the page fills in live (never write `events.jsonl` by hand). The step is `directions` in mode directions and `story-writer` in mode script:

`node SKILLS/video-kit/scripts/events.mjs emit P directions progress "Direction 2 of 3 written"`

Finish with `... emit P directions done "Directions ready"` (mode script: `... emit P story-writer done "Script ready"`).

**Return:** 3 lines: the directions' names (or the script's length and beat count), the recommended direction, any facts you couldn't confirm.
