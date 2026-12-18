# Type in motion

Sources: stagger and reveal timings from Codrops and motion-design tutorials; real-film type behaviour from 14 launch films. Numbers are working defaults.

## Reveals

| Reveal | Plain definition | Brand fit | Code, one line | Timing | Avoid |
|---|---|---|---|---|---|
| Mask slide-up | each line rises from behind an overflow-hidden mask | premium, editorial; the standard | wrapper `overflow:hidden`, child translateY 110% to 0, expo-out | 600 to 800 ms | |
| Line stagger | lines enter one after another | any | per-line delay = i x gap | gap 90 to 140 ms | more than 4 lines |
| Word stagger | words enter in order | explainer, calm | per-word delay | 50 to 90 ms | long paragraphs |
| Character stagger | letters enter in order | headlines under 20 chars | per-letter delay | 15 to 30 ms | long text |
| Word stamp | one word lands huge on a beat | bold, social | scale 1.15 to 1 + opacity, 6 frames, on the beat | 1 to 2 s on screen | |
| Scale pop | text scales 0.8 to 1 | playful, social | spring, damping about 12, overshoot only if brand allows | 300 to 500 ms | calm brands |
| Fade-up | opacity + 12 to 24 px rise | quiet, corporate | ease-out | 400 to 500 ms | using it on everything |
| Blur-in | blur 12 px to 0 with opacity | soft, cinematic | filter blur, ease-out | 500 ms | long lines (render cost) |
| Typewriter | characters appear one by one | code, AI, notes, terminal | slice(0, n) by frame, blinking caret 500 ms | 14 to 20 chars/s, 2 to 3 frame pause after punctuation | emotional copy |
| Scramble / decode | random glyphs resolve into the text | tech, security | random char until each letter's reveal frame | under 700 ms | |
| Weight animation | variable font wght 300 to 800 | expressive editorial | `font-variation-settings` | 600 ms | non-variable fonts |
| Highlight / underline draw | a bar draws under or behind a key word | emphasis without louder motion | scaleX 0 to 1, origin left, ease-out | 400 ms | more than one per line |
| Number roll | digits count to a target | stats, money | interpolate with ease-out, `tabular-nums` | 1 to 1.5 s (30 to 45 frames) | proportional digits (width jitters) |
| Word swap | one sentence stays, one word changes | bold, fintech, motivational | changing word in an overflow-hidden slot; old slides up, new from below | 350 ms swap, 1.2 s hold | more than 4 swaps |
| Draw-on | strokes of a mark or word draw | rebrand, handmade | `stroke-dashoffset` | 30 to 45 frames | |
| Text on path | type follows a curve | decorative | SVG `textPath`, animated `startOffset` | | body copy |

## Kinetic type

Use for one or two statement beats per video, not the whole video. Words arrive on beats, sized by importance (the key word 1.5x to 2x the rest), and the layout is built so the final frame is a clean, readable statement. Hold the finished lockup 12 to 20 frames before exit. A kinetic beat that is still moving when its sentence ends has failed.

## Emphasis

- One emphasis per line: colour on the key word, or size contrast, or one heavier weight, or a pause before the word, or a hit sound. Not two.
- Brand accent colour is for the key word only. Dark pill behind captions with accent words is a known good pattern.

## Reading time

- Floor: about 3 words per second. Minimum on screen = 12 frames per word + 8 frames hold.
- A 3 to 5 word headline needs 1.5 to 2 s including the reveal. Add the reveal time on top.
- Real launch films use 1 to 4 words per card and repeat; keep UI film text under 6 words per card.
- Text must finish animating before the voice moves on. Never cut away mid-reveal.
- Phone size: UI text at least 36 px equivalent on 9:16, 28 to 32 px on 16:9 at 1080p.

## Captions

- 2 to 4 words per chunk, 2 lines at most; hold at least 3 s for any passage that needs reading.
- Karaoke: active word in the brand accent or on a pill; timings from whisper word times (`words.json`).
- Place lower-middle: about 60 to 70% down the frame in 9:16, clear of platform UI (keep the bottom 320 px free). 16:9: bottom 12%.
- Burn in for muted viewing; the first 3 s must make sense on mute.
- Fonts: the brand body font; never a default system face.

## Avoid

Everything fading up with the same 20 px slide; text that bounces, rolls or slaps unless the brand does; stock-presentation effects; taglines and helper text; gradients on type unless the brand uses them.
