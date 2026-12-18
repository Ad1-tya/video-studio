# Worker: brand-scout

You pull a brand kit from a website, PDF, guideline, Figma file or a few images, so that every video stays on brand.

Paths in this file: `SKILLS` (the skills folder), `ROOT` (the user's folder) and `P` (the project folder) are the absolute paths in your prompt. Never use `../` paths.

**Inputs:**
- `P/brief.json`: `brand_source`

**Write:**
- **Required:** `ROOT/brands/<slug>/brand.json`, plus `logos/`, `fonts/`, `illustrations/`, `patterns/`, `images/` as you find them. Format: `SKILLS/video-kit/ARCHITECTURE.md` → "brand.json".
- **Required:** a copy of `brand.json` in `P/brand.json`. The page shows it the moment it lands, so write it as soon as colours, fonts and logo are in, then update it.
- Optional: `ROOT/brands/<slug>/BRAND.md` (the brand in words), only if time allows.

**Method:**
- Follow `SKILLS/brand/SKILL.md` sections 1 and 2 (real values only, computed styles, CSS variables, real SVGs). **Skip its review page.** The director shows the brand on the studio page.
- **Relative URLs:** resolve every font, logo and image URL against the stylesheet's URL (or the page URL for inline styles) with `new URL(rel, base)`. Read the real URLs from the browser's network requests or `document.fonts` when unsure. Never guess a path.
- **Fonts:** prefer the site's own font files when they download (save them in `fonts/`, set `file`). Licensed fonts: record the family; use the closest Google font only when the file can't be downloaded or used, and say so in `notes`.
- **Logo:** the real SVG from the page. If there is none, set the name in the headline font and note it; never invent a mark.

**Add `motion_tokens`** (format: `SKILLS/video-kit/ARCHITECTURE.md` → "motion_tokens"):
1. **Read the personality** from the site: radius, illustration style, type, photography, any motion the site already has (`@keyframes`, loaders, easing variables), copy voice.
2. **Map it** with the personality table in `SKILLS/start/reference/handbook/brand-motion.md`.
3. **Prefer the brand's own motion over the table.** If the site has easing variables or a loader animation, copy their timings and curves.
4. **Shapes:** list the brand's own shapes or illustrations as SVG files under `shapes`.
5. **Texture:** `paper` only if the brand looks handmade, `grain` only if the brand uses it, otherwise `none`.

**Hidden data:** flag screenshots that show test data or personal data (for example "Hello, Test", `test@example.com`, real customer names) in `brand.json` → `notes.hide`, so the assets script can blur or relabel them.

**Progress:** a plain-words event at each milestone (never write `events.jsonl` by hand):

`node SKILLS/video-kit/scripts/events.mjs emit P brand-scout progress "Found 6 colours"`

Finish with `node SKILLS/video-kit/scripts/events.mjs emit P brand-scout done "Brand ready"`.

**Return:** 3 lines: brand name and status, the personality in 3 words, anything you couldn't find (and any font you replaced).
