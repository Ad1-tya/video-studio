# Scene toolkit

Most shots in a film are data played by the engine's timeline player (below, "The kit, places and the board"); a shot
the board marks `custom` is a hand-written Remotion scene. This file is how you write one: where the file goes, what it
receives, how two neighbouring scenes share an element so the cut joins, and the small set of helpers that keep it
on brand and on the beat. Paths: `KIT` = the `video-kit` folder, `P` = the project folder.

**The quality bar is `KIT/remotion/examples/launch/`**: five scenes with four designed cuts, ported from the original
hand-written launch film (stamped words on beats, a pile cleared by a sweep, an object carried across a cut, sheets
of colour that drop, a card that flips to a chart, people who bob to the music, a name that lands on the hit). Read
the scenes closest to yours before writing. Borrow the patterns, never the content.

## Register a scene (exact steps)

1. **One file per shot:** `P/custom/scenes/<scene>.tsx`, where `<scene>` is the shot's `scene` in `shots.json`
   (for example shot `{ "id": 3, "scene": "s03-sheet", "fallback": "statement" }` → `P/custom/scenes/s03-sheet.tsx`).
   The file's **default export** is the scene component.
2. **Never write `P/custom/index.ts`.** `node KIT/remotion/shots-to-video.mjs P` writes it from the files in
   `custom/scenes/`, checks that each file compiles, and stamps each shot in `video.json` with a hash of its scene
   file. **Run it again after every change to a scene file**, then render. Parallel workers never touch a shared file.
3. Code several scenes share goes in `P/custom/<anything>.tsx` (outside `scenes/`), imported as `../parts`. A change
   there re-renders every custom shot; a change to one scene file re-renders only that shot (and the neighbour that
   is on screen with it during a transition). Files starting with `_` in `scenes/` are ignored.
4. Imports: `react`, `remotion`, `@remotion/paths`, `@remotion/media-utils`, and the kit through `@kit/...`
   (`@kit/toolkit` for everything below; `@kit/pieces/...` for stock pieces such as `Device`, `Shape`, `Logo`). Nothing else
   is installed. Media comes from `P/public/` through `src("img/x.png")`.
5. **No words in the file.** Text comes from the shot's `text` fields ("Text is data" below). `findLiteralText`
   in `custom-scenes.mjs` lists any words typed into the JSX, and the compile check fails on them.
6. **If a scene breaks, the film still renders.** A file that does not compile is left out of the registry
   (`shots-to-video` prints `warning: custom scene "<name>" does not compile: ...`) and a scene that throws while
   rendering is caught; either way the shot is drawn as its `fallback` stock scene (default `statement`, fed the
   shot's `text`). So every shot carries `fallback` and `text`.

### What a scene receives

```tsx
import type { SceneProps } from "@kit/toolkit";
export default function MyShot({ props, dur, enter, brand, spec }: SceneProps) { ... }
```

- **Words never come from `props` or from the file.** They are the shot's `text` fields, read with `useText` and
  drawn with `<FitText>` (see "Text is data" below).
- `props`: the shot's `props` plus its `media`, `title`, `subtitle`, `logo`. Times are converted to frames:
  write `"flipAt_s": 1.6` in `shots.json`, read `props.flipAt` (48 at 30 fps). Seconds are from the shot's start.
- `dur`: frames until the cut to the next shot. Frame 0 is the shot's first frame (`useCurrentFrame()` is local).
- `enter`: frames of the entry transition (`in.ms`). During them the previous shot is still drawn **underneath**,
  so leave your background transparent until your own cover (sheet, mask, push) has landed.
- The shot also keeps rendering for the **tail**: the next shot's `in.ms`, past `dur`. Use it for your exit.
- `useShot()` gives all of it at once: `{ frame, t, fps, w, h, dur, enter, tail, enterP, exitP, sec() }`.
- Coordinates are frame pixels (1920×1080 for 16:9, 1080×1920 for 9:16, 1080×1350 for 4:5).

### Cuts: `in.move` and `handoff`

On the **incoming** shot in `shots.json`:

```json
{ "id": 2, "scene": "s02-window", "fallback": "statement",
  "in": { "move": "object-carry" },
  "handoff": { "id": "window", "rect": [110, 250, 1700, 1100], "r": 36, "color": "fg" } }
```

`handoff` = the element both shots share and where it sits **on the cut frame**: `rect` is `[x, y, w, h]` in frame px
from the top-left corner (or `"full"`), `r` the corner radius, `rotate` degrees, `color` a brand colour, plus any
extra fields you agree with your neighbour. A list holds several elements. The outgoing shot reads it as
`useHandoff("window").out`, the incoming one as `.in`; both get the same numbers, so the cut joins.

| `in.move` | Runs on | Outgoing shot | Incoming shot |
|---|---|---|---|
| `object-carry` | hard cut | `useCarryOut(id, rest)`: the element travels to the rect by the cut | `useCarryIn(id, rest)`: starts on the rect, springs on |
| `match-cut` | hard cut | ends with its element on the rect | a different element of the same shape starts on the rect |
| `push-shared` | overlap (`ms`, default 500) | `<Push role="out">`, shared element in `<Pinned>` | `<Push role="in">`, the same element in `<Pinned>` |
| `colour-wipe` | overlap | keeps playing underneath, or `<GrowFrom>` from its element | `<Sheet>` lands, or the scene starts on the grown colour |
| `mask-reveal` | overlap | keeps playing underneath | `<MaskIn from={handoff.in}>` opens out of the element |
| `camera-through` | overlap | `<Through role="out" at={point}>` | `<Through role="in" at={point}>` or `<MaskIn shape="circle">` |

`in.type` overrides the engine transition (`object` = hard cut, `over` = overlap) and `in.ms` its length.

## The toolkit: `import { ... } from "@kit/toolkit"`

### Brand tokens: `useTokens()`
`{ bg, fg, accent, palette, color(roleOrName), on(background), font(role), radius, logo(onDark), name, motion }`.
No hard-coded colours or fonts.
```tsx
const t = useTokens();
<AbsoluteFill style={{ background: t.accent, color: t.on(t.accent), fontFamily: t.font("display") }} />
```

### Motion presets: `useMo()`
From `brand.json` → `motion_tokens`. Every call reads the current frame.
- `spring(at, preset)`: 0..1 from frame `at`. Presets: `brand`, `snappy`, `smooth` (never overshoots), `bouncy`
  (only when the brand is playful), `heavy`.
- `ease(at, dur, curve)`: eased 0..1 over a token duration (`micro`, `base`, `slow`, `hero`) or ms; curves `enter`,
  `exit`, `move`, `drop`.
- `span(a, b, curve)`: eased 0..1 between two frames. `curve(name)`: the easing function.
- `stagger(i, ms?)`, `dur(nameOrMs)`, `sec(s)`, `ms(ms)`: frames. `distance`: the brand's travel in px.
```tsx
const mo = useMo();
const pop = mo.spring(B.at(1), "snappy");                 // lands on the second beat
const y = (1 - mo.ease(12 + mo.stagger(i), "base")) * mo.distance;
```

### Text is data: `useText(field)` and `<FitText>`
The user edits on-screen words from a list, without Claude, and only that shot re-renders. So **a scene never types
words**: the compile check fails a scene with words in its JSX (text between tags, strings in `{ }`, or strings given
to `text`, `lines`, `label`, `title`, `caption`, `prefix`, `suffix`…). Punctuation, numbers and single letters pass.

Every word is a field of the shot in `shots.json`:
```json
"text": {
  "headline": { "value": "Plan the day\naround what\nmatters", "role": "headline",
                "max_chars": 32, "hard_max_chars": 48, "max_lines": 3, "box_px": [960, 480], "size_px": 128 },
  "stat":     { "value": "248", "role": "number", "max_chars": 4, "hard_max_chars": 6, "max_lines": 1 }
}
```
**Where you write the limits:** in your scene file, never in `shots.json` (your neighbours are being written at the same moment): `export const text = { headline: { max_chars: 32, hard_max_chars: 48, max_lines: 3, box_px: [960, 480], size_px: 128 } };` with one entry per field of your shot. `node KIT/scripts/check-scene.mjs P <scene>` checks them (every field has limits, the given words fit the hard limit) and writes them into the shot's `text` fields.

You set the limits from your layout: `max_chars` = the longest text that still renders exactly as designed,
`hard_max_chars` = the most the box can take at the role's minimum size, `max_lines` = lines the layout has room for.
`box_px` `[w, h]` and `size_px` (the designed font size at a 1080 frame) are optional: write them and `<FitText>`
uses them, and the editor can warn about wide text before the user applies it. `role` is `headline`, `sub`, `label`,
`ui`, `number`, `url` or `caption`.

```tsx
<FitText field="headline" kind="stamp" at={land + 1} stagger_ms={90} within_ms={600}
  style={{ position: "absolute", left: G.safe.x, top: s.h * 0.29 }} />          // box and size from shots.json
<FitText field="headline" box={{ w: G.safe.w, h: s.h * 0.24, x: G.safe.x, y: G.safe.y }} size={100} align="center" />
const stat = useText("stat");                    // { has, value, words, role, max_chars, hard_max_chars, max_lines }
<Ticker to={Number(stat.value) || 0} />          // anything that is not a plain line of type reads the value
```
- **`<FitText>`** draws the field at its designed size while the words fit, shrinks it (never below the role's
  minimum: headline and number 6 % of the frame's short side, sub 3.7 %, caption 3.4 %, url 3 %, label 2.6 %, ui 2.2 %),
  wraps to `max_lines` and never leaves its box. It measures with the brand font, so the same words always break the
  same way. Line breaks in the value are kept. Props: `field` (or `text` for words that are not a field), `box`
  `{ w, h?, x?, y? }`, `size`, `min`, `max_lines`, plus every `<Reveal>` prop for the entrance.
- **Timing follows the words.** Never time a reveal from a fixed word count: use `within_ms` (every unit has started
  within that time, however many there are) or `times={(i, count) => frame}`. A `times` list continues at its last
  interval when the text grows.
- A shot whose `text` is still a plain string reaches the scene as the field `text`. Stock scenes and fallbacks get
  each field's value as a prop of the same name, and the headline as `props.text`.

### Text reveals: `<Reveal>`
`<FitText>` is a `<Reveal>` with the fit; use `<Reveal>` directly only with lines you computed yourself.
`by` `"word" | "char" | "line"`; `kind` `"rise" | "mask" | "stamp" | "fade" | "blur"`; `at` or `times` (one frame per
unit, for words on beats: a list or `(i, count) => frame`); `stagger_ms`; `within_ms`; `out` (exit frame); `size` (a type-scale name or px at 1080, floored for
video); `color`, `font`, `align`, `accent` (words drawn in the accent colour); `style` to place it.
```tsx
<FitText field="headline" by="word" kind="stamp" times={(i) => B.at(i)} align="center" box={{ w: 1100, x: 410, y: 390 }} />
<FitText field="name" by="char" kind="mask" stagger_ms={35} within_ms={400} size="display" />
```

### Hand-off: `useHandoff`, `useCarryOut`, `useCarryIn`, `<Shared>`
`Rect` = `{ x, y, w, h, r?, rotate? }`. `rectMix(a, b, k)`, `rectStyle(rect)`, `useFrameRect()`, `rect([x, y, w, h])`.
```tsx
// outgoing shot: rests bottom right, sits exactly on the hand-off rect at the cut
const win = useCarryOut("window", { x: 1400, y: 620, w: 420, h: 270, r: 10 }, { lead: 30 });
<Shared rect={win} color="fg" />
// incoming shot: starts exactly there, springs to its own place
const win = useCarryIn("window", { x: 150, y: 290, w: 1620, h: 1060, r: 36 });
```
Draw the element with the same component, colour and radius on both sides: a kit part when it is one (below), else share it in `P/custom/parts.tsx`.

### Transition wrappers
Each takes the shot's own entry or exit progress; pass `p` (0..1) to drive it yourself.
```tsx
<Push role="in" dir="left"><Scene /><Pinned><Logo /></Pinned></Push>     // push with a shared element that stays put
<MaskIn from={useHandoff("card").in} shape="rect">...</MaskIn>            // mask reveal out of an element (or dir="up")
<GrowFrom from={chip} color="accent" p={mo.span(dur - 14, dur)} />        // colour wipe grown from an element
<Sheet color="accent" land={12} />                                        // a sheet of colour drops over the old shot
<Through role="out" at={[720, 790]} depth={9}>...</Through>               // camera move through a point
<Camera zoom={mix(1.3, 1, mo.ease(0, "slow"))} focus={[720, 790]}>...</Camera>
```

### Beats: `useBeats()`
The music grid inside this shot, in the shot's frames: `beats`, `at(n)` (frame of the nth beat, keeps counting at the
tempo), `snap(frame)`, `pulse(decay)` (1 on each beat, falling), `bob(ampDeg)` (a lean that flips on each beat),
`hit` (the accent in this shot, if any), `bars`, `period`.
```tsx
const B = useBeats();
const hit = B.hit ?? B.at(4);                      // the big move lands on the music's accent
<div style={{ transform: `rotate(${B.bob(1.2)}deg) scale(${1 + 0.03 * B.pulse()})` }} />
```

### Layout guards: `useGuards()`
`safe` (the rect text and subjects stay inside), `type(nameOrPx, floor)` (never below the video floor: headline 7 %
of the short side, body 40 px, small 26 px at 1080), `subject(size, share)` (never below 45 % of the short side),
`inSafe(rect)`, `fit(w, h, box, "contain" | "cover")`, `cols(n, gap, box)`, `w`, `h`, `cx`, `cy`, `unit`, `vertical`.
```tsx
const G = useGuards();
const hero = G.fit(16, 10, G.safe);                // the largest 16:10 box in the safe area
<FitText field="headline" size={120} box={{ ...hero, h: undefined }} />
```

### Secondary motion
Nothing holds still for 2 s.
```tsx
<Drift amp={10} period={150} rotate={3}>...</Drift>                 // a slow float; drift(frame, opts) for the numbers
<Parallax depth={0.4} pan={[panX, 0]}>...</Parallax>                // layers at different depths under one pan
rock(s.frame, landFrame, { amp: 10, fps: s.fps })                   // a wobble that dies away after a landing
slowPush(s.frame, s.dur, 1, 1.04)                                   // scale for a push over the whole shot
<Ticker to={248} at={flipAt + 4} dur_ms={1300} />                   // a number counting up, digits fixed width
```

Also exported: `mix`, `prog`, `clamp01`, `seeded` (stable random), `src` (a file in `P/public/`), `fitText` (the fit
on its own: `{ px, lines, shrunk, fits }`), `ROLE_MIN`, and from `@kit/lib/motion` the lower-level `useMotion`, `useBeat`.

## The kit, places and the board

Most shots are **data** (`board.json` → `shots.json` `"scene": "timeline"`): the engine's timeline player draws them
from the kit with no scene code. You write code in two places only: a **kit part** (kit-builders) and a **custom
scene** for a shot the board marks `custom` (a moment data cannot express).

### A kit part: `P/custom/kit/<Part>.tsx`

One component per thing that recurs in this film: a place, a piece of product UI, a device, the logo lockup, an
illustration, a type style, a photo frame, a background treatment, a brand shape. It draws **one moment**: time and
words come in through props, never from `useCurrentFrame` or typed strings.
```tsx
import { useTokens } from "@kit/toolkit";
export const kit = { name: "PlantCard", kind: "ui", what: "the plant result card", size: [760, 460],
  states: { rest: {}, due: {} },                                   // the board names these; the kit sheet draws each
  props: { name: { type: "text", role: "ui", meaning: "the plant's name", max_chars: 22, site_value: "Monstera deliciosa" },
           state: { type: "rest | due", meaning: "due turns the line to the accent" } } };
export default function PlantCard({ name = "", state = "rest", stateT = 0 }) { ... }   // root is exactly `size` px
```
Every part receives `state`, `stateT` (seconds in that state: animate a change of state with it), `t` (seconds into the
shot) and its props, plus what behaviours drive (`draw`, `reveal`, a typed-on text prop, a counted number). Words are
props of type `text` with `role` and `max_chars`; `check-kit.mjs` fails a part without them.

**A place** (`kind: "place"`) draws its world and takes the camera. It always wraps its drawing in `<PlaceView>`
and puts `{children}` (the shot's layers) inside, so every place moves the same way:
```tsx
import { PlaceView, useTokens, type Camera } from "@kit/toolkit";
export const kit = { name: "Sill", kind: "place", what: "a sunny window sill", size: [1080, 1920], states: { day: {} },
  props: { camera: { type: "camera", meaning: "the shot's camera" } } };
export default function Sill({ camera, size, children }) {
  return <PlaceView camera={camera} size={size}><Ground />{children}</PlaceView>;
}
```
A place may be as light as the brand colour and grain; a board place with no part gets the brand ground.

### A custom scene (the escape hatch)

A shot the board marks `"custom": { "scene", "why" }` is `P/custom/scenes/<scene>.tsx`, as before, with its board
data available: it **must import the shot's place part and the kit parts its board shot names**, and never draw its
own version of them (`check-scene.mjs` fails both). Put the world on screen the same way the player does:
```tsx
import Sill from "../kit/Sill"; import Phone from "../kit/Phone";
import { useBoardShot, useCamera, useLayer, Placed } from "@kit/toolkit";
const bs = useBoardShot(); const cam = useCamera(); const phone = useLayer("phone");   // the board's own key poses
<Sill camera={cam} size={bs.place.size}>
  <Placed x={phone.pose.x} y={phone.pose.y} natural={[520, 1060]} scale={phone.pose.scale}><Phone state={phone.state} /></Placed>
  {/* the bespoke effect this shot exists for */}
</Sill>
```
- `useBoardShot()`: the shot's `{ place, camera, layers }`. `useCamera()`: the camera now, in place px.
  `useLayer(id)`: `{ pose, rect, state, stateT, props }` now (keyframes and behaviours applied).
- `<PlaceView camera size>`: place coordinates seen through a camera. `<Placed x y natural w? scale rotate opacity>`:
  a part centred on a place point. `<StandIn natural>`: the block drawn for a part that failed to build.
- Continuity is already resolved in the data: a layer that carries on from the shot before starts where it was.

## The example set: `KIT/remotion/examples/launch/`

A whole small project (`brand.json`, `beats.json`, `shots.json`, `custom/`). To see it move, copy the folder
somewhere outside the kit, then `node KIT/remotion/shots-to-video.mjs <copy>` and `node KIT/scripts/render.mjs <copy>`.

| Scene | What to take from it | Cut into it |
|---|---|---|
| `s01-pile` | words stamped on beats; drops that settle from a tilt; a sweep whose edge pushes what it reaches; a rock that dies away | — |
| `s02-window` | picks the carried object up on the exact rect; kick on the cut; staggered content, one row picked; tips out of frame | `object-carry` |
| `s03-sheet` | sheets of colour dropping over what is there; a card that falls, settles, flips in 3D; bars in a stagger; a number tick | `colour-wipe` |
| `s04-team` | an opening that grows out of the previous shot's card; pops on beats; bob to the music; columns that open for the line | `mask-reveal` |
| `s05-name` | opens out of the disc the last shot dived into; swaps on beats; state flip on the hit; an end state that keeps moving | `camera-through` |
