// On-screen text as data, and how big it must be. Shared by shots-lint, check-scene and scene-pack.
// Sizes are fractions of the frame's short side (the height in 16:9; 0.06 = 65 px at 1080). They are the smallest that still
// reads on a phone for that role in that kind of video; nothing here forces text to be large. The engine's
// <FitText> never shrinks below its own per-role minimum, which is the last floor.

export const ROLES = ['headline', 'sub', 'label', 'ui', 'number', 'url', 'caption'];
/** Voice-led videos are read while listening, on a phone: captions and headlines are big. */
export const VOICE_LED = ['talking-head', 'testimonial', 'reel', 'short', 'shorts', 'podcast', 'mockumentary'];
// DESIGN is the engine's own per-role minimum (ROLE_MIN in remotion/src/toolkit/fit.ts; a test keeps the two in step).
const DESIGN = { headline: 0.06, number: 0.06, sub: 0.037, caption: 0.034, url: 0.03, label: 0.026, ui: 0.022 };
const VOICE = { headline: 0.065, number: 0.065, sub: 0.045, caption: 0.05, url: 0.032, label: 0.03, ui: 0.026 };
export const isVoiceLed = (type) => VOICE_LED.includes(String(type ?? '').toLowerCase());
/** floors(type) -> { role: fraction of the frame height } */
export const DESIGN_FLOORS = DESIGN;
export const floors = (type) => (isVoiceLed(type) ? VOICE : DESIGN);
export const floorPx = (type, role, h = 1080) => Math.round((floors(type)[role] ?? floors(type).label) * h);

/** The rule in words, for the pack and the briefs. */
export function sizeRule(type) {
  const f = floors(type);
  const px = (r) => `${r} ${Math.round(f[r] * 1080)} px`;
  const list = ['headline', 'sub', 'label', 'ui', 'caption'].map(px).join(', ');
  return isVoiceLed(type)
    ? `This is a voice-led ${type}: captions and headlines are big and readable on a phone at a glance. Smallest sizes at a 1080-high frame: ${list}. Captions are the main text and never go under their floor.`
    : `This is a ${type || 'motion'} film with no voice to follow: size text by the design, not by a rule. A headline can be very large when it is the subject of the shot (10 to 14% of the frame height) and modest when something else is; supporting lines and labels stay as small as still reads on a phone. Do not blow everything up. Smallest sizes at a 1080-high frame: ${list}. UI drawn on screen is scaled up until its text passes the ui size.`;
}

const WORD_KEYS = ['title', 'subtitle', 'headline', 'label', 'caption', 'cta', 'text', 'tagline', 'line', 'words'];
const hasWords = (v) => typeof v === 'string' && /[\p{L}\p{N}]/u.test(v);

/** textProblems(shots, { built, type }) -> [string]. Words live in `text: { field: { value, role, ... } }` and nowhere else.
 *  `built`: the scenes exist, so every field also needs its limits (max_chars, hard_max_chars, max_lines). */
export function textProblems(shots, { built = false, type } = {}) {
  const out = [];
  for (const s of shots ?? []) {
    const outside = [];
    if (hasWords(s.text)) outside.push('text (a plain string)');
    for (const k of ['title', 'subtitle']) if (hasWords(s[k])) outside.push(k);
    for (const k of WORD_KEYS) if (hasWords(s.props?.[k])) outside.push(`props.${k}`);
    if (outside.length) out.push(`shot ${s.id}: on-screen words outside "text" (${outside.join(', ')}): put each in "text": { "<field>": { "value": "...", "role": "headline|sub|label|ui|number|url|caption" } } so the user can edit it`);
    if (s.text == null || typeof s.text !== 'object') continue;
    for (const [field, t] of Object.entries(s.text)) {
      const at = `shot ${s.id}: text.${field}`;
      if (!t || typeof t !== 'object' || typeof t.value !== 'string') { out.push(`${at} needs { "value": "...", "role": "..." }`); continue; }
      if (!ROLES.includes(t.role)) out.push(`${at} has no role (use ${ROLES.join(', ')})`);
      const int = (v) => Number.isInteger(v) && v > 0;
      const has = ['max_chars', 'hard_max_chars', 'max_lines'].filter((k) => t[k] != null);
      if (built || has.length) {
        const miss = ['max_chars', 'hard_max_chars', 'max_lines'].filter((k) => !int(t[k]));
        if (miss.length) out.push(`${at} lacks its limits (${miss.join(', ')}): the scene declares them (export const text in the scene file) and check-scene.mjs writes them here`);
        else {
          if (t.hard_max_chars < t.max_chars) out.push(`${at}: hard_max_chars ${t.hard_max_chars} is under max_chars ${t.max_chars}`);
          if ([...t.value].length > t.hard_max_chars) out.push(`${at}: "${t.value.slice(0, 24)}" is ${[...t.value].length} characters, over its hard limit of ${t.hard_max_chars}: shorten it or refit the scene`);
        }
      }
      if (typeof t.size_px === 'number' && ROLES.includes(t.role) && t.size_px < floorPx(type, t.role)) out.push(`${at}: ${t.size_px} px is under the smallest ${t.role} size for a ${type || 'launch'} video (${floorPx(type, t.role)} px at a 1080-high frame)`);
    }
  }
  return out;
}

/** Fields the user has edited on the page: [{ shot, field, value }]. Later revisions keep these exactly. */
export const editedFields = (shots) => (shots ?? []).flatMap((s) => (s.text && typeof s.text === 'object' ? Object.entries(s.text).filter(([, t]) => t?.edited === true).map(([field, t]) => ({ shot: s.id, field, value: t.value })) : []));
