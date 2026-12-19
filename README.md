# video-studio

**Docs and walkthrough: [designbyhalf.com/lab/video-studio](https://designbyhalf.com/lab/video-studio)**

A video studio for Claude Code. Add the skills, type `/start`, and Claude takes a website or an idea all the way to
finished, checked video files for Reels, TikTok, YouTube or your site. Your feedback is turned into a taste file,
so each video gets closer to how you like things.

## Quick start

```bash
npx skills add designbyhalf/video-studio
```

Then open Claude Code and type:

```
/start
```

Or skip the command and say what you want: "make a launch video for my app".

The studio page opens by itself. Every message from Claude during a video ends with its link (`Studio: http://127.0.0.1:…`), and typing `/start` again reopens the video you were working on.

**First run.** `/start` asks once before installing the tools it needs, and once whether you make videos for a
company of 4 or more people without a Remotion licence (that picks the engine). On yes it installs in the
background and carries on with your brief while it works, into `~/.video-studio`: the video engine (Remotion) and
a headless Chrome for it. For ffmpeg it uses a full ffmpeg already on your machine when it finds one, and
otherwise installs `ffmpeg-static`. Nothing else on your machine changes. Extras such as speech transcription or
downloading reference videos are only offered when a video needs them.

## The studio page

`/start` opens one local page that stays open for the whole video. You go through it in order:

1. **Brief.** What the video is for, who it is for, the length and the format.
2. **Brand, direction and music.** One approval. The direction, the music and the brand appear as they are ready,
   so you can start reading while the rest finishes. If none of the tracks fits, describe the music you want and
   the studio searches for it.
3. **Build.** Progress by step and by scene. The script is shown as a story and can be edited while the video
   builds.
4. **Feedback.** A preview Claude has already reviewed and fixed once. Leave timeline comments on moments and
   ranges. The Text tab changes on-screen words without Claude, within the length each text field allows. Notes
   are applied in place and the new preview swaps in.
5. **Final.** The finished files.

Prefer the terminal? Say so and Claude asks the same questions in chat.

## What happens behind it

- A director (Claude) briefs workers that run in parallel: they read the site, search for music and build.
- It works like a studio. Opus writes the storyboard: where each shot happens, which pieces are in it, where they
  sit and how they move, with real facts from your site in every shot. It plans the film's kit: every place and
  every thing that recurs (product screens, a device, the logo lockup, type, photos, brand shapes).
- Sonnet workers build each kit piece once, in parallel, from the site's own code where there is one. Opus looks at
  all of them on one sheet before any shot is made, and they get one round of fixes.
- Most shots are data (layers and keyframes, like an editor's timeline) played by the engine, so recurring things
  look the same everywhere and the camera moves within a place instead of slides swapping pictures. Code is written
  only for a moment data cannot express.
- Opus looks at three stills of every shot on one contact sheet, and one round of fixes runs before you see the
  preview.
- When you send notes, only the shots that changed are re-rendered. A change to one kit piece re-renders only the
  shots that use it.
- If a session stops halfway (a usage limit, a crash), `/start` carries on from the last finished step.
- Every stage is timed, with the model that did it, in `Projects/<video>/logs/timing.jsonl`. Read it with
  `node skills/video-kit/scripts/timing.mjs <project>`.
- HyperFrames (the fallback engine) does not play data shots yet; it draws their fallback.

## Taste

Your taste file wins over the studio's defaults. It lives in `taste/<name>.md` in your studio folder (or
`~/.video-studio/taste/`); until you have one, the starter taste in `skills/taste/starter.md` is used.
`/learn-taste` turns your feedback into rules in that file.

## Engines

- **Remotion** (default): React motion graphics. Free for individuals, non-profits and companies up to 3 people;
  larger companies need a Remotion licence.
- **HyperFrames**: HTML and GSAP. Used when you say you are a company of 4 or more without a Remotion licence.
  It needs Node 22 or newer.

## Requirements

- Claude Code.
- Node 18 or newer (22 or newer for HyperFrames).
- macOS, Linux or Windows.

## Honest notes

- In the last measured run, a 30 second video took about 17 minutes from brand approval to the preview. That was
  before the latest speed work, which has not been timed yet.
- A run uses a lot of model usage (many workers, with Opus directing). It may not fit inside a small plan's
  usage window.

## Other ways to install

Claude Code plugin:

```
/plugin marketplace add designbyhalf/video-studio
/plugin install video-studio@video-studio
```

The full studio folder (footage, projects, outputs, taste file, setup scripts):

```bash
git clone https://github.com/designbyhalf/video-studio.git my-studio
cd my-studio
./scripts/setup.sh          # installs the core tools and links the skills
./scripts/doctor.sh         # checks everything is ready
claude
```

or `npx github:designbyhalf/video-studio --full`. To use the cloned skills in any folder, run
`./scripts/install-skills.sh` once.

## The flow

```
/start: brief -> /brand -> /storyboard -> /music + /inspo -> /make-video -> /review -> /feedback
                 you approve  you approve                                              you comment
                                                  /taste  <-  /learn-taste  <--------------+
```

You do not need to type the skills. `/start` runs them in order and stops where you should decide. Each skill also
works on its own.

| Command | What it does |
|---|---|
| `/start [idea or url]` | The guided way in: brief, then every step below in order, stopping for your approval |
| `/brand <url, pdf or guideline>` | Reads real colours, fonts, logo, patterns, voice and motion style into `brands/<brand>/` |
| `/storyboard <url or idea> [type] [genre] [ratio] [length]` | Offers 3 directions, writes a timed beat sheet and hands the script back for your approval |
| `/music [mood] [bpm]` | Picks a track from the built-in library, cuts it so its own ending lands on the end card, writes credits |
| `/inspo [feel] [urls]` | Turns reference sites and films into a short style brief |
| `/make-video` | Turns the script into a shot list, builds it with the engine and renders versioned files |
| `/review` | Automatic checks (blank frames, loudness, specs, contact sheet) and a taste check; thumbnails and zips on request |
| `/feedback [video]` | Timeline comments on moments and ranges; Claude fixes every note in the next version |
| `/learn-taste [name]` | Turns your feedback into rules in `taste/<name>.md` |
| `/taste [name] [check file]` | Loads your rules before work, or grades a storyboard or cut against them |

Types: `launch`, `feature`, `explainer`, `reel`, `mockumentary`, `testimonial`, `teaser`.
Genres: `calm-premium`, `punchy`, `documentary`, `comedy`, `cinematic`, `kinetic-type`.
