// Final: the finished files. While the full-quality render runs, its progress; then a download per format, the
// thumbnails, the music credit, and "Make another format" (each ratio laid out on its own, not cropped).
import { h, quiet, chips, toast, fileUrl } from "./common.js";
import { progressPanel } from "./page-preview.js";

const RATIO = (name) => (name.match(/(16x9|9x16|4x5|1x1)/)?.[1] || "").replace("x", ":");
const size = (b) => (b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.round(b / 1e3)} KB`);

export function mountFinal(el, ctx) {
  let snap = ctx.snap, events = ctx.events;
  const panel = progressPanel();
  const body = h("div", {});
  const title = h("h1", { class: "type-display" });
  const lead = h("p", { class: "type-lead" });
  el.replaceChildren(h("div", { class: "page" }, h("div", { class: "head" }, title, lead), body));
  let key = "";
  let asking = false;

  const draw = () => {
    panel.update(snap, events);
    const finals = snap.finals || [];
    const k = JSON.stringify(finals.map((f) => f.file + f.mtime)) + asking + JSON.stringify(snap.answers?.final || null);
    if (k === key) return;
    key = k;
    if (!finals.length) {
      title.textContent = "Making the final video";
      lead.textContent = "Full quality this time. The files appear here when it's done.";
      body.replaceChildren(panel.el, ctx.readOnly ? null : h("p", {}, quiet("Use chat instead", () => ctx.useChat("final"))));
      return;
    }
    title.textContent = "Your video is ready";
    lead.textContent = "Download each format below.";
    // Newest version of each ratio.
    const byRatio = new Map();
    for (const f of finals) { const r = RATIO(f.name) || f.name; if (!byRatio.has(r)) byRatio.set(r, f); }
    const files = [...byRatio.entries()];
    const credit = snap.credits?.trim() || (snap.track ? [snap.track.title && `“${snap.track.title}”`, snap.track.artist && `by ${snap.track.artist}`, snap.track.url].filter(Boolean).join(" ") : "");
    const have = new Set(files.map(([r]) => r));
    const options = [["9x16", "9:16 vertical"], ["4x5", "4:5 feed"], ["16x9", "16:9 wide"], ["1x1", "1:1 square"]].filter(([v]) => !have.has(v.replace("x", ":")));
    const pick = chips(options, { multi: true, value: [] });
    const make = h("button", { class: "btn", type: "button" }, "Make these");
    make.addEventListener("click", async () => {
      const ratios = pick.get();
      if (!ratios.length) return toast("Pick a format first");
      make.disabled = true;
      try { await ctx.send("final", { action: "format", ratios }); toast("Claude is making it"); asking = false; key = ""; draw(); }
      catch (e) { make.disabled = false; toast(String(e.message || e)); }
    });
    const pending = snap.answers?.final?.action === "format" && !snap.finals.some((f) => Date.parse(new Date(f.mtime).toISOString()) > Date.parse(snap.answers.final.at));
    body.replaceChildren(
      h("div", { class: "finals" }, ...files.map(([r, f], i) => h("figure", { class: "final-card" },
        h("video", { src: `${fileUrl(f.file)}#t=1`, preload: "metadata", muted: true, playsinline: true, controls: true, "aria-label": `${r} video` }),
        h("figcaption", {},
          h("div", {}, h("p", { class: "final-ratio" }, r || f.name), h("p", { class: "hint" }, `${f.name} · ${size(f.size)}`)),
          h("a", { class: `btn${i === 0 ? " primary" : ""}`, href: `${fileUrl(f.file)}&download=1`, download: f.name }, `Download ${r}`))))),
      credit ? h("section", { class: "section credit" }, h("h2", { class: "type-label" }, "Music"), h("p", {}, credit)) : null,
      ctx.readOnly ? null : pending ? h("div", { class: "progress-wrap" }, h("p", { class: "hint" }, `Making ${[].concat(snap.answers.final.ratios || []).join(", ").replace(/x/g, ":")}`), panel.el)
        : options.length ? (asking
          ? h("div", { class: "another" }, h("p", { class: "field-label" }, "Make another format"), pick, h("div", { class: "row" }, make, quiet("Cancel", () => { asking = false; key = ""; draw(); })))
          : quiet("Make another format", () => { asking = true; key = ""; draw(); })) : null,
      ctx.readOnly ? null : h("p", {}, quiet("Use chat instead", () => ctx.useChat("final"))));
  };
  draw();
  return { update(n) { snap = n.snap; events = n.events; draw(); }, destroy() { panel.destroy(); } };
}
