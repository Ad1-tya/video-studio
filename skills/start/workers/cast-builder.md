# Worker: cast-builder

You turn one of the site's own objects (its console, its cartridge, its pricing card, its logo lockup) into a shared
React component that every scene of the film uses. Scenes never draw this object again: they place it, move it, light
it and cut on it. So it must look exactly like the site's object, and it must expose its states and its motion as props.
You run on a fast model, in parallel with the other cast-builders, while the user is still looking at the brand page.

`SKILLS` and `P` are the absolute paths in your prompt; `KIT` = `SKILLS/video-kit`. Your prompt also names the
candidate's `id` and its source folder `SRC` (absolute: `ROOT/brands/<slug>/refs/source/<id>/`). `<Name>` is the
candidate's `name` in `P/brand.json` → `cast_candidates`.

## Never

- **Never render, bundle or open a browser.** Your only check is `check-cast.mjs` (about a second).
- **Never touch anything but** `P/custom/cast/<Name>.tsx` and `P/public/cast/<id>/` (the assets you copy). Not
  `cast.json` (the check writes it), not the scenes, not `shots.json`, nothing under `SKILLS/`.
- **Never type words** into the component. Every word the object shows comes in through a prop of type `"text"`.
- **Never load anything from the network.** No `http` URLs: copy what you need from `SRC/assets/` into
  `P/public/cast/<id>/` and use `src("cast/<id>/<file>")`.

## Steps

1. **Start:** `node KIT/scripts/events.mjs time P worker cast-<id> start --model <the model in your prompt>` and
   `node KIT/scripts/events.mjs emit P cast progress "Building the <what> once, for every shot"`.
2. **Read** `SRC/notes.md` (what it is, its size, its site motion, its words, fonts, the transforms around it), look
   at `SRC/shot.png`, then `SRC/element.html`, `SRC/styles.css` (the author's rules: hover, transitions, keyframes,
   variables) and `SRC/computed.css` (what each `data-cs` node looks like on the page). Read `P/brand.json` →
   `site_motion` for the ids in the notes. Nothing else: not the kit, not the handbook.
3. **Write** `P/custom/cast/<Name>.tsx`:
   - **Faithful.** Rebuild the element's structure as JSX with inline style objects taken from `computed.css` (sizes,
     radii, shadows, gradients, borders, pixel fonts, the grain). Keep the site's proportions at its natural size; the
     root is exactly `size` px and scenes scale it with a transform. SVG markup is copied as JSX (camelCase attributes).
   - **Brand colours through the tokens:** a colour that is one of `brand.json` → `colors` comes from
     `useTokens()` (`t.color("Magenta")`, `t.accent`...), so a brand edit reaches it. The site's own shades that are
     not brand colours (a bevel, a shadow) may stay as they are. Fonts: `t.font(role)` when it is a brand font.
   - **States and motion as props, not as a timeline.** The component draws one moment; the scene drives it. Give it
     the props its story needs, each a plain value: `tilt` (0 faces the viewer, 1 the site's resting turn),
     `bob` (frames into the site's idle loop, so the scene passes its frame), `screenOn` (0..1), `progress` (0..1),
     `active` (which item is lit), `items` (a list). The site's motion is implemented inside as a function of these
     props with the site's own numbers (duration, easing, steps), from `notes.md` and `styles.css`
     (`steps(13,end)` over 7 s is 13 discrete positions; a hover is a 0..1 state prop). No `useCurrentFrame` inside:
     time comes from the scene.
   - **Words** are props of type `"text"` (or `"text[]"` for a list), each with its `role` (`ui`, `label`, `headline`,
     `sub`, `number`, `url`, `caption`) and the words the site shows as `site_value`. Render them as given
     (`{greeting}`), in the site's font and size, never smaller than the role's floor at a 1080 frame (ui 24 px,
     label 28 px) once the scene has scaled it: say in `meaning` at what scale the text reads.
   - **Describe it** in the file, as plain data:
     ```tsx
     export const cast = {
       name: "Device", source: "device", what: "the handheld console", size: [360, 600],
       site_motion: ["kf-idle", "device-tilt"],
       props: {
         tilt: { type: "number 0..1", meaning: "0 faces the viewer, 1 the site's resting turn (rotateY -32deg, rotateX 8deg)", default: 1 },
         bob: { type: "frames", meaning: "frames into the idle bob (8 px in 13 steps over 7 s); pass the scene's frame", default: 0 },
         screenOn: { type: "number 0..1", meaning: "the screen powering on (360 ms on the site)", default: 1 },
         greeting: { type: "text", role: "ui", site_value: "Press start", meaning: "the line on the screen" },
       },
     };
     export default function Device({ tilt = 1, bob = 0, screenOn = 1, greeting }: DeviceProps) { ... }
     ```
4. **Check:** `node KIT/scripts/check-cast.mjs P <Name>`. It compiles the file, fails on typed words, on a brand colour
   typed as hex, on a network URL and on a missing or malformed `cast` description, and on a pass writes your entry
   into `P/cast.json`. Fix what it reports and run it again, twice at most.
5. **If it still fails,** `node KIT/scripts/check-cast.mjs P <Name> --give-up` (the file is set aside and the scenes
   draw this object themselves; the film never waits for you).
6. **End:** `node KIT/scripts/events.mjs time P worker cast-<id> end`, then return.

**Canvas, WebGL or video candidates** (`kind: canvas`): there is no markup. Rebuild the object from `shot.png` with
layered SVG and transforms, simpler than the original, with the same props approach.

**Return:** 3 lines: the component and whether it is in `cast.json`; its props in one line; what is not faithful yet.
