# video-studio

A ready-to-use video studio for Claude Code. Clone it, run one setup script, and type `/storyboard` in Claude Code
(terminal or VS Code). Claude then takes a website or an idea all the way to finished, checked video files for
Reels, TikTok, YouTube or your site.

It comes with a **taste file** that learns from your feedback, so every video gets closer to how *you* like things.

## Quick start

```bash
git clone <this repo> my-studio
cd my-studio
./scripts/setup.sh          # installs ffmpeg, whisper.cpp, Node 22, Python 3.12, yt-dlp, Remotion starter
./scripts/doctor.sh         # checks everything is ready
claude                      # or open the folder in VS Code with the Claude Code extension
```

Just want the skills in an existing project?

```bash
npx skills@latest add Ad1-tya/video-studio
```

Then in Claude Code:

```
/storyboard https://your-product.com type=launch ratio=9x16
```

The skills live in `skills/` and are linked into `.claude/skills/`, so Claude Code picks them up automatically when you open this folder (setup re-creates the links if your system dropped them, e.g. on Windows).
To use them in **any** folder, run `./scripts/install-skills.sh` once.

`./scripts/setup.sh --full` also downloads the multilingual whisper model (Nepali, Hindi and 97 more languages)
and installs community motion-design skills (kinetic type, lower thirds, b-roll, ads).

## The flow

```
/storyboard  ->  /music + /inspo  ->  /make-video  ->  /review  ->  you watch it
     ^                                                                  |
     |                     /taste  <-  /learn-taste  <-  your feedback -+
```

| Command | What it does |
|---|---|
| `/storyboard <url or idea> [type] [genre] [ratio] [length]` | Reads a website or an idea, runs it through StoryBrand and a copy pass, offers 3 directions, you pick one, it writes a timed beat sheet |
| `/music [mood] [bpm]` | Finds a royalty-free track (Pixabay by default), avoids Content ID, lands the song's ending on the end card, writes credits |
| `/inspo [feel] [urls]` | Turns your inspiration sites and reference videos into a short style brief |
| `/make-video` | Builds and renders the storyboard with ffmpeg, Remotion or HyperFrames; versioned file names |
| `/review` | Contact sheet, blank-frame scan, loudness, taste check, then thumbnails per ratio and zips for socials |
| `/learn-taste [name]` | Turns the feedback you gave in the conversation into rules in `taste/<name>.md` |
| `/taste [name] [check file]` | Loads your rules before work, or grades a storyboard or cut against them |

Types: `launch`, `feature`, `explainer`, `reel`, `mockumentary`, `testimonial`, `teaser`.
Genres: `calm-premium`, `punchy`, `documentary`, `comedy`, `cinematic`, `kinetic-type`.

## Docs site

`site/index.html` is a one-file docs site (skill pages and step-by-step workflows). Edit the content in
`site/src/pages.mjs`, then rebuild with `node site/src/build.mjs`. Host the `site/` folder anywhere static.

## Folders

```
skills/             the 7 studio skills (edit freely; linked into .claude/skills/)
Assets/             your raw footage, never modified (git-ignored)
Projects/<slug>/    one folder per video: storyboard.md, music/, build scripts  (./scripts/new-project.sh <slug> [remotion])
Output/             finished renders, <project>-<ratio>-v<N>.mp4 (git-ignored)
brands/<brand>/     BRAND.md, fonts, logos for each brand you make videos for
taste/              starter.md (Half's taste, used until you have your own), TEMPLATE.md, and your own file (git-ignored)
templates/          beat sheet, STUDIO.md, Remotion starter
scripts/            setup, doctor, env, install-skills, new-project
STUDIO.md           your folders, tools and delivery defaults (edit this)
CLAUDE.md           rules Claude follows in this folder
```

## Make it yours

1. **Brand:** copy `brands/example` to `brands/<your-brand>` and fill in colours, fonts and logo.
2. **Taste:** make one video, give Claude honest feedback, then run `/learn-taste`. Your rules land in
   `taste/<you>.md`, each with the reason and the video it came from. Rules you state as "never" or "always"
   become HARD rules that `/review` enforces.
   Until then the skills use `taste/starter.md`, Half's own taste, built from months of real feedback.
3. **Studio:** edit `STUDIO.md` if your folders, ratios or loudness targets differ.

## Requirements

- macOS with Homebrew (tested). Linux works if you install the tools yourself (`SKIP_TOOLS=1 ./scripts/setup.sh`).
- Claude Code (CLI, desktop or VS Code extension).
- About 2 GB of disk for tools and models, plus room for renders.
- For `/music` and `/inspo`: a browser Claude can drive (Claude in Chrome or the desktop app's browser).
- Remotion is free for individuals and small teams; larger companies need a licence (remotion.dev/license).

## Licence

MIT for this repo. Music, footage and fonts you use keep their own licences; `/music` records each track's licence.
