---
name: learn-taste
description: Distil the user's feedback, approvals and rejections from this conversation (and any notes or memory files) into lasting taste rules saved to taste/<name>.md. Use when the user types /learn-taste, says "remember this", "learn from this", or finishes a round of feedback on a video.
argument-hint: "[taste name, default: the user's] [scope: this-chat|all-notes]"
---

# /learn-taste

The taste file is the user's voice when they are not in the room. Keep it short, specific and true.

## 1. Find the file
The user's taste file, found with the `/taste` rule (`ROOT/taste/`, then `~/.video-studio/taste/`). If it doesn't exist, copy
`starter.md` (Half's taste, `SKILLS/taste/starter.md`) as the starting point into `ROOT/taste/<name>.md`, rename it in the frontmatter and title,
and tell the user their feedback now overrides it rule by rule. If they would rather start from nothing, copy
`taste/TEMPLATE.md` instead. Read the whole current file first. Never edit `starter.md` itself.
After saving, also copy the file to `~/.video-studio/taste/<name>.md` (mark one file `default: true`), so `/start` finds
the user's taste from any folder.

## 2. Collect evidence
Go through, in this order:
1. This conversation: every piece of feedback, every "yes / love it / keep this", every "no / too slow / I don't
   like", every choice between options, every correction of a fact.
2. If scope is `all-notes`: project memory, feedback notes, review notes, README or handoff files the user points to.

For each item note: what was said (short quote), on which video and version, and what changed after.

## 3. Turn evidence into rules
- **Generalise one step, not five.** "The 8 AM caption was too small" -> "Captions are big: at least ~5% of frame
  height on 9:16." Not "Make everything bigger."
- **Keep the user's words** in the rule when they're sharp ("no dead zones").
- **Tag scope:** `[general]` or `[brand: X]` or `[type: mockumentary]`. One-off instructions for a single video
  (a specific clip to use) are **not** taste; leave them out.
- **Hard vs soft:** `HARD` = the user said never/always or rejected it twice. Otherwise soft.
- **Approved = evidence too.** When the user approved something, record what made it work.
- One rule per line, then `Why:` and `Seen in:` lines.

## 4. Merge, don't append blindly
- Same rule already there -> add the new evidence to `Seen in`, maybe upgrade to HARD.
- Contradicts an existing rule -> the newer feedback wins; move the old one to `## Retired` with the date and why.
- Keep the file under ~150 rules; merge near-duplicates.

## 5. Show the diff
Show the user a short list: added, strengthened, retired. Ask "anything wrong here?" only if a rule is a guess.
Save the file. Update `last_updated` in its front matter.
