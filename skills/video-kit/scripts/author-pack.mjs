#!/usr/bin/env node
// author-pack.mjs <project> [--taste file] [--brand-dir DIR] [--out file] : the one file the film's author reads first.
// Paths and short digests, assembled by script in a second, so the author opens only what it needs:
//   the brief; the brand's tokens, signature motion and how the site moves; the taste rules that apply; the script with
//   its text fields (from shots.json once seeded); the beat table with bar times; the material saved from the site
//   (source of its key objects, page text, screenshots and images, recordings); the engine cheat-sheet (how to register
//   a scene, the toolkit calls worth knowing, how to look at stills, the progress calls).
// Run it again whenever the script, the music or the material changes (cheap). Writes P/author-pack.md.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, readJson, cli } from './lib/json.mjs';
import { isMain, projectDir, kitDir } from './lib/paths.mjs';
import { tasteRules } from './scene-pack.mjs';
import { sizeRule } from './lib/text-rules.mjs';

const HELP = `usage: author-pack.mjs <project> [--taste file] [--brand-dir DIR] [--out file]
  writes P/author-pack.md from brief.json, brand.json, script.json, shots.json, beats.json, the brand folder's saved
  site source and page text, public/ (images, recordings) and the taste file. Prints "ok author-pack: <lines> lines,
  N shots, M sources, K recordings -> <file>".`;

const oneLine = (o) => '{\n' + Object.entries(o).map(([k, v]) => ` ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n') + '\n}';
const read = (f) => { try { return fs.readFileSync(f, 'utf8').trim(); } catch { return ''; } };
const list = (d, re) => { try { return fs.readdirSync(d).filter((f) => re.test(f) && !f.startsWith('.')).sort(); } catch { return []; } };
const fmt = (x) => (+x).toFixed(2);

/** Where the brand folder is: --brand-dir, assets.json, site-source.json, else none. */
export function brandDirOf(dir, given) {
  for (const d of [given, readJson(path.join(dir, 'assets.json'), {}).brand?.dir, readJson(path.join(dir, 'site-source.json'), {}).brand_dir]) if (d && fs.existsSync(d)) return path.resolve(d);
  return null;
}

/** The beat table: tempo, every bar's time (numbered from 1), the hits and the end hit. */
export function beatTable(beats = {}) {
  if (!beats.beats?.length && !beats.bars?.length) return 'No music grid (no beats.json): time the cuts by feel and say so.';
  const bars = (beats.bars ?? []).map((t, i) => `${i + 1}: ${fmt(t)}`);
  const period = beats.bpm ? 60 / beats.bpm : null;
  return [
    `${beats.bpm ? `${(+beats.bpm).toFixed(1)} BPM, a beat every ${fmt(period)} s, a bar every ${fmt(period * 4)} s` : 'tempo unknown'}${beats.duration_s ? `; the fitted track is ${fmt(beats.duration_s)} s` : ''}.`,
    bars.length ? `**Bars (number: seconds):** ${bars.join(', ')}` : '',
    beats.hits?.length ? `**Hits (accents worth a big move):** ${beats.hits.map(fmt).join(', ')} s` : '',
    beats.end_hit_s != null ? `**End hit:** ${fmt(beats.end_hit_s)} s (the last move lands here; the film keeps living after it)` : '',
    `Every beat: \`beats.json\` → \`beats\`; inside a scene \`useBeats()\` gives them in the shot's frames.`,
  ].filter(Boolean).join('\n');
}

/** A storyboard shot's `picture` object as one readable line (empty when there is none). */
export function pictureLine(p) {
  if (!p || typeof p !== 'object') return '';
  const j = (v) => (Array.isArray(v) ? v.join(', ') : v);
  const uses = (p.uses ?? []).map((u) => (typeof u === 'string' ? u : `${u.kind ?? ''} ${u.ref ?? ''}${u.how ? ` (${u.how})` : ''}`.trim())).filter(Boolean).join(', ');
  const parts = [uses && `uses: ${uses}`, p.frame && `frame: ${j(p.frame)}`, p.layout && `layout: ${j(p.layout)}`, p.ground && `ground: ${j(p.ground)}`, p.moves && `moves: ${j(p.moves)}`, p.in && `in: ${j(p.in)}`, p.out && `out: ${j(p.out)}`, p.from_site?.length && `from the site: ${j(p.from_site)}`].filter(Boolean);
  return parts.length ? `  Picture: ${parts.join('; ')}` : '';
}

/** One line per captured site section (from P/sections.json). */
export function sectionLines(list = []) {
  return list.map((e) => `- \`${e.id}\` (${e.kind ?? 'other'}, ${(e.size ?? []).join(' x ')}${e.ground ? `, ground ${e.ground}` : ''}): "${e.heading ?? ''}", ${e.words ?? 0} words, ${(e.images ?? []).length} images, ${e.cards ?? 0} cards → still \`${e.shot}\`${e.clip ? `, clip \`${e.clip}\`` : ''}, source \`${e.source_dir}\` (element.html, styles.css, computed.css, text.md, assets/)`);
}

/** The script, shot by shot, with the text fields the scenes read (from shots.json when it is seeded). */
export function scriptSection(script = {}, shotsDoc = null) {
  const byId = new Map((shotsDoc?.shots ?? []).map((s) => [String(s.id), s]));
  const shots = script.shots ?? [];
  const lines = shots.map((x) => {
    const s = byId.get(String(x.id));
    const t0 = s?.start_s ?? x.start, t1 = s?.end_s ?? x.end;
    const fields = s?.text && typeof s.text === 'object' ? Object.entries(s.text).map(([k, f]) => `\`${k}\` ${f.role ?? '?'}${f.edited ? ' (the user\'s, never change)' : ''}: "${String(f.value).replace(/\n/g, '\\n')}"`) : (x.titles ?? []).map((t, i) => `t${i + 1}: "${String(t.text).replace(/\n/g, '\\n')}"`);
    const cues = (x.titles ?? []).filter((t) => t.t_s != null).map((t) => fmt(t.t_s)).join(', ');
    return [`- **Shot ${x.id}** (${fmt(t0)} to ${fmt(t1)} s${s?.scene ? `, scene \`${s.scene}\`` : ''}): ${x.story ?? ''}`,
      x.visual ? `  Visual: ${x.visual}` : '', `  Words: ${fields.length ? fields.join('; ') : 'none'}${cues ? ` (the script cues them at ${cues} s)` : ''}`, x.media ? `  Media: \`${x.media}\`` : '', x.voice ? `  Voice: ${x.voice}` : '', pictureLine(x.picture)].filter(Boolean).join('\n');
  });
  const head = [script.story ? `**The story:** ${script.story}` : '', script.world ? `**The world (the brand itself):** ${script.world}` : '', script.facts?.length ? `**Facts the film shows (each from the brand's own sources):** ${script.facts.map((f) => `${f.text}${f.source ? ` (${f.source})` : ''}`).join('; ')}` : ''].filter(Boolean);
  return [...head, '', ...lines].join('\n');
}

/** The material: saved site source, page text, images in public/, recordings. -> { text, sources, recordings } */
export function materialSection(dir, brand = {}, brandDir = null) {
  const out = [];
  const cands = brand.cast_candidates ?? [];
  if (cands.length) {
    out.push('**The site\'s key objects, saved as source** (`element.html` with every node tagged, `styles.css` the author rules with their variables and keyframes, `computed.css`, `notes.md`, `shot.png`, `assets/`): rebuild one faithfully as a component when the film shows it.');
    for (const c of cands) out.push(`- \`${c.name ?? c.id}\` (${c.kind ?? 'html'}${c.size ? `, ${c.size.join(' x ')} px at a 1440 px window` : ''}): ${c.what ?? ''}${brandDir && c.source_dir ? ` → \`${path.join(brandDir, c.source_dir)}\`` : ''}${c.texts?.length ? `. Its words: ${c.texts.slice(0, 6).map((t) => `"${t}"`).join(', ')}` : ''}${c.motion?.length ? `. Moves: ${c.motion.join(', ')}` : ''}`);
  } else out.push('No saved site source (no website, or it could not be read): draw from the brand kit and the uploads.');
  const secs = readJson(path.join(dir, 'sections.json'), []);
  const secList = Array.isArray(secs) ? secs : Array.isArray(secs?.sections) ? secs.sections : [];
  if (secList.length) out.push('', '**The site, section by section**', '', 'These are real sections of the site: a shot can rebuild one as live components from its source, or use its still or clip as footage (in a device, a window, cropped, pushed, never a flat still held on screen).', '', ...sectionLines(secList));
  const motion = Array.isArray(brand.site_motion) ? brand.site_motion : [];
  if (motion.length) {
    out.push('', '**How the site itself moves** (strongest first; rebuild these with the real elements and easing where the product is shown):');
    for (const m of motion.slice(0, 8)) out.push(`- \`${m.id}\` (${m.impact ?? 'medium'}): ${m.what}. ${m.duration_ms ?? '?'} ms, ${m.easing ?? '?'}. Rebuild: ${m.recreate ?? '-'}`);
  }
  const textDir = brandDir ? path.join(brandDir, 'refs', 'text') : null;
  const pages = textDir ? list(textDir, /\.md$/) : [];
  if (pages.length) out.push('', `**The site's words (ground truth for every fact):** ${pages.map((f) => `\`${path.join(textDir, f)}\``).join(', ')}`);
  const pub = path.join(dir, 'public');
  const media = [];
  const walk = (d, rel = '') => { for (const e of (() => { try { return fs.readdirSync(d, { withFileTypes: true }); } catch { return []; } })()) { if (e.name.startsWith('.') || e.name === 'fonts') continue; if (e.isDirectory()) walk(path.join(d, e.name), path.join(rel, e.name)); else if (/\.(png|jpe?g|webp|svg|gif|avif)$/i.test(e.name)) media.push(path.join(rel, e.name)); } };
  walk(pub);
  if (media.length) out.push('', `**Images in \`public/\`** (\`src("<path>")\`; the brand's logos, screenshots, illustrations): ${media.slice(0, 40).map((f) => `\`${f}\``).join(', ')}${media.length > 40 ? ` and ${media.length - 40} more` : ''}`);
  const recIndex = readJson(path.join(pub, 'recordings', 'recordings.json'), {}).clips ?? [];
  const recs = list(path.join(pub, 'recordings'), /\.(mp4|webm|mov)$/i);
  if (recs.length) {
    out.push('', '**Recordings of the real site** (frame-exact, recorded on a virtual clock; use them as footage: `<OffthreadVideo src={src("recordings/<file>")} />` in a device, a window or full frame, cropped, pushed, masked; `startFrom` to pick the moment):');
    for (const f of recs) { const c = recIndex.find((x) => x.file === f); out.push(`- \`recordings/${f}\`${c ? `: ${c.what ?? ''}${c.seconds ? `, ${c.seconds} s` : ''}${c.size ? `, ${c.size.join(' x ')}` : ''}` : ''}`); }
  }
  return { text: out.join('\n'), sources: cands.length, recordings: recs.length };
}

/** The engine cheat-sheet: how a scene is registered, the calls worth knowing, the looks and the progress calls. */
export function cheatSheet(dir) {
  const K = kitDir();
  const n = (s) => `node ${path.join(K, s)}`;
  return `## The engine, in one page

**Where the code goes** (Remotion 4, React; \`P\` = \`${dir}\`):
- Shared code: \`P/custom/<name>.tsx\` holds only what truly recurs in THIS brand (its type system, colours, easing, a recurring object the storyboard names). Scenes import it as \`../<name>\`. There is no world step: each scene draws its own picture from the storyboard. **A change to a shared file re-renders every scene; a change to one scene file re-renders only that shot**, so keep shared files small and settle them early.
- One scene per shot: \`P/custom/scenes/<scene>.tsx\`, \`<scene>\` = the shot's \`scene\` in \`P/shots.json\`, **default export** the component. Files starting with \`_\` are ignored. **Never write \`P/custom/index.ts\`**: the engine writes it (\`${n('remotion/shots-to-video.mjs')} P\`, which every look runs for you).
- Imports: \`react\`, \`remotion\` (\`AbsoluteFill\`, \`Img\`, \`OffthreadVideo\`, \`interpolate\`, \`spring\`, \`Easing\`, \`useCurrentFrame\`, \`Sequence\`), \`@remotion/paths\`, \`@remotion/media-utils\`, and the kit through \`@kit/toolkit\`. Nothing else is installed. Media from \`P/public/\` through \`src("path")\`. The brand's fonts are loaded for you (\`useTokens().font("display")\`).
- If a scene does not compile or throws, the film still renders and draws that shot as its \`fallback\`.

**\`P/shots.json\` is yours during the build** (seeded from the script, the cuts already moved onto the music): change times (\`start_s\`/\`end_s\`, back to back, cuts on the beats you choose), \`scene\` names, \`in\` (the cut: \`{ "type": "cut" | "over" | "match-cut" | "push" | "mask-reveal" | "zoom-through" | ..., "ms": 400 }\`; \`over\` = your scene draws over the previous one, which keeps playing for \`ms\`), \`handoff\` (the element two shots share, \`TOOLKIT.md\`), \`props\`, \`media\`. **Keep every text field and its words**; never change a field marked \`"edited": true\` (the user's). Words the live UI shows (tabs, buttons, card titles) become extra fields of that shot (role \`ui\` or \`label\`, the site's words exactly), never typed into code.

**What a scene receives:** \`export default function S({ props, dur, enter, brand, spec }: SceneProps)\`; \`useCurrentFrame()\` is local to the shot (frame 0 = its first frame); \`dur\` = frames to the cut; during the next shot's \`over\` entry your scene keeps rendering for the tail (\`useShot().tail\`). Frame pixels: 1920 x 1080 (16:9), 1080 x 1350 (4:5), 1080 x 1920 (9:16).

**Words are data** (the page's Text tab edits them and re-renders that shot without you): \`const t = useText("t1")\` → \`{ value, words, role, ... }\`; \`<FitText field="t1" box={{ w, h, x, y }} size={120} kind="mask" by="word" within_ms={500} />\` draws it at the designed size, shrinks to the role's floor, wraps, never leaves its box. Each scene declares limits for every field it draws: \`export const text = { t1: { max_chars: 28, hard_max_chars: 40, max_lines: 2, box_px: [1100, 300], size_px: 120 } };\`. Words typed into JSX fail the check. Time reveals from the words that are there (\`within_ms\`, \`times={(i, count) => f}\`).

**The ten calls worth knowing** (all from \`@kit/toolkit\`; the rest is in \`${path.join(K, 'remotion', 'TOOLKIT.md')}\`):
1. \`useTokens()\`: \`{ bg, fg, accent, color(roleOrName), on(bg), font(role), radius, logo(onDark) }\`: never type a hex or a font name.
2. \`useMo()\`: the brand's motion: \`spring(at, "brand"|"snappy"|"smooth"|"heavy")\`, \`ease(at, "base"|"slow"|ms, "enter"|"exit"|"move"|"drop")\`, \`span(a, b, curve)\`, \`stagger(i)\`, \`sec(s)\`, \`distance\`.
3. \`useBeats()\`: \`at(n)\`, \`snap(f)\`, \`pulse()\`, \`bob(deg)\`, \`hit\`, \`bars\`, \`period\`, in the shot's frames.
4. \`useShot()\`: \`{ frame, t, fps, w, h, dur, enter, tail, enterP, exitP, sec() }\`.
5. \`<FitText>\` / \`useText()\` (above); \`<Reveal>\` for lines you computed.
6. \`useGuards()\`: \`safe\` (where text and subjects stay), \`fit(w, h, box)\`, \`cols(n, gap, box)\`, \`type(name, floor)\`.
7. \`useCarryOut(id, rest)\` / \`useCarryIn(id, rest)\` / \`useHandoff(id)\`: an element that crosses a cut on the exact same rect.
8. \`<Push role>\`, \`<MaskIn from>\`, \`<Sheet color land>\`, \`<GrowFrom>\`, \`<Through>\`, \`<Camera zoom focus>\`: cuts and camera moves.
9. \`<Drift>\`, \`<Parallax>\`, \`rock()\`, \`slowPush()\`, \`<Ticker to>\`: secondary motion and numbers.
10. \`mix\`, \`prog\`, \`clamp01\`, \`seeded\`, \`src\`: the small maths.

**Check one scene** (about a second, no render): \`${n('scripts/check-scene.mjs')} P <scene>\`: compiles it, fails words typed into JSX and fields without limits or drawn below the role's smallest size (${'`'}text sizes below${'`'}), writes the limits into \`shots.json\` and marks the scene done on the page.

**Look at your frames** (one command each; it refreshes the registry, bundles at most once and reuses the bundle while the code is unchanged; open the printed sheet with Read):
- \`${n('scripts/look.mjs')} P style --scenes <first two scene ids>\`: stills of the first two scenes (style check).
- \`${n('scripts/look.mjs')} P mid\`: three stills of every finished scene.
- \`${n('scripts/look.mjs')} P full\`: one still a second over the whole film, labelled with shot numbers (the contact sheet).
- \`${n('scripts/look.mjs')} P shots --scenes 3,4\`: the stills of the shots a note touched (feedback rounds).
You never render a video (\`render.mjs\`, \`npx remotion\`): the director renders the preview once you are done.

**Progress the page shows** (one cheap call each): \`${n('scripts/events.mjs')} build P scene <id> writing --model opus\` before each scene (the check marks it done); \`look.mjs full\` marks the look; \`${n('scripts/events.mjs')} build P check done\` when the film is finished.`;
}

export function buildAuthorPack(dir, { taste, brandDir: given, out } = {}) {
  const brief = readJson(path.join(dir, 'brief.json'), {});
  const brand = readJson(path.join(dir, 'brand.json'), {});
  const script = readJson(path.join(dir, 'script.json'), readJson(path.join(dir, 'drafts', `script-${readJson(path.join(dir, 'state.json'), {}).direction_id ?? ''}.json`), {}));
  const shotsDoc = readJson(path.join(dir, 'shots.json'), null);
  const beats = readJson(path.join(dir, 'beats.json'), {});
  const brandDir = brandDirOf(dir, given);
  const kind = shotsDoc?.template ?? script.template ?? brief.type ?? 'launch';
  const ratio = shotsDoc?.ratio ?? script.ratio ?? (Array.isArray(brief.ratios) ? brief.ratios[0] : brief.format) ?? '16x9';
  const tokens = Object.fromEntries(['name', 'url', 'colors', 'roles', 'fonts', 'type_scale', 'radius', 'logos', 'wordmark', 'logo_build', 'devices', 'motion_tokens'].filter((k) => brand[k] != null).map((k) => [k, brand[k]]));
  const tasteText = taste ? tasteRules(read(path.resolve(taste)), kind).replace(/^#{1,6}\s/gm, '### ') : '';
  const mat = materialSection(dir, brand, brandDir);
  const files = [
    ['the brand', path.join(dir, 'brand.json')], ['the brand folder', brandDir], ['the script', path.join(dir, 'script.json')],
    ['the shot list (yours)', path.join(dir, 'shots.json')], ['the music grid', path.join(dir, 'beats.json')], ['media', path.join(dir, 'public')],
    ['the brand, read', fs.existsSync(path.join(dir, 'brand-read.md')) ? path.join(dir, 'brand-read.md') : null], ['the look brief', fs.existsSync(path.join(dir, 'look.md')) ? path.join(dir, 'look.md') : null], ['the taste file', taste ? path.resolve(taste) : null],
    ['the toolkit', path.join(kitDir(), 'remotion', 'TOOLKIT.md')], ['example scenes', path.join(kitDir(), 'remotion', 'examples', 'launch', 'custom', 'scenes')],
  ].filter(([, f]) => f).map(([w, f]) => `- ${w}: \`${f}\``);
  const md = [
    '# Author pack', '',
    'Everything the film is made from, in one file. Read it once, then open only what a scene needs.', '',
    '## The brief', '',
    `A ${kind} film, ${ratio}, ${script.length_s ?? brief.length_s ?? '?'} s${brand.name ? `, for ${brand.name}` : ''}.${brief.what || brief.idea ? ` In the user's words: ${brief.what ?? brief.idea}` : ''}${brief.references?.length ? ` References: ${[brief.references].flat().join(', ')}.` : ''}`, '',
    '## Files', '', ...files, '',
    '## The brand', '', brand.signature_motion ? `**Signature motion:** ${brand.signature_motion}\n` : '', '```json', oneLine(tokens), '```', '',
    `## Text sizes\n\n${sizeRule(kind)}\n`,
    tasteText ? `## The user's taste (wins over everything else; HARD rules are never broken)\n\n${tasteText}\n` : '',
    read(path.join(dir, 'look.md')) ? `## The look\n\n${read(path.join(dir, 'look.md'))}\n` : '',
    read(path.join(dir, 'brand-read.md')) ? `## The brand, read\n\n${read(path.join(dir, 'brand-read.md'))}\n` : '',
    '## The script', '', scriptSection(script, shotsDoc), '',
    '## The music', '', beatTable(beats), '',
    '## The material', '', mat.text, '',
    cheatSheet(dir), '',
  ].filter((x) => x !== '').join('\n').replace(/\n{3,}/g, '\n\n') + '\n';
  const file = out ? path.resolve(out) : path.join(dir, 'author-pack.md');
  fs.writeFileSync(file, md);
  return { file, lines: md.split('\n').length, shots: (script.shots ?? []).length, sources: mat.sources, recordings: mat.recordings };
}

if (isMain(import.meta.url)) cli(async (argv) => {
  const a = parseArgs(argv);
  if (!a._[0]) throw new Error('usage: author-pack.mjs <project> [--taste file]');
  const dir = projectDir(a._[0]);
  const r = buildAuthorPack(dir, { taste: a.taste, brandDir: a['brand-dir'], out: a.out });
  console.log(`ok author-pack: ${r.lines} lines, ${r.shots} shots, ${r.sources} sources, ${r.recordings} recordings -> ${r.file}`);
}, HELP);
