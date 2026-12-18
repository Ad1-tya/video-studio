# Transitions

Sources: transition types from StudioBinder and Adobe summaries. Real-film usage from 14 sampled launch films: no sample showed a crossfade; hard cuts, colour flips, light sweeps and object morphs dominate. Code recipes are working defaults.

## Rule

Pick one motif (a shape, line, colour or object). Derive up to three transition forms from it, plus hard cuts. Vary direction and timing, never the family. A transition must be motivated (match, reveal, travel); if it is only decoration, use a hard cut.
Default durations: wipe 400 to 600 ms (12 to 18 frames), push 500 ms (15), zoom-through 600 to 800 ms, colour flip and cut 0. The cover must fully hide the cut frame.

## Catalogue

| Transition | Plain definition | Feel / brand fit | Code recipe | Avoid |
|---|---|---|---|---|
| Hard cut | instant switch | confident; every brand | no overlap | near-identical framings |
| Colour flip | whole frame changes brand colour on a cut | bold, playful, typographic | scene bg from palette, type inverts same frame, on a beat | adding a dissolve |
| Linear wipe | a straight sheet reveals the next scene | clean, premium, corporate | `clip-path: inset()` one side 0 to 100%, ease-out | |
| Torn wipe | a paper edge sweeps across | handmade, craft, education | PNG torn-edge mask, slight rotation, shadow | crisp tech brands |
| Radial / clock wipe | sweep around a pivot | playful, tech | `conic-gradient` mask, animated angle | |
| Iris | circle opens or closes on a point | friendly, retro | `clip-path: circle(0 to 150% at x y)` | finance, legal |
| Brand-shape wipe | the brand's own shape scales through the frame | best brand fit | SVG `clipPath`, shape scale 0 to 2.4 covers frame by frame 14 | shapes that do not fill the frame |
| Push / slide | new scene pushes the old out | product flows, mobile, calm | translateX 100 to 0 and 0 to -100, ease-in-out 500 ms; background layer at 0.7x for parallax | |
| Soft blur push | push with blur peak mid-move | premium, photographic | push + blur 0 to 12 px to 0, 20 frames | long text on screen |
| Whip pan | fast blurred sideways move hides the cut | energetic, sporty | translateX + blur peaking mid-move; ease-in out, ease-out in | calm brands |
| Zoom-through | scale into an element until it fills the frame | tech, immersive | scale 1 to 8 + blur, switch at full cover, next scene 1.3 to 1 | unreadable new screen |
| Match cut through an object | same object, position and scale across the cut | playful, product, editorial | hold the object fixed, swap what surrounds it; 6-frame squash on the cut | loose alignment |
| Object-led | an element carries the cut (card flies across) | explainers, product | one element exists in both scenes with continuous position | |
| Morph | one shape interpolates into another | friendly, logo | SVG path interpolation with matched point counts | mismatched points |
| Mask reveal | text or shape is a window onto the next scene | titles, brand intros | `mask-image` or `background-clip: text` over video | long copy |
| Light streak | a glowing line crosses the frame and reveals | dark, bold, tech | 4 to 8 px gradient bar + blurred copy at 40%, crosses in 18 to 24 frames, `clip-path` follows the bar | light backgrounds |
| Draw-on line | a stroke draws and then becomes the cut | rebrands, geometric | `stroke-dashoffset`, 30 to 45 frames | |
| Split screen | frame divided into two live regions | compare, before/after | two `inset()` regions, animated divider 800 ms | |
| Grid zoom | zoom from a grid to one cell | portfolios, team, feature index | scale the grid around the target cell | |
| Card / page flip | a card flips to show the next | editorial, playful | `rotateY` 0 to 180, `backface-visibility: hidden`, perspective 1200 px | the overused cube |
| Liquid / blob | organic wipe with an irregular edge | wellness, lifestyle | SVG turbulence mask or metaball path | corporate |
| Light leak | warm flash overlay | nostalgic, lifestyle | screen-blend overlay 6 to 12 frames | crisp tech |
| Glitch | RGB split, jitter, block noise | gaming, cyber, rebel only | 4 to 8 frames | premium, trust-led; dates fast |
| Crossfade / dip | opacity blend | slow, emotional only, soft endings | 6 to 10 frame dip to hide a jump | default use; reads as a slideshow |
| Luma matte | brightness map decides reveal order | organic, grainy | `mask-image` gradient or canvas pass | overuse |

## Personality to transition family

| Personality | Motif examples | Primary family | Also allowed | Never |
|---|---|---|---|---|
| Premium, calm | one line, one shape | hard cut, soft blur push | linear wipe, dip to black | glitch, whip, iris |
| Technical, dark | light line, grid axis | light streak, linear wipe on axes | push, split, zoom-through | blob, torn |
| Playful | an object or blob | match cut through object, shape swap | iris, flip, colour flip | glitch |
| Bold, typographic | brand colour field | colour flip | word swap, big sheet wipe, scale-through | blur push |
| Warm, handmade | paper, hand, cursor | torn wipe, soft push | object-led, hard cut | glitch, zoom-through |
| Editorial | image, black word card | mask reveal, hard cut | line wipe, scale-through to an image | iris, glitch |
| Corporate | the logo shape | push | linear wipe, hard cut | glitch, blob |
| Rebel, energetic | flash, cropped type | whip pan, flash frame | glitch, hard cut | soft push |
| Handmade, indie | scribble, cut-out | torn or scribble wipe | step-motion cuts | glass-smooth blur |
| Calm, wellness | a slow shape | soft blur push, dip | blob, dissolve (rare) | whip, glitch |

## How to brief

"Scene 3 to 4: brand-shape wipe, arc glyph scales 0 to 2.4, fully covers by frame 14, next scene starts under the shape; no crossfade."
Set `motion_tokens.transition` to the primary, `transitions_ok` to the allowed forms, `dont` to the never list.
