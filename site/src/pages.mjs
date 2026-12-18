// Every page of the docs site. Body is lightweight markdown, rendered by build.mjs.
// Step blocks:  ::: step 01 /storyboard | Heading   ...markdown...   :::
export const REPO = "designbyhalf/video-studio";
export const INSTALL = `npx skills add ${REPO}`;

export const nav = [
  ["Get started", ["index", "setup", "studio", "engines"]],
  ["How it works", ["pieces", "handbook", "skills"]],
  ["Skills", ["start", "brand", "storyboard", "inspo", "music", "make-video", "review", "feedback", "taste", "learn-taste"]],
  ["Examples", ["launch-video", "footage-to-reel", "every-format", "teach-your-taste"]],
];

export const pages = {
  start: {
    title: "Start",
    skill: "/start",
    lead: "The creative director. Say what video you want and it runs the whole job, stopping only where you should decide.",
    body: `
## When to use it

Whenever you start a new video. You don't have to type it: asking for a video in plain words starts the same flow.

\`\`\`text
/start
\`\`\`

\`\`\`text
make a 30 second launch video for https://your-product.com
\`\`\`

## How it works

/start is a creative director. It talks to you, makes the creative calls and checks everything before you see it. The slow work is done by background workers and scripts, so you are never waiting on a chat.

- **Workers** read your site, search for references, write the story and build the scenes. Each gets a short written brief.
- **Scripts** do the fixed steps: install tools, pick and fit music, render, run checks.
- **Parallel steps.** The moment you send the brief, the brand, three story directions, the music and the references all start at once. After you pick a direction, the full script, the assets and the music fit run together.

Everything is saved on disk. If the chat is reset, say "continue" and it picks up where it stopped.

## What you do

Three short stops, all on [one studio page](studio.html):

1. **Brief.** What it is, the brand, the format and the length.
2. **Brand, direction and music.** Check the brand, pick one of three directions, change the track if you want.
3. **Script.** Every on-screen line and voice line, editable in place.

Then you watch a preview, leave notes on the timeline, and press **Make the final video**.

![The brief page](images/start.webp "Brief")

## First run

It asks once: "To make videos I need to install a few free tools (about 850 MB, no password)". On yes it installs them in the background and carries on with your brief. No Homebrew, no Python. Extras, like speech transcription or downloading reference videos, are only offered when a video needs them.

Rather stay in the terminal? Say so, or start with \`/start --chat\`, and it asks the same questions in chat.
`,
  },


  brand: {
    title: "Brand",
    skill: "/brand",
    lead: "Every video stays on brand. Give it a website, a PDF or a brand guideline, and approve what it found before anything is made.",
    body: `
## When to use it

Before the first video for a brand. [/start](start.html) runs it for you when a brand has no approved kit.

\`\`\`text
/brand https://your-product.com
\`\`\`

\`\`\`text
/brand "Brand guidelines 2025.pdf"
\`\`\`

## What it reads

- **A website:** the real computed colours, fonts, sizes and corner radii from the live pages, the logo from the header, and a few lines of copy for the voice. It also notes whether the brand uses gradients at all.
- **A PDF or brand guideline:** the named colours, the type hierarchy, logo rules and tone of voice, as written. When the guideline and the website disagree, the guideline wins and you're told where.
- **A Figma file:** its colour and type variables, and the logo.

It never guesses a value. If something can't be found, it says so.

## What you get

\`brands/<brand>/\` with:

- \`brand.json\`: colours with their roles, fonts, type scale, logos, shapes, patterns, motion and voice, read by every build
- \`BRAND.md\`: the same in words, plus notes for video: background, captions, end card, how the logo moves
- the fonts, logos and pattern images it found

## You approve it

![The brand board](images/brand.webp "Brand board")

A brand board opens: colour swatches you can correct in place, type specimens in the real fonts, the logo on light and dark, patterns, motion and voice, each with room for a note. Approve it, or send changes and it comes back fixed. The storyboard doesn't start on a draft brand.
`,
  },
  feedback: {
    title: "Feedback",
    skill: "/feedback",
    lead: "Give notes the way an editor wants them: on the timeline. Click a moment or drag across a range, write what's wrong, and send it all at once.",
    body: `
## When to use it

After every new version. Claude offers it when it shows you a render.

\`\`\`text
/feedback
\`\`\`

\`\`\`text
/feedback Output/launch-9x16-v3.mp4
\`\`\`

## The review page

![The feedback page](images/feedback.webp "Feedback")

- **Pause and type.** Pausing puts the cursor in the comment box, already set to that moment. Press Enter and the note is pinned there.
- **Drag for a stretch.** Drag across the Comments lane to comment on a range, and pull its edges to adjust it. Edges snap to the playhead.
- **Notes on the whole video.** Press the × on the time tag and the note is about the whole video instead.
- **Two lanes.** The top lane is the video with a ruler and the script's beats as diamonds; it only moves the playhead. The lane below holds every comment as a numbered block.
- **Numbered as you write.** The newest comment sits at the top of the list, and each one keeps its number on the timeline.
- **Fix as you go.** Select a comment to edit it in place, trim or move its block, or delete it (with Undo). Cmd+Z undoes any change.
- **Earlier rounds** sit behind the history icon, newest first, so you can check they were fixed and add a note again.
- **Send feedback** sends every note to Claude in one batch. Sending with no comments means approved.

Your comments are kept if you refresh. If the page can't reach Claude, it copies the notes as text so you can paste them into the chat.

## What happens next

1. Claude matches each note to its beat and lists what it will change, one line per note.
2. It fixes them all in one pass, renders the next version and runs [/review](review.html).
3. It shows the new version with what changed for each note, and offers the page again.
4. Once you're happy, [/learn-taste](learn-taste.html) turns the notes into rules, so you don't give the same one twice.
`,
  },
  index: {
    title: "Overview",
    lead: "Claude Code skills that turn a website or an idea into a finished video, and learn what you like as you go.",
    body: `
## Start here

Two steps. Add the skills, then open Claude Code in any folder and type:

\`\`\`bash
npx skills add ${REPO}
\`\`\`

\`\`\`text
/start
\`\`\`

Or just say what you want, like "make a 30 second launch video for my app". See [Setup](setup.html) for the details.

## What happens

One studio page opens and stays open for the whole video. You stop three times. In between, Claude works in the background and the page shows its progress.

**1. You fill in a short brief.** What it is, which brand, the format and the length. Pick up an earlier project from the same page.

![The brief page](images/start.webp "Brief")

**2. You check the brand, the direction and the music.** Claude reads your website, PDF or brand guideline and shows what it found: colours, type, logo, patterns and voice. Correct anything in place. It offers three story directions and picks a track for you. You can change any of them.

![The brand board](images/brand.webp "Brand board")

**3. You approve the script.** Every on-screen line and every voice line comes back to you. Edit any of them directly.

![The script page](images/script.webp "Script")

**4. Claude builds it.** A fast preview first, then the final. Each render is checked frame by frame before you see it.

**5. You give notes on the timeline.** Click a moment or drag across a range, write what's wrong and send it all at once. Only the shots you commented on are rendered again. Press **Make the final video** when you're happy.

![The feedback page](images/feedback.webp "Feedback")

## It starts with my taste

Out of the box it works the way I make launch films: short and punchy, few words on screen, flat brand colours, soft UI sounds and music whose ending lands on the end card. That's months of my own notes, written down as rules.

Every note you give replaces my rules with yours, one at a time. After a few videos it's your taste, not mine. See [Teach Claude your taste](teach-your-taste.html).

## Going deeper

- [The studio page](studio.html): what each stop looks like
- [Engines](engines.html): Remotion by default, HyperFrames as a fallback
- [Pieces and templates](pieces.html) and [the handbook](handbook.html): what the director builds with and what it knows
- [All skills](skills.html): every step is also a skill you can run on its own
`,
  },

  skills: {
    title: "All skills",
    lead: "/start runs these in order. Each one also works on its own.",
    body: `
| Command | What it does |
|---|---|
| \`/start [idea or url]\` | The way in. Runs every step below in order and stops where you decide |
| \`/brand <url, pdf or guideline>\` | Reads real colours, fonts, logo, patterns, voice and motion style into \`brands/<brand>/\` |
| \`/storyboard <url or idea>\` | Offers three directions, writes a timed beat sheet and hands the script back for approval |
| \`/music [mood] [bpm]\` | Picks a track from the built-in library and cuts it so its own ending lands on the end card |
| \`/inspo [feel] [urls]\` | Turns reference sites and films into a short style brief |
| \`/make-video\` | Turns the script into a shot list, builds it and renders versioned files |
| \`/review\` | Automatic checks (blank frames, loudness, specs, contact sheet) and a taste check |
| \`/feedback [video]\` | Timeline comments on moments and ranges; every note is fixed in the next version |
| \`/learn-taste [name]\` | Turns your feedback into rules in \`taste/<name>.md\` |
| \`/taste [name] [check file]\` | Loads your rules before work, or grades a cut against them |

Types: launch, feature, explainer, reel, mockumentary, testimonial, teaser.
Genres: calm-premium, punchy, documentary, comedy, cinematic, kinetic-type.

\`\`\`text
/start
brief  >  /brand  >  /storyboard  >  /music + /inspo  >  /make-video  >  /review  >  /feedback
                                                              /taste  <  /learn-taste  <
\`\`\`
`,
  },

  studio: {
    title: "The studio page",
    lead: "One local page for the whole video. It stays open while Claude works and shows what is happening.",
    body: `
## One page, three stops

\`/start\` opens the page once. It does not close between steps. You answer at three points:

1. **Brief:** what it is, the brand, the type, the ratios and the length. Add footage and reference links here.
2. **Brand, direction and music:** the brand board, three story directions and the chosen track, all on one screen. Fix a colour in place, pick a direction, or change the track.
3. **Script:** every beat with its on-screen text and voice line. Edit any line word for word.

![The brand board](images/brand.webp "Brand board")

## Live progress

Between stops, the page shows what the workers are doing in plain words, with a percentage and a time estimate when there is one. Brand, directions and music appear as their files land, so you rarely wait on an empty screen. If Claude needs your attention in the chat, the page shows a banner.

## Preview, then final

The first render is a fast preview (720p). Watch it and leave notes on the timeline: click a moment or drag across a range. Only the shots you commented on are rendered again.

![The feedback page](images/feedback.webp "Feedback")

When there are no more notes, press **Make the final video**. The final renders at full size, is checked again, and comes with thumbnails and music credits on the last page.

## Chat mode

No browser, or you prefer the terminal? Start with \`/start --chat\`, or pick **Use chat instead** on the first screen. Claude asks the same questions in chat and posts the script as a numbered list.

In the Claude desktop app the page opens in the side browser pane. Elsewhere it opens in your browser.
`,
  },

  engines: {
    title: "Engines",
    lead: "Two ways to draw the video. Remotion is the default. HyperFrames is the fallback.",
    body: `
## Remotion (default)

React motion graphics, rendered to MP4. Every piece and template in the studio is built for it. Remotion is free for individuals, non-profits and companies up to 3 people. Larger companies need a Remotion licence.

## HyperFrames (fallback)

HTML and GSAP. It reads the same shot list and renders the six templates with a smaller set of pieces. It is used when Remotion is not available on the machine, or when your company needs a licence for Remotion and doesn't have one. On first run, /start asks one question about this and remembers the answer.

## What gets installed

The first time you make a video, the studio installs the engine, ffmpeg and a headless Chrome into \`~/.video-studio\`, about 850 MB. It runs in the background while you fill in the brief. It uses a system ffmpeg if you already have a full one. Nothing else on your machine changes.

## Faster renders

- The preview renders at 720p.
- Each scene is cached. After feedback, only the scenes you changed are rendered again.
- The engine warms up while you are still answering the brief.
`,
  },

  pieces: {
    title: "Pieces and templates",
    lead: "Every video is built from the same small parts. They take their colours, fonts and motion from the brand, so two brands look different.",
    body: `
## Pieces

| Group | Piece | In plain words |
|---|---|---|
| Type | Word stamp | Words land one at a time, slightly big and tilted, then settle |
| Type | Line reveal | Each line slides up from behind an invisible edge |
| Type | Big statement | One short line, sized to fill the frame |
| Type | Karaoke captions | The line shows and each word lights up as it is spoken |
| Type | Number roll, highlight | A figure rolls to its value; a bar sweeps in behind a word |
| Objects | Drop and settle | An object falls in, lands and rests at a lean. It can travel into the next scene for a match cut |
| Objects | Brand shapes | The brand's own shapes pile up, swap or float on the beat |
| Screens | Device | A real screenshot in a laptop, phone or browser frame |
| Screens | Card flip | A card or screen turns over to show the next thing |
| Screens | Scrolling page | A long page scrolls slowly inside its frame |
| Screens | Slow push-in | The camera moves gently closer so nothing is ever still |
| People | Presenter cut-out | The speaker cut out of their room, on the brand background |
| People | Face and window | The full-frame speaker shrinks into a small window and back |
| People | Team grid | People drop in one per beat, each on their own colour |
| Endings | Logo build | The logo forms from its own parts |
| Endings | End card | Logo and web address land on the final music hit |
| Texture | Grain | Very subtle, only when the brand or your taste asks for it |

## Transitions

The brand picks one family and the director uses it all through the video. There are no crossfades.

- **Sheet wipe:** a straight or torn-edge sheet crosses the frame. A brand shape can ride the edge.
- **Match cut:** an object stays in place while the scene around it changes.
- **Soft blur push:** a short, blurred slide.
- **Also available:** push, circle and shape wipes, zoom through, morph, mask reveal, colour flip, light streak, whip, flip. Glitch is used only when the brand allows it.

## Templates

| Type | Scene order |
|---|---|
| Launch | brand shapes or statement, device screens, logo build, end card |
| Feature | statement, device screens, number, end card |
| Explainer | statement, numbered steps with a screen, end card |
| Testimonial | quote, team, number, end card |
| Reel | like launch, vertical first |
| Talking head | presenter, captions, end card |

A beat in your script can name its own scene, and that always wins over the default order.
`,
  },

  handbook: {
    title: "The handbook",
    lead: "What the director knows. It reads it before it plans a video, so the plan is made of numbers, not adjectives.",
    body: `
The handbook is a set of short notes the director opens as it needs them. It reads the index once per video and only the topics that apply, so it adds almost nothing to a run's time or cost.

## What it covers

- **Cuts and pace:** which cut to use, how long a shot lasts for each kind of material, and how to land cuts on the beat.
- **Transitions:** one transition family per video, and which family suits which brand personality.
- **Type:** how words appear, how many fit on a card, how long to hold them.
- **Camera and motion:** camera moves, easing and timing ranges, and when to keep still.
- **Sound:** where the hits go, whooshes and bridges, music ducking and silence.
- **Brand motion:** how to read a brand into motion tokens (easing, durations, distance, stagger, allowed transitions), with ten ready sets.
- **Structures:** the beat pattern, length and hook for each video type.
- **Product UI:** how to show screens so they read and look real.
- **Real films:** signature moves from 14 launch films, and worked shot lists.
- **Not generic:** one big idea, one repeating motif, and a list of template habits to avoid.
- **Checklist:** run before the preview, and again by the taste check.

## How it is used

The director turns it into a shot list: for every shot, the scene, the words, the media, the transition with its length in milliseconds, the type reveal, the camera move and the sound hits. For example: "match cut on the laptop screen, 600 ms, ease-out; words stagger 60 ms apart". The workers build exactly that.

For you, it means a video that has one idea and one motif running through it, and that doesn't look like every other template.
`,
  },


  setup: {
    title: "Setup",
    lead: "Two commands. No Homebrew and no password.",
    body: `
## Install the skills

\`\`\`bash
npx skills add ${REPO}
\`\`\`

Open Claude Code in any folder and type:

\`\`\`text
/start
\`\`\`

## First run

\`/start\` asks once: "To make videos I need to install a few free tools (about 850 MB, no password)". Say yes and it installs the video engine, ffmpeg and a headless Chrome into \`~/.video-studio\` in the background, while you fill in the brief. Nothing else on your machine changes.

Extras, such as speech transcription or downloading reference videos, are offered only when a video needs them.

It also asks one line about your company, because the default engine, Remotion, needs a licence for companies of 4 or more people. See [Engines](engines.html).

## As a plugin

If you prefer plugins, inside Claude Code:

\`\`\`text
/plugin marketplace add ${REPO}
/plugin install video-studio@video-studio
\`\`\`

## The full studio folder

For a ready folder with footage, projects, outputs, a taste file and setup scripts:

\`\`\`bash
git clone https://github.com/${REPO}.git my-studio
cd my-studio
./scripts/setup.sh
./scripts/doctor.sh
claude
\`\`\`

\`setup.sh\` installs the core tools and links the skills. \`doctor.sh\` checks that everything is ready. To use the cloned skills in any folder, run \`./scripts/install-skills.sh\` once. The same folder is also available with \`npx github:${REPO} --full\`.

## Where things go

\`\`\`text
Assets/            your raw footage, never modified
Projects/<slug>/   one folder per video
Output/            finished videos: <project>-<ratio>-v<N>.mp4
brands/<brand>/    colours, fonts and logo for each brand
taste/             your taste file
~/.video-studio/   engine, tools, cached music (shared by all projects)
\`\`\`
`,
  },
  storyboard: {
    title: "Storyboard",
    skill: "/storyboard",
    lead: "Agree on one story before anything renders. A storyboard is cheap to change; a render isn't.",
    body: `
## When to use it

At the start of every video. Give it a website, an idea or a folder of footage.

\`\`\`text
/storyboard https://your-product.com type=launch ratio=9x16 length=30s
\`\`\`

\`\`\`text
/storyboard an app that reminds students of visa deadlines, genre=punchy
\`\`\`

## What it does

1. Reads the site or idea and pulls the real names, numbers and features. It never invents them.
2. Runs it through **StoryBrand**: the viewer is the hero, the product is the guide, the plan has three steps.
3. Does a copy pass: one idea per line, in the viewer's words, nothing the picture already says.
4. Offers **three directions**, each with a hook, structure, tone, why it works and the risk.
5. You pick one, or mix them. It writes a **beat sheet**: timings, on-screen text, voice, sound and the bridge into the next beat.
6. It hands back the **final brand and script** to approve. A page shows the brand's colours and fonts and every beat's on-screen text and voice: edit any line in place, leave a note on a beat, then approve. Nothing is built until you do. Prefer the terminal? It posts the script as a numbered list instead.

## Options

| Option | Values |
|---|---|
| type | launch, feature, explainer, reel, mockumentary, testimonial, teaser |
| genre | calm-premium, punchy, documentary, comedy, cinematic, kinetic-type |
| ratio | 9x16, 4x5, 16x9 |
| length | 6s, 15s, 30s, 60s |

![The script page](images/script.webp "Script")

## What you get

\`Projects/<slug>/storyboard.md\` and \`script.json\` (the exact approved copy), ready for [/music](music.html) and [/make-video](make-video.html).
`,
  },

  inspo: {
    title: "Inspiration",
    skill: "/inspo",
    lead: "Take principles from references, never their logos or layouts.",
    body: `
## When to use it

After the storyboard, when the look isn't settled, or when you have a video you want to feel like.

\`\`\`text
/inspo calm fintech launch, https://example.com/reference-video
\`\`\`

## What it does

It looks at the references you give, the sites listed in your taste file and anything in \`Assets/Reference/\`. Videos are broken into frames so it can see cut timing and how text moves.

## What you get

A **Look** section in the storyboard, about fifteen lines: type sizes relative to the frame, layout and safe areas, easing and durations, allowed and banned transitions, colour and grain, and pacing.
`,
  },

  music: {
    title: "Music",
    skill: "/music",
    lead: "A track chosen for you, that won't get your video muted, and that ends when the video ends.",
    body: `
## When to use it

[/start](start.html) does this for you, in parallel with the brand and the directions. Run it on its own to pick again.

\`\`\`text
/music funk, around 115 bpm
\`\`\`

## What it does

1. **Picks from a built-in library** by video type, length, mood and brand. Every track in the library has been checked for Content ID, so Instagram, TikTok and YouTube won't claim it.
2. **Offers three alternatives.** On the studio page, the chosen track plays in place and a button changes it.
3. **Avoids repeats.** It remembers which tracks each brand has used.
4. **Searches the web only if nothing fits.**
5. **Fits it:** whole bars are taken out of the middle so the song's own ending lands on the end card, and the tempo moves by 8% or less to match the cuts.
6. **Writes a beat map** so cuts and text land on beats.

## What you get

A fitted track, a beat map, and a credits file with the licence and the date it was checked.
`,
  },
  "make-video": {
    title: "Make Video",
    skill: "/make-video",
    lead: "Turns the approved script into a shot list, then builds a preview, then the final.",
    body: `
## When to use it

Once the script is approved. [/start](start.html) calls it for you.

\`\`\`text
/make-video launch-film 9x16 draft
\`\`\`

## What it does

- Probes every source and reads clip names, which often carry notes like "use last few seconds".
- Transcribes speech when cuts or captions depend on words.
- Writes a shot list using [the handbook](handbook.html): scene, words, media, transition, type reveal, camera move and sound hits for every shot.
- Builds it from [the pieces](pieces.html) with the default engine, Remotion (or [HyperFrames](engines.html) as a fallback).
- Renders a 720p preview first, then the final at full size. After notes, only changed scenes are rendered again.
- Lays out each ratio on its own. 9:16 is never a crop of 16:9.

## What you get

\`Output/<project>-<ratio>-v<N>.mp4\`. The version goes up on every change and nothing is overwritten. [/review](review.html) runs before you see it, then [/feedback](feedback.html) opens it for your notes.

It won't start without a script you approved, and it only uses the approved brand: its colours, fonts and shapes, with flat colour unless the brand uses gradients.
`,
  },
  review: {
    title: "Review",
    skill: "/review",
    lead: "Nobody sees a render until every frame, the sound and your taste have been checked.",
    body: `
## When to use it

After every render, and before delivering.

\`\`\`text
/review Output/launch-film-9x16-v3.mp4 deliver
\`\`\`

## What it checks

- **Specs:** H.264, 30 fps, exact size, colour tags, duration matches the beat sheet.
- **Frames:** a contact sheet it actually looks at, plus a scan for blank or glitched frames.
- **Text:** spelling, real names, nothing under the app's buttons, on screen long enough to read.
- **Sound:** -14 LUFS, no clipping, no clicks at cuts, the music ends on its ending.
- **Taste:** every rule in your taste file. HARD rules must pass.

## With \`deliver\`

One folder per video with every ratio, a thumbnail made for each ratio, music credits, a README and zips per platform.
`,
  },

  taste: {
    title: "Taste",
    skill: "/taste",
    lead: "Your rules, applied before the work and checked after it.",
    body: `
## Load mode

Runs before storyboarding and building. It prints the five to ten rules that matter most for this video so you can see what will be applied.

\`\`\`text
/taste
\`\`\`

## Check mode

Grades a storyboard, a contact sheet or a video against your rules.

\`\`\`text
/taste check Output/launch-film-9x16-v3.mp4
\`\`\`

\`\`\`text
Taste check: launch-film-9x16-v3.mp4 against taste/you.md
HARD fails (must fix):
- 0:04 black card between beats 2 and 3 -> put the title over footage  [No black frames]
Soft fails (your call):
- 0:11 three lines of text on screen  [Fewer words on screen]
Score: 21/23 rules
\`\`\`

Rules are scoped, so one brand's colours never leak into another brand's video.
`,
  },

  "learn-taste": {
    title: "Learn Taste",
    skill: "/learn-taste",
    lead: "Every piece of feedback you give becomes a rule, so you only have to say it once.",
    body: `
## When to use it

At the end of a feedback round, or whenever you say something you never want to repeat.

\`\`\`text
/learn-taste
\`\`\`

## What it does

1. Reads the conversation: every "too slow", every "love it", every choice between options.
2. Turns each into a rule, generalised one step and kept in your words.
3. Tags its scope: \`[general]\`, \`[brand: X]\` or \`[type: reel]\`. One-off instructions are left out.
4. Marks it **HARD** if you said never or always, or rejected the same thing twice.
5. Merges with what's there. Newer feedback wins, and the old rule is retired with a date.

## What a rule looks like

\`\`\`markdown
- **No dead zones.** Every second has motion or a line. [general] HARD
  Why: the 48 s launch cut felt slow; the approved cut is 27.7 s.
  Seen in: launch video v1 -> v2.
\`\`\`

No taste file yet? The skills start from [Half's starter taste](https://github.com/${REPO}/blob/main/skills/taste/starter.md), and your feedback overrides it rule by rule.
`,
  },

  "launch-video": {
    title: "Launch video from a website",
    workflow: true,
    lead: "Take a product site to a 30-second launch film in every format.",
    when: "You have a product and a website, and no footage. Skip step 2 if your brand already has a settled look.",
    chain: "/storyboard https://your-product.com type=launch, then /inspo, /music, /make-video and /review deliver",
    body: `
::: step 01 /storyboard | Find the story
Give it the site. Read the three directions and pick the one you'd stop scrolling for.
\`\`\`text
/storyboard https://your-product.com type=launch ratio=16x9 length=30s
\`\`\`
You get a beat sheet with a hook, three product beats and an end card.
:::

::: step 02 /inspo | Settle the look
Point it at a launch film you love.
\`\`\`text
/inspo calm and premium, https://example.com/launch-you-like
\`\`\`
You get a style brief: type, motion, transitions, pacing.
:::

::: step 03 /music | Find the track
\`\`\`text
/music upbeat funk, ends with a clear hit
\`\`\`
You get a fitted track whose ending lands on the end card, and a beat map.
:::

::: step 04 /make-video | Build it
\`\`\`text
/make-video launch 16x9 draft
\`\`\`
Watch the draft. Say what's wrong in plain words.
:::

::: step 05 /review | Check and deliver
\`\`\`text
/review Output/launch-16x9-v2.mp4 deliver
\`\`\`
You get 16:9, 9:16 and 4:5 files, thumbnails, credits and zips.
:::

## What you end up with

- A launch film your team agreed on before it was built
- Music that won't get muted
- Every format, checked frame by frame
- Your feedback saved as rules with [/learn-taste](learn-taste.html)
`,
  },

  "footage-to-reel": {
    title: "Edit raw footage into a reel",
    workflow: true,
    lead: "Interviews, b-roll and skits into one smooth vertical episode.",
    when: "You shot on a phone and have a folder of clips.",
    chain: "/storyboard Assets/ type=mockumentary ratio=9x16, then /make-video and /review",
    body: `
::: step 01 /storyboard | Build the story from what you shot
\`\`\`text
/storyboard the clips in Assets/ type=mockumentary ratio=9x16 length=60s
\`\`\`
It lists every clip, reads the file names, and plans beats that lead into each other, not jump cuts.
:::

::: step 02 /make-video | Cut it voice-first
\`\`\`text
/make-video episode-01 9x16 draft
\`\`\`
Voices start over b-roll before the speaker appears. Titles sit over footage, never on black. Dialogue is cleaned to a studio feel.
:::

::: step 03 /taste | Check it against your rules
\`\`\`text
/taste check Output/episode-01-9x16-v1.mp4
\`\`\`
:::

::: step 04 /learn-taste | Save what you told it
\`\`\`text
/learn-taste
\`\`\`
The next episode starts from everything you said about this one.
:::
`,
  },

  "every-format": {
    title: "One video into every format",
    workflow: true,
    lead: "16:9 for YouTube, 9:16 for Reels, 4:5 for the feed, each laid out properly.",
    when: "You have an approved master and need it everywhere.",
    chain: "/make-video <project> 9x16 final, then 4x5, then /review deliver",
    body: `
::: step 01 /make-video | Re-lay out, don't crop
\`\`\`text
/make-video launch 9x16 final
/make-video launch 4x5 final
\`\`\`
Text is re-placed for each ratio's safe areas. Websites switch to their mobile layout.
:::

::: step 02 /review | Package it
\`\`\`text
/review Output/ deliver
\`\`\`
One folder per video, a thumbnail per ratio, and a zip per platform.
:::
`,
  },

  "teach-your-taste": {
    title: "Teach Claude your taste",
    workflow: true,
    lead: "Turn months of 'no, not like that' into a file anyone on your team can use.",
    when: "After your first few videos, or when someone new joins.",
    chain: "/learn-taste all-notes, then /taste on the next video",
    body: `
::: step 01 /learn-taste | Collect what you've said
\`\`\`text
/learn-taste you all-notes
\`\`\`
It reads this conversation and your project notes, and writes \`taste/you.md\`.
:::

::: step 02 /taste | Read it back
\`\`\`text
/taste
\`\`\`
Fix anything that's a guess. Delete anything that was a one-off.
:::

::: step 03 /taste | Use it as a reviewer
\`\`\`text
/taste check Output/next-video-9x16-v1.mp4
\`\`\`
A second pair of eyes that has your taste, on every render.
:::
`,
  },
};
