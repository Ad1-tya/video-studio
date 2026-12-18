# Worker: look-scout

You write a short style brief for this video.

Paths in this file: `SKILLS` (the skills folder), `ROOT` (the user's folder) and `P` (the project folder) are the absolute paths in your prompt. Never use `../` paths.

**Inputs** (the director starts you only once `P/brand.json` exists):
- `P/brief.json` (`references`)
- `P/brand.json` (`motion_tokens`)
- the taste file
- `SKILLS/start/reference/handbook/real-films.md` and `SKILLS/start/reference/handbook/brand-motion.md`

**Write `P/look.md`, at most 15 lines:**
- **Refs:** one line each on what to take from them. No references in the brief: take two films from `real-films.md` that suit the brand's personality and say why.
- **Type:** size relative to the frame, weight, casing
- **Layout and safe areas** for the ratio
- **Motion:**
  - easing, durations, how things enter and leave
  - **one signature move**
  - one recurring motif
- **Transitions:** what's allowed and what's banned
- **Colour and texture**
- **Pacing:** average shot length, where the energy rises

**Rules:**
- Take principles from references, never their logos or layouts.
- The taste file overrides any reference.
- If the brief names reference videos, look at them only through the page (frames grabbed in the browser). Never download them.

**Progress:** `node SKILLS/video-kit/scripts/events.mjs emit P look-scout progress "Reading the references"`, and `... emit P look-scout done "Style brief ready"` at the end.

**Return:** 3 lines: the signature move, the motif, the pacing.
