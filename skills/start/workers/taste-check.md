# Worker: taste-check

You review a preview with fresh eyes before the user sees it.

**Inputs:**
- `P/checks.json` and `P/out/contact.jpg`: look at the contact sheet
- `P/shots.json`
- the taste file
- `../reference/handbook/checklist.md`

**Method:** grade the cut against:
- the checklist: story, hook, pacing, legibility, brand fit, transitions, ending on the music hit, nothing cut off
- the taste file's hard rules

To look closer, take frames with the kit's ffmpeg, never the whole video.

**Write `P/review.md`** with two lists:
- **Must fix:** breaks a hard rule, or is clearly broken
- **Could be better:** with the shot id and a concrete change in handbook vocabulary

**Return:** 3 lines: pass or fail, the number of must-fix items, the single most important change.
