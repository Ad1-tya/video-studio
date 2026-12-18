---
name: brand
description: Build a brand kit for video from a website, a PDF, a brand guideline or a Figma file. Pulls the real colours, typography, logo, shapes, patterns, motion and voice, writes brands/<brand>/BRAND.md and brand.json, then hands the brand back on a review page for the user to approve or correct. Use when the user types /brand, shares a site or guideline for a new brand, or before the first video for a brand that has no kit.
argument-hint: "<url | pdf | guideline | figma url> [name]"
---

# /brand

Every video stays on brand, so the brand has to be right before the story starts. Pull it from the source,
never from memory, and let the user approve it.

## 0. Where it goes
`brands/<slug>/` in the studio folder (or the brand folder named in `STUDIO.md`):
- `brand.json`: the tokens the review page and the builds read (format below)
- `BRAND.md`: the same in words, for people and for skills (shape of `brands/example/BRAND.md`)
- `fonts/`, `logos/`, `patterns/`, `refs/`: files you downloaded or cut out
If the brand already has a kit, update it and say what changed. Never mix two brands' assets.

## 1. Read the source

**Website**
1. Open it in a browser you can drive (desktop app browser pane, Claude in Chrome, or Playwright). Read the home
   page plus 2-3 inner pages (product, pricing, about).
2. Pull **computed** values, not guesses. Run this in the page and keep the top results:
   ```js
   const c = {}, f = {}, r = {};
   for (const el of document.querySelectorAll("body *")) {
     const s = getComputedStyle(el); if (!el.offsetWidth) continue;
     for (const k of ["color", "backgroundColor", "borderTopColor"]) { const v = s[k]; if (!/rgba\(0, 0, 0, 0\)/.test(v)) c[v] = (c[v] || 0) + el.offsetWidth * el.offsetHeight; }
     const key = `${s.fontFamily.split(",")[0]}|${s.fontWeight}|${s.fontSize}|${s.letterSpacing}|${s.textTransform}`; f[key] = (f[key] || 0) + (el.innerText?.length || 0);
     r[s.borderRadius] = (r[s.borderRadius] || 0) + 1;
     if (s.backgroundImage.includes("gradient")) c["GRADIENT " + s.backgroundImage.slice(0, 80)] = 1;
   }
   const top = (o, n) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n);
   JSON.stringify({ colours: top(c, 24), type: top(f, 16), radii: top(r, 8), css_vars: [...document.styleSheets].flatMap(ss => { try { return [...ss.cssRules] } catch { return [] } }).filter(x => x.selectorText === ":root").map(x => x.cssText.slice(0, 3000)) });
   ```
   CSS custom properties on `:root` usually name the real tokens: prefer their names and values.
3. Fonts: the family from computed styles, the file from the network requests or `@font-face`. Resolve relative
   `url()`s against the stylesheet's URL (inline styles: the page URL), never guess a path. Prefer the site's own
   font file when it downloads: save it in `fonts/` for this brand's videos only. Google Fonts → record the CSS URL.
   A font file you can't download or use → record the family, use the closest Google font, and say so in `notes`.
4. Logo: the header SVG (copy the markup to `logos/logo.svg`), the favicon, any light/dark versions.
5. Patterns: screenshot the hero and two sections. Note the recurring moves: card style, radius, borders,
   shadows, grids, illustration or photo style, icon style, textures, and **whether gradients are used at all**.
6. Voice: copy 3-5 real lines (hero, a feature, a CTA). Note words they repeat and words they never use.

**PDF or brand guideline**
Extract text (`pdftotext -layout`), render pages to images (`pdftoppm -r 80 -png`) and look at them, pull
embedded images (`pdfimages -png`). A guideline is the best source: take its colours (with their names and
HEX/RGB), type hierarchy, logo rules (clear space, minimum size, don'ts) and tone of voice as written. When the
guideline and the website disagree, the guideline wins; list the difference for the user.

**Figma file**
Read its variables and text styles with the Figma tools (colours, type, radii), and export the logo.

**No source at all (just an idea)**
Ask once, in one line, for anything they already have: a logo, a website, a screenshot, a few words on the feel.
If there's nothing, propose a starter kit from the idea and the taste file instead of stopping:
- 4-6 flat colours with roles (a background, an ink, one accent; gradients off), one or two Google Fonts
  (headline and body) that fit the feel, a short voice line and 2-3 sample lines in that voice.
- Logo: a plain wordmark of the name set in the headline font. Never invent a symbol or mark.
- Set `"proposed": true` and `"status": "draft"`. The brand page then says it's a proposal, and the user can
  change colours, swap fonts in a note, or drop in a real logo with "Add files".

**Only a logo or a few screenshots**
Sample colours from the images, name the closest open fonts, and mark the brand `draft` until the user confirms.

## 2. Write it

`brand.json`:
```json
{
  "name": "Acme", "slug": "acme", "status": "draft",
  "source": ["https://acme.com", "Acme brand guidelines 2025.pdf"],
  "sample_headline": "A real line from their site",
  "colors": [{ "name": "Ink", "hex": "#121212", "role": "Text" }],
  "fonts": [{ "family": "Inter", "role": "Headlines", "weights": [600], "css": "https://fonts.googleapis.com/css2?family=Inter:wght@600", "tracking": "-0.02em" },
            { "family": "Acme Sans", "role": "Body", "weights": [400], "file": "fonts/AcmeSans.woff2" }],
  "type_scale": [{ "name": "Headline", "font": "Headlines", "size": 96, "weight": 600, "tracking": -0.02 }],
  "logos": [{ "file": "logos/logo.svg", "label": "Primary", "on": "light" }],
  "radius": "8 px cards, 999 px buttons",
  "gradients": false,
  "patterns": ["White cards with a 1 px border", { "text": "Dot grid behind hero", "image": "patterns/dots.png" }],
  "motion": ["Short, eased fades; nothing bouncy"],
  "voice": { "tone": "Plain and direct", "use": ["teams"], "avoid": ["synergy"], "samples": ["..."] },
  "rules": { "do": ["..."], "dont": ["..."] }
}
```
- Colours: 4-10, each with a role. Merge near-duplicates (within a few RGB steps). Drop browser defaults.
- `gradients`: `true` only if the brand itself uses gradients as a feature. Otherwise `false`, and videos use
  flat colour.
- `BRAND.md`: the same content in words, plus a **Video notes** section: background colour, caption style
  (from the brand's type and colours), end card, how the logo animates.
- **`motion_tokens`**: add them to `brand.json` using `start/reference/handbook/brand-motion.md` (look for the
  brand's own motion first, then read the site into easing, durations, shapes, transitions and a `dont` list).
  The engine reads colours, fonts and these tokens straight from `brand.json`; no separate code file is needed.

## 3. Hand it back for review
- **Called by `/start`:** do not open a page. The studio page shows the brand board; return `brand.json` and stop.
- **Called on its own:** run the brand page in the background and tell the user, in one line, to check colours,
  type, logo, patterns and voice and approve or correct them:
  ```bash
  node <skills>/start/ui/studio.mjs brand brands/<slug>
  ```
  Terminal only: show a compact summary (colour names + hex, fonts with roles, logo path, gradients yes/no,
  3 voice lines) and ask the same question.

When the answer comes back:
- **Files the user added** land in `brands/<slug>/assets/`. Look at each one, add it to `brand.json` and
  `BRAND.md`, and read any guideline PDF as in step 1.
- **Approved**: apply inline edits, set `"status": "approved"`, update `BRAND.md`.
- **Changes**: fix what they said (look at the source again if they say something is wrong) and show it again.
  Don't start the storyboard on a draft brand unless the user says to.

## Rules
- Real values only. If a value can't be found, leave it out and say so; never fill it with a guess.
- Respect licences: fonts, logos and images belong to the brand; use them only for that brand's videos.
- On-brand means: their colours, their fonts, their shapes, their voice. Nothing from another brand or from
  the studio's own look.
