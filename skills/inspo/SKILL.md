---
name: inspo
description: Gather visual and motion references for a video and turn them into a short style brief (layout, type, motion, transitions, colour, pacing) that /make-video follows. Uses the inspiration sources listed in the taste file or STUDIO.md, plus any reference videos. Use when the user types /inspo, shares a reference, or asks for a look or style.
argument-hint: "[topic or feel, e.g. 'fintech launch, calm'] [url ...]"
---

# /inspo

## 1. Sources
In order:
1. Reference videos or links the user gives now.
2. The **Inspiration** section of the taste file (the user's go-to sites, reference films, accounts).
3. `Assets/Reference/` (or the folder in `STUDIO.md`) and any "taste reference" video named in a brand kit.
4. If still thin, search galleries the user trusts. Only use sites the user listed unless they ask for more.

## 2. Look properly
- For video: extract frames (`ffmpeg -vf fps=2`) or a contact sheet, and note timings of cuts and text. A reference
  is useful for *how* it moves, not what it says.
- For sites: read the page and look at screenshots; note type, spacing, colour, motion.
- Never copy a reference's logo, characters, footage or exact layout. Take principles.

## 3. Write the style brief
Add a **Look** section to the project's `storyboard.md` (or `style-brief.md`), max ~15 lines:
- **Refs:** links/files, one line each on what to take from it
- **Type:** families, sizes relative to frame (e.g. headline ~9% of frame height), weight, casing
- **Layout:** safe areas for the ratio, where captions sit, how much empty space
- **Motion:** easing, typical durations, how things enter and leave
- **Transitions:** what is allowed, what is banned
- **Colour and texture:** palette source (brand kit), grain, grading
- **Pacing:** average shot length, where the energy rises

Taste-file rules override anything a reference does.
