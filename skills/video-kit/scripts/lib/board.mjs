// The storyboard as data (ARCHITECTURE.md → board.json, kit-spec.json, kit.json). Pure functions shared by
// board-lint.mjs, board-to-shots.mjs, board-edit.mjs, check-scene.mjs and resume.mjs:
//   loadKit        the film's kit: built parts (kit.json, older cast.json) over planned ones (kit-spec.json)
//   corpus/grounded what this brand really says (brand kit, site source, uploads) and whether a line comes from it
//   density        the content-density bar for a script or a board
//   lintKitSpec    the kit plan
//   lintBoard      schema + rules for board.json (places, transitions, content, layers, keyframes, safe areas)
//   resolveBoard   continuity: a layer or camera that carries on in the next shot of the same place starts where it was
//   boardToShots   board.json -> shots.json (the engine's input), keeping the user's edited words
//   applyEdits     the page's keyframe / layer edits, validated, with the shots to re-render
import fs from 'node:fs';
import path from 'node:path';
import { readJson } from './json.mjs';
import { ROLES, floors } from './text-rules.mjs';
import * as K from '../../remotion/src/lib/keyframes.mjs';

export const KIT_KINDS = ['place', 'ui', 'device', 'logo', 'illustration', 'type', 'shape', 'photo', 'background', 'chart', 'other'];
/** Cuts inside one place: the camera moves, the parts move, or a plain cut to another framing of the same place. */
export const SAME_PLACE = ['camera', 'parts', 'cut'];
/** Cuts between places: designed and motivated, each tied to a layer of the outgoing shot. */
export const BETWEEN = ['carry', 'match-cut', 'zoom-through', 'mask-reveal'];
/** A whole picture sliding, pushing or wiping off for another: only between places, only when the direction asks
 *  for a hard change of place (directions.json → the direction's "hard_change_of_place": true). */
export const SWAPS = ['slide', 'push', 'wipe', 'swipe', 'whip', 'crossfade', 'fade'];
/** The content-density bar (also in ARCHITECTURE.md). A fact is one concrete thing from this brand: a product name,
 *  a number, a feature as the site says it, a place, a date, a real line of the site's copy. */
export const DENSITY = {
  seconds_per_fact: 3,      // at least ceil(length_s / 3) distinct grounded facts in the film (30 s -> 10)
  min_facts: 3,             // and never fewer than 3
  grounded_share: 0.5,      // a fact is grounded when at least half its content words (and every number) are in the brand's sources
  shots_without_content: 0, // every shot shows concrete content: a grounded fact, a grounded text field, or a real media file
};
const STOP = new Set('the a an and or but of to in on at for with from by is are was were be been it its this that these those as into than then so we you your our they their he she his her him i me my mine not no yes all any each more most very just also can will one two new now how what when where who why which about over out up off do does did has have had get got make made use used per via'.split(' '));

/** A footage-led video (the footage is the film; graphics sit on it): no storyboard, no kit, the older shot list. */
export const FOOTAGE_TYPES = ['talking-head', 'testimonial'];
export const footageLed = (brief = {}) => FOOTAGE_TYPES.includes(String(brief.type ?? '').toLowerCase()) || !!(brief.footage && (Array.isArray(brief.footage) ? brief.footage.length : true));
/** Build steps per kind of film (events.mjs build P start --steps ...). */
export const STEPS_FOR = { motion: ['script', 'board', 'kit', 'scenes', 'dailies', 'fixes', 'preview'], footage: ['script', 'scenes', 'dailies', 'fixes', 'preview'] };

/* ---------------------------------------------------------------- the kit */

/** -> { parts: Map(name -> { name, kind, size, states: [names], props, text_props, place, built, file? }), built, spec } */
export function loadKit(dir) {
  const spec = readJson(path.join(dir, 'kit-spec.json'), null);
  const kit = readJson(path.join(dir, 'kit.json'), null);
  const cast = readJson(path.join(dir, 'cast.json'), null);
  const parts = new Map();
  for (const p of spec?.parts ?? []) {
    parts.set(p.name, { name: p.name, kind: p.kind, size: p.size, place: p.kind === 'place', built: false, states: (p.states ?? []).map((s) => (typeof s === 'string' ? s : s.name)),
      props: Object.fromEntries((p.slots ?? []).map((s) => [s.prop, { type: 'text', role: s.role }])), text_props: (p.slots ?? []).map((s) => ({ prop: s.prop, role: s.role, max_chars: s.max_chars, hard_max_chars: s.hard_max_chars, max_lines: s.max_lines })) });
  }
  for (const m of cast?.members ?? []) parts.set(m.name, { ...m, kind: m.kind ?? 'other', states: [], built: true, place: false });
  for (const p of kit?.parts ?? []) parts.set(p.name, { ...p, states: Array.isArray(p.states) ? p.states : Object.keys(p.states ?? {}), built: true, place: !!p.place || p.kind === 'place' });
  return { parts, built: !!(kit || cast), spec };
}

/* ---------------------------------------------------------------- what the brand really says */

const tokensOf = (s) => String(s ?? '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').match(/[\p{L}\p{N}][\p{L}\p{N}'.,%$-]*/gu)?.map((w) => w.replace(/[.,'%$-]+$/g, '').replace(/^'+/, '')).filter(Boolean) ?? [];
const isNumber = (w) => /^\d[\d.,]*$/.test(w);
const contentWords = (s) => tokensOf(s).filter((w) => isNumber(w) || (w.length >= 3 && !STOP.has(w)));
function strings(v, out = []) {
  if (typeof v === 'string') out.push(v);
  else if (Array.isArray(v)) v.forEach((x) => strings(x, out));
  else if (v && typeof v === 'object') Object.values(v).forEach((x) => strings(x, out));
  return out;
}
const stripHtml = (s) => s.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&[a-z]+;/gi, ' ');
function walkText(d, out, budget = { n: 0 }) {
  let list = [];
  try { list = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
  for (const e of list) {
    if (budget.n > 4e6) return;
    const p = path.join(d, e.name);
    if (e.isDirectory()) { if (!['node_modules', 'assets', 'motion', 'out'].includes(e.name)) walkText(p, out, budget); continue; }
    if (!/\.(md|txt|html|json)$/i.test(e.name)) continue;
    try { const s = fs.readFileSync(p, 'utf8').slice(0, 400000); budget.n += s.length; out.push(/\.html$/i.test(e.name) ? stripHtml(s) : s); } catch {}
  }
}
/** The brand's own words, from everything on disk that came from the brand: brand.json (all its strings), the brief,
 *  the site's saved source and page text (refs/), the user's uploads and PDF text (P/sources/, the brand folder's
 *  refs/text/), and the file names in public/. A brand without a website still has its kit and uploads.
 *  -> { words: Set, media: Set(paths relative to public/), text } */
export function corpus(dir) {
  const parts = [];
  const brand = readJson(path.join(dir, 'brand.json'), {});
  parts.push(...strings(brand), ...strings(readJson(path.join(dir, 'brief.json'), {})), ...strings(readJson(path.join(dir, 'site-source.json'), {})));
  const brandDir = readJson(path.join(dir, 'assets.json'), {})?.brand?.dir ?? readJson(path.join(dir, 'site-source.json'), {})?.brand_dir;
  if (brandDir) walkText(path.join(brandDir, 'refs'), parts);
  walkText(path.join(dir, 'sources'), parts);
  walkText(path.join(dir, 'refs'), parts);
  const media = new Set();
  const pub = path.join(dir, 'public');
  const walkPub = (d) => { let l = []; try { l = fs.readdirSync(d, { withFileTypes: true }); } catch { return; } for (const e of l) { const p = path.join(d, e.name); if (e.isDirectory()) walkPub(p); else media.add(path.relative(pub, p).split(path.sep).join('/')); } };
  walkPub(pub);
  const text = parts.join('\n');
  return { words: new Set(tokensOf(text)), media, text };
}
/** Is this line this brand's own? -> { ok, words, missing } (see DENSITY.grounded_share). */
export function grounded(line, cp) {
  const words = [...new Set(contentWords(line))];
  if (!words.length) return { ok: false, words, missing: [] };
  const missing = words.filter((w) => !cp.words.has(w));
  const nums = words.filter(isNumber);
  const ok = nums.every((n) => cp.words.has(n)) && (words.length - missing.length) / words.length >= DENSITY.grounded_share;
  return { ok, words, missing };
}

/** The density bar for a script.json or a board.json (both carry facts: [{ id, text, source }] and shots[].facts).
 *  -> { ok, problems, stats: { length_s, need, facts, grounded, ungrounded: [ids], empty_shots: [ids] } } */
export function density(doc, cp) {
  const problems = [];
  const length = Number(doc.length_s ?? Math.max(0, ...(doc.shots ?? []).map((s) => Number(s.end_s ?? s.end ?? 0))));
  const need = Math.max(DENSITY.min_facts, Math.ceil(length / DENSITY.seconds_per_fact));
  const facts = new Map((doc.facts ?? []).map((f) => [f.id, f]));
  const good = new Set(), bad = [];
  for (const f of facts.values()) { if (grounded(f.text, cp).ok) good.add(f.id); else bad.push(f.id); }
  const used = new Set((doc.shots ?? []).flatMap((s) => s.facts ?? []).filter((id) => good.has(id)));
  if (!(doc.facts ?? []).length) problems.push(`no facts: list the concrete things the film shows as "facts": [{ "id": "f1", "text": "...", "source": "where on the site or in the kit" }] and name them per shot ("facts": ["f1"])`);
  for (const id of bad) problems.push(`fact ${id} "${String(facts.get(id).text).slice(0, 50)}" is not in the brand's own words (missing: ${grounded(facts.get(id).text, cp).missing.slice(0, 5).join(', ')}): use what the site, the kit or the uploads say, never invent`);
  if (used.size < need) problems.push(`thin: ${used.size} grounded fact${used.size === 1 ? '' : 's'} on screen in ${length} s, the bar is ${need} (one every ${DENSITY.seconds_per_fact} s): add real content from the site or the kit (names, numbers, features, places, dates) instead of general lines`);
  const empty = [];
  for (const s of doc.shots ?? []) if (!shotHasContent(s, good, cp)) empty.push(s.id);
  if (empty.length > DENSITY.shots_without_content) problems.push(`shot${empty.length > 1 ? 's' : ''} ${empty.join(', ')} show${empty.length > 1 ? '' : 's'} nothing concrete from the brand: give each a grounded fact ("facts"), words from the site, or a real image from public/`);
  for (const s of doc.shots ?? []) for (const id of s.facts ?? []) if (!facts.has(id)) problems.push(`shot ${s.id}: fact "${id}" is not in "facts"`);
  return { ok: !problems.length, problems, stats: { length_s: length, need, facts: facts.size, grounded: used.size, ungrounded: bad, empty_shots: empty } };
}
function shotHasContent(s, good, cp) {
  if ((s.facts ?? []).some((id) => good.has(id))) return true;
  const texts = [...Object.values(s.text ?? {}).map((t) => t?.value), ...(s.titles ?? []).map((t) => t?.text)].filter(Boolean);
  if (texts.some((t) => grounded(t, cp).ok)) return true;
  const media = [s.media, ...(s.layers ?? []).map((l) => l.props?.src ?? l.props?.media ?? l.media)].filter(Boolean).map((m) => String(m).replace(/^public\//, ''));
  return media.some((m) => cp.media.has(m));
}

/* ---------------------------------------------------------------- kit-spec.json */

export function lintKitSpec(spec, brand = {}) {
  const problems = [];
  if (!spec || typeof spec !== 'object') return ['kit-spec.json is missing or not an object'];
  const colours = new Set([...(brand.colors ?? []).map((c) => String(c.name).toLowerCase()), ...Object.keys(brand.roles ?? {}).map((r) => r.toLowerCase()), 'bg', 'fg', 'accent', 'secondary']);
  const names = new Set();
  const parts = spec.parts ?? [];
  if (!parts.length) problems.push('kit-spec: no parts: list what recurs in this film (places, product UI, a device, the logo lockup, type styles, a background treatment, brand shapes)');
  if (parts.length > 12) problems.push(`kit-spec: ${parts.length} parts; keep it to what recurs (12 at most)`);
  for (const p of parts) {
    const at = `kit-spec part ${p.name ?? '?'}`;
    if (!/^[A-Z][A-Za-z0-9]*$/.test(p.name ?? '')) problems.push(`${at}: name must be a component name (PascalCase)`);
    if (names.has(p.name)) problems.push(`${at}: named twice`);
    names.add(p.name);
    if (!KIT_KINDS.includes(p.kind)) problems.push(`${at}: kind must be one of ${KIT_KINDS.join(', ')}`);
    if (!p.what) problems.push(`${at}: what (one plain line)`);
    if (!Array.isArray(p.size) || p.size.length !== 2 || !p.size.every((n) => n > 0)) problems.push(`${at}: size [w, h] (natural px)`);
    if (!Array.isArray(p.states) || !p.states.length) problems.push(`${at}: states (at least one, e.g. ["rest"])`);
    for (const c of p.colours ?? []) if (!colours.has(String(c).toLowerCase())) problems.push(`${at}: colour "${c}" is not a brand colour or role`);
    for (const s of p.slots ?? []) {
      if (!s.prop || !ROLES.includes(s.role)) problems.push(`${at}: slot ${s.prop ?? '?'} needs prop and role (${ROLES.join(', ')})`);
      if (!(Number.isInteger(s.max_chars) && s.max_chars > 0)) problems.push(`${at}: slot ${s.prop ?? '?'} needs max_chars`);
    }
  }
  const places = spec.places ?? [];
  if (!places.length) problems.push('kit-spec: no places (a film has at least one place, as light as "brand ground and type")');
  for (const pl of places) {
    const part = parts.find((p) => p.name === pl.part);
    if (!pl.id) problems.push('kit-spec: a place without id');
    if (pl.part && !part) problems.push(`kit-spec place ${pl.id}: part ${pl.part} is not in parts`);
    else if (part && part.kind !== 'place') problems.push(`kit-spec place ${pl.id}: part ${pl.part} must have kind "place"`);
  }
  return problems;
}

/* ---------------------------------------------------------------- board.json */

const num = (v) => typeof v === 'number' && Number.isFinite(v);
const durOf = (s) => Number(s.end_s) - Number(s.start_s);
export const placeOf = (board, id) => (board.places ?? []).find((p) => p.id === id);
const frameFor = (board) => K.frameOf(board.ratio ?? '16x9');
export const placeSize = (board, place) => (Array.isArray(place?.size) ? place.size : frameFor(board));
export const shotCamera = (board, shot) => {
  const pl = placeOf(board, shot.place);
  return { keys: shot.camera ?? [], fallback: K.defaultCamera(placeSize(board, pl), frameFor(board)) };
};
const natural = (kit, layer) => (layer.part ? kit.parts.get(layer.part)?.size : null) ?? (Array.isArray(layer.box) ? layer.box : [400, 120]);

/** Limits for a text field from the layer that draws it: a text layer's box and size, or the kit part's text prop. */
export function textLimits(layer, field, role, kit, type = 'launch', ratio = '16x9') {
  if (layer.part) {
    const tp = (kit.parts.get(layer.part)?.text_props ?? []).find((p) => layer.bind?.[p.prop] === field);
    const max = tp?.max_chars ?? 40;
    return { max_chars: max, hard_max_chars: tp?.hard_max_chars ?? Math.ceil(max * 1.4), max_lines: tp?.max_lines ?? 1 };
  }
  const [W, H] = K.frameOf(ratio);
  const box = Array.isArray(layer.box) ? layer.box : [W * 0.8, H * 0.3];
  const size = num(layer.size) ? layer.size : 96;
  const min = (floors(type)[role] ?? 0.03) * Math.min(W, H);
  const fit = (px) => { const perLine = Math.max(1, Math.floor(box[0] / (px * 0.56))); const lines = Math.max(1, Math.floor(box[1] / (px * 1.18))); return { perLine, lines }; };
  const a = fit(size), b = fit(Math.min(size, min));
  return { max_chars: Math.max(1, Math.floor(a.perLine * a.lines * 0.9)), hard_max_chars: Math.max(1, b.perLine * b.lines), max_lines: a.lines, box_px: box.map(Math.round), size_px: Math.round(size) };
}

/** Check the board. ctx: { kit (loadKit), corpus, directions, type, built }.
 *  -> { problems: [string], notes: [string], stats } */
export function lintBoard(raw, ctx = {}) {
  const P = [], N = [];
  const kit = ctx.kit ?? { parts: new Map() };
  const tokens = ctx.tokens ?? {};
  let board;
  try { board = resolveBoard(raw, kit, tokens); } catch { board = raw; }
  const ratio = board.ratio ?? '16x9';
  const frame = K.frameOf(ratio), safe = K.safeRect(ratio);
  if (!K.FRAMES[ratio]) P.push(`ratio "${ratio}" is not one of ${Object.keys(K.FRAMES).join(', ')}`);
  const places = board.places ?? [];
  if (!places.length) P.push('no places: "places": [{ "id", "what", "part" }] (one is enough; as light as the brand ground and its type)');
  for (const pl of places) {
    if (!pl.id || !pl.what) P.push(`place ${pl.id ?? '?'}: needs id and what`);
    if (pl.part && !kit.parts.has(pl.part)) P.push(`place ${pl.id}: part ${pl.part} is not in the kit`);
  }
  const shots = board.shots ?? [];
  if (!shots.length) P.push('no shots');
  // timing
  let t = 0;
  for (const s of shots) {
    if (!num(s.start_s) || !num(s.end_s) || s.end_s <= s.start_s) { P.push(`shot ${s.id}: start_s and end_s, end after start`); continue; }
    if (Math.abs(s.start_s - t) > 0.02) P.push(`shot ${s.id}: starts at ${s.start_s} s, the shot before ends at ${t} s (back to back from 0)`);
    t = s.end_s;
  }
  if (num(board.length_s) && Math.abs(t - board.length_s) > 0.05) P.push(`the shots end at ${t} s, length_s is ${board.length_s}`);
  const direction = (ctx.directions ?? []).find((d) => d.id === board.direction);
  const hardOk = !!direction?.hard_change_of_place;
  let custom = 0;
  shots.forEach((s, i) => {
    const at = `shot ${s.id}`;
    const pl = placeOf(board, s.place);
    if (!pl) P.push(`${at}: place "${s.place}" is not in places`);
    const d = durOf(s);
    // text fields
    for (const [f, tf] of Object.entries(s.text ?? {})) if (!tf || typeof tf.value !== 'string' || !ROLES.includes(tf.role)) P.push(`${at}: text.${f} needs { value, role }`);
    // custom code: the escape hatch, with a reason
    if (s.custom) {
      custom++;
      if (!s.custom.scene || !/^[a-z0-9][a-z0-9-]*$/.test(s.custom.scene)) P.push(`${at}: custom.scene must be a scene file name (lowercase-dashes)`);
      if (!s.custom.why || String(s.custom.why).trim().split(/\s+/).length < 4) P.push(`${at}: custom shot without a reason: "custom": { "scene", "why": "one line: what data cannot express here" }`);
    }
    // layers
    const layers = s.layers ?? [];
    if (!layers.length && !s.custom) P.push(`${at}: no layers: a data shot places kit parts or text on its place`);
    const ids = new Set();
    for (const L of layers) {
      const la = `${at} layer ${L.id ?? '?'}`;
      if (!L.id) P.push(`${at}: a layer without id`);
      if (ids.has(L.id)) P.push(`${la}: id used twice in the shot`);
      ids.add(L.id);
      if (!L.part && !L.text) P.push(`${la}: needs a kit part ("part") or a text field ("text")`);
      if (L._jump) P.push(`${la}: carries on from shot ${shots[i - 1]?.id} in the same place but its first key pose is somewhere else, so it jumps at the cut: drop its t 0 key (it then starts where it was) or make the exit a "cut"`);
      if (L.part) {
        const part = kit.parts.get(L.part);
        if (!part) P.push(`${la}: part ${L.part} is not in the kit`);
        else {
          if (part.place) P.push(`${la}: ${L.part} is a place; places are named by the shot ("place"), not layered`);
          const st = [L.state, ...(L.keyframes ?? []).map((k) => k.state)].filter((x) => x != null);
          if (part.states?.length) for (const x of st) if (!part.states.includes(x)) P.push(`${la}: state "${x}" is not a state of ${L.part} (${part.states.join(', ')})`);
          if (part.built && part.props && Object.keys(part.props).length) for (const p of [...Object.keys(L.props ?? {}), ...Object.keys(L.bind ?? {})]) if (!(p in part.props) && !['src', 'media'].includes(p)) P.push(`${la}: ${L.part} has no prop "${p}" (${Object.keys(part.props).join(', ')})`);
        }
      }
      for (const [p, f] of Object.entries(L.bind ?? {})) if (!s.text?.[f]) P.push(`${la}: bind.${p} names text field "${f}", which the shot does not have`);
      if (L.text && !s.text?.[L.text]) P.push(`${la}: text "${L.text}" is not a text field of the shot`);
      const keys = L.keyframes ?? [];
      if (!keys.length) P.push(`${la}: no keyframes (at least one key pose: { t, x, y })`);
      for (const k of keys) {
        if (!num(k.t) || k.t < 0 || k.t > d + 1e-6) P.push(`${la}: keyframe t ${k.t} outside the shot (0..${+d.toFixed(2)} s)`);
        if (k.ease != null && !K.EASES.includes(k.ease) && !(Array.isArray(k.ease) && k.ease.length === 4)) P.push(`${la}: ease "${k.ease}" (use ${K.EASES.join(', ')})`);
        for (const f of ['x', 'y', 'w', 'scale', 'rotate', 'opacity']) if (k[f] != null && !num(k[f])) P.push(`${la}: keyframe ${f} must be a number`);
      }
      const first = keys.find((k) => k.t === Math.min(...keys.map((x) => x.t)));
      if (first && (!num(first.x) || !num(first.y)) && !L._continued) P.push(`${la}: the first keyframe needs x and y (place px, the layer's centre)`);
      for (const b of L.behaviours ?? []) if (!K.BEHAVIOURS.includes(b.kind)) P.push(`${la}: behaviour "${b.kind}" (use ${K.BEHAVIOURS.join(', ')})`);
    }
    // every word is on screen: a text field no layer draws would never show (and would get no limits)
    if (!s.custom) for (const f of Object.keys(s.text ?? {})) if (!layers.some((L) => L.text === f || Object.values(L.bind ?? {}).includes(f))) P.push(`${at}: text field "${f}" is drawn by no layer: add a text layer ("text": "${f}") or bind it to a part's text prop, or drop the field`);
    // exit: same place moves the camera or the parts; another place needs a designed move
    const next = shots[i + 1];
    if (next) {
      const mv = s.exit?.move;
      const same = next.place === s.place;
      if (!mv) P.push(`${at}: exit.move (same place: ${SAME_PLACE.join(', ')}; to another place: ${BETWEEN.join(', ')})`);
      else if (same && !SAME_PLACE.includes(mv)) P.push(`${at}: exit "${mv}" inside one place: shots ${s.id} and ${next.id} are both in "${s.place}", so the cut is the camera or the parts moving (${SAME_PLACE.join(', ')}), never a ${mv}`);
      else if (!same && SWAPS.includes(mv) && !hardOk) P.push(`${at}: exit "${mv}" swaps one whole picture for another; between places use ${BETWEEN.join(', ')} (a ${mv} only when the direction asks for a hard change of place)`);
      else if (!same && mv === 'cut' && !s.exit?.why) P.push(`${at}: a plain cut to another place needs exit.why (or a designed move: ${BETWEEN.join(', ')})`);
      else if (!same && !SAME_PLACE.includes(mv) && !BETWEEN.includes(mv) && !SWAPS.includes(mv)) P.push(`${at}: unknown exit "${mv}"`);
      else if (!same && SAME_PLACE.includes(mv) && mv !== 'cut') P.push(`${at}: exit "${mv}" but the next shot is in another place (${next.place}): use ${BETWEEN.join(', ')}`);
      if (BETWEEN.includes(mv)) {
        const lid = s.exit?.layer;
        if (!lid || !layers.some((l) => l.id === lid)) P.push(`${at}: exit "${mv}" needs exit.layer, a layer of this shot it grows from or carries`);
        if (mv === 'carry' && lid && !(next.layers ?? []).some((l) => l.id === lid)) P.push(`${at}: carry of "${lid}": the next shot needs a layer with the same id`);
      }
    }
    // picture rules on data shots: through the camera, at every key time and every 0.25 s
    if (!s.custom && pl) checkPicture(board, s, pl, kit, tokens, frame, safe, P, N);
  });
  const data = shots.length - custom;
  if (shots.length && custom > Math.floor(shots.length / 3)) N.push(`${custom} of ${shots.length} shots are custom code; most shots should be data`);
  // the content bar
  if (ctx.corpus) { const dn = density(board, ctx.corpus); P.push(...dn.problems); return { problems: P, notes: N, stats: { shots: shots.length, data, custom, places: places.length, density: dn.stats } }; }
  return { problems: P, notes: N, stats: { shots: shots.length, data, custom, places: places.length } };
}

function checkPicture(board, s, pl, kit, tokens, frame, safe, P, N) {
  const at = `shot ${s.id}`;
  const d = durOf(s);
  const psize = placeSize(board, pl);
  const cam = shotCamera(board, s);
  const bounds = { x: 0, y: 0, w: psize[0], h: psize[1] };
  const step = 0.25;
  const times = [];
  for (let x = 0; x <= d + 1e-6; x += step) times.push(+x.toFixed(3));
  const texts = Object.fromEntries(Object.entries(s.text ?? {}).map(([k, v]) => [k, v?.value ?? '']));
  let moved = false;
  let camOut = null;
  const samples = times.map((t) => {
    const c = K.cameraAt(cam.keys, t, tokens, cam.fallback);
    if (!pl.infinite && !K.inside(K.viewRect(c, frame), bounds, 2) && camOut == null) camOut = t;
    return c;
  });
  if (camOut != null) P.push(`${at}: at ${camOut} s the camera shows past the edge of place "${pl.id}" (empty frame edge): zoom in or move the camera, or mark the place "infinite": true if its ground repeats`);
  for (let i = 1; i < samples.length; i++) if (Math.abs(samples[i].x - samples[i - 1].x) + Math.abs(samples[i].y - samples[i - 1].y) + Math.abs(samples[i].zoom - samples[i - 1].zoom) * 500 > 0.5) moved = true;
  let visibleAt = new Array(times.length).fill(0);
  for (const L of s.layers ?? []) {
    const nat = natural(kit, L);
    const hasText = !!L.text || Object.keys(L.bind ?? {}).length > 0;
    let lastSig = null, still = 0, longest = 0, offWarned = false, safeWarned = false;
    times.forEach((t, i) => {
      const a = K.layerAt(L, t, { tokens, texts, natural: nat });
      const fr = K.frameRect(a.rect, samples[i], frame);
      const op = a.pose.opacity ?? 1;
      if (op > 0.05 && K.overlaps(fr, { x: 0, y: 0, w: frame[0], h: frame[1] })) visibleAt[i]++;
      const keyNow = (L.keyframes ?? []).some((k) => Math.abs(k.t - t) < step / 2);
      if (op > 0.05 && !offWarned && !L.offstage && !(L.keyframes ?? []).some((k) => k.offstage) && !K.overlaps(a.rect, bounds)) { P.push(`${at} layer ${L.id}: at ${t} s it is outside place "${pl.id}" (mark the keyframe "offstage": true if it enters or leaves on purpose)`); offWarned = true; }
      if (hasText && op > 0.5 && keyNow && !safeWarned && !K.inside(fr, safe, 2) && K.overlaps(fr, { x: 0, y: 0, w: frame[0], h: frame[1] })) { P.push(`${at} layer ${L.id}: its words leave the ${board.ratio ?? '16x9'} safe area at ${t} s (frame rect ${[fr.x, fr.y, fr.w, fr.h].map(Math.round).join(', ')})`); safeWarned = true; }
      const sig = [fr.x, fr.y, fr.w, fr.h, op, a.pose.rotate].map((v) => Math.round(v * 2) / 2).join(',') + '|' + a.state + '|' + JSON.stringify(a.props);
      if (sig === lastSig && !a.behaving) { still += step; longest = Math.max(longest, still); } else still = 0;
      if (sig !== lastSig && lastSig !== null) moved = true;
      lastSig = sig;
    });
    if (longest > 2 + 1e-6 && !L.hold) P.push(`${at} layer ${L.id}: still for ${longest.toFixed(1)} s (over 2 s): give it a key pose, a behaviour (drift), or "hold": true if the stillness is the point`);
  }
  const blank = times.filter((_, i) => !visibleAt[i]);
  if (blank.length) P.push(`${at}: nothing on screen at ${blank.slice(0, 3).join(', ')} s (only the place's ground): every frame shows something`);
  if (!moved) P.push(`${at}: nothing moves: the camera or a layer must move in every shot`);
}

/* ---------------------------------------------------------------- continuity */

/** A copy of the board where every layer that carries on from the previous shot (same id; same place, or a carry
 *  between places) starts exactly where it was, and the camera of a same-place shot carries on too. Resolved at
 *  generation time, so the engine needs no memory and the cache key sees it. Marks such layers `_continued`. */
export function resolveBoard(board, kit, tokens = {}) {
  const b = JSON.parse(JSON.stringify(board));
  const frame = frameFor(b);
  for (let i = 1; i < (b.shots ?? []).length; i++) {
    const prev = b.shots[i - 1], s = b.shots[i];
    if (prev.custom || s.custom) continue;
    const pd = durOf(prev);
    const same = prev.place === s.place;
    const pcam = shotCamera(b, prev);
    const endCam = K.cameraAt(pcam.keys, pd, tokens, pcam.fallback);
    if (same && prev.exit?.move !== 'cut') {
      const keys = s.camera ?? [];
      if (!keys.some((k) => k.t === 0)) s.camera = [{ t: 0, x: endCam.x, y: endCam.y, zoom: endCam.zoom }, ...keys];
    }
    const carryId = !same && prev.exit?.move === 'carry' ? prev.exit.layer : null;
    for (const L of s.layers ?? []) {
      const P = (prev.layers ?? []).find((x) => x.id === L.id);
      if (!P || (!same && L.id !== carryId)) continue;
      const end = K.layerAt({ ...P, behaviours: [] }, pd, { tokens, natural: natural(kit, P) });
      let pose = { x: end.pose.x, y: end.pose.y, scale: end.pose.scale, rotate: end.pose.rotate, opacity: end.pose.opacity, ...(num(end.pose.w) ? { w: end.pose.w } : {}), ...(end.state != null ? { state: end.state } : {}) };
      if (!same) {
        // the carried layer keeps its place on the frame: convert through both cameras
        const ncam = shotCamera(b, s);
        const startCam = K.cameraAt(ncam.keys, 0, tokens, ncam.fallback);
        const fp = K.toFrame([pose.x, pose.y], endCam, frame);
        const [x, y] = K.toPlace(fp, startCam, frame);
        const k = endCam.zoom / startCam.zoom;
        pose = { ...pose, x, y, ...(num(pose.w) ? { w: pose.w * k } : { scale: (pose.scale ?? 1) * k }) };
      }
      const keys = L.keyframes ?? [];
      const own0 = keys.find((k) => k.t === 0);
      if (own0 && same && (num(own0.x) && Math.abs(own0.x - pose.x) > 1 || num(own0.y) && Math.abs(own0.y - pose.y) > 1) && prev.exit?.move !== 'cut') L._jump = true;
      if (!own0) L.keyframes = [{ t: 0, ...pose }, ...keys];
      else L.keyframes = keys.map((k) => (k === own0 ? { ...pose, ...k } : k));
      // a state that carries on keeps its clock, so a part's change-of-state animation does not replay after the cut
      if (end.state != null && (L.keyframes.find((k) => k.t === 0)?.state ?? end.state) === end.state) L.stateT0 = +end.stateT.toFixed(3);
      L._continued = true;
    }
  }
  return b;
}

/* ---------------------------------------------------------------- board.json -> shots.json */

/** The engine move and its settings for the cut into shot i. */
function inFor(board, i, kit, tokens) {
  const s = board.shots[i], prev = board.shots[i - 1];
  if (!prev) return null;
  const mv = prev.exit?.move ?? 'cut';
  if (prev.place === s.place) return { move: 'stage', type: 'cut', props: { why: `same place (${s.place}): the ${mv === 'cut' ? 'framing changes' : mv + ' carry on'}` } };
  const frame = frameFor(board);
  const lid = prev.exit?.layer;
  const L = (prev.layers ?? []).find((x) => x.id === lid);
  let rect = null;
  if (L) {
    const pd = durOf(prev), pcam = shotCamera(board, prev);
    const a = K.layerAt({ ...L, behaviours: [] }, pd, { tokens, natural: natural(kit, L) });
    const fr = K.frameRect(a.rect, K.cameraAt(pcam.keys, pd, tokens, pcam.fallback), frame);
    rect = [fr.x, fr.y, fr.w, fr.h].map(Math.round);
  }
  const handoff = rect ? { id: lid, rect } : { id: lid ?? 'frame', rect: 'full' };
  if (mv === 'carry') return { move: 'object-carry', type: 'cut', handoff };
  if (mv === 'match-cut') return { move: 'match-cut', type: 'match-cut', ms: 300, handoff };
  if (mv === 'zoom-through') return { move: 'camera-through', type: 'zoom-through', ms: 600, props: { at: rect ? [rect[0] + rect[2] / 2, rect[1] + rect[3] / 2] : [frame[0] / 2, frame[1] / 2] }, handoff };
  if (mv === 'mask-reveal') return { move: 'mask-reveal', type: 'over', ms: 500, enter: { kind: 'mask', rect }, handoff };
  if (SWAPS.includes(mv)) return { move: 'swap', type: mv === 'wipe' || mv === 'swipe' ? 'wipe-linear' : mv === 'crossfade' || mv === 'fade' ? 'over' : 'push', ms: 500, props: { why: 'the direction asks for a hard change of place' } };
  return { move: 'cut', type: 'cut', props: { why: prev.exit?.why ?? 'a plain cut to another place' } };
}

/** board.json -> shots.json. `old`: the shots.json there now (the user's edited words are kept). */
export function boardToShots(board, { kit = { parts: new Map() }, tokens = {}, type = 'launch', old = null } = {}) {
  const b = resolveBoard(board, kit, tokens);
  const keep = new Map();
  for (const s of old?.shots ?? []) for (const [f, t] of Object.entries(s.text ?? {})) if (t?.edited) keep.set(`${s.id}/${f}`, t);
  const shots = b.shots.map((s, i) => {
    const pl = placeOf(b, s.place);
    const text = {};
    for (const [f, t] of Object.entries(s.text ?? {})) {
      const L = (s.layers ?? []).find((l) => l.text === f || Object.values(l.bind ?? {}).includes(f));
      const lim = L ? textLimits(L, f, t.role, kit, type, b.ratio) : {};
      const ed = keep.get(`${s.id}/${f}`);
      text[f] = { ...t, ...lim, ...(ed ? { value: ed.value, edited: true, ...(ed.original != null ? { original: ed.original } : {}) } : {}) };
    }
    const parts = [...new Set([pl?.part, ...(s.layers ?? []).map((l) => l.part)].filter(Boolean))];
    const inn = inFor(b, i, kit, tokens);
    const { handoff, enter, ...inRest } = inn ?? {};
    const boardData = { place: pl ? { id: pl.id, part: pl.part ?? null, size: placeSize(b, pl), infinite: !!pl.infinite } : null, camera: s.camera ?? [], layers: (s.layers ?? []).map(({ _continued, _jump, ...l }) => l), ...(enter ? { enter } : {}) };
    const out = {
      id: s.id, scene: s.custom ? s.custom.scene : 'timeline', fallback: 'statement', start_s: s.start_s, end_s: s.end_s,
      text, kit: parts, place: s.place, data: !s.custom,
      ...(inn ? { in: inRest } : {}), ...(handoff ? { handoff } : {}),
      camera: { push: 1, drift: [0, 0] },
      props: { board: boardData },
      note: s.story ?? '',
      ...(s.custom ? { custom_why: s.custom.why } : {}),
      ...(s.hero ? { hero: true } : {}), ...(s.signature ? { signature: true } : {}),
      ...(s.site_motion ? { site_motion: s.site_motion } : {}), ...(s.sound ? { sound: s.sound } : {}),
    };
    return out;
  });
  return { fps: b.fps ?? 30, ratio: b.ratio ?? '16x9', template: b.template ?? type, brand: b.brand, from_board: true, shots };
}

/* ---------------------------------------------------------------- the page's edits */

const EDIT_FIELDS = ['x', 'y', 'w', 'scale', 'rotate', 'opacity', 't', 'ease', 'state'];
/** Apply edits [{ shot, layer?, keyframe?: index, t?: seconds, field, value }] (layer omitted or "camera": the
 *  camera's keyframes; field "start" on a layer shifts all its keys). Returns { board, rerender: [shot ids], errors }.
 *  Nothing is applied when any edit is invalid. A same-place shot that continues from an edited layer or camera
 *  re-renders too. */
export function applyEdits(board, edits, { kit = { parts: new Map() }, tokens = {}, lint = true, ctx = {} } = {}) {
  const b = JSON.parse(JSON.stringify(board));
  const errors = [], touched = new Set();
  for (const [n, e] of (edits ?? []).entries()) {
    const at = `edit ${n + 1}`;
    const s = (b.shots ?? []).find((x) => String(x.id) === String(e.shot));
    if (!s) { errors.push(`${at}: no shot ${e.shot}`); continue; }
    if (s.custom) { errors.push(`${at}: shot ${s.id} is custom code; it is changed by a note, not by an edit`); continue; }
    const cam = !e.layer || e.layer === 'camera';
    const L = cam ? null : (s.layers ?? []).find((l) => l.id === e.layer);
    if (!cam && !L) { errors.push(`${at}: shot ${s.id} has no layer "${e.layer}"`); continue; }
    if (e.field === 'start' && L) {
      if (!num(e.value)) { errors.push(`${at}: start needs a number of seconds`); continue; }
      const first = Math.min(...(L.keyframes ?? [{ t: 0 }]).map((k) => k.t));
      const shift = e.value - first;
      L.keyframes = (L.keyframes ?? []).map((k) => ({ ...k, t: +(k.t + shift).toFixed(3) }));
      for (const bh of L.behaviours ?? []) if (num(bh.t)) bh.t = +(bh.t + shift).toFixed(3);
      touched.add(s.id);
      continue;
    }
    if (!EDIT_FIELDS.includes(e.field) && !String(e.field).startsWith('props.')) { errors.push(`${at}: field "${e.field}" (use ${EDIT_FIELDS.join(', ')}, props.<name>, or start)`); continue; }
    if (cam && !['x', 'y', 'zoom', 't', 'ease'].includes(e.field)) { errors.push(`${at}: the camera has x, y, zoom, t, ease`); continue; }
    const keys = cam ? (s.camera ??= []) : (L.keyframes ??= []);
    let k = num(e.keyframe) ? keys[e.keyframe] : num(e.t) ? keys.find((x) => Math.abs(x.t - e.t) < 1e-3) : null;
    if (!k && num(e.t)) { k = { t: e.t }; keys.push(k); keys.sort((a, c) => a.t - c.t); }
    if (!k) { errors.push(`${at}: give keyframe (index) or t (seconds)`); continue; }
    if (e.field === 'ease' && !K.EASES.includes(e.value)) { errors.push(`${at}: ease "${e.value}" (use ${K.EASES.join(', ')})`); continue; }
    if (e.field === 'state' && L?.part && kit.parts.get(L.part)?.states?.length && !kit.parts.get(L.part).states.includes(e.value)) { errors.push(`${at}: ${L.part} has no state "${e.value}"`); continue; }
    if (['x', 'y', 'w', 'scale', 'rotate', 'opacity', 't', 'zoom'].includes(e.field) && !num(e.value)) { errors.push(`${at}: ${e.field} must be a number`); continue; }
    if (String(e.field).startsWith('props.')) (k.props ??= {})[e.field.slice(6)] = e.value;
    else k[e.field] = e.value;
    if (e.field === 't') keys.sort((a, c) => a.t - c.t);
    touched.add(s.id);
  }
  if (!errors.length && lint) {
    const r = lintBoard(b, { kit, tokens, directions: ctx.directions });
    const mine = r.problems.filter((p) => [...touched].some((id) => p.startsWith(`shot ${id}:`) || p.startsWith(`shot ${id} `)));
    errors.push(...mine);
  }
  if (errors.length) return { board, rerender: [], errors };
  // continuity: later same-place shots that take their start from an edited shot
  const rerender = new Set(touched);
  const list = b.shots ?? [];
  for (let i = 1; i < list.length; i++) if (rerender.has(list[i - 1].id) && list[i].place === list[i - 1].place && list[i - 1].exit?.move !== 'cut' && !list[i].custom) rerender.add(list[i].id);
  // a carry into another place continues the carried layer too
  for (let i = 1; i < list.length; i++) if (rerender.has(list[i - 1].id) && list[i - 1].exit?.move === 'carry') rerender.add(list[i].id);
  return { board: b, rerender: list.filter((s) => rerender.has(s.id)).map((s) => s.id), errors: [] };
}
