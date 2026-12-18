---
name: music
description: Pick, fit and credit a music track for a video. Chooses from the studio's music library (Pixabay only if nothing fits), cuts it so the song's own ending lands on the end card, and writes the credits. Use when the user types /music or a video needs a soundtrack.
argument-hint: "[mood/genre, e.g. funk] [bpm] [length]"
---

# /music

Pick the track yourself. Only ask the user to choose if they asked to hear options.
`KIT` = `<skills>/video-kit`. Run the scripts with `--help` for options.

## 1. Brief
Read the script or beat sheet for length, pace and where hits must land (hook, drop, end card), and the taste
file's **Music** section. Each video in a series gets its own track unless the user says otherwise.

## 2. Pick from the library
```bash
node KIT/scripts/music-pick.mjs --type launch --length 30 --mood funky,groovy --brand <slug> --project Projects/<slug>
```
This writes `music/track.json` (the pick) and three alternatives. Prefer a clear ending and a recognisable hit.
Tracks in the library are not Content ID registered. Then download it once:
```bash
node KIT/scripts/music-fetch.mjs <track id> --project Projects/<slug>
```
Only if nothing in the library fits: search Pixabay Music (pixabay.com/music, Pixabay Content License) in a
browser you can drive, reject anything marked "Content ID Registered", and ask the user before downloading.

## 3. Fit it to the edit
```bash
node KIT/scripts/music-fit.mjs Projects/<slug>/music/track.json --length 30 --out Projects/<slug>/public/music.wav
```
It cuts whole bars so the track's own ending lands on the end card (12 ms crossfade on a downbeat, tempo within
8 %) and writes the beat map the build uses. Never alter audio the taste file marks as untouchable.
Mixing and levels (voice ducking, -14 LUFS, -1 dBTP) are done by `mix.mjs` at build time.

## 4. Credit
`mix.mjs` writes `credits.txt`. For a track from outside the library, add: title, artist, URL, licence, date
checked for Content ID, and the edit made.
