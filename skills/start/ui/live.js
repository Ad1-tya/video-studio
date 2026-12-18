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
  feedback: "feedback", review: "feedback",
  final: "final", deliver: "final", qc: "final", "final-render": "final",
};
export const stepOf = (s) => ALIAS[String(s || "").toLowerCase()] || null;

/** Which page should be in front: a page Claude is waiting on, else state.step, else what the files say. */
export function currentStep(snap) {
  const order = STEPS.map((s) => s.id);
  const a = snap.answers || {};
  const at = (x) => (x ? Date.parse(x.at) || 0 : 0);
  // A preview newer than the user's last notes or script edit opens Feedback by itself.
  const previewNew = !!snap.preview && snap.preview.mtime > Math.max(at(a.feedback), a.script?.text != null ? at(a.script) : 0);
  const finalAsked = a.feedback?.action === "final" || !!a.final || !!snap.finals?.length;
  // The script has no step of its own any more: it is read and edited on the Build page.
  const map = (p) => (p === "script" ? (previewNew ? "feedback" : "preview") : p);
  const pending = (snap.pending || []).map(map).filter((p) => order.includes(p));
  if (pending.length) return pending.sort((x, y) => order.indexOf(y) - order.indexOf(x))[0];
  const stateAt = Date.parse(snap.state?.updated) || snap.stateMtime || 0;
  const fromState = map(stepOf(snap.state?.step));
  // Claude says we're on the brief or the brand stop and the user hasn't answered it since: stay there.
  if ((fromState === "brief" || fromState === "brand") && !(a[fromState] && at(a[fromState]) > stateAt && a[fromState].decision !== "changes")) return fromState;
  if (a.brief?.mode === "chat" && fromState === "brief") return "brief";
  if (!a.brief) return "brief";
  if (!a.brand || a.brand.decision === "changes") return "brand";
  if (finalAsked) return "final";
  if (previewNew) return "feedback";
  return "preview";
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

/** The step Claude is busy with right now: the latest start (or progress) that has no done/error after it. */
/**
 * Lines the user never sees as a status: Claude's own review of a preview (its notes show up in Feedback instead),
 * hook notifications (the banner speaks for those) and clears. Nothing should look like idle "review" time.
 */
export const quietEvent = (e) => e.kind === "notification" || e.kind === "clear" || e.kind === "note"
  || /review|taste|director-check|critic/i.test(e.step) || /\breview(ing)?\b.*\b(written|done|ready|preview)\b|^review/i.test(e.msg);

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
