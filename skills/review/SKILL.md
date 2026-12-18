---
name: review
description: Quality-check a rendered video before the user sees it, then package it for delivery. Makes a contact sheet, scans for blank or broken frames, checks loudness and specs, runs a taste review against the user's taste file, and produces thumbnails per ratio and zips for socials. Use when the user types /review, after every render, or before delivering videos.
argument-hint: "<video file or folder> [deliver]"
---

# /review

Never report a render as done without doing steps 1-4.

## 1. Automatic checks
```bash
node <skills>/video-kit/scripts/checks.mjs <video> --expect-duration <s> --expect-size 1920x1080 --out checks.json
```
It reports black frames, frozen stretches, one-frame glitches, missing or silent audio, loudness (target -14 LUFS,
true peak <= -1 dBTP), codec, fps and size, and writes `contact.jpg`. Re-render anything it flags.

## 2. Look at it
Open `contact.jpg` and look at it. Check spelling, names and numbers, text in unsafe areas (top ~14% and bottom
~20% of 9:16 are covered by app UI), text cut off, and text on screen long enough to read (~3 words a second).

## 3. Listen to it
No clicks at cuts, the music ends on its ending, voice is clear over music.

## 4. Taste review
Run `/taste` in **check** mode on the video (or start a fresh reviewer agent with only the taste file, the beat sheet
and the contact sheet, so it judges with fresh eyes). Fix anything marked as a hard rule before showing the user.
List soft-rule calls you made so the user can disagree.

## 5. Deliver (when asked, or `deliver` arg)
- One folder per video: every ratio file plus `<name>-<ratio>-thumbnail.jpg` (cover made for that ratio, not a
  crop of another; follows the taste file's thumbnail rules).
- `music-credits.txt` and a short `README.txt` (what's in each folder, which files are old).
- Zips per platform/ratio (e.g. `<brand>-socials-9x16.zip`) so they can be uploaded in one go.
- Move superseded versions to `_old/`; never delete them.

## Report
One short message: the file(s), length, what changed, anything you're unsure about. Attach the file.
