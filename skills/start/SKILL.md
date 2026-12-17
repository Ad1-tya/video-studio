---
name: start
description: Guided start for any new video. Walks the user step by step through brief, brand, story and script, music and look, build, review and feedback, with a small local page for each hand-off so people who don't know the skills can still follow along. Use when the user types /start, or asks for a new video without naming a skill ("make me a video for...", "I need a reel").
argument-hint: "[idea or url] [--terminal]"
---

# /start

The studio's front door. People don't need to know the other skills: this one runs them in order and stops at
every point where the user should decide. Each stop has a small page (in the look of designbyhalf.com) and a
terminal fallback, so it works in the Claude Code CLI, the desktop app and VS Code.

## The pages

`ui/studio.mjs` in this skill's folder is a tiny local server (Node 18+, no installs). It serves one page, waits
for the user to press its button, writes the answer to a file, prints a summary and exits.

```bash
node <this skill>/ui/studio.mjs start                                  # the brief
node <this skill>/ui/studio.mjs brand    brands/<brand>                # brand review (reads brand.json)
node <this skill>/ui/studio.mjs script   Projects/<slug>               # script review (reads script.json)
node <this skill>/ui/studio.mjs feedback Output/<file>.mp4 [--project Projects/<slug>]
```

How to run one:
1. Run it from the studio folder **in the background** (Bash `run_in_background`), so you are woken when the user
   presses the button. It opens the browser itself; pass `--no-open` and open the printed URL in the desktop
   app's browser pane instead when that pane exists.
2. Tell the user in one line what the page is for and give the URL.
3. When it exits, read the summary it printed (and the saved JSON if you need detail) and carry on.
4. If the user prefers the terminal, or says `--terminal`, or the page can't open (remote machine, no browser):
   ask the same questions in chat instead. Never block on the page.

## 0. Studio and tools first
People often install only the skills (`npx skills add`), with nothing else on their machine. Without ffmpeg,
whisper.cpp and Node the planning steps work but nothing can be cut, transcribed or rendered.

**Skills alone?** If this folder has no `scripts/env.sh` next to the skills (they came from `npx skills add`), offer
the full studio once, before anything else, as two options:

- **Full studio (recommended):** the folders for footage, projects and finished videos, the starter taste file
  that learns from their notes, the brands folder and the setup scripts. On yes, clone it where they say
  (default `~/video-studio`): `git clone https://github.com/designbyhalf/video-studio <folder>`, then run
  `./scripts/setup.sh` there (in the background; it installs only what's missing). Tell them to open Claude Code in
  that folder and type `/start` again, and stop here.
- **Just the skills:** carry on here; the tools check below installs what's missing into `~/.video-studio`.

When they pick just the skills, write `skills-only` to `~/.video-studio/setup-choice` and don't ask again while
that file is there. Inside the full studio, skip this.

**Tools.** Check before the brief, every time a new project starts:

```bash
bash <this skill>/tools.sh check
```

- **All set:** say nothing about it and go on.
- **Something missing:** say in one line what is missing and what it's for, and ask once: "Install them now?"
  (installing software needs their yes). On yes run `bash <this skill>/tools.sh install` (in the background if it
  takes long). It installs only what's missing with Homebrew, downloads the English whisper model, and writes the
  env file. No Homebrew: send them to https://brew.sh first (it needs their password), then install.
  On Linux it prints the package-manager commands to run.
- They'd rather not install: carry on with brief, brand and script, and say the build needs the tools.

Before every later shell command, source the env file the check prints (`scripts/env.sh` in the full studio,
`~/.video-studio/env.sh` with the skills alone), so the right ffmpeg, Node and whisper model are used.

## The flow

Show where they are as a short numbered list the first time (Brief, Brand, Story and script, Music and look,
Build, Review, Your feedback), then just do it.

1. **Brief.** Run the `start` page. It asks what the video is, the brand, type, format, length, sound, footage and
   references (format and length take custom values; sound defaults to on-screen text, since a voiceover
   needs a voice tool such as the ElevenLabs connector), and lists earlier projects to continue. It saves `Projects/<slug>/brief.json`. If the user already
   said most of this in chat, skip the page and confirm the gaps in one message.
2. **Brand.** An approved brand kit (`brands/<brand>/brand.json` with `"status": "approved"`, or a `BRAND.md` the
   user has used before) means skip ahead. Otherwise run `/brand` with the website, PDF or guideline from the brief.
   `/brand` ends with the brand review page; wait for approval.
3. **Story and script.** Run `/storyboard` with the brief. It offers three directions, writes the beat sheet, then
   hands back the final script on the script review page. Wait for approval. Nothing renders before this.
4. **Music and look.** Run `/music` and `/inspo` (both quick; skip `/inspo` when the brand and taste already settle
   the look, skip `/music` when the user brings their own track or the video is silent).
5. **Build.** `/make-video`.
6. **Review.** `/review` checks every render before the user sees it.
7. **Your feedback.** Run `/feedback` on the render. Work through the comments, render the next version, review it,
   and offer `/feedback` again until the user approves. Then offer `/learn-taste` so the notes become rules.

## Rules
- One step at a time. Say which step you are on in a few words; don't explain the whole system again.
- Ask only what changes the video. Use sensible defaults from `STUDIO.md` and the taste file for the rest, and
  say what you assumed.
- Never skip the brand and script approvals: they are the cheapest place to change anything.
- A user can jump in anywhere ("just cut this footage"): start at the step that fits, but still get the script or
  cut list approved before rendering.
