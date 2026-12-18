# Signature moves from real films

Source: 14 launch films (Anthropic Cowork and Fable 5, Apple M6 mini, Linear Diffs, Notion, Figma Motion, Framer 3.0, Raycast Glaze, Cloudflare, Whop, Lovable, Warp, Ferrari, Paper) sampled at 20 frames each on lowkey.so. Shot lengths are estimates, transitions are inferred, sound was not heard. Treat as strong patterns, not exact specs.

## The moves

| # | Move | What | Brand fit | Build it |
|---|---|---|---|---|
| 1 | Toggle thesis | cursor flips an A/B pill; B's label becomes the product | a product that replaces a mode | pill translateX 350 to 450 ms expo-out; cursor bezier 600 ms, arrives 6 frames early; label morph by cross-masking two text layers |
| 2 | Image-built glyph | 20 to 60 small images fly into a letter, number or logo, then go flat | editorial, archive, craft | target points from the glyph path; spring per tile, 20 to 30 ms stagger; 6-frame hold; flat colour card |
| 3 | Object as character | hero object stays centred, surroundings change per capability | hardware, playful | one centred layer, swap child sprites with a 6-frame squash on the cut, hold 1.5 to 2.5 s; icons if no art |
| 4 | Tilted plane | real UI on a drifting perspective plane, first frame an extreme crop | technical, dark | CSS 3D rotateX 10 to 18, rotateY -8 to -14; 6 to 12 s linear scale 1 to 1.06; spring in 700 ms; soft shadow |
| 5 | Single light line | a glowing line crosses the frame as transition, motif, end card | dark, bold | 4 to 8 px gradient bar + blurred copy at 40%; crosses in 18 to 24 frames; clip-path follows the line |
| 6 | Word swap | one sentence persists, one word changes each beat | bold, fintech | changing word in an overflow-hidden slot; old up 100%, new from below, 350 ms, hold 1.2 s |
| 7 | Hard colour flip | whole frame changes brand colour on a cut | bold, playful | scene bgs from brand colours, cut on the beat, type inverts same frame |
| 8 | Black word cards | one white word on black between clips, 0.8 to 1.5 s | manifesto, editorial | plain text, 6-frame type-only fade in, tied to the voice or music |
| 9 | Specimen object | one small designed object carried through every chapter | feature, design tool | one component, state keyed by chapter, springs 400 to 600 ms |
| 10 | Morphing blob to input | soft gradient shape morphs through 3 to 5 forms, becomes the prompt bar | AI apps, playful | SVG path morph or border-radius + blur; last 20 frames interpolate into the input's rounded rect |
| 11 | Ends on the empty input | last frame is the product's empty field and caret, then the URL | any AI or tool | static card, caret 500 ms, URL fades in 10 frames after |
| 12 | Draw-on mark | logo drawn as a stroke, then filled | rebrands, geometric | `stroke-dashoffset` 30 to 45 frames, fill fade 8 frames |
| 13 | Macro inventory | 6 to 10 close-ups, one per control, lit differently, then the whole | premium hardware, detailed UI | crops of one hi-res image, 3% drift, 3 to 5 s, hard cuts on beats |
| 14 | Cursor conversation | cursor moves, clicks, types lowercase thoughts as the story voice | warm, tool launches | bezier path, click ring, 14 to 20 chars/s, 2 to 3 frame pause after punctuation |
| 15 | Chapter as caption | each chapter gets a short plain title | any multi-feature film | one short line over the scene; specific words, no taglines |

## Worked shot lists (`shots.json` style)

Fields: `scene`, `s` start and `dur` in seconds, `in`, `type`, `camera`, `sound`. Frames at 30 fps = seconds x 30.

**1. Technical dark, 45 s, 16:9 (like Linear)**
```
idea: one screen, one camera. motif: the tilted plane. quiet: all of it. loud: the submit click.
1 device   0-4   in:cut  camera:{crop:1.6,drift:out} type:none sound:[]
2 device   4-12  in:cut  camera:{push:1.045} highlight row @+8s 400ms ease-out
3 device  12-24  in:cut  camera:{push:1.06} cursor clicks x2 sound:[tick@click]
4 device  24-36  in:cut  type:{reveal:typewriter,cps:16} result slides up mask-up 600ms sound:[hit@settle]
5 statement 36-42 in:color-flip 8f type:{reveal:mask-up,ms:700} "Experience the diff"
6 endcard  42-45 in:cut  wordmark hold 12f sound:[hit@in]
```
**2. Playful hardware, 30 s, 16:9 (like Apple M6 mini)**
```
motif: the object changes body. 
1 object 0-3   DropSettle  hand drops chip, overshoot 0.08
2 object 3-9   in:match-cut on:product  form 1, squash 6f, shot 1.5-2.5s
3 object 9-15  in:match-cut  form 2
4 object 15-24 in:match-cut  form 3, speed ramp into the next
5 object 24-27 all forms in a row then product alone
6 endcard 27-30 in:cut flat grey, name only, hold 2s, no CTA
```
**3. Bold fintech, 30 s, 9:16 (like Whop)**
```
motif: the sentence "You built it."  cuts on beats, captions karaoke throughout
1 type 0-2   WordStamp "investment", then B&W portrait
2 type 2-6   "You built it." hold 1.5s
3 type 6-12  word swap "You ___ it." x3, 350 ms each
4 screen 12-20 cards fall into balance, number roll 0 to 1509 over 40f, cursor taps tab
5 flip 20-25 in:color-flip on beat, line in brand colour
6 endcard 25-30 logo + URL
```
**4. Editorial human, 75 s, 16:9 (like Notion)**
```
motif: black word cards.
1 image 0-8    one archival image, push 3% linear, no type
2 images 8-30  five clips 3-5s, black word card 0.8-1.2s after every second clip, one split-panel pair at 20s
3 images 30-55 images warm up, users appear, TeamGrid
4 device 55-68 product first appears, small, device on warm ground
5 endcard 68-75 black, lockup 2s, no end animation, body-font subtitles
```
**5. Warm handmade, 60 s, 16:9 (like Cowork or Dia)**
```
motif: the cursor. grain 2-3%, serif for the wordmark only.
1 type 0-5     off-white, lowercase line typed in (cursor conversation)
2 card 5-15    first UI card, expo-out 500ms, cursor flips the toggle
3 screen 15-45 four chapters of 6-8s, each ends in a click, plain titles ("Summarize my meetings")
4 screen 45-55 human beat: rough message becomes polished, 10s
5 endcard 55-60 wordmark + mark, hold 12f
```
