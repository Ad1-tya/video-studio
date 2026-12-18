// Page 4b: notes on the preview. The timeline review (feedback.js) plus a sound check: a file without an audio track
// is refused, with the reason, because a launch film can't be judged without its music.
import { h, quiet, toast, icons } from "./common.js";
import { mountFeedback } from "./feedback.js";
import { activityList } from "./page-preview.js";

/** Shots from shots.json placed in time with video.json's scenes (same ids, frames), so notes name the shot. */
export function shotTimes(snap) {
  const list = snap.shots?.shots || (Array.isArray(snap.shots) ? snap.shots : []);
  const scenes = snap.video?.scenes || [];
  const fps = snap.video?.fps || snap.shots?.fps || 30;
  return list.map((s) => {
    const sc = scenes.find((x) => x.id === s.id);
    if (!sc) return null;
    const words = s.text ? ` “${String(s.text).split("\n")[0].slice(0, 28)}”` : "";
    return { id: s.id, name: `${s.scene || "shot"}${words}`, start: sc.from / fps, end: (sc.from + sc.dur) / fps };
  }).filter(Boolean);
}

export function mountFeedbackStep(el, ctx) {
  let snap = ctx.snap;
  const ac = new AbortController();
  let inner = null;
  let shownFor = "";

  const message = (title, line, extra) => el.replaceChildren(h("div", { class: "page" },
    h("div", { class: "head" }, h("h1", { class: "type-display" }, title), line ? h("p", { class: "type-lead" }, line) : null), extra || null));

  async function open() {
    const p = snap.preview;
    if (ctx.readOnly) {
      const a = snap.answers?.feedback;
      return message("Your notes", a ? (a.action === "final" ? "You asked for the final video." : `You sent ${(a.comments || []).length} notes.`) : "",
        a?.comments?.length ? h("ol", { class: "bullets" }, ...a.comments.map((c) => h("li", {}, c.text))) : null);
    }
    if (!p) return message("No preview yet", "It opens here as soon as the build finishes.");
    const key = p.file + p.mtime;
    if (key === shownFor) return;
    shownFor = key;
    inner?.destroy?.();
    message("Checking the preview", "", h("div", { class: "skeleton player-sk", role: "status", "aria-label": "Checking the preview" }));
    const probe = await fetch(`/api/probe?p=${encodeURIComponent(p.file)}`).then((r) => r.json()).catch(() => ({ checked: false, reason: "The check didn't run." }));
    if (probe.checked && !probe.audio) {
      return message("This preview has no sound", "The file has no audio track, so it can't be judged with its music. Claude needs to render it again with the mix. Tell Claude in chat, or wait for the next preview.",
        h("p", { class: "hint mono" }, p.name));
    }
    const t = await fetch(`/api/thumbs?p=${encodeURIComponent(p.file)}`).then((r) => r.json()).catch(() => ({}));
    const data = { video: p.file, name: p.name, project: snap.project, duration: t.duration || probe.duration, thumbs: t.thumbs || [], beats: snap.script?.beats || [], shots: shotTimes(snap), history: t.history || [] };
    const box = h("div", { class: "fb-wrap" });
    el.replaceChildren(box);
    const quality = /preview/i.test(p.name) || snap.video?.quality === "preview" ? "preview" : null;
    inner = await mountFeedback(box, data, {
      embedded: true, signal: ac.signal, quality,
      chatLink: quiet("Use chat instead", () => ctx.useChat("feedback")),
      onSend: async (action, body) => { await ctx.send("feedback", { action, ...body }); toast(action === "final" ? "Making the final video" : "Notes sent. Claude starts the next round"); },
    });
    if (!probe.checked) toast(probe.reason || "Couldn't check the sound");
  }
  open();
  return {
    update(n) { snap = n.snap; open(); },
    destroy() { ac.abort(); inner?.destroy?.(); },
  };
}
