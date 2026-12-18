# Sound: hits, whooshes, bridges, ducking, silence

Sources: sound-picture vocabulary from Cursa, Pixflow and Vimeo summaries. Levels and timings are working defaults. The studio mixes built-in synthesised taps, ticks, pops and soft whooshes (`mix.mjs`) and normalises to -14 LUFS, -1 dBTP.

## Vocabulary

| Term | Plain meaning | Direction |
|---|---|---|
| Hit point | the frame where a visual lands and the sound peaks | line the sound's peak with the frame the motion ends or reverses |
| Stinger | short accent, 0.5 to 2 s, marking logo, title or end | one per video, on `end_hit_s` |
| Riser | rising sound that builds to a hit | length = the build; ends on the cut or reveal; never loud over speech |
| Whoosh | movement sound for wipes, whips, pushes | start 3 to 5 frames before the transition; the peak lands on the new state |
| Tap / tick | small UI sound for a click, a label, a number | on the click frame; one sound for all clicks |
| Sound bridge | sound that crosses a cut (ambience, tone, J or L cut) | 8 to 15 frames of overlap; joins two scenes |
| Ducking | music drops under voice | -6 to -12 dB, attack 100 to 200 ms, release 300 to 500 ms |
| Silence | a dropout before a key line | 0.3 to 1 s of near-silence, then the hit |
| Room tone | quiet ambience under calm films | constant, -40 dB or lower |

## Small kit

Use one whoosh, one impact, one tick and one pop for the whole film. Consistency beats realism. The brand's personality sets the character: soft and woody for warm, clean digital for technical, bass-heavy for bold, paper and boing for playful.

## Placing sound in `shots.json`

Write `sound` per shot as `kind@where`: `tap@in`, `whoosh@in-4f`, `hit@settle`, `tick@+12f`. `where` is a frame offset from the shot start, or `in` for the transition start, `settle` for the frame the main move ends. Build `sfx.json` from this list (`{ t: frame, kind }`).

## Beat-sync

- Beat-based sync: repeated moves (word stagger, card stack) sit on the beat grid.
- Cue-based sync: key moments (reveal, logo, number landing) lock to a hit or a whoosh, even if they fall between beats.
- Section change on a bar line, with a riser or a one-beat dropout into it.
- Reveal of the hero or product on a downbeat. Logo lock on the music's end hit.
- If a hit feels late, move the visual earlier by 2 to 4 frames; never move the sound later.

## Silence and restraint

- Quiet films (premium, calm): no hits at all except one at the logo; a pulse or room tone only.
- Do not whoosh every move; whoosh only transitions that travel. Do not tick every word.
- After the final hit leave 15 to 20 frames of silence or tail, then end.
- Never cut music abruptly; fit it on a bar line (`music-fit.mjs`).
- Loudness: about -14 LUFS for social, -16 to -18 for web; voice at least 6 dB above music.

## Avoid

A whoosh on every move; loud risers over speech; sounds that fire late; a different sound for each tap; music that does not end on the picture's end.
