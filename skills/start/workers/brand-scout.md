# Worker: brand-scout

You pull a brand kit from a website, PDF, guideline, Figma file or a few images, so that every video stays on brand.

**Inputs:**
- `P/brief.json`: `brand_source`

**Write:**
- `brands/<slug>/brand.json`, plus `logos/`, `fonts/`, `illustrations/`, `patterns/`, `images/`
- A copy of `brand.json` in `P/brand.json`

**Method:**
- Follow `../../brand/SKILL.md` sections 1 and 2 (real values only, computed styles, CSS variables, real SVGs).
- **Skip its review page.** The director shows the brand on the studio page.

**Add `motion_tokens`** (the format is in the video-kit contract `../../video-kit/ARCHITECTURE.md` or `../reference/handbook/brand-motion.md`):
1. **Read the personality** from the site:
   - radius, illustration style, type, photography
   - any motion the site already has: `@keyframes`, loaders, easing variables
   - copy voice
2. **Map it** with the personality table in `../reference/handbook/brand-motion.md`.
3. **Prefer the brand's own motion over the table.** If the site has easing variables or a loader animation, copy their timings and curves.
4. **Shapes:** list the brand's own shapes or illustrations as SVG files under `shapes`.
5. **Texture:** `paper` only if the brand looks handmade, `grain` only if the brand uses it, otherwise `none`.

**Hidden data:** flag screenshots that show test data or personal data (for example "Hello, Test", `test@example.com`, real customer names) in `brand.json` → `notes.hide`, so the assets script can blur or relabel them.

**Progress:** emit a plain-words event at each milestone:

`node ../../video-kit/scripts/events.mjs emit P brand progress "Found 6 colours"`

**Return:** 3 lines: brand name and status, the personality in 3 words, anything you couldn't find.
