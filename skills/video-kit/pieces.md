# Pieces

The parts every template is built from (Remotion engine, `remotion/src/pieces`). Each piece takes its look from the
brand: colours by role or name, the brand font, and `motion_tokens` (easing, durations, distance, stagger, overshoot,
transition, type reveal, texture, shapes). The same piece looks different for two brands.

Positions in scene props are in a 1920×1080 reference frame and scale to the real frame. Times in `video.json` are
frames, local to the scene (0 = the scene's `from`; the scene's entry transition ends at `enter`).

Text rules: `video.json` → `text: { noPeriods: true }` drops sentence periods from every type piece (Words, WordStamp,
LineReveal, BigStatement, NumberRoll prefix/suffix, EndCard address). Decimals and addresses (`4.5`, `preamb.com`) stay.

Building `video.json` from a shot list: `node remotion/shots-to-video.mjs <project> --length 30 [--audio mix.wav]
[--grid offset_s,period_s]`. In `shots.json` each shot has `start_s`, `in.ms`, and time keys inside `props` (`at`,
`textAt`, `wordTimes`, `times`, `flipAt`, `openAt`, `text2At`, `closeAt`, `closeDur`, `urlAt`, `exitAt`, `deviceAt`,
`sheetDur`, `start`, `until`, `dur`) in seconds from the shot start; it writes frames. Beats come from `beats.json`.

Colours: any prop that takes a colour accepts a role (`bg`, `fg`, `accent`, `secondary`, `tertiary`, `surface`, from
`brand.roles` or `colors[].role`), a colour name from the brand (`oxblood`, `Butter deep`) or a hex. Text with no colour
given picks the brand's `fg` or `bg`, whichever reads better on its background.

## Type

| Piece | In plain words | Props | Used in |
|---|---|---|---|
| Words | Lines of words with a reveal. The base of every other type piece | text (`\n` = new line), at, times (frame per word), reveal, stagger_ms, size (type-scale name or px at 1080), weight, color, align, style, exitAt, exit (rise, mask-down) | all |
| WordStamp | Words land one at a time, slightly big and tilted, then settle | as Words | launch, reel |
| LineReveal | Each line slides up from behind an invisible edge | as Words | all |
| BigStatement | One short line, sized to fill the frame | as Words, fill (share of width), y | launch, testimonial, reel |
| NumberRoll | A figure rolls (digit columns) or counts to its value | value, from, decimals, prefix, suffix, at, dur, mode (roll, count), size, color | feature, testimonial, explainer |
| Highlight | A bar in the accent colour sweeps in behind a word | at, color, children | feature, explainer, testimonial |
| KaraokeCaptions | The whole line shows, each word lights up as it is spoken | owned by the talking-head template | talking head, explainer |

**Type reveals** (`reveal` prop, default `motion_tokens.type_reveal`):

| Id | What it does |
|---|---|
| stamp | word by word, big and tilted, drops flat (WordStamp) |
| mask-up | each line rises from behind an edge (LineReveal) |
| line-stagger | each line fades and rises, one after another |
| word-stagger | each word fades and rises, one after another |
| fade-up | the whole block fades and rises once |
| blur-in | each word comes into focus |
| typewriter | letters appear one at a time with a caret |
| scramble | each word cycles through random letters, then settles |
| scale-pop | each word pops from small on the brand's spring |
| draw-on | the outline draws left to right, then the fill comes in |
| none | no reveal |

Unknown ids fall back to `fade-up` with a console warning.

## Objects

| Piece | In plain words | Props | Used in |
|---|---|---|---|
| Shape | One brand shape (`motion_tokens.shapes`) in a brand colour. Rough paper edge and grain only when `texture` is `paper` | name, color, size, style | launch, reel |
| DropSettle | An object falls in, lands (a bounce only if the brand has `overshoot`) and rests at a lean. Can rock, lean on the beat, and travel to a matching position for a match cut | at, x, y, rest, from (top, below, scale), height, tilt, rock, bob, exitAt, exitTo {x,y,scale,dur} | launch, reel |
| ShapeMotif | The brand's own shapes pile up, swap or float on the beat. Any brand with shapes, not only paper ones | mode (pile, swap, float), items or auto layout, pool (names, repeat = more often), exclude, avoid, times, start, until, seed; swap: x, y, size, exitAt | launch, reel |

`pile` drops one shape per beat, then every half, quarter and eighth beat, so the pile builds up. Without a music grid it
uses the brand's `micro` duration.

## Screens

| Piece | In plain words | Props | Used in |
|---|---|---|---|
| Device | A real screenshot inside a laptop, phone or browser. If `brand.devices[kind]` exists the frame is the brand's own drawing (an SVG with a screen rect in its viewBox units); otherwise a clean frame in brand colours | kind, size, color, solid, fill, media, mediaWidth, mediaOffset, scroll {from,to,at,dur}, url (browser bar) | launch, feature, explainer, reel |
| ScrollPage | A long page scrolls slowly inside its frame | src, width, from, to, at, dur, offset | feature, explainer |
| CardFlip | A card or screen turns over to show the next thing | at, dur, front, back | launch, feature |
| PushIn | The camera moves gently closer so nothing is ever still (also `camera.push` on any scene) | from, to, start, end, origin | all |
| UICard | A floating card holding a screenshot crop, brand radius and surface | media, width, height, crop, surface | launch, feature |

## Transitions

Set on the incoming scene as `in: { type, dur, props }`. The new scene starts at its `from`; the transition runs over its
first `dur` frames with the old scene still playing underneath. The brand's `motion_tokens.transition` is the default.

| Id | In plain words | Props | Built as |
|---|---|---|---|
| cut | hard cut | | cut |
| match-cut | hard cut with a tiny settle; both scenes put the shared object in the same place (`DropSettle.exitTo` → the next scene's `x, y, size`) | | MatchCut |
| object | object-led cut | | mapped to match-cut |
| wipe-linear | a straight edge crosses the frame; a brand shape can ride the edge (`carrier`) | dir, carrier {shape,color,size,rotate} | Wipe (linear) |
| wipe-torn | a sheet with a torn edge slides over | dir, seed | Wipe (torn) |
| wipe-radial | a circle grows from a point | at [x,y] 0..1 | Wipe (radial) |
| wipe-iris | a circle grows from the centre | | Wipe (iris) |
| wipe-shape | the brand shape grows to fill the frame | shape (file in public/) | Wipe (shape) |
| push | the new scene pushes the old one out | dir | Push |
| soft-push | short, blurred slide | dir | SoftPush |
| zoom-through | dive into a point of the old scene, come out in the new one | at [x,y] | ZoomThrough |
| morph | the new scene grows out of a card-sized rectangle | from [x,y,w,h] 0..1 | Morph |
| mask-reveal | the new scene is uncovered from one edge | dir (up default) | MaskReveal |
| color-flip | the frame flips to a flat brand colour, then the new scene | color | built in |
| light-streak | a bright line sweeps across, the new scene behind it | color | built in |
| whip | very fast slide with motion blur, both scenes move | dir | built in |
| flip | the frame turns over in 3D | | built in |
| glitch | a couple of offset frames, then the new scene (only where the brand allows it) | | built in |
| over | the new scene draws over the old one, which keeps playing; the new scene's pieces make the entrance (for example team panels dropping in) | | kit only |

Unknown ids become a cut with a console warning. Never a crash.

Inside a scene (a background change mid-scene) use the components `Wipe`, `Push`, `SoftPush`, `MaskReveal`, `ZoomThrough`,
`Morph` with a progress value; the `flip` scene does this for its colour change.

## People

| Piece | In plain words | Props | Used in |
|---|---|---|---|
| TeamGrid | People drop in one per beat, each cut-out on their own colour and pattern, then the panels make room for a line | people [{img,color,pattern}], times, openAt, openTop, bob, push, hopAt | launch, testimonial |
| Presenter | The speaker cut out of their room and placed on the brand background | owned by the talking-head template | talking head |
| FaceWindow | The full-frame speaker shrinks into a small window and back | owned by the talking-head template | talking head |

## Endings

| Piece | In plain words | Props | Used in |
|---|---|---|---|
| Logo | The logo file drawn in any brand colour (CSS mask) | file, color, width, aspect | all |
| LogoBuild | The logo forms from its own parts: with `brand.logo_build` a longer word closes up into the short one (parts with `keep: false` fold away); otherwise the logo rises from behind an edge | at, closeAt, closeDur, color, y, yClosed, height, heightClosed | launch, reel, sting |
| EndCard | Logo and web address land on the final hit; brand shapes rise or drop around them | at, url, urlAt, logo (file or "build"), color, y, logoHeight, shapes [{shape,color,x,y,size,enter}] | all |

## Texture

| Piece | In plain words | Used in |
|---|---|---|
| Grain | Fine moving grain over the whole frame. Off unless `motion_tokens.texture` is `grain` or `paper`; strength from `motion_tokens.grain` (0.06 default) | only when the brand or the user's taste asks |

Texture ids: `none`, `grain`, `paper`. `paper` also gives brand shapes and brand device frames a rough cut edge and paper
grain (the filter in `lib/assets.ts`).

## Scenes (what templates are made of)

| Scene | In plain words | Main props |
|---|---|---|
| pile | brand shapes pile up on the beat around a stamped line | text, wordTimes, start, until, pool, seed, y, size |
| statement | one line, alone (BigStatement) or beside a hero object or empty device that can carry into the next scene | text, object {device or shape, x,y,size, at, rock, bob, drift, exitAt, exitTo}, textBox, exitAt |
| device | a real screen in a laptop, phone or browser with a headline | device, media, mediaWidth, mediaOffset, scroll, text, textPos, x, y, size, enter (rise, match, scale, fade), exit (fall), push |
| flip | a phone or card lands, the background changes behind it, the screen turns over | text, text2, bg, bg2, media, media2, flipAt, change (transition id), frame, frame2 |
| cards | product moments as floating UI cards | text, cards [{media,crop,w,h,x,y,at,r}] |
| number | one figure rolls to its value, with a line under it | value, prefix, suffix, decimals, text, accent |
| team | people pop up one per beat, then a line above them | people, times, text, text2, text2At, openTop |
| logo-build | the name forms, brand shapes swap above it on the beat | closeAt, closeDur, swap {items,times,x,y,size} |
| end-card | logo and address on the last hit | url, logo, shapes, y, logoHeight |
| quote | testimonial: the words, then who said them | text, name, role, img |
| step | explainer: a numbered step with a line and a screen | n, text, media, device |
| presenter, face-window, full-page | talking head | owned by the talking-head template |

## Templates

| Type | Default scene order (`defaultShots`) |
|---|---|
| launch | pile (if the brand has shapes) or statement → statement → device / statement … → logo-build (if `logo_build`) → end-card |
| feature | statement → device … → number → end-card |
| explainer | statement → step … → end-card |
| testimonial | quote → team → number … → end-card |
| reel | pile or statement → device / statement … → end-card (vertical first) |
| talking-head | presenter … → end-card |

A script beat's own `scene` always wins over the default order.
