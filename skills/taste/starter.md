---
name: starter
description: Half's video taste, shared as a starting point. Used by /taste when you have no taste file of your own; /learn-taste copies it into yours the first time.
default: false
last_updated: 2026-12-16
---

# Taste: Half (starter)

This is how I (Half, designbyhalf.com) like videos made, distilled from months of feedback on real launch films,
episodes and talking-head series. If you don't have a taste file yet, the skills use this one. The first time you
run `/learn-taste` it becomes `taste/<you>.md`, and from then on your own feedback overrides it, rule by rule.

Rules marked **HARD** must pass in `/review`. Scopes: `[general]` applies everywhere, `[type: X]` only to that kind
of video.

## General craft
These hold for every video and every brand.
- **No AI slop.** Copy reads like a person wrote it for this product: no hype words (seamless, unlock, elevate,
  supercharge, game-changer), no "it's not just X, it's Y", no stacked rhetorical questions, no em-dash drama, no
  claims without a fact. `[general]` HARD
  Why: generic generated copy is the fastest way to make a video look like every other AI video.
- **Cut taglines, helper text and secondary labels.** If a screen needs them to make sense, fix the layout (a
  clearer moment, a bigger number, a cut), don't add words. `[general]` HARD
- **No gradients unless the brand calls for them.** Flat brand colours; no glows, radial backdrops, glassy blurs
  or gradient text. Only when the brand kit says `gradients: true`. `[general]` HARD
- **Everything on brand.** Only the brand's colours, fonts, shapes and voice, taken from its approved kit
  (`/brand`). No stock looks, default fonts or effects the brand doesn't use. `[general]` HARD
- **Approve the brand before building; the script is shown while building and can be edited any time before the final.** The user approves the final brand before anything renders, and
  sees every on-screen and spoken line on the build page while the preview is made. `[general]` HARD

## Story and pacing
- **Punchy, not slow. No dead zones.** Every second has motion or a line. `[general]` HARD
  Why: a 48 s launch cut felt slow and full of dead air; the approved cut was 27.7 s.
- **Fewer words on screen.** One short line per beat beats several. `[general]`
  Why: "too many texts" was the most repeated note on first cuts.
- **No abrupt or silent endings.** The ending lands on a music hit and the end card; never end on silence or an
  empty frame. `[general]` HARD
- **Launch videos stay short.** Cut nice-to-have features before cutting pace. `[type: launch]`
- **Never show features that aren't built yet**, unless asked to. `[general]` HARD
- **Storyboard like a professional.** Plan how each beat leads into the next before cutting. `[general]`
  Why: a first cut that followed the brief literally, beat by beat, felt disjointed.

## Edit and flow
- **Smooth, linear flow. No jumping around.** Beats lead into each other with bridges. `[general]` HARD
- **Voice-led editing.** Let the voice start over a cutaway, then reveal the speaker; or speaker -> cutaway -> back.
  Use it wherever a lot is being said. `[type: mockumentary]`
- **Smooth transitions, no glitchy crossfades.** Check every transition frame by frame (10+ fps) before showing.
  `[general]` HARD
- **Use the clean take.** Skip flubbed starts and anything from a bloopers folder. `[general]` HARD
- **Read clip file names.** They often carry instructions ("use last few seconds"). `[general]`

## Type and on-screen text
- **No periods anywhere in on-screen text.** Commas are fine. `[general]` HARD
- **Headings only: no eyebrows, no small text, no descriptions or buttons** that crowd the frame. `[general]` HARD
- **Nothing cropped or cut off.** Text that moves along a line stays centred. `[general]` HARD
- **Real names and titles only, checked against the website or repo.** Never guess. `[general]` HARD

## Captions
- **Text size depends on the kind of video.** `[general]`
  - Talking heads and voice-led shorts: captions are big and readable on a phone. `[type: talking-head]`
  - Launch films and other motion pieces with no voice: text is sized by the design. Headlines can be large, but supporting lines and labels stay as small as still reads on a phone; don't blow everything up. `[type: launch]`
  - UI shown on screen is always scaled up enough to read.
- **On 9:16 talking heads, captions sit higher** (about chest height, y ~1470 of 1920) so viewers don't look down.
  `[type: talking-head]`
- **Talking-head captions are karaoke**: the whole line shows and each word turns the accent colour as it is
  spoken, not static highlighted key words. `[type: talking-head]`
- **Caption placement follows the composition**: never covering the key visual. `[general]`
- **Burned-in subtitles only when asked** for footage-led episodes. `[type: mockumentary]`

## Motion and transitions
- **Big, confident moves**: a frame can zoom in from huge; slow push-ins on screens. `[general]`
- **Logo morphs keep the same shape.** A mark becomes another state by rotating or moving, not reshaping. `[general]`
- **Grouped elements are centred as a group.** `[general]`
- **No single flat product screenshot.** Show UI in perspective or across several frames, as real-looking cards.
  `[general]`
- **Elements fade out only after the frame lands.** `[general]`
- **Sharp screen recordings.** Record the real, current site at high pixel density with smooth (virtual-clock)
  frames; never an old recording with a cursor or recording bar. `[general]`
- **Things arrive one by one with the words, and beats leave no gaps.** A list builds row by row as it is said.
  `[general]`
- **No empty containers waiting for the talk.** A card, table or stat tile appears only when its first content is
  spoken, and fills in as it is said. `[general]` HARD
- **No filter or segmented rows under a table or tiles.** A period change is one tag in the card header that
  changes as it is said. `[general]`

## Look (colour, grain, texture)
- **Film grain, not colour grading.** `[general]` HARD
- **Grain is very, very subtle.** `[general]`
- **No black frames or black title cards.** Titles and end cards sit over footage, or over a brand-colour card for
  motion-graphics videos. `[general]` HARD
- **Use only the brand the video is for.** One brand's colours, fonts and logos never cross into another's video.
  `[general]` HARD

## Audio and music
- **One royalty-free track per video, never Content ID registered.** On talking heads it is a subtle bed under the
  voice that comes up on the end card; no piano or logo sting. `[general]` HARD
- **Music beds are level-matched across a series.** `[general]`
- **The song's own ending lands on the end card.** Cut bars from the middle on the beat; stretch tempo 8% or less.
  `[general]` HARD
- **No audible glitch at music edits.** Splice exactly on a beat. `[general]` HARD
- **Don't open cold.** The music bed is there from the first frame, so the first line doesn't come from nowhere.
  `[general]`
- **Never alter an official theme song**: no trim, level change or fade. Other audio can be processed. `[general]`
  HARD
- **Studio-clean dialogue.** Skits are noisier than interviews and need more cleanup. `[type: mockumentary]`
- **Ask before spending paid voice or generation credits** beyond what was approved. `[general]`

## Sound design
- **Every sound sits exactly on its motion.** If an element is delayed, its sound moves with it. Chips enter quickly
  (about 0.4 s). `[general]` HARD
- **Soft UI sounds only**: pops as text or cards come up, a chime on a key success, a tick on checkmarks, a soft
  whoosh on transitions. No glitch hits, sub hits, risers, music drop-outs or a pop on every list row. `[general]`
  HARD

## Credits, titles, end cards
- **Opening credits: a "Starring" card, then "Name as Role"**, using real roles from the company site. `[type: mockumentary]`
- **End card: logo and URL.** Add a line under the lockup only when it is the brand's own line, never a made-up
  tagline. `[general]`

## Talking-head videos
- **Never lay cards over the raw room footage.** Cut the presenter out onto the brand background with quiet motion
  behind; at times drop the presenter for a full-page motion beat. `[type: talking-head]` HARD
- **Trim every take before the presenter reaches to stop recording.** If cutting there would lose a word, cover the
  tail with a graphic (J-cut). `[type: talking-head]` HARD
- **No dead air at the end of a take.** Cut right after the last word. `[type: talking-head]`
- **Short: only the essential script lines** (about 35-40 s). Save nice-to-have lines for later episodes.
  `[type: talking-head]`
- **Small presenter windows show the brand background, never the room, and frame head and shoulders.**
  `[type: talking-head]` HARD
- **Face <-> window is one smooth clip**: the full frame shrinks into the window and later grows back out, eased
  (~0.8 s), with the cut between takes hidden inside the move. `[type: talking-head]` HARD
- **Overlays never cover the face and never hide behind the presenter.** `[type: talking-head]`
- **Check every frame that the presenter is there whenever they should be.** `[type: talking-head]` HARD
- **The first frame is a composed brand-colour frame** (it is also the cover). `[type: talking-head]`
- **Clean voice with a real tool**: speech enhancement on the original camera audio, then EQ, de-ess, light
  compression, -14 LUFS. Match exposure and skin tone across takes. `[type: talking-head]`

## Formats and delivery
- **9:16 is preferred over 4:5 for social.** Deliver both when posting to feeds. `[general]`
- **Each ratio is laid out on its own**, and 4:5 and 9:16 show the mobile version of a website. `[general]`
- **Deliver per-video folders with thumbnails per ratio and zips per platform**, plus music-credits.txt. `[general]`
- **Versions bump, never overwrite; old versions move to `_old/`.** `[general]` HARD
- **Settle copy first, then the video; give 16:9 first and other ratios once approved.** `[general]`

## Thumbnails and covers
- **Thumbnails are not empty**: no big lone logo mark on blank space. `[general]`
- **Cover frames come from the original camera footage, sharp and still** (eyes open, mouth at rest), never a frame
  grabbed from the compressed edit. `[type: talking-head]`
- **A series uses one consistent presenter cut-out on every cover.** `[type: talking-head]`

## Inspiration
- Launch videos: https://recent.design/launch-videos

## Working together
- **Show complete cuts, not plans**, for edits of existing footage; show a storyboard first only for big changes.
  `[general]`
- **Check the work with your taste before showing it.** `[general]`
