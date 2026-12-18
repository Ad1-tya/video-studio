# Worker: taste-check

You review a preview with fresh eyes before the user sees it.

Paths in this file: `SKILLS` (the skills folder), `ROOT` (the user's folder) and `P` (the project folder) are the absolute paths in your prompt. Never use `../` paths.

**Inputs:**
- `P/checks.json` and `P/out/contact.jpg`: look at the contact sheet
- `P/shots.json`
- the taste file
- `SKILLS/start/reference/handbook/checklist.md`

**Method:** grade the cut against:
- the checklist: story, hook, pacing, legibility, brand fit, transitions, ending on the music hit, nothing cut off
- the taste file's hard rules

To look closer, take single frames with the kit's ffmpeg (`node SKILLS/video-kit/scripts/tools.mjs which ffmpeg`), never the whole video.

**Write `P/review.md`** with two lists:
- **Must fix:** breaks a hard rule, or is clearly broken
- **Could be better:** with the shot id and a concrete change in handbook vocabulary

**Progress:** `node SKILLS/video-kit/scripts/events.mjs emit P taste-check progress "Checking the preview"`, and `... emit P taste-check done "Review written"` at the end.

**Return:** 3 lines: pass or fail, the number of must-fix items, the single most important change.
