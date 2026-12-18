# Brand motion: read a brand, write `motion_tokens`

Sources: GitHub brand motion principles (brand.github.com/motion/principles), Atlassian and Carbon motion docs, Apple HIG motion. The personality table and token sets are working defaults, scaled from UI motion to full-frame video; tune by eye. Where real films disagree with a rule (pace follows material, not personality), real films win.

## 1. Prefer the brand's own motion

Before deriving anything, look for motion the brand already ships: a brand-guidelines motion page, the site's own hover and scroll animation (read the CSS `transition` and `cubic-bezier` values, GSAP or Framer Motion config), an existing launch film, the logo animation, Lottie files. Copy its easing, durations, shapes and direction of travel. Derive only the gaps. Record the source in `motion_tokens` notes.

## 2. Read a site into motion

| Cue on the site | Motion rule |
|---|---|
| Corner radius 0 to 2 px, hairlines, mono type | sharp ease-out, hard cuts, wipes on grid axes, no overshoot |
| Radius 16 px+, pills, blobs | springs with 3 to 8% overshoot, scale-ins from 0.9, rounded masks |
| Flat vector illustration | shape morphs, draw-on, pile and settle, squash and stretch |
| Photography-led | slow push-ins 3 to 6%, parallax, soft blur transitions, little graphics |
| Serif display, generous whitespace | slow line reveals, long holds, opacity plus small y, no bounce |
| Short imperative copy | word stamps on beat, hard cuts |
| Conversational copy | longer holds, human-paced reveals |
| Dense data, code, tables | row reveals in sequence, number roll, highlights, cursor-led focus |
| Grain or texture in assets | 2 to 4% grain, slight misregistration, stepped motion |
| Gradients, glow | slow ambient drift, light sweeps, blur-ins (only if the brand uses gradients) |

Then pick three adjectives from the brand's voice. Easing carries most of the personality: ease-out reads confident, long ease-out reads calm, springs read playful.

## 3. Contract format

`motion_tokens` in `brand.json` (units: easing as cubic-bezier, `dur_ms` ms, `distance_px` at 1080p, `overshoot` as a fraction of travel, `cut_pace_s` [min, max] shot length):
`{ personality[], ease{enter,exit,move}, spring{damping,stiffness}, dur_ms{micro,base,slow,hero}, distance_px, stagger_ms, overshoot, cut_pace_s[], transition, transitions_ok[], type_reveal, texture, shapes[], dont[] }`
Transition ids: cut, color-flip, wipe-linear, wipe-radial, wipe-iris, wipe-shape, wipe-torn, push, soft-push, match-cut, object, zoom-through, morph, mask-reveal, light-streak, whip, flip, glitch. Reveal ids: mask-up, line-stagger, word-stagger, stamp, fade-up, blur-in, typewriter, scramble, scale-pop, draw-on. Texture: none, grain, paper.

## 4. Personality to tokens (scale: durations are full-frame beats)

| Personality | Ease feel | Entrance | Overshoot | Pace (by material) | Transitions | Type | Sound |
|---|---|---|---|---|---|---|---|
| Premium, calm | long ease-out | 600 to 900 | 0 | holds 3 to 6 s | soft push, cut | line reveals, serif | grain, room tone |
| Technical | crisp ease-out | 150 to 300 | 0 | 1.5 to 3 s | axis wipes, light line | mono typing | ticks, synth pulse |
| Playful | spring | 300 to 500 | 8 to 12% | 1.5 to 3 s object, 0.6 to 1.2 s bursts | match cut, shape swap | per-word pop | pops, boings |
| Bold | hard ease-out | 200 to 350 | 3% | beats 1 to 2 s | colour flip | stamps | bass hits |
| Warm | gentle ease-in-out | 400 to 700 | 2 to 4% | 6 to 10 s beats | soft push, torn wipe | typed lowercase, rounded sans | acoustic, foley |
| Editorial | medium ease-out | 400 to 600 | 0 | image runs 3 to 6 s, word cards 1 s | mask reveal, cut | large serif, pull-quotes | quiet bed |
| Corporate | standard in-out | 300 to 500 | 0 | 2 to 4 s | push, wipe | sans fade/slide | light bed |
| Rebel | overshoot ease-out | 150 to 300 | 10%+ | 0.4 to 1 s | whip, glitch | cropped, rotated | distortion |
| Handmade | stepped | 300 to 500 | wobble | irregular | torn wipe, scribble | write-on | paper, pencil |
| Calm wellness | slow ease-in-out | 700 to 1100 | 0 | 4 to 6 s | blur, dip | single-line fades | ambient |

## 5. Ten token sets (copy, then adjust to the brand)

```json
{"id":"premium-calm","personality":["calm","premium"],"ease":{"enter":[0.16,1,0.3,1],"exit":[0.7,0,0.84,0],"move":[0.65,0,0.35,1]},"spring":{"damping":22,"stiffness":120},"dur_ms":{"micro":150,"base":600,"slow":900,"hero":1200},"distance_px":40,"stagger_ms":80,"overshoot":0,"cut_pace_s":[3,6],"transition":"soft-push","transitions_ok":["cut","wipe-linear","push"],"type_reveal":"mask-up","texture":"grain","shapes":[],"dont":["glitch","crossfade","bounce"]}
{"id":"technical-dark","personality":["technical","dark"],"ease":{"enter":[0.2,0,0.38,0.9],"exit":[0.2,0,1,0.9],"move":[0.4,0,0,1]},"spring":{"damping":26,"stiffness":200},"dur_ms":{"micro":100,"base":300,"slow":500,"hero":800},"distance_px":24,"stagger_ms":40,"overshoot":0,"cut_pace_s":[1.5,3],"transition":"light-streak","transitions_ok":["cut","wipe-linear","push"],"type_reveal":"typewriter","texture":"none","shapes":[],"dont":["blob","bounce","crossfade"]}
{"id":"playful","personality":["playful","friendly"],"ease":{"enter":[0.34,1.4,0.64,1],"exit":[0.7,0,0.84,0],"move":[0.65,0,0.35,1]},"spring":{"damping":10,"stiffness":150},"dur_ms":{"micro":150,"base":400,"slow":600,"hero":900},"distance_px":60,"stagger_ms":50,"overshoot":0.1,"cut_pace_s":[1.5,3],"transition":"match-cut","transitions_ok":["object","morph","wipe-iris","color-flip"],"type_reveal":"scale-pop","texture":"none","shapes":["brand/shapes/main.svg"],"dont":["glitch","crossfade"]}
{"id":"bold-typographic","personality":["bold","loud"],"ease":{"enter":[0.22,1,0.36,1],"exit":[0.7,0,0.84,0],"move":[0.65,0,0.35,1]},"spring":{"damping":16,"stiffness":220},"dur_ms":{"micro":100,"base":300,"slow":450,"hero":700},"distance_px":80,"stagger_ms":40,"overshoot":0.03,"cut_pace_s":[1,2],"transition":"color-flip","transitions_ok":["cut","wipe-linear","object"],"type_reveal":"stamp","texture":"none","shapes":[],"dont":["soft-push","crossfade","blur-in"]}
{"id":"warm-human","personality":["warm","human"],"ease":{"enter":[0.25,0.8,0.25,1],"exit":[0.6,0,0.8,0.6],"move":[0.45,0,0.25,1]},"spring":{"damping":18,"stiffness":110},"dur_ms":{"micro":150,"base":500,"slow":800,"hero":1100},"distance_px":32,"stagger_ms":70,"overshoot":0.03,"cut_pace_s":[4,8],"transition":"soft-push","transitions_ok":["wipe-torn","object","cut"],"type_reveal":"typewriter","texture":"paper","shapes":[],"dont":["glitch","zoom-through"]}
{"id":"editorial","personality":["editorial","literary"],"ease":{"enter":[0.2,0,0,1],"exit":[0.3,0,1,1],"move":[0.4,0,0,1]},"spring":{"damping":24,"stiffness":120},"dur_ms":{"micro":150,"base":500,"slow":800,"hero":1100},"distance_px":28,"stagger_ms":90,"overshoot":0,"cut_pace_s":[1,5],"transition":"mask-reveal","transitions_ok":["cut","wipe-linear"],"type_reveal":"line-stagger","texture":"grain","shapes":[],"dont":["glitch","bounce","wipe-iris"]}
{"id":"corporate","personality":["corporate","trust"],"ease":{"enter":[0.4,0,0.2,1],"exit":[0.4,0,1,1],"move":[0.4,0,0.2,1]},"spring":{"damping":26,"stiffness":160},"dur_ms":{"micro":150,"base":400,"slow":600,"hero":900},"distance_px":32,"stagger_ms":60,"overshoot":0,"cut_pace_s":[2,4],"transition":"push","transitions_ok":["wipe-linear","cut"],"type_reveal":"fade-up","texture":"none","shapes":[],"dont":["glitch","blob","bounce"]}
{"id":"rebel","personality":["rebel","energetic"],"ease":{"enter":[0.2,1.5,0.4,1],"exit":[0.7,0,0.84,0],"move":[0.65,0,0.35,1]},"spring":{"damping":8,"stiffness":240},"dur_ms":{"micro":80,"base":250,"slow":400,"hero":600},"distance_px":100,"stagger_ms":30,"overshoot":0.12,"cut_pace_s":[0.4,1],"transition":"whip","transitions_ok":["glitch","cut","color-flip"],"type_reveal":"stamp","texture":"grain","shapes":[],"dont":["soft-push","dissolve"]}
{"id":"handmade","personality":["handmade","indie"],"ease":{"enter":[0.3,0.7,0.3,1],"exit":[0.6,0,0.8,0.6],"move":[0.45,0,0.25,1]},"spring":{"damping":12,"stiffness":120},"dur_ms":{"micro":150,"base":450,"slow":700,"hero":1000},"distance_px":40,"stagger_ms":80,"overshoot":0.05,"cut_pace_s":[1.5,4],"transition":"wipe-torn","transitions_ok":["cut","object"],"type_reveal":"draw-on","texture":"paper","shapes":["brand/shapes/scribble.svg"],"dont":["glass","zoom-through"]}
{"id":"calm-wellness","personality":["calm","wellness"],"ease":{"enter":[0.2,0,0,1],"exit":[0.3,0,0.8,0.15],"move":[0.4,0,0.2,1]},"spring":{"damping":28,"stiffness":90},"dur_ms":{"micro":200,"base":700,"slow":1000,"hero":1400},"distance_px":24,"stagger_ms":100,"overshoot":0,"cut_pace_s":[4,6],"transition":"soft-push","transitions_ok":["cut","morph"],"type_reveal":"blur-in","texture":"grain","shapes":[],"dont":["glitch","whip","stamp"]}
```
Drop the `id` key when writing into `brand.json` (it is only a label here). The `technical-dark` curves are Carbon productive; `corporate` is Material legacy; `editorial` and `calm-wellness` use Material standard and emphasized-accelerate.

## 6. Method

1. Take the nearest personality; keep its easing family. 2. Overwrite with anything the brand ships. 3. Write a `dont` list of 2 to 4 items; it helps more than any number. 4. Render one shot at base duration and check it on the contact sheet before locking.
