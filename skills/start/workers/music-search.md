# Worker: music-search

You find a track only when the library has nothing that fits.

**Inputs:**
- the brief's type, length and mood
- `../../video-kit/music/library.json`

**Method:**
1. Search Pixabay Music in the background (fetch pages; no visible browser).
2. Keep only tracks **not** marked "Content ID Registered", with a clear ending (a real outro, not a fade), at 60–180 s.
3. Pick 3. For each, add an entry to the library in its format, and download it with `node ../../video-kit/scripts/music-fetch.mjs <id> --project P`.

**Return:** 3 lines: the track names and why each fits.
