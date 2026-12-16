---
name: music
description: Pick, fit and credit a music track for a video. Searches Pixabay (or the source set in STUDIO.md) for royalty-free tracks that are not Content ID registered, matches tempo to the edit, cuts so the song's own ending lands on the end card, and writes music-credits.txt. Use when the user types /music or a video needs a soundtrack.
argument-hint: "[mood/genre, e.g. funk] [bpm] [length]"
---

# /music

## 1. Brief
Read the storyboard (`storyboard.md`) for length, pace and where the hits must land (hook, drop, end card).
Read the taste file's **Music** section; it says the user's default genre and sources. If a video is part of a series,
each video gets its own track unless the user says otherwise.

## 2. Search
Default source: **Pixabay Music** (pixabay.com/music), Pixabay Content License (free commercial use, no attribution
required). Use a browser Claude can drive; many sandboxes cannot reach Pixabay directly.
- Filter by the genre/mood from the brief and taste file. Sort by popular or latest as fits.
- **Reject any track marked "Content ID Registered"**: it will be claimed on Instagram, Facebook, TikTok and YouTube.
- Prefer tracks with a clear ending (a real outro, not a fade) and a recognisable drop or hit.
- Shortlist 3-5. For each: title, artist, URL, length, BPM (measure it if not listed), where the drop and the ending are.

## 3. Let the user pick
Present the shortlist with a short reason each and your pick. Downloading or spending credits needs the user's OK.
If the tool can't download, give the user the links and ask them to drop the files into the project's music folder.

## 4. Fit the track to the edit
- **End on the song's ending.** Cut the track so its last bars land exactly on the end card; take bars out of the
  middle (on bar lines, with a short crossfade on a downbeat) rather than fading out early.
- **Tempo:** stretch by 8% or less (`atempo` or rubberband) so beats land on cuts. More than that sounds wrong.
- **Hits:** write a beat map (time of each bar and the big hits) and share it with `/make-video` so cuts and
  text land on beats.
- **Levels:** under voice, duck music to about -18 to -22 LUFS short-term; final mix -14 LUFS integrated,
  -1 dBTP for social (see `/review`).
- **Never alter audio the taste file marks as untouchable** (for example an official theme song: no trims, fades or
  level changes).

## 5. Credit
Append to `music-credits.txt` in the delivery folder, one block per video:

```
<video name>     <track title>, <artist>
                 <url>
                 Licence: Pixabay Content License. Not Content ID registered (checked <date>).
                 Edit: cut to last bars so the ending lands on the end card; tempo +x%.
```
