// Every page of the docs site. Body is lightweight markdown, rendered by build.mjs.
// Step blocks:  ::: step 01 /storyboard | Heading   ...markdown...   :::
export const REPO = "designbyhalf/video-studio";
export const INSTALL = `npx github:${REPO}`;

export const nav = [
  ["Get started", ["index", "setup"]],
  ["Skills", ["start", "brand", "storyboard", "inspo", "music", "make-video", "review", "feedback", "taste", "learn-taste"]],
  ["Examples", ["launch-video", "footage-to-reel", "every-format", "teach-your-taste"]],
]

export const pages = {
  start: {
    title: "Start",
    skill: "/start",
    lead: "The guided way in. Say what video you want and Claude takes you through every step, stopping wherever you should decide.",
    body: `
## When to use it

Whenever you start a new video, especially if you don't know the other skills yet. You don't even have to type it: asking for a video in plain words starts the same flow.

\`\`\`text
/start
\`\`\`

\`\`\`text
make a 30 second launch video for https://your-product.com
\`\`\`

## What it does

If you installed only the skills, it first offers to set up the full studio (recommended). Then it checks that the tools it needs are installed, and offers to install anything that's missing. It runs every other skill in order and stops wherever you should decide: the brief, the brand, the script and your notes on each version. The [overview](index.html) walks through each step with the page you'll see.

![The brief page](images/start.webp "Brief")

You can jump in anywhere ("just cut this footage") and it starts at the step that fits. Rather stay in the terminal? Say so and Claude asks the same questions in chat.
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

\`\`\`text
/start
\`\`\`

## What happens

**1. You fill in a short brief.** What it is, which brand, the format and the length, any custom size included. Pick up an earlier project from the same page.

![The brief page](images/start.webp "Brief")

**2. You check the brand.** Claude reads your website, PDF or brand guideline and shows what it found: colours, type, logo, patterns and voice. Correct anything in place, then approve it.

![The brand board](images/brand.webp "Brand board")

**3. You approve the script.** Claude offers three story directions. Once you pick one, every on-screen line and every voice line comes back to you. Edit any of them directly.

![The script page](images/script.webp "Script")

**4. Claude builds it.** Music, motion, sound and every format. Each render is checked frame by frame before you see it.

**5. You give notes on the timeline.** Pause where something's off and type, or drag across a stretch. Send it all at once. The next version comes back with every note fixed.

![The feedback page](images/feedback.webp "Feedback")

## It starts with my taste

Out of the box it works the way I make launch films: short and punchy, few words on screen, flat brand colours, soft UI sounds and music whose ending lands on the end card. That's months of my own notes, written down as rules.

Every note you give replaces my rules with yours, one at a time. After a few videos it's your taste, not mine. See [Teach Claude your taste](teach-your-taste.html).

## Going deeper

Every step is also a skill you can run on its own, like [/brand](brand.html) for a new brand kit or [/feedback](feedback.html) on any video. The [examples](launch-video.html) show common jobs end to end.
`,
  },
  index: {
    title: "Overview",
    lead: "Claude Code skills that turn a website or an idea into a finished video, and learn what you like as you go.",
    body: `
## Start here

You only need one command. Install the skills, open Claude Code in any folder and type:

\`\`\`text
/start
\`\`\`

Or just say what you want, like "make a 30 second launch video for my app". Claude takes it from there, one step at a time, and a small page opens in your browser whenever you need to decide something.

## What happens

**1. You fill in a short brief.** What it is, which brand, the format and the length. Pick up an earlier project from the same page.

![The brief page](images/start.webp "Brief")

**2. You check the brand.** Claude reads your website, PDF or brand guideline and shows what it found: colours, type, logo, patterns and voice. Correct anything in place, then approve it.

![The brand board](images/brand.webp "Brand board")

**3. You approve the script.** Claude offers three story directions. Once you pick one, every on-screen line and every voice line comes back to you. Edit any of them directly.

![The script page](images/script.webp "Script")

**4. Claude builds it.** Music, motion, sound and every format. Each render is checked frame by frame before you see it.

**5. You give notes on the timeline.** Click a moment or drag across a range, write what's wrong and send it all at once. The next version comes back with every note fixed.

![The feedback page](images/feedback.webp "Feedback")

## It starts with my taste

Out of the box it works the way I make launch films: short and punchy, few words on screen, flat brand colours, soft UI sounds and music whose ending lands on the end card. That's months of my own notes, written down as rules.

Every note you give replaces my rules with yours, one at a time. After a few videos it's your taste, not mine. See [Teach Claude your taste](teach-your-taste.html).

## Going deeper

Every step is also a skill you can run on its own, like [/brand](brand.html) for a new brand kit or [/feedback](feedback.html) on any video. The [examples](launch-video.html) show common jobs end to end.
`,
  },

  setup: {
    title: "Setup",
    lead: "One command sets up the full studio or just the skills, with every tool they use.",
    body: `
## Quick install

One command. It asks whether you want the full studio (recommended) or just the skills, then installs only the tools you're missing.

\`\`\`bash
${INSTALL}
\`\`\`

The full studio gives you folders for footage, projects and finished videos, a taste file that learns from your notes, brands and the setup scripts. Just the skills adds them to the project you're in. Either way, open Claude Code and type \`/start\`. On a Mac it uses [Homebrew](https://brew.sh) for the tools; install that first if you don't have it.

## Just the skills, by hand

\`\`\`bash
npx skills@latest add ${REPO}
\`\`\`

Then type \`/start\`. It offers the full studio once more, then checks for ffmpeg, whisper.cpp, Node, Python and yt-dlp and offers to install whatever is missing.

## Full studio, by hand

\`\`\`bash
git clone https://github.com/${REPO} my-studio
cd my-studio
./scripts/setup.sh
\`\`\`

Installs whatever is missing of ffmpeg, whisper.cpp, Node 22, Python 3.12 and yt-dlp with Homebrew, downloads the English whisper model, sets up the Remotion starter and links the skills into \`.claude/skills\`. It's safe to run again: anything already installed is skipped. Add \`--full\` for the multilingual model and community motion-design skills.

Then open the folder in Claude Code and type \`/start\`, or just say what video you want.

## Check that everything works

\`\`\`bash
./scripts/doctor.sh
\`\`\`

## Where things go

\`\`\`text
Assets/            your raw footage, never modified
Projects/<slug>/   one folder per video: storyboard.md, music/, build scripts
Output/            finished videos: <project>-<ratio>-v<N>.mp4
brands/<brand>/    colours, fonts and logo for each brand
taste/             your taste file
STUDIO.md          your folders, tools and delivery defaults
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
    lead: "A track that fits, that won't get your video muted, and that ends when the video ends.",
    body: `
## When to use it

Once the storyboard is picked.

\`\`\`text
/music funk, around 115 bpm
\`\`\`

## What it does

1. Searches **Pixabay Music** (free for commercial use) for the mood in your brief and taste file.
2. **Rejects anything marked Content ID Registered**, so Instagram, TikTok and YouTube won't claim it.
3. Shortlists three to five tracks with BPM, the drop and the ending. You pick.
4. Fits it: bars are taken out of the middle so **the song's own ending lands on the end card**, and the tempo moves by 8% or less to match the cuts.
5. Writes a beat map so cuts and text land on beats.

## What you get

A fitted track, a beat map, and a \`music-credits.txt\` entry with the licence and the date it was checked.
`,
  },

  "make-video": {
    title: "Make Video",
    skill: "/make-video",
    lead: "Builds in passes: timing, then picture, then sound, then finish.",
    body: `
## When to use it

Once the storyboard is picked and the music fits.

\`\`\`text
/make-video launch-film 9x16 draft
\`\`\`

## What it does

- Probes every source and reads clip names, which often carry notes like "use last few seconds".
- Transcribes speech with whisper.cpp when cuts or captions depend on words.
- Picks the tool: **ffmpeg** for footage, **Remotion** or **HyperFrames** for motion graphics, both for titles over footage.
- Builds in passes: an animatic locked to the beat map, then picture, then sound cleanup and mix, then grain and finish.
- Lays out each ratio on its own. 9:16 is never a crop of 16:9.

## What you get

\`Output/<project>-<ratio>-v<N>.mp4\`. The version goes up on every change and nothing is overwritten. [/review](review.html) runs before you see it, then [/feedback](feedback.html) opens it for your notes.

It won't start without a script you approved in [/storyboard](storyboard.html), and it only uses the approved brand: its colours, fonts and shapes, with flat colour unless the brand uses gradients.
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

No taste file yet? The skills start from [Half's starter taste](https://github.com/${REPO}/blob/main/taste/starter.md), and your feedback overrides it rule by rule.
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
