// Page 4b: notes on the preview. The timeline review (feedback.js) plus a sound check: a file without an audio track
// is refused, with the reason, because a launch film can't be judged without its music. The page only opens once
// state.json's stage is feedback, so the cut on it has already been through Claude's review.
import { h, quiet, toast, skeleton } from "./common.js";
import { mountFeedback } from "./feedback.js";
import { reviewNotes, reviewRunning, textFields, textJob, revisionActive, buildProgress } from "./live.js";

/** Shots from shots.json placed in time with video.json's scenes (same ids, frames), so notes name the shot. */
export function shotTimes(snap) {
  const list = snap.shots?.shots || (Array.isArray(snap.shots) ? snap.shots : []);
  const scenes = snap.video?.scenes || [];
  const fps = snap.video?.fps || snap.shots?.fps || 30;
  return list.map((s) => {
    const sc = scenes.find((x) => x.id === s.id);
    if (!sc) return null;
    // `text` is a string in older projects, and { field: { value } } once the text is editable.
    const first = typeof s.text === "string" ? s.text : s.text && typeof s.text === "object" ? Object.values(s.text).find((f) => typeof f?.value === "string")?.value : "";
    const words = first ? ` “${String(first).split("\n")[0].slice(0, 28)}”` : "";
    return { id: s.id, name: `${s.scene || "shot"}${words}`, start: sc.from / fps, end: (sc.from + sc.dur) / fps };
  }).filter(Boolean);
}

/** The video's shape from video.json, the brief or the script: "16x9", "9:16", "4x5" -> [w, h]. 16:9 by default. */
export function videoRatio(snap) {
  const v = snap.video;
  if (Number(v?.width) > 0 && Number(v?.height) > 0) return [Number(v.width), Number(v.height)];
  const raw = v?.ratio || snap.brief?.ratio || snap.answers?.brief?.brief?.ratio || snap.script?.ratio;
  const m = String(Array.isArray(raw) ? raw[0] : raw || "").match(/(\d+(?:\.\d+)?)\s*[x:/]\s*(\d+(?:\.\d+)?)/i);
  return m ? [Number(m[1]), Number(m[2])] : [16, 9];
}

/**
 * What the page looks like before the preview is ready: the same boxes as the real review (player at the video's
 * shape, transport row, timeline with its Video and Comments tracks, the rail with its tab switch and comment box,
 * the footer), so nothing moves when the real page arrives.
 */
export function feedbackSkeleton(ratio = [16, 9], label = "Opening the preview") {
  const sk = (cls, name) => h("div", { class: `skeleton ${cls}`, "aria-hidden": "true" });
  return h("div", { class: "fb-wrap fb-skeleton", role: "status", "aria-label": label },
    h("div", { class: "fb" },
      h("div", {}),
      h("div", { class: "fb-main" },
        h("section", { class: "stage" },
          h("div", { class: "player" }, h("div", { class: "skeleton fbk-video", style: { aspectRatio: `${ratio[0]} / ${ratio[1]}` } })),
          h("div", {},
            h("div", { class: "controls" }, sk("fbk-play"), sk("fbk-time"), h("div", { class: "ctl-right" }, sk("fbk-ctl"), sk("fbk-ctl"))),
            h("div", { class: "tracks" },
              h("div", { class: "track-name" }, "Video"), h("div", { class: "track" }, sk("fbk-strip")),
              h("div", { class: "track-name" }, "Comments"), h("div", { class: "track" }, h("div", { class: "lane fbk-lane" }))))),
        h("aside", { class: "side" },
          h("div", { class: "side-head" }, sk("fbk-seg")),
          h("div", { class: "comments" }),
          h("div", { class: "composer" }, h("div", { class: "compose-box" }, sk("fbk-compose"))))),
      h("footer", { class: "fb-foot" }, h("div", { class: "grow" }), sk("fbk-btn"), sk("fbk-btn"))));
}

export function mountFeedbackStep(el, ctx) {
  let snap = ctx.snap, events = ctx.events;
  let mountAc = null;
  // Claude's review (review.json) sits behind the "Claude review" tab of the rail.
  // The video's own words sit behind "Text": edits go to this page's server, which re-renders those scenes.
  const syncReview = () => {
    inner?.setReview?.({ notes: reviewNotes(snap, events), reviewing: reviewRunning(snap, events) });
    inner?.setText?.({ fields: textFields(snap), job: textJob(events) });
  };
  const applyText = async (edits) => {
    const r = await fetch("/api/text", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ edits }) });
    return r.json().catch(() => ({ ok: false, error: "The studio didn't answer." }));
  };
  // The brand font a role is set in: headlines and numbers in the first font, the rest in the second.
  const brandFont = (role) => {
    const fonts = snap.brand?.fonts || [];
    const f = /headline|number/.test(role || "") ? fonts[0] : fonts[1] || fonts[0];
    return f ? { family: f.family, weight: (f.weights || [400])[0] } : null;
  };
  let tab = "comments"; // the rail's tab, kept when a new preview swaps in
  let lastVideo = null;
  let inner = null;
  let shownFor = "";
  let openRun = 0;

  const message = (title, line, extra) => el.replaceChildren(h("div", { class: "page" },
    h("div", { class: "head" }, h("h1", { class: "type-display" }, title), line ? h("p", { class: "type-lead" }, line) : null), extra || null));

  async function open() {
    const p = snap.preview;
    if (ctx.readOnly) {
      const a = snap.answers?.feedback;
      return message("Your notes", a ? (a.action === "final" ? "You asked for the final video." : `You sent ${(a.comments || []).length} notes.`) : "",
        a?.comments?.length ? h("ol", { class: "bullets" }, ...a.comments.map((c) => h("li", {}, c.text))) : null);
    }
    if (!p) { if (!inner && shownFor !== "none") { shownFor = "none"; el.replaceChildren(feedbackSkeleton(videoRatio(snap))); } return; }
    const key = p.file + p.mtime;
    if (key === shownFor) return;
    shownFor = key;
    const mine = ++openRun; // a newer preview while this one is still being checked wins
    // A new preview swaps in where the old one is: the old page stays until the new one is ready.
    const prev = inner, prevAc = mountAc, prevTime = prev?.video?.currentTime ?? null;
    const ac = new AbortController();
    // A preview made by a text edit is the same cut with new words: the comments written so far come along.
    const job = textJob(events);
    if (lastVideo && lastVideo !== p.file && ((!job.running && !job.error && job.at) || wasRevising)) {
      try {
        const from = localStorage.getItem(`studio-feedback:${lastVideo}`);
        if (from && !localStorage.getItem(`studio-feedback:${p.file}`)) localStorage.setItem(`studio-feedback:${p.file}`, from);
      } catch {}
    }
    lastVideo = p.file;
    const wantTab = tab;
    if (!prev) el.replaceChildren(feedbackSkeleton(videoRatio(snap), "Checking the preview"));
    // The sound check and the timeline frames run side by side.
    const [probe, t] = await Promise.all([
      fetch(`/api/probe?p=${encodeURIComponent(p.file)}`, { signal: AbortSignal.timeout(10000) }).then((r) => r.json()).catch(() => ({ checked: false, reason: "The sound check didn't answer in time." })),
      fetch(`/api/thumbs?p=${encodeURIComponent(p.file)}`, { signal: AbortSignal.timeout(20000) }).then((r) => r.json()).catch(() => ({})),
    ]);
    if (mine !== openRun) return;
    if (probe.checked && !probe.audio) {
      return message("This preview has no sound", "The file has no audio track, so it can't be judged with its music. Claude needs to render it again with the mix. Tell Claude in chat, or wait for the next preview.",
        h("p", { class: "hint mono" }, p.name));
    }

    const data = { video: p.file, name: p.name, project: snap.project, duration: t.duration || probe.duration, thumbs: t.thumbs || [], beats: snap.script?.beats || [], shots: shotTimes(snap), history: t.history || [] };
    const box = h("div", { class: "fb-wrap" });
    if (!prev) el.replaceChildren(box);
    const quality = /preview/i.test(p.name) || snap.video?.quality === "preview" ? "preview" : null;
    const made = await mountFeedback(box, data, {
      embedded: true, signal: ac.signal, quality,
      text: { apply: applyText, font: brandFont }, onTab: (id) => { tab = id; },
      chatLink: quiet("Use chat instead", () => ctx.useChat("feedback")),
      onSend: async (action, body) => { await ctx.send("feedback", { action, ...body }); toast(action === "final" ? "Making the final video" : "Notes sent. Claude starts the next round"); },
    });
    if (mine !== openRun) { ac.abort(); made.destroy?.(); return; }
    inner = made; mountAc = ac;
    if (prev) {
      el.replaceChildren(box);
      prevAc?.abort(); prev.destroy?.();
      inner.refresh?.();
      // Keep the playhead where it was, when that moment still exists in the new cut.
      if (prevTime > 0) inner.video.addEventListener("loadedmetadata", () => { if (prevTime < inner.video.duration) inner.video.currentTime = prevTime; }, { once: true });
    }
    if (!probe.checked) toast(probe.reason || "Couldn't check the sound");
    syncRevision();
    syncReview();
    inner?.setQuestions?.(snap.questions || []);
    inner?.openTab?.(wantTab);
  }
  let wasRevising = false;
  // The revision made from sent notes shows here, in place: strip over the player, a state on each note.
  const syncRevision = () => {
    const active = revisionActive(snap);
    if (active) wasRevising = true;
    inner?.setRevision?.({ active, snap, events, bp: active ? buildProgress(snap, events) : null, sent: active ? snap.answers?.feedback?.comments || [] : [] });
  };
  open();
  return {
    update(n) { snap = n.snap; events = n.events || events; open(); syncReview(); syncRevision(); inner?.setQuestions?.(snap.questions || []); },
    destroy() { mountAc?.abort(); inner?.destroy?.(); },
  };
}
