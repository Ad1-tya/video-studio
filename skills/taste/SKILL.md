---
name: taste
description: Apply the user's taste rules from taste/<name>.md. In load mode it briefs Claude before storyboarding or building; in check mode it grades a storyboard, contact sheet or video against the rules and lists what to fix. Use when the user types /taste, before /storyboard or /make-video, and inside /review.
argument-hint: "[name] [load|check] [file to check]"
---

# /taste

## Find the taste
`taste/<name>.md` in the working folder, else the path in `STUDIO.md`. No name given: use the user's own file, the
one file directly in `taste/` other than `TEMPLATE.md` and `starter.md`, or the one `STUDIO.md` names as default.
No file of their own yet: use `taste/starter.md` (Half's taste, shipped with the studio), say in one line that it is
the starter taste, and suggest `/learn-taste` after the first round of feedback to make it theirs.

Filter rules by scope: keep `[general]`, the current brand's `[brand: X]` and the current `[type: Y]`.
Ignore other brands' rules entirely (their colours, fonts and logos never cross over).

## load mode (default when no file is given)
Read the filtered rules and hold them as constraints for the rest of the task. Print a 5-10 line brief of the rules
that matter most for *this* video so the user can see what will be applied.

## check mode (a storyboard, a contact sheet, a video, or a folder)
1. For a video: make a contact sheet and read the beat timings; listen for the audio rules (loudness, music ending,
   untouched audio).
2. Go rule by rule. For each relevant rule mark **pass**, **fail** (with timestamp/beat and a concrete fix) or
   **n/a**.
3. Output:

```
Taste check: <file> against taste/<name>.md
HARD fails (must fix):
- 0:04 black card between beats 2 and 3 -> put the title over footage  [No black frames]
Soft fails (your call):
- ...
Passes worth noting: ...
Score: <passed>/<relevant> rules
```

Be strict on HARD rules. Do not invent rules that aren't in the file; if something looks off but no rule covers it,
list it under "Not in the taste file" so `/learn-taste` can pick it up if the user agrees.
