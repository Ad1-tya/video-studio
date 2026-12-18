# Pieces

The parts every template is built from (Remotion engine, `remotion/src/pieces`). Each piece takes its look from the
brand: colours by role or name, the brand font, and `motion_tokens` (easing, durations, distance, stagger, overshoot,
transition, type reveal, texture, shapes). The same piece looks different for two brands.

Positions in scene props are in a 1920×1080 reference frame and scale to the real frame. Times in `video.json` are
frames, local to the scene (0 = the scene's `from`; the scene's entry transition ends at `enter`).

Text rules: `video.json` → `text: { noPeriods: true }` drops sentence periods from every type piece (Words, WordStamp,
LineReveal, BigStatement, NumberRoll prefix/suffix, EndCard address). Decimals and addresses (`4.5`, `preamb.com`) stay.

## From shots.json to video.json (one command)

`node remotion/shots-to-video.mjs P` (also `scripts/shots-to-video.mjs`) is the only way to make `video.json`: change
`shots.json` and run it again, never patch `video.json`. Options: `--length s` (else `length_s`, else the last `end_s`),
`--audio mix.wav|-` (else `public/mix.wav` if present), `--grid offset_s,period_s` (else `beats.json`), `--no-periods`
(else `shots.json` `text`, else what `video.json` had). It also carries `sfx.json` and `beats.json`.

Times in seconds become frames at any depth of `props`, `in.props`, `type` and `camera`: keys ending in `_s` or `_ms`
lose the suffix (`pickAt_ms: 900` → `pickAt: 27`; `stagger_ms` and `within_ms` stay in ms), and keys named `at`, `delay`,
`dur`, `start`, `until`, `times`, `wordTimes` or ending in `At`, `Dur` (not `riseDur`) or `Times` are read as seconds.
Custom scenes in `P/custom` get the same conversion. Unknown shot fields are copied into `props` with a warning; an
unknown scene warns and is drawn as a statement.

**Shot fields every scene honours** (falling back to `motion_tokens`):

| Field | Effect |
|---|---|
| `text`, `media`, `title`, `subtitle`, `logo` | copied into the scene's props |
| `type.reveal` | the reveal of every text piece in the scene (ids under Type) |
| `type.stagger_ms` | gap between words (or lines) |
| `type.size` | text size: a type-scale name (`display`, `headline`, …) or px at 1080; a piece's own `size`/`textSize` prop wins |
| `type.speed_cps` (or `cps`) | typewriter speed, characters per second; `props.wordTimes` sets each word's start |
| `type.within_ms` | the whole line is in by this time (words and gaps shrink to fit) |
| `type.weight` | font weight |
| `in.type`, `in.ms`, `in.ease`, `in.props` | the transition into the shot; `ease` is a token name (`enter`, `move`, …) or a bezier `[x1,y1,x2,y2]`, default the brand's `move` |
| `camera.push`, `camera.origin` | slow scale over the shot (1.04 = 4 %). Text-only scenes (statement without an object, number, quote, typed-prompt, cards-pick, wordmark, end card without shapes) get 1.06 when the shot sets no camera, so nothing holds still |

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

Every scene also takes `bg` (colour) and `color` (text colour, default the best of fg/bg on `bg`), and honours the shot
fields above. Times are seconds in `shots.json`, frames in `video.json`.

| Scene | In plain words | Props |
|---|---|---|
| pile | brand shapes pile up on the beat around a stamped line | text, wordTimes, start, until, pool, exclude, seed, y, size |
| statement | one line, alone (sized to `fill` of the width, measured in the brand font, or at `size`) or beside a hero object or empty device that can carry into the next scene | text, textAt, wordTimes, size, fill, object {device or shape, x, y, size, at, rock, bob, drift, exitAt, exitTo}, textBox, exitAt |
| device | a real screen in a laptop, phone or browser with a headline | device (laptop, phone, browser), media, mediaWidth, mediaOffset, scroll {from,to,at,dur}, url, text, textAt, textPos (top, left, bottom), textY, textSize, x, y or top (frame's top edge, px at 1080), size, enter (rise, match, scale, fade), rise (px travelled, default 4 × distance_px), riseDur (token or ms), deviceAt, push, pushFrom (continue a match cut), pushOrigin (top, center), exit (fall), exitAt, fill, frame, solid |
| ui-screens | real screenshots one after another in one frame; each new one uncovered from the bottom; an accent outline can mark one area (the rest dims). No cursor | text, textY, textSize, device, size, top or y, rise, riseDur, push, url, screens [{media, at, mediaWidth, scroll, highlight [x,y,w,h] 0..1, highlightAt}] |
| cards-pick | a line, then N cards rise one after another, then one is picked (outline, the others dim) | text, textSize, cards [{name, text, picked}], cardsAt, pickAt, pickLabel (only if the real UI shows one), surface, accent |
| typed-prompt | a field with text typed into it and a caret that blinks while idle | text, label, at, wordTimes, speed_cps (or type.speed_cps), size, field (false = no box), surface |
| flip | a phone or card lands, the background changes behind it, the screen turns over | text, text2, bg, bg2, media, media2, flipAt, change (transition id), frame, frame2 |
| cards | product moments as floating UI cards: a screenshot crop (`media`), or a drawn card with no screenshot (`title`, `value`, `text`, `accent`) | text, cards [{media, crop, title, value, valueSize, text, accent, w (default 640), h (default 520), x, y, at, r}] |
| number | one figure counts to its value (tabular figures, no padded zeros), a line under it | value, from, prefix, suffix, decimals, text, accent, scale, at |
| team | people pop up one per beat, then a line above them | people, times, text, text2, text2At, openTop |
| logo-build | the name forms, brand shapes swap above it on the beat | closeAt, closeDur, swap {items,times,x,y,size} |
| end-card | the last hit. Stacked form (logo file, or the wordmark, then `title`, then `subtitle`) when the shot sets title, subtitle, wordmark or a logo file, or the brand has no logo build; otherwise the logo build with shapes | title, titleSize, subtitle (or url), subtitleSize (or urlSize), subtitleAt (or urlAt), logo, logoHeight, aspect, wordmark (text), wordmarkFont (font role), wordmarkSize, at, y; build form: url, shapes, logoHeight |
| wordmark | the stacked end card with the wordmark even when a logo file exists | as end-card |
| quote | testimonial: the words, then who said them | text, name, role, img |
| step | explainer: a numbered step with a line and a screen | n, text, media, device |
| presenter, face-window, full-page | talking head | owned by the talking-head template |

**Sizes:** named type sizes never go below video floors (px at 1080: display 120, headline 76, title 64, body 40, caption 32), whatever the brand's web type scale says; an explicit `fill` on a statement is honoured up to 30 % of the frame height. The stacked end card's lockup is at least 130 px (with a title) or 200 px tall, the address at least 48 px (default 64; `subtitleSize`/`urlSize` take px or a type-scale name), and a logo keeps its own colour when it reads on the background (`logoColor` forces one).

**Wordmark:** when there is no logo file, the end card sets `brand.json` `wordmark` (`{ text, font, weight, style }`) in its
own font (load the font file into `public/fonts` and list it in `fonts`); without one, the brand name in the display font.


## Continuity and choreographed moves

A film feels alive when objects **carry across cuts** instead of every shot starting from an empty frame. Two tools:

**`carry` (continuity layer, `pieces/carry.tsx`)**: objects drawn above the scenes that keep their identity while the
scenes change under them. Define them once at the top of `shots.json`, then give keys per shot:
```json
"carry": [{ "id": "laptop", "kind": "device", "device": "laptop", "color": "fg", "fill": "bg", "size": 420, "mediaWidth": 335 }],
"shots": [ { "id": 1, "carry": [{ "id": "laptop", "at": 0.6, "x": 1630, "y": 730, "rotate": -3, "ease": "drop" }] },
           { "id": 2, "carry": [{ "id": "laptop", "at": 0.5, "x": 1400, "y": 520, "scale": 2.1, "rock": 10 },
                                { "id": "laptop", "at": "out", "x": 960, "y": 784, "scale": 4.1, "color": "bg", "media": "img/app.png" }] },
           { "id": 3, "carry": { "id": "laptop", "to": "screen-fill" } } ]
```
- kinds: `shape` (a brand shape), `device` (laptop, phone, browser; brand-drawn frame if the brand has one), `word`, `image`.
- key fields: `at` (seconds from the shot start, or `in` / `out`), `x`, `y` (centre on 1920x1080), `scale`, `rotate`,
  `opacity`, `ease` (how it moves into this key), `rock` (a damped wobble after landing), `color`, `media` (screen
  image from here on), `fill: true` (device: its screen covers the frame). `"id"` alone holds it through the shot;
  `{ id, to: "screen-fill" }` grows it until its screen fills the frame by the end of the shot.
- Not drawn before its first key or after its last. Typical uses: the object that survives a sweep; a match cut
  (the background changes under the same object); pile-to-device; screen-fill into the product.

**Named on a shot:** `"carry": "match-cut" | "screen-fill" | "pile-sweep" | "drop-flip" | "team-pop" | "tagline-closeup"`
(the string form in ARCHITECTURE.md) is turned into concrete settings by `shots-to-video`: match-cut gives a match-cut
entry and, between device shots, the same device place (`enter: match`); screen-fill makes a carry of the previous
shot's device that grows until its screen fills the frame, then cuts; pile-sweep enters with a straight wipe carried by
the brand's hand (or first) shape; drop-flip cuts and lands the device 0.3 s in; team-pop draws over; tagline-closeup
uses the brand's transition. An `in` the shot sets itself always wins.

**Moves (stock scenes)**

| Scene | What happens | Props |
|---|---|---|
| pile-sweep | brand shapes drop on the beat (one per beat, then halves, quarters, eighths) around a stamped line, then one big brand shape (a hand, a sheet) sweeps across and pushes everything off | text, wordTimes, size, y, start, until, pool, exclude, seed, sweep {shape, color, at, dur, size, rotate} |
| screen-fill | a device holds a real screen under a headline, then grows until its screen fills the frame | text, device, media, mediaWidth, x, y, size, enter, fillAt, fillDur, scroll |
| drop-flip | a device drops in at a tilt; the background changes behind it; the screen turns over (= flip) | as flip, plus landAt |
| team-pop | people pop up one per beat on their own colours and patterns (= team) | as team |
| tagline-closeup | a longer phrase closes up into the name: the brand's logo parts (logo_build) or, with `letters: true` or no logo build, the letters of the name stay and slide together | from, to, closeAt, closeDur, y, yClosed, size, sizeClosed, swap |
| color-bridge | a short flat brand-colour beat, optionally one stamped word or one shape | bg, text, shape |

**Pacing:** vary shot lengths on the grid (fast pile on eighths, calmer product shots, a lift at people on
half-beats, the biggest hit on the name). Equal-length shots with the same reveal and the same push read as a slideshow.

**End card:** the logo lands on the music hit and holds 2 s or less with a subtle move. Title and address use mask-up,
never letters flying in. No tagline under the lockup unless brand.json says it is the brand's own line.



## Sizes, focus and drawing

**Sizes are shares of the frame.** Defaults fill the frame: the subject takes 60 % or more of the frame's width or
height.
- **Devices** (`device`, `ui-screens`, `screen-fill`): no `size` = the largest frame that fits the free area (the frame
  below the headline band, or the right half when the text is on the left) at 92–94 %. `size` > 1 is the device's
  width in px at 1080; `size` ≤ 1 is the device's height as a share of the frame height (`0.8` = 80 % tall). Phones are
  about 2 × as tall as wide, so give phones a share, not a width.
- **UI focus:** `focus: { x, y, w }` (fractions of the screenshot) scales the screenshot so that region fills the
  screen's width and crops to it: show the part that matters, big. Works on devices and screen-fill.
- **Cards** (`cards`): no `w`/`h` = the cards share the free area in a row (up to 62 % of the frame height). `w`, `h`,
  `x`, `y` ≤ 1 are shares of the frame (x, y = centre); > 1 are px at 1080. `crop: [x, y, w, h]` as fractions of the
  screenshot (that region fills the card's width); the older `[left px, top px, image width px]` still works.
- **Hero type:** statements fit 84 % of the width up to 14 % of the frame height (an explicit `fill` up to 30 %);
  numbers are 1.6 × display. Named sizes never drop below the video floors above.

**Draw-on (`pieces/draw.tsx`).** Strokes drawn over the picture in the brand accent, on the brand's `move` ease,
hand-drawn (a slight wobble) for playful, handmade or warm brands or paper texture, clean otherwise. Use one kind as a
motif across shots.
- On a shot: `draw: [{ kind, region: [x, y, w, h], at, dur, color, width, count, hand }]`; `region` is a share of the
  frame (≤ 1) or px on 1920 × 1080. Drawn above the scene, moving with its camera.
- On a screen or a card: `props.marks` (device, screen-fill) or `cards[].marks`, with `region` as fractions of that
  screen or card, so the stroke stays on the UI as it moves.
- kinds: `underline`, `strike`, `slash`, `circle`, `box`, `tick`, `cross`, `tally` (`count` 1–5; the fifth slashes the
  four), `arrow`.

**End card lockup.** A square-ish logo mark never stands alone: the brand name (brand.json `wordmark`, else the brand
name) is set beside it as one lockup about half the frame wide, with the address under it (64 px or more). The lockup
keeps a slow move until `hitAt` (the music hit, seconds in shots.json), then lands with a small settle; without
`hitAt` it keeps a slow push. `name: false` turns the name off.

**Secondary motion.** Mostly flat scenes (statements, numbers, quotes, typed prompts, pick cards, end cards, cards)
drift slowly by default (`camera.drift` [from, to] in % of the frame height; `[0, 0]` turns it off). The scale always
covers the drift, so no frame edge shows.

## The hero moment: one custom scene per video

Stock scenes and moves are vocabulary, not a recipe; templates' default shot lists are neutral scaffolds. What makes
a film this brand's own is usually one bespoke moment, built as a custom scene in `P/custom/index.tsx`:

- **Contract.** Export `scenes: Record<string, SceneComponent>`. Each scene gets `{ brand, props, dur, enter, spec }`
  (frames local to the scene; `enter` = when its entry transition ends) and must render from `brand` plus its props.
  Import the kit through `@kit/...`: `@kit/lib/brand` (`useBrand()`, colours by role, fonts, shapes, devices),
  `@kit/lib/motion` (`useMotion()`: `ease()`, `dur()`, `enter()`, `stagger()`, `springIn()`; `useBeat()` for the
  music grid), `@kit/lib/layout` (`useLayout()`: frame size, safe areas, type scale), `@kit/lib/text` (`useText()`
  for the text rules), and any piece in `@kit/pieces/...` (Words, Device, Shape, ShapeMotif, ScreenHighlight…).
  No hard-coded colours, fonts or timings: read them from the brand and motion tokens.
- **Carry hooks.** A custom scene can hand an object to the continuity layer instead of drawing it itself: give the
  shot `carry` keys (see above) so the object enters, survives the cut and lands in the next shot.
- **Never blocks the preview.** In `shots.json` give the shot `"scene": "hero-<name>"` and `"fallback": "statement"`
  (or any stock scene). Until `P/custom` has that scene, the shot renders as its fallback; when it lands, `render.mjs`
  re-renders only that shot (and the one whose entry shows it underneath). Other shots keep their cached segments.

```tsx
// P/custom/index.tsx
import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import type { SceneComponent, SceneProps } from "@kit/types";
import { mix, prog, useMotion } from "@kit/lib/motion";
import { useLayout } from "@kit/lib/layout";
import { Words } from "@kit/pieces/type";

const HeroLedger: React.FC<SceneProps> = ({ brand: b, props: p, dur, enter }) => {
  const f = useCurrentFrame(), m = useMotion(), L = useLayout();
  const bg = b.color(p.bg ?? "bg");
  const fold = prog(f, dur * 0.45, dur * 0.45 + m.dur("slow"), m.ease("move")); // ledger lines fold into the number
  return (
    <AbsoluteFill style={{ background: bg }}>
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <div key={i} style={{ position: "absolute", left: L.w * 0.3, top: mix(L.h * 0.25 + i * 70 * L.unit, L.cy, fold),
          width: L.w * 0.4 * m.enter(f, enter + m.stagger(i, 90), "base"), height: 6 * L.unit, background: i % 2 ? b.accent() : b.fg(), opacity: 1 - fold * 0.9 }} />
      ))}
      <Words text={p.text} at={Math.round(dur * 0.45 + m.dur("base"))} size="display" align="center" color={b.on(bg)} style={{ left: 0, width: L.w, top: L.cy - L.type("display") * 1.1 }} />
    </AbsoluteFill>
  );
};
export const scenes: Record<string, SceneComponent> = { "hero-ledger": HeroLedger };
```

## Templates

| Type | Default scene order (`defaultShots`) |
|---|---|
| launch | statement → device / statement … → end-card (a neutral scaffold: the director picks the moves and the hero moment) |
| feature | statement → device … → number → end-card |
| explainer | statement → step … → end-card |
| testimonial | quote → team → number … → end-card |
| reel | statement → device / statement … → end-card (vertical first) |
| talking-head | presenter … → end-card |

A script beat's own `scene` always wins over the default order.
