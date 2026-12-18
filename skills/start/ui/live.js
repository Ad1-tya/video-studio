// The live side of the studio page: the SSE stream, events in plain words, which step we're on, time estimates.

/** Events come from several writers; read the fields loosely. */
export function norm(e) {
  const raw = e.ts ?? e.t ?? e.time ?? e.at;
  let t = typeof raw === "number" ? (raw < 1e12 ? raw * 1000 : raw) : Date.parse(raw);
  if (!Number.isFinite(t)) t = Date.now();
  const num = (v) => (v == null || v === "" || Number.isNaN(Number(v)) ? null : Number(v));
  return {
    t,
    step: String(e.step ?? e.stage ?? ""),
    kind: String(e.kind ?? e.type ?? "progress"),
    msg: String(e.msg ?? e.message ?? e.text ?? ""),
    pct: num(e.pct ?? e.progress),
    eta: num(e.eta ?? e.eta_s),
    who: String(e.who ?? ""),
    raw: e,
  };
}

export const STEPS = [
  { id: "brief", label: "Brief" },
  { id: "brand", label: "Brand & direction" },
  { id: "preview", label: "Build" },
  { id: "feedback", label: "Feedback" },
  { id: "final", label: "Final" },
];
const ALIAS = {
  brief: "brief", intake: "brief",
  brand: "brand", "brand-scout": "brand", direction: "brand", directions: "brand", music: "brand", "music-pick": "brand", look: "brand",
  script: "preview", storyboard: "preview", story: "preview", "story-writer": "preview",
  preview: "preview", build: "preview", render: "preview", assets: "preview", mix: "preview", checks: "preview", "scene-builder": "preview",
  review: "preview", "taste-check": "preview", fixes: "preview", cut: "preview", shots: "preview", scenes: "preview",
  feedback: "feedback",
  final: "final", deliver: "final", qc: "final", "final-render": "final",
};
export const stepOf = (s) => ALIAS[String(s || "").toLowerCase()] || null;

/**
 * Is Feedback open? Only when state.json says the stage is feedback: the build, Claude's review and the fixes are
 * done by then, so the user never lands on an unreviewed cut. While a revision is being built (the stage stays
 * feedback) the page is on Build, showing "Applying your notes". Older projects (a `step` but no `stage` or `build`)
 * also open it when Claude is waiting for notes; a project with no state.json at all goes by the preview file.
 */
/** A revision is being built: build.kind is "revision" and its steps are not all done. `stage` stays "feedback" then. */
export function revisionRunning(snap) {
  const b = snap.state?.build;
  if (!b || b.kind !== "revision") return false;
  const steps = Array.isArray(b.steps) ? b.steps : [];
  if (steps.length) return steps.some((s) => s.status !== "done");
  return !(Number(b.percent) >= 100);
}

/** The user sent notes after Claude last wrote state.json: the revision is about to start. */
export function notesSent(snap) {
  const s = snap.state, a = snap.answers?.feedback;
  if (!s || !a || a.mode === "chat" || a.action === "final") return false;
  const stateAt = Date.parse(s.updated) || snap.stateMtime || 0;
  return (Date.parse(a.at) || 0) > stateAt && !(snap.pending || []).includes("feedback");
}

export function feedbackOpen(snap) {
  const s = snap.state;
  const a = snap.answers || {};
  const at = (x) => (x ? Date.parse(x.at) || 0 : 0);
  if (!s) return !!snap.preview && snap.preview.mtime > Math.max(at(a.feedback), a.script?.text != null ? at(a.script) : 0);
  const strict = s.stage != null || s.build != null;
  const open = stepOf(s.stage ?? s.step) === "feedback" || (!strict && (snap.pending || []).includes("feedback"));
  if (!open || revisionRunning(snap)) return false;
  return !notesSent(snap);
}

/** Which page should be in front: a page Claude is waiting on, else state.stage, else what the files say. */
export function currentStep(snap) {
  const order = STEPS.map((s) => s.id);
  const a = snap.answers || {};
  const at = (x) => (x ? Date.parse(x.at) || 0 : 0);
  const fb = feedbackOpen(snap);
  const finalAsked = a.feedback?.action === "final" || !!a.final || !!snap.finals?.length;
  // The script has no step of its own: it is read and edited on the Build page. Feedback stays shut until it is open.
  const pending = (snap.pending || []).map((p) => (p === "script" ? "preview" : p)).filter((p) => order.includes(p) && (p !== "feedback" || fb));
  if (pending.length) return pending.sort((x, y) => order.indexOf(y) - order.indexOf(x))[0];
  const stateAt = Date.parse(snap.state?.updated) || snap.stateMtime || 0;
  let fromState = stepOf(snap.state?.stage ?? snap.state?.step);
  if (fromState === "script") fromState = "preview";
  // Claude says we're on the brief or the brand stop and the user hasn't answered it since: stay there.
  if ((fromState === "brief" || fromState === "brand") && !(a[fromState] && at(a[fromState]) > stateAt && a[fromState].decision !== "changes")) return fromState;
  if (a.brief?.mode === "chat" && fromState === "brief") return "brief";
  if (!a.brief) return "brief";
  if (!a.brand || a.brand.decision === "changes") return "brand";
  if (finalAsked || fromState === "final") return "final";
  return fb ? "feedback" : "preview";
}

/** Seconds a step usually takes: ~/.video-studio/timings.json, then this project's timeline.json, then defaults. */
const DEFAULTS = { brand: 90, script: 60, preview: 240, render: 240, build: 240, final: 300, music: 30, assets: 40, mix: 20, checks: 20 };
export function typical(step, timings = {}) {
  const avg = (arr) => (arr.length ? arr.reduce((x, y) => x + y, 0) / arr.length : null);
  const val = (v) => {
    if (v == null) return null;
    if (typeof v === "number") return v;
    if (Array.isArray(v)) return avg(v.map((x) => (typeof x === "number" ? x : x?.s ?? x?.dur ?? x?.seconds)).filter(Number.isFinite));
    return v.avg_s ?? v.avg ?? v.mean ?? v.median ?? v.seconds ?? null;
  };
  const g = timings.global;
  const fromGlobal = g && val(g[step] ?? g.steps?.[step] ?? g.averages?.[step]);
  if (Number.isFinite(fromGlobal)) return fromGlobal;
  const tl = Array.isArray(timings.project) ? timings.project : [];
  const own = avg(tl.filter((x) => x.step === step && x.start && x.end).map((x) => (Date.parse(x.end) - Date.parse(x.start)) / 1000).filter((x) => x > 0));
  if (Number.isFinite(own)) return own;
  return DEFAULTS[step] ?? DEFAULTS[stepOf(step)] ?? 120;
}

/**
 * Lines the user never sees as a status: hook notifications (the banner speaks for those), clears, and Claude's
 * single review notes (they are listed under "Claude review" on the Feedback page).
 */
export const quietEvent = (e) => e.kind === "notification" || e.kind === "clear" || e.kind === "note";

/** The step Claude is busy with right now: the latest start (or progress) that has no done/error after it. */
// The pages are the user's stops: a start on one of them (a timeline mark) is the user's turn, not a worker running,
// unless a worker says so with who:"claude". Anything with who:"user", and any wait, closes the step.
const USER_STOPS = new Set(["brief", "brand", "script", "feedback", "final"]);
export function running(events) {
  const open = new Map();
  for (const e of events) {
    if (!e.step || quietEvent(e)) continue;
    const userTurn = e.who === "user" || e.kind === "wait" || e.kind === "answered";
    // The user just answered: whatever ran before is over, so old progress never lingers on the next round.
    if (e.kind === "answered") { open.clear(); continue; }
    if (userTurn || e.kind === "done" || e.kind === "error") { open.delete(e.step); continue; }
    if (USER_STOPS.has(e.step) && e.who !== "claude") continue;
    if (e.kind === "start") open.set(e.step, { step: e.step, start: e.t, last: e });
    else if (e.kind === "progress") { const o = open.get(e.step) || { step: e.step, start: e.t }; o.last = e; open.set(e.step, o); }
  }
  return [...open.values()].sort((a, b) => b.last.t - a.last.t)[0] || null;
}

/** Progress and time left for a running step: { pct, left } (left in seconds, null when unknown). */
export function estimate(run, events, timings, now = Date.now()) {
  if (!run) return null;
  const mine = events.filter((e) => e.step === run.step && e.t >= run.start);
  const elapsed = (now - run.start) / 1000;
  const lastPct = [...mine].reverse().find((e) => e.pct != null)?.pct ?? null;
  const lastEta = [...mine].reverse().find((e) => e.eta != null);
  let left = null;
  if (lastEta) left = Math.max(0, lastEta.eta - (now - lastEta.t) / 1000);
  else if (lastPct != null && lastPct >= 3) left = Math.max(0, (elapsed * (100 - lastPct)) / lastPct);
  else left = Math.max(0, typical(run.step, timings) - elapsed);
  const pct = lastPct != null ? lastPct : left != null ? Math.min(95, (100 * elapsed) / (elapsed + left || 1)) : null;
  return { pct: Math.max(0, Math.min(100, pct ?? 0)), left, elapsed };
}

export const leftText = (s) => {
  if (s == null) return "";
  if (s < 45) return "less than a minute left";
  const m = Math.round(s / 60);
  return m <= 1 ? "about a minute left" : `about ${m} minutes left`;
};
export const ago = (ms) => {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s} s ago`;
  const m = Math.round(s / 60);
  return m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`;
};

/**
 * The banner: Claude is waiting in chat. Raised by a Notification hook (/api/notify) or an ask/wait for chat.
 * Progress, done and error lines don't lower it (a render keeps reporting while a permission prompt sits in chat);
 * a newer start, wait, answered, non-chat ask, or an explicit clear does.
 * Idle notifications ("Claude is waiting for your input") are ignored while a page is waiting for the user,
 * because then the answer belongs on this page, not in chat.
 */
export function chatWait(events, pending = []) {
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i];
    if (e.kind === "clear" || e.kind === "start" || e.kind === "answered" || (e.kind === "wait" && e.who !== "chat") || (e.kind === "ask" && e.who !== "chat")) return null;
    if (e.kind === "notification") {
      if (isIdle(e) && pending.length) continue;
      return e;
    }
    if ((e.kind === "ask" || e.kind === "wait") && e.who === "chat") return e;
  }
  return null;
}
const isIdle = (e) => /idle/i.test(e.raw?.type || e.raw?.notification_type || "") || /waiting for your input/i.test(e.msg);

/** One stream for the page. Calls onSnap(snapshot) and onEvents(allEvents, newOnes). Reconnects by itself. */
export function connect({ onSnap, onEvents, onStatus }) {
  const events = [];
  let es;
  const open = () => {
    es = new EventSource("/api/stream");
    es.addEventListener("open", () => onStatus?.("live"));
    es.addEventListener("error", () => onStatus?.("lost"));
    es.addEventListener("snap", (m) => onSnap(JSON.parse(m.data)));
    es.addEventListener("history", (m) => {
      events.length = 0;
      events.push(...JSON.parse(m.data).map(norm));
      onEvents(events, []);
    });
    es.addEventListener("ev", (m) => {
      const e = norm(JSON.parse(m.data));
      events.push(e);
      onEvents(events, [e]);
    });
  };
  open();
  return { events, close: () => es?.close() };
}

export async function answer(page, body) {
  const r = await fetch(`/api/answer/${page}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

/* ------------------------------------------------------------ the build's named steps */

export const BUILD_STEPS = [
  { id: "script", label: "Script" },
  { id: "shots", label: "Shot list" },
  { id: "scenes", label: "Scenes" },
  { id: "cut", label: "First cut" },
  { id: "review", label: "Claude's review" },
  { id: "fixes", label: "Fixes" },
  { id: "preview", label: "Preview" },
];
const labelOf = (id) => BUILD_STEPS.find((s) => s.id === id)?.label || String(id || "");
const REVIEWISH = /review|taste|director-check|critic/i;

/** A step's words on the page: "Scenes 4 of 9" while the scenes are being made. */
export function stepLabel(s) {
  const base = s.label || labelOf(s.id);
  return s.of > 0 && !s.pctOnly && s.status !== "pending" && !/\d+ of \d+/.test(base) ? `${base} ${Math.min(s.n ?? 0, s.of)} of ${s.of}` : base;
}

/** Was the last thing the user sent a round of notes (so this build is a revision)? For projects without build.kind. */
function afterNotes(events) {
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i];
    if (e.kind === "answered") return e.step === "feedback" && !/final/i.test(e.msg) ? i : -1;
  }
  return -1;
}

/** Older projects have no build.steps: work the steps out from the files and events, so the bar still ticks. */
function derivedSteps(snap, events) {
  const has = (re, kinds) => events.some((e) => re.test(e.step) && kinds.includes(e.kind));
  const shotCount = (snap.shots?.shots || (Array.isArray(snap.shots) ? snap.shots : [])).length || (snap.video?.scenes || []).length;
  const said = [...events].reverse().map((e) => e.msg.match(/(\d+) of (\d+)/)).find((m, i) => m && /scene/i.test([...events].reverse()[i].msg));
  const of = shotCount || (said ? Number(said[2]) : 0);
  const n = Math.min(of || Infinity, Math.max((snap.stills || []).length, said ? Number(said[1]) : 0));
  const reviewed = has(REVIEWISH, ["done"]) || !!snap.reviewNotes;
  const reached = {
    script: !!(snap.script?.story || snap.script?.beats?.length || snap.script?.shots?.length) && !(snap.script?.partial === true),
    shots: !!snap.shots || !!snap.video || n > 0,
    scenes: (of > 0 && n >= of) || !!snap.preview || has(/^(mix|checks)$/i, ["start", "progress", "done"]),
    cut: !!snap.preview,
    review: reviewed,
    preview: stepOf(snap.state?.stage ?? snap.state?.step) === "feedback",
  };
  const ids = ["script", "shots", "scenes", "cut", "review", "preview"];
  let last = -1;
  ids.forEach((id, i) => { if (reached[id]) last = i; });
  return ids.map((id, i) => ({ id, label: labelOf(id), status: i <= last ? "done" : i === last + 1 ? "active" : "pending", ...(id === "scenes" && of ? { n: i <= last ? of : n, of } : {}) }));
}

/**
 * The Build page's one progress bar: { kind, title, steps, percent, done, active }.
 * Reads state.json `build: { steps: [{ id, label, status, n?, of? }], percent, kind }`; without steps it derives them.
 * `done` means the build is over (every step done, or the stage has moved on): the loader and the bar stop.
 */
export function buildProgress(snap, events = [], { readOnly = false } = {}) {
  const b = snap.state?.build || {};
  const stage = stepOf(snap.state?.stage ?? snap.state?.step);
  const notesAt = afterNotes(events);
  const kind = b.kind === "revision" || (b.kind == null && notesAt >= 0) ? "revision" : "first";
  let steps;
  // Notes just sent, the revision not started yet: its steps, the first one under way.
  if (notesSent(snap) && !revisionRunning(snap)) {
    steps = [["shots", "Your notes"], ["scenes", "Scenes"], ["cut", "New cut"], ["preview", "Preview"]].map(([id, label], i) => ({ id, label, status: i ? "pending" : "active" }));
    return { kind: "revision", title: "Applying your notes", steps, percent: 0, done: readOnly, active: readOnly ? null : steps[0] };
  }
  if (Array.isArray(b.steps) && b.steps.length) steps = b.steps.map((s) => ({ ...s, label: s.label || labelOf(s.id), status: ["pending", "active", "done"].includes(s.status) ? s.status : "pending" }));
  else if (kind === "revision") {
    // A revision in an older project: one step, driven by the events since the notes were sent.
    const since = events.slice(notesAt + 1).filter((e) => !quietEvent(e));
    const fin = since.some((e) => e.kind === "done" && /render|build|preview|mix/i.test(e.step)) && !running(events);
    const pct = [...since].reverse().find((e) => e.pct != null)?.pct;
    steps = [{ id: "scenes", label: "Your notes", status: fin ? "done" : "active", ...(pct != null && !fin ? { n: Math.round(pct), of: 100, pctOnly: true } : {}) }];
  } else steps = derivedSteps(snap, events);
  const allDone = steps.every((s) => s.status === "done");
  const over = Array.isArray(b.steps) && b.steps.length ? Number(b.percent) >= 100 : false;
  const done = readOnly || allDone || over || stage === "final" || (stage === "feedback" && !revisionRunning(snap));
  if (done) steps = steps.map((s) => ({ ...s, status: "done", ...(s.of != null ? { n: s.of } : {}) }));
  let percent = Number.isFinite(Number(b.percent)) && b.percent !== null && b.percent !== "" && Array.isArray(b.steps) ? Number(b.percent) : null;
  if (percent == null) {
    const got = steps.reduce((x, s) => x + (s.status === "done" ? 1 : s.status === "active" && s.of > 0 ? Math.min(1, (s.n ?? 0) / s.of) : 0), 0);
    percent = (100 * got) / (steps.length || 1);
  }
  percent = done ? 100 : Math.max(0, Math.min(99, Math.round(percent)));
  const active = done ? null : steps.find((s) => s.status === "active") || null;
  return { kind, title: kind === "revision" ? "Applying your notes" : "Building your video", steps, percent, done, active };
}

/* ------------------------------------------------------------ Claude's review */

/** review.json as the page shows it: [{ id, t0, t1, shot, text, status: "fixed" | "open" }]. Older keys are read. */
export function reviewNotes(snap, events = []) {
  const file = snap.reviewNotes;
  const list = Array.isArray(file) ? file : file?.notes || [];
  const num = (v) => (v == null || v === "" || Number.isNaN(Number(v)) ? null : Number(v));
  const out = list.map((n, i) => {
    const t0 = num(n.t0 ?? n.t ?? n.t_s ?? n.start);
    const t1 = num(n.t1 ?? n.t2 ?? n.t2_s ?? n.end);
    return { id: String(n.id ?? i + 1), t0, t1: t1 != null && t0 != null && t1 > t0 ? t1 : null, shot: n.shot ?? n.shot_id ?? null, text: String(n.text || n.msg || "").trim(), status: n.status === "fixed" ? "fixed" : "open" };
  }).filter((n) => n.text);
  for (const e of events) {
    if (e.kind !== "note" || e.who !== "claude" || !e.msg) continue;
    const r = e.raw || {};
    if (out.some((n) => n.text === e.msg)) continue;
    out.push({ id: `ev${e.t}`, t0: num(r.t0 ?? r.t_s ?? r.time_s ?? r.start), t1: num(r.t1 ?? r.t2_s ?? r.end), shot: r.shot ?? r.shot_id ?? null, text: e.msg, status: "open" });
  }
  return out;
}

/** Is a review running right now? The build's review step is active, or the last review event has no end. */
export function reviewRunning(snap, events = []) {
  const step = (snap.state?.build?.steps || []).find((s) => s.id === "review");
  if (step) return step.status === "active";
  const last = [...events].reverse().find((e) => REVIEWISH.test(e.step) && e.kind !== "note");
  return !!last && (last.kind === "start" || last.kind === "progress");
}

/* ------------------------------------------------------------ the script */

/** The on-screen titles, shot by shot: [{ shot, titles: [{ text, t_s }] }]. Reads script.shots[].titles, else the beats. */
export function scriptTimeline(script) {
  const shots = Array.isArray(script?.shots) ? script.shots : [];
  const fromShots = shots.map((s, i) => ({ shot: s.id ?? i + 1, titles: (s.titles || []).map((t) => (typeof t === "string" ? { text: t, t_s: null } : { text: String(t.text || ""), t_s: t.t_s ?? t.t ?? null })).filter((t) => t.text.trim()) })).filter((s) => s.titles.length);
  if (fromShots.length) return fromShots;
  return (script?.beats || []).filter((b) => (b.onScreen || "").trim()).map((b, i) => ({ shot: b.id ?? i + 1, titles: [{ text: b.onScreen.trim(), t_s: b.start ?? null }] }));
}

/** The script as plain text for editing: one on-screen title per line. */
export const scriptText = (script) => scriptTimeline(script).flatMap((s) => s.titles.map((t) => t.text.trim())).join("\n");
