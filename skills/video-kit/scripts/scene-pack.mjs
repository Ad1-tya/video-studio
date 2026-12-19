#!/usr/bin/env node
// scene-pack.mjs <project> [--taste file] : everything a scene-builder reads, compiled once.
//   P/scene-pack.md       the brand's tokens and signature motion, the treatment, the look, the taste rules that apply,
//                         the toolkit cheat-sheet, the craft digest and the hard rules (the same for every worker)
//                         and the cast (cast.json: shared components for the film's recurring objects, with props)
//   P/pack/shot-<id>.md   one shot: its spec, its words, the beats inside it, the cut into it and the cut out of it
//                         (the hand-off spec both neighbours get, word for word), its file, the example to read
// Also lists the scenes in state.json (build.scenes) so the page shows one bar per scene.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, readJson, cli } from './lib/json.mjs';
import { isMain, projectDir, kitDir } from './lib/paths.mjs';
import { buildScenes } from './lib/state.mjs';
import { sizeRule } from './lib/text-rules.mjs';

const HELP = `usage: scene-pack.mjs <project> [--taste file] [--type launch]
  writes <project>/scene-pack.md and <project>/pack/shot-<id>.md from brand.json, treatment.md, look.md, shots.json,
  script.json, beats.json, cast.json, the taste file and the kit's cheat-sheet and craft digest. Run it after shots-lint passes
  and again whenever shots.json changes. Prints "ok scene-pack: N shots, <lines> lines".`;

/** JSON with one line per top-level key: readable, a fifth of the lines. */
const oneLine = (o) => '{\n' + Object.entries(o).map(([k, v]) => ` ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n') + '\n}';
const read = (f) => { try { return fs.readFileSync(f, 'utf8').trim(); } catch { return ''; } };
const EXAMPLE = { first: 's01-pile', 'object-carry': 's02-window', 'match-cut': 's02-window', 'push-shared': 's02-window', 'colour-wipe': 's03-sheet', 'mask-reveal': 's04-team', 'camera-through': 's05-name' };

/** The taste rules a scene-builder needs: every HARD rule, and the motion, type, colour and composition sections. Capped. */
export function tasteRules(text, type = 'launch', max = 70) {
  if (!text) return '';
  const lines = text.replace(/^---[\s\S]*?---\s*/, '').split('\n');
  if (lines.length <= max) return lines.join('\n').trim();
  const out = [];
  let keep = false, bullet = false;
  for (const l of lines) {
    if (/^#{1,6}\s/.test(l)) { keep = /motion|transition|type|typograph|colou?r|composition|layout|pacing|craft|win|works|loved|rhythm|logo/i.test(l); if (keep) out.push(l); bullet = false; continue; }
    const start = /^\s*[-*]\s/.test(l);
    if (start) {
      const other = /\[type:\s*([^\]]+)\]/i.exec(l);
      bullet = (keep || /HARD/.test(l)) && !(other && !other[1].toLowerCase().includes(type.toLowerCase()));
    } else if (!l.trim()) bullet = false;
    if (bullet) out.push(l);
  }
  return out.slice(0, max).join('\n').trim();
}

const HARD = `1. **You never render and never bundle.** No \`render.mjs\`, no \`shots-to-video.mjs\`, no stills, no \`npx remotion\`. Your only check is \`check-scene.mjs\` (about a second). The director renders once when every scene is in.
2. **One file, yours alone:** \`P/custom/scenes/<scene>.tsx\`. Touch nothing else: not \`shots.json\`, not \`video.json\`, not another scene, no shared files, not \`custom/cast/\`, nothing under the skills folder.
3. **One subject, filling at least 60% of the frame.** Text is sized as "Text sizes" below says for this kind of video.
4. **You never type words.** Every word on screen is one of your shot's text fields, read with \`useText("<field>")\` and drawn with \`<FitText field="<field>">\`: the user edits them from a list and your scene must take the new words without you. Your file declares each field's limits from your real layout: \`export const text = { <field>: { max_chars, hard_max_chars, max_lines, box_px?, size_px? } }\` (\`max_chars\`: the longest text that still renders exactly as designed; \`hard_max_chars\`: the most the box takes at the role's smallest size; \`max_lines\`: the lines the layout has room for). The check fails on words in your JSX and on a field without limits, and writes the limits into the shot list. Time reveals from the words that are there (\`within_ms\`, \`times={(i, count) => ...}\`), never from a fixed word count.
5. **No flat coloured card with centred text.** A subject that does something, and at least two layers that move differently.
6. **No static screenshot.** Where the product or the site is shown, draw it live (real text, real cards, real states, moving as the site moves). A screenshot is allowed only as a moving, cropped subject (a push into the part that matters, in a device or on a tilted plane), never as a flat still, and never where the pack says the site itself moves.
7. **Nothing near-static for more than 2 s.** Something meaningful changes at least every 2 s; a slow push over a still layout does not count.
8. **The motif is visible in this shot** and does the job the treatment gives it here.
9. **The cuts join on the shared element:** on the cut frame it sits exactly on the hand-off rect, drawn exactly as the spec says, on your side as on your neighbour's. Never swap the named move for a plain cut or a cross-fade.
10. **Moves land on the beats** listed for your shot; the big one on the hit.
11. **Everything from the brand:** colours, fonts, easing, springs and durations through the toolkit. No hex values, no font names, nothing from the brand's \`dont\` list, no gradients unless the brand uses them, no tagline or helper text.
12. **No empty frames, ever:** frame 0 already shows the subject (on the incoming hand-off rect), never a fade or a draw from nothing; nothing is ever only background. A blinking cursor is never the only thing on screen: hold it solid while it is alone. Content a neighbour showed at the cut (a typed line, a title) is still there on your side of it.
13. **Could any brand run this shot?** If yes, rebuild it from this brand's product, shapes and signature motion.
14. **The cast is drawn once.** An object listed under "The cast" is always its component (\`import X from "../cast/X"\`), never a copy you draw again: it must look identical in every shot. You never edit a cast file; if it lacks a state you need, say so in your return.
15. **No blank bars where words belong.** A tab, button, sticker, card title or label that shows words on the site shows them in your shot too, from a text field (role \`ui\` or \`label\`). If your shot has no field for one, leave that element out of the frame and name it in your return: never a blank or placeholder shape. The same object carries the same words in every shot it appears in.
16. **Draw text at least the role's smallest size** ("Text sizes" above); \`size_px\` in \`export const text\` is the size you actually draw, and the check fails below the floor.`;

/** "[660, 330, 600, 340] (id window)" for a hand-off, or null. */
export const rectText = (h) => { const x = Array.isArray(h) ? h[0] : h; if (!x || typeof x !== 'object') return null; if (x.rect === 'full') return `the full frame (\`${x.id}\`)`; return Array.isArray(x.rect) ? `[${x.rect.join(', ')}] (\`${x.id}\`)` : null; };

/** The cast section of the pack: every built component with its import line and props. */
export function castSection(members) {
  if (!members.length) return '';
  const row = (p, d) => `| \`${p}\` | ${String(d.type).replace(/\|/g, '\\|')} | ${String(d.meaning ?? '').replace(/\|/g, '\\|')}${d.default != null ? ` (default ${JSON.stringify(d.default)})` : ''}${d.role ? ` (role ${d.role}${d.site_value != null ? `, on the site: "${d.site_value}"` : ''})` : ''} |`;
  return ['## The cast: this film\'s recurring objects, already built', '',
    'Each is a component that reproduces the site\'s own object. **For any object below, import its component and never draw it again**: place it, scale it, light it, move it and cut on it; its props set its state and run the site\'s own motion. Words go in through its text props from your shot\'s text fields (`title={useText("field")}`), never typed. Its natural size is at scale 1; wrap it in a transform to size it.', '',
    ...members.flatMap((m) => [`### \`${m.name}\`: ${m.what}`, '', `\`${m.import}\` Natural size ${m.size ? m.size.join(' x ') : '?'} px${m.site_motion?.length ? `; site motion ${m.site_motion.map((x) => `\`${x}\``).join(', ')}` : ''}.`, '',
      '| prop | type | meaning |', '|---|---|---|', ...Object.entries(m.props ?? {}).map(([p, d]) => row(p, d)), '']),
  ].join('\n');
}
/** The shot file's cast line: the members this shot uses, built or not. */
export function castLine(shot, members) {
  const names = [shot.cast ?? []].flat().filter(Boolean);
  if (!names.length) return '';
  const by = new Map(members.map((m) => [m.name, m]));
  const built = names.filter((n) => by.has(n)), missing = names.filter((n) => !by.has(n));
  return [built.length ? `**Cast in this shot (use them, never redraw them):** ${built.map((n) => `\`${by.get(n).import}\` (${by.get(n).what.replace(/\.$/, '')}${by.get(n).text_props?.length ? `; words through ${by.get(n).text_props.map((t) => `\`${t.prop}\``).join(', ')}` : ''})`).join('; ')}. Their props are in the pack under "The cast".` : '',
    missing.length ? `**Not built, draw ${missing.length > 1 ? 'these' : 'this'} yourself from the brand's tokens:** ${missing.map((n) => `\`${n}\``).join(', ')} (planned as cast, the component did not make it).` : ''].filter(Boolean).join('\n');
}

export function buildPack(dir, { taste, type } = {}) {
  const brand = readJson(path.join(dir, 'brand.json'), {});
  const shotsDoc = readJson(path.join(dir, 'shots.json'), null);
  if (!shotsDoc?.shots?.length) throw new Error(`scene-pack: no shots in ${path.join(dir, 'shots.json')}`);
  const script = readJson(path.join(dir, 'script.json'), {});
  const beats = readJson(path.join(dir, 'beats.json'), {});
  const fps = shotsDoc.fps ?? 30;
  const ref = path.join(kitDir(), '..', 'start', 'reference');
  const tokens = Object.fromEntries(['name', 'url', 'colors', 'roles', 'fonts', 'type_scale', 'radius', 'logos', 'wordmark', 'signature_motion', 'motion_tokens'].filter((k) => brand[k] != null).map((k) => [k, brand[k]]));
  const motion = Array.isArray(brand.site_motion) ? brand.site_motion : [];
  const brandDir = readJson(path.join(dir, 'assets.json'), {}).brand?.dir ?? null;
  const frames = (m) => (m.frames ?? []).map((f) => (brandDir && !path.isAbsolute(f) ? path.join(brandDir, f) : f));
  const cast = new Map();
  for (const s of shotsDoc.shots) for (const id of [s.site_motion ?? s.props?.site_motion ?? []].flat()) cast.set(id, [...(cast.get(id) ?? []), s.id]);
  const motionText = motion.length ? motion.map((m) => `- **\`${m.id}\`** (${m.impact ?? 'medium'}${cast.has(m.id) ? `, in shot ${cast.get(m.id).join(', ')}` : ''}): ${m.what}. Trigger: ${m.trigger ?? '-'}; ${m.duration_ms ?? '?'} ms, ${m.easing ?? 'no easing recorded'}; animates ${(m.properties ?? []).join(', ') || '-'}. Rebuild: ${m.recreate ?? '-'}`).join('\n') : '';
  const members = readJson(path.join(dir, 'cast.json'), {}).members ?? [];
  const castText = castSection(members);
  const kind = type ?? shotsDoc.template ?? readJson(path.join(dir, 'brief.json'), {}).type ?? 'launch';
  const tasteText = taste ? tasteRules(read(path.resolve(taste)), kind).replace(/^#{1,6}\s/gm, '### ') : '';
  const ex = path.join(kitDir(), 'remotion', 'examples', 'launch', 'custom', 'scenes');
  const pack = [
    '# Scene pack', '',
    'Everything you need to write your scene. Read this file and your shot file; nothing else, except one example scene.', '',
    '## Hard rules (a scene that breaks one is not done)', '', HARD, '',
    `## Text sizes\n\n${sizeRule(kind)} The user's taste file wins where it says otherwise.\n`,
    '## The brand', '', brand.signature_motion ? `**Signature motion:** ${brand.signature_motion}\n` : '', '```json', oneLine(tokens), '```', '',
    castText,
    motionText ? `## How the site itself moves\n\nThe brand's own motion, read from its site. A shot that is cast with one of these (its shot file says so) rebuilds that motion in code with the brand's real elements, timings and easing. Other shots may borrow the easing and the feel.\n\n${motionText}\n` : '',
    '## The treatment', '', read(path.join(dir, 'treatment.md')) || '(no treatment.md)', '',
    read(path.join(dir, 'look.md')) ? `## The look\n\n${read(path.join(dir, 'look.md'))}\n` : '',
    tasteText ? `## The user's taste (wins over everything below; HARD rules are never broken)\n\n${tasteText}\n` : '',
    `## The music\n\n${beats.bpm ? `${beats.bpm} BPM` : 'no tempo'}${beats.end_hit_s != null ? `, end hit at ${beats.end_hit_s} s` : ''}${beats.hits?.length ? `, hits at ${beats.hits.map((x) => (+x).toFixed(2)).join(', ')} s` : ''}. The beats inside your shot are in your shot file; \`useBeats()\` gives them in frames.\n`,
    read(path.join(ref, 'toolkit-cheatsheet.md')).replace(/^# /, '## '), '',
    read(path.join(ref, 'craft-digest.md')).replace(/^## /gm, '### ').replace(/^# /, '## '), '',
  ].filter((x) => x !== '').join('\n') + '\n';
  fs.writeFileSync(path.join(dir, 'scene-pack.md'), pack);

  const shots = shotsDoc.shots;
  const packDir = path.join(dir, 'pack');
  fs.rmSync(packDir, { recursive: true, force: true });
  fs.mkdirSync(packDir, { recursive: true });
  const bpm = beats.bpm ?? shotsDoc.bpm;
  const startOf = (s, i) => s.start_s ?? null;
  const cut = (s) => (s ? { move: s.in?.move ?? (s.in?.props?.why ? `plain cut (${s.in.props.why})` : s.in?.type ?? 'cut'), ms: s.in?.ms ?? null, handoff: s.handoff ?? null } : null);
  shots.forEach((s, i) => {
    const prev = shots[i - 1], next = shots[i + 1];
    const a = startOf(s), b = s.end_s ?? (next ? startOf(next) : null);
    const inside = a != null && b != null ? (beats.beats ?? []).filter((x) => x >= a - 1e-6 && x < b).map((x) => +(x - a).toFixed(2)) : [];
    const hits = a != null && b != null ? (beats.hits ?? []).filter((x) => x >= a - 1e-6 && x < b).map((x) => +(x - a).toFixed(2)) : [];
    const words = (script.shots ?? script.beats ?? []).find((x) => String(x.id) === String(s.id));
    const example = EXAMPLE[i === 0 ? 'first' : s.in?.move] ?? 's02-window';
    const md = [
      `# Shot ${s.id}: \`${s.scene}\``, '',
      `**Your file:** \`${path.join(dir, 'custom', 'scenes', `${s.scene}.tsx`)}\` (default export). Shot ${i + 1} of ${shots.length}.`,
      a != null && b != null ? `**Time:** ${a} s to ${b} s of the film = ${Math.round((b - a) * fps)} frames at ${fps} fps (\`dur\`).` : '',
      s.note ? `**What happens:** ${s.note}` : '',
      words?.story ? `**Story:** ${words.story}` : '',
      s.text && typeof s.text === 'object' ? (Object.keys(s.text).length ? `**Text fields (the only words on screen; read each with \`useText\` / \`<FitText field>\`, never type them):** ${Object.entries(s.text).map(([f, t]) => `\`${f}\` (${t.role}): "${String(t.value).replace(/\n/g, '\\n')}"${t.edited ? ' **(written by the user: the scene must show it exactly)**' : ''}`).join('; ')}. Declare limits for every one of them in \`export const text\`.` : '**Text fields:** none; this shot has no words.') : words?.titles?.length ? `**On-screen words (exact):** ${words.titles.map((t) => `"${t.text}" at ${a != null ? +(t.t_s - a).toFixed(2) : t.t_s} s into the shot`).join('; ')}` : s.text ? `**On-screen words (exact):** "${s.text}"` : '**On-screen words:** none',
      `**Beats inside this shot** (seconds from its start): ${inside.length ? inside.join(', ') : bpm ? `every ${(60 / bpm).toFixed(2)} s` : 'none listed'}${hits.length ? `. **Hit at ${hits.join(', ')}**: the big move lands there` : ''}`,
      ...[s.site_motion ?? s.props?.site_motion ?? []].flat().map((id) => { const m = motion.find((x) => x.id === id); return m ? `**This shot uses the site's own motion \`${id}\`:** ${m.what}. ${m.duration_ms ?? '?'} ms, ${m.easing ?? 'no easing recorded'}, animates ${(m.properties ?? []).join(', ') || '-'}${m.keyframes ? `; keyframes: \`${m.keyframes}\`` : ''}. Where: ${m.where?.url ?? ''} ${m.where?.selector ?? ''}. **Rebuild it in code** with the real elements (live-drawn UI, real text, the real easing): ${m.recreate ?? ''}${frames(m).length ? ` Frames of it to look at (open at most 3): ${frames(m).map((f) => `\`${f}\``).join(', ')}` : ''}` : ''; }),
      castLine(s, members),
      s.hero ? '**This is the hero moment of the film.** Make it the best few seconds.' : '', s.signature ? '**This shot carries the signature move.**' : '', '',
      '## The cut into this shot', '',
      prev ? `From shot ${prev.id} (\`${prev.scene}\`${prev.note ? `: ${prev.note}` : ''}). You are the **incoming** side.${rectText(s.handoff) ? ` **On your frame 0 the shared element is exactly at ${rectText(s.handoff)}**, then it goes where the note says (if the note says it starts elsewhere, this rect wins). Use \`useCarryIn\` / \`useHandoff\` for it.` : ''} Your neighbour has this identical spec:` : 'This is the first shot: no cut into it. Open on the subject on frame 0.',
      prev ? '```json\n' + oneLine(cut(s)) + '\n```' : '', '',
      '## The cut out of this shot', '',
      next ? `Into shot ${next.id} (\`${next.scene}\`${next.note ? `: ${next.note}` : ''}). You are the **outgoing** side: on your last frame the shared element sits exactly on ${rectText(next.handoff) ?? 'this rect'}${rectText(next.handoff) ? ' (use `useCarryOut` / `useHandoff`)' : ''}. Your neighbour has this identical spec:` : 'This is the last shot: land the lockup on the end hit and keep it alive until the end.',
      next ? '```json\n' + oneLine(cut(next)) + '\n```' : '', '',
      '## The shot, as in shots.json', '', '```json', oneLine(s), '```', '',
      `**Example to read (one, for its patterns, never its content):** \`${path.join(ex, `${example}.tsx`)}\``,
      `**Check:** \`node ${path.join(kitDir(), 'scripts', 'check-scene.mjs')} ${dir} ${s.scene}\``, '',
    ].filter((x) => x !== '').join('\n') + '\n';
    fs.writeFileSync(path.join(packDir, `shot-${s.id}.md`), md);
  });
  buildScenes(dir, shots.map((s) => ({ id: s.id, label: (s.note ? String(s.note).split(/[.:;,]/)[0] : s.scene).slice(0, 48) })));
  return { shots: shots.length, lines: pack.split('\n').length };
}

if (isMain(import.meta.url)) cli(async (argv) => {
  const a = parseArgs(argv);
  if (!a._[0]) throw new Error('usage: scene-pack.mjs <project> [--taste file]');
  const dir = projectDir(a._[0]);
  const r = buildPack(dir, { taste: a.taste, type: a.type });
  console.log(`ok scene-pack: ${r.shots} shots, ${r.lines} lines -> ${path.join(dir, 'scene-pack.md')} and pack/shot-<id>.md`);
}, HELP);
