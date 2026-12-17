# video-studio

**Docs and walkthrough: [designbyhalf.com/lab/video-studio](https://designbyhalf.com/lab/video-studio)**

A ready-to-use video studio for Claude Code. Clone it, run one setup script, and type `/start` in Claude Code
(terminal, desktop app or VS Code), or just say what video you want. Claude walks you through it step by step and
takes a website or an idea all the way to finished, checked video files for Reels, TikTok, YouTube or your site.

It comes with a **taste file** that learns from your feedback, so every video gets closer to how *you* like things.

## Quick start

```bash
npx github:designbyhalf/video-studio
```

It asks whether you want the full studio (recommended) or just the skills, then installs only the tools you're
missing. Or set it up by hand:

```bash
git clone <this repo> my-studio
cd my-studio
./scripts/setup.sh          # installs ffmpeg, whisper.cpp, Node 22, Python 3.12, yt-dlp, Remotion starter
./scripts/doctor.sh         # checks everything is ready
claude                      # or open the folder in VS Code with the Claude Code extension
```

Just want the skills in an existing project?

```bash
npx skills@latest add designbyhalf/video-studio
```

Then type `/start`. It first offers to clone the full studio (recommended) or keep just the skills, then checks for
ffmpeg, whisper.cpp, Node, Python and yt-dlp and offers to install whatever is missing (Homebrew on macOS). Running
`./scripts/setup.sh` again is safe too: anything already installed is skipped.

Then in Claude Code:

```
/start
```

or skip the guide and go straight to a step: `/storyboard https://your-product.com type=launch ratio=9x16`

The skills live in `skills/` and are linked into `.claude/skills/`, so Claude Code picks them up automatically when you open this folder (setup re-creates the links if your system dropped them, e.g. on Windows).
To use them in **any** folder, run `./scripts/install-skills.sh` once.

`./scripts/setup.sh --full` also downloads the multilingual whisper model (Nepali, Hindi and 97 more languages)
and installs community motion-design skills (kinetic type, lower thirds, b-roll, ads).

## The flow

```
/start: brief -> /brand -> /storyboard -> /music + /inspo -> /make-video -> /review -> /feedback
                   you approve   you approve                                         you comment
                                                  /taste  <-  /learn-taste  <--------------+
```

You never have to type the skills: `/start` (or just asking for a video) runs them in order and stops wherever
you should decide. Each stop opens a small local page: the brief, the brand board, the script, and a video review
page with a timeline for timestamped and range comments. Prefer the terminal? Say so and it asks in chat instead.

| Command | What it does |
|---|---|
| `/start [idea or url]` | The guided way in: asks for the brief, then runs every step below in order, stopping for your approval |
| `/brand <url, pdf or guideline>` | Pulls real colours, fonts, logo, patterns and voice into `brands/<brand>/`, then shows a brand board to approve or correct |
| `/storyboard <url or idea> [type] [genre] [ratio] [length]` | Reads a website or an idea, runs it through StoryBrand and a copy pass, offers 3 directions, you pick one, it writes a timed beat sheet and hands the final script back for you to edit and approve |
| `/music [mood] [bpm]` | Finds a royalty-free track (Pixabay by default), avoids Content ID, lands the song's ending on the end card, writes credits |
| `/inspo [feel] [urls]` | Turns your inspiration sites and reference videos into a short style brief |
| `/make-video` | Builds and renders the storyboard with ffmpeg, Remotion or HyperFrames; versioned file names |
| `/review` | Contact sheet, blank-frame scan, loudness, taste check, then thumbnails per ratio and zips for socials |
| `/feedback [video]` | Opens a review page: play the video, click the timeline to comment on a moment or drag for a range, press Send feedback, and Claude fixes every note in the next version |
| `/learn-taste [name]` | Turns the feedback you gave in the conversation into rules in `taste/<name>.md` |
| `/taste [name] [check file]` | Loads your rules before work, or grades a storyboard or cut against them |

Types: `launch`, `feature`, `explainer`, `reel`, `mockumentary`, `testimonial`, `teaser`.
Genres: `calm-premium`, `punchy`, `documentary`, `comedy`, `cinematic`, `kinetic-type`.
