---
name: storyboard
description: Turn a website URL or a rough idea into a video storyboard. Runs StoryBrand and a copy pass, offers 3 directions, lets the user pick, writes a timed beat sheet, then hands the final brand and script back for the user to approve or edit. Use before making any video, or when the user types /storyboard, asks for a video concept, script, hook or shot plan.
argument-hint: "<url or idea> [type=launch|feature|explainer|reel|mockumentary|testimonial|teaser] [genre=...] [ratio=16x9|9x16|4x5] [length=15s|30s|60s]"
---

# /storyboard

Goal: before anything is rendered, agree on **one story** the user is excited about. A storyboard is cheap to change;
a render is not.

## 0. Load context
1. Read `STUDIO.md` (or `CLAUDE.md`) in the working folder for defaults: ratio, length, folders.
2. Run the `/taste` skill in **load** mode for the user's taste file. Taste rules beat the defaults below.
3. If a brand is named or obvious, read `brands/<brand>/BRAND.md` (and `brand.json`). No kit yet, or only a draft:
   run `/brand` first with the website, PDF or guideline, and get it approved. Never mix brands: a rule or colour
   tagged for one brand does not go into another brand's video.

## 1. Parse the input
- Arguments are free text. Pull out: the subject (URL or idea), `type`, `genre`, `ratio`, `length`, audience, and anything
  else the user said ("no voiceover", "use the office footage").
- Defaults when missing: type from the subject (a product site -> `launch`; one feature -> `feature`; footage of people ->
  `mockumentary` or `reel`), ratio from `STUDIO.md` (else 9:16 for social, 16:9 for web), length 20-30 s for social.
- See `references/video-types.md` for what each type and genre means and its usual length and beat count.

## 2. Research
- **URL:** read the page text (hero, features, pricing, FAQ, about). Note the real product name, real feature names,
  real numbers, real people's names and roles. The look comes from `/brand`, not from here.
  Never invent names, titles or stats; if you need one, find it in the site or the repo, or ask.
- **Idea:** ask at most 2 questions, only if the answer changes the story (who is it for? what should they do after?).
  Otherwise assume and say what you assumed.
- **Footage:** if the user has raw clips, list them (ffprobe for length and orientation; file names often carry
  instructions such as "use last few seconds"). The story must be buildable from what exists.

## 3. StoryBrand pass
Fill the SB7 grid from `references/storybrand.md` in a few lines each: hero (the viewer, not the company), problem
(external, internal, philosophical), guide (empathy + authority), plan (3 steps max), call to action, failure avoided,
success. This is the spine; the video does not have to say every box out loud.

## 4. Copy pass
Draft the on-screen lines and voiceover, then improve them with `references/copy.md`: one idea per line, concrete
nouns, the viewer's words, cut every line that the picture already says. Apply any text rules from the taste file
(for example punctuation or casing rules).

## 5. Offer 3 directions
Each direction is genuinely different (different hook, structure or tone), not three wordings of one idea.
For each give:
- **Name** and a one-line logline
- **Hook** (the first 1-2 seconds, exactly what is seen and heard)
- **Structure** in 4-7 beats, one line each
- **Tone**: pace, music feel, type style
- **Why it works** for this audience, in one sentence
- **Risk**: what could make it fall flat

Mark the one you recommend and why. Then stop and let the user choose. They may also mix ("A's hook with C's ending").

## 6. Write the beat sheet for the chosen direction
Write `Projects/<slug>/storyboard.md` (or the folder named in `STUDIO.md`) using `templates/beat-sheet.md`
in the studio repo. Every beat has: time range, what is on screen, on-screen text, voice/dialogue, sound/music cue,
transition into the next beat. Check the total time adds up to the target length.

Also write `Projects/<slug>/script.json`, the final copy the user approves:
```json
{ "title": "", "project": "<slug>", "brand": "<brand slug>", "ratio": "9x16", "direction": "<name>",
  "logline": "", "approved": false,
  "beats": [{ "id": 1, "start": 0, "end": 2.5, "visual": "what is seen", "onScreen": "exact on-screen text",
              "voice": "exact voiceover or dialogue", "sound": "music or sound cue" }] }
```

Then:
- Check it against the taste file with `/taste` in **check** mode and fix any rule it breaks. Run every line
  through `references/copy.md` one last time: no AI-slop phrasing, no taglines or helper lines the frame doesn't need.

## 7. Hand back the brand and script for approval
The user signs off on exactly what will be said and shown before anything is built.
- Run the script page from the `/start` skill's folder, in the background:
  `node <skills>/start/ui/studio.mjs script Projects/<slug>`. It shows the brand (name, colours, headline font)
  and every beat's on-screen text and voice, editable in place, with a note per beat.
- Tell the user in one line: edit any line directly or leave notes, then approve.
- Terminal only, or the user prefers chat: post the brand in one line (name, main colours, fonts) and the script
  as a numbered list (`0:00-0:02 | on screen | voice`), and ask for approval or edits.
- On **approve**: apply any inline edits to `script.json` and `storyboard.md`, set `"approved": true`, and give the
  next step (`/music` and `/inspo`, then `/make-video`).
- On **changes**: rewrite, then show the page again. Small edits the user typed in are final: don't reword them.

## Rules of thumb
- The hook decides everything: open on motion, a face, a question or a surprising image. Never open on a logo.
- Flow beats into each other; plan the bridge (a sound, a match cut, a voice starting before its picture).
- End on something that lands on a music hit, not on silence or an empty frame.
- Shorter is almost always better. If unsure, plan the short version first.
