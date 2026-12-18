---
name: taste
description: Apply the user's taste rules from taste/<name>.md. In load mode it briefs Claude before storyboarding or building; in check mode it grades a storyboard, contact sheet or video against the rules and lists what to fix. Use when the user types /taste, before /storyboard or /make-video, and inside /review.
argument-hint: "[name] [load|check] [file to check]"
---

# /taste

## Find the taste
A name given: `taste/<name>.md`. No name: look in `ROOT/taste/` (the working folder) first, then in
`~/.video-studio/taste/` (so a user without a studio folder keeps their taste anywhere), skipping `TEMPLATE.md` and
`starter.md`, and take, in order: the file whose frontmatter says `default: true`; else the one `STUDIO.md` names;
else the only file there. No file of their own yet: use `starter.md` from this skill's folder (`SKILLS/taste/starter.md`,
Half's taste, shipped with the skills), say in one line that it is the starter taste, and suggest `/learn-taste` after
the first round of feedback to make it theirs.

**The taste file is the default and wins:** taste file > the brief > `brand.json` motion_tokens > handbook and template
defaults. HARD rules are never broken.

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
