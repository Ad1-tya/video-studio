// Page 4a: the build. Live activity in plain words, a progress bar with time left, and a calm animation in the
// brand's colours, so it never looks stuck. The latest preview plays here as soon as there is one.
import { h, fileUrl, thumbImage } from "./common.js";
import { running, estimate, leftText, ago } from "./live.js";

/** Progress for whatever Claude is running now. Reused by the Final page while the full-quality render runs. */
export function progressPanel() {
  const loader = h("div", { class: "loader", "aria-hidden": "true" }, ...[0, 1, 2, 3, 4].map((i) => h("i", { style: { animationDelay: `${i * 0.14}s` } })));
  const now = h("p", { class: "progress-now" }, "Getting ready");
  const fill = h("i");
  const barEl = h("div", { class: "progress-bar", role: "progressbar", "aria-valuemin": "0", "aria-valuemax": "100", "aria-label": "Progress" }, fill);
  const pctEl = h("span", { class: "mono" });
  const left = h("span", {});
  const age = h("span", { class: "hint" });
  const el = h("div", { class: "progress-panel" }, loader, h("div", { class: "progress-body" }, now, barEl, h("div", { class: "progress-meta" }, h("span", {}, pctEl, left), age)));
  let snap = null, events = [];
  const draw = () => {
    const cols = (snap?.brand?.colors || []).map((c) => c.hex).filter((c) => !/^#(f[0-9a-f]){3}$/i.test(c) && c.toLowerCase() !== "#ffffff");
    loader.querySelectorAll("i").forEach((i, n) => (i.style.background = cols.length ? cols[n % cols.length] : ""));
    const run = running(events);
    const last = events[events.length - 1];
    const est = estimate(run, events, snap?.timings || {});
    // Right after an answer, say what comes next until the new round reports progress.
    const lastAnswer = !run && [...events].reverse().find((e) => e.kind === "answered" && (e.step === "feedback" || e.step === "script" || e.step === "final"));
    const next = lastAnswer && lastAnswer === [...events].reverse().find((e) => e.kind !== "notification" && e.kind !== "clear")
      ? (lastAnswer.step === "feedback" ? (/final/i.test(lastAnswer.msg) ? "Making the final video" : "Working on your notes") : lastAnswer.step === "final" ? "Making the new format" : "Starting the build")
      : null;
    now.textContent = run ? run.last?.msg || "Working" : next || last?.msg || "Waiting for Claude to start";
    el.classList.toggle("idle", !run);
    if (est) {
      fill.style.width = `${est.pct}%`;
      barEl.setAttribute("aria-valuenow", String(Math.round(est.pct)));
      pctEl.textContent = `${Math.round(est.pct)}%`;
      left.textContent = est.left != null ? ` · ${leftText(est.left)}` : "";
    } else { fill.style.width = "0%"; pctEl.textContent = ""; left.textContent = ""; }
    barEl.hidden = !run;
    age.textContent = last ? `Last update ${ago(Date.now() - last.t)}` : "";
  };
  const timer = setInterval(draw, 1000);
  return { el, update(s, e) { snap = s; events = e; draw(); }, destroy() { clearInterval(timer); } };
}

export function activityList(events, max = 14) {
  const shown = events.filter((e) => e.msg && e.kind !== "notification").slice(-max).reverse();
  return h("ol", { class: "activity-list", "aria-label": "What Claude has done" },
    ...shown.map((e) => h("li", { class: `k-${e.kind}` },
      h("span", { class: "a-mark", "aria-hidden": "true" }, e.kind === "done" || e.kind === "answered" ? "✓" : e.kind === "error" ? "!" : "·"),
      h("span", { class: "a-msg" }, e.msg),
      h("span", { class: "a-time hint" }, new Date(e.t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })))));
}

export function mountPreview(el, ctx) {
  let snap = ctx.snap, events = ctx.events;
  const panel = progressPanel();
  const listBox = h("div", {});
  const videoBox = h("div", { class: "build-video" });
  const title = h("h1", { class: "type-display" });
  const lead = h("p", { class: "type-lead" });
  el.replaceChildren(h("div", { class: "page" },
    h("div", { class: "head" }, title, lead),
    panel.el,
    videoBox,
    h("section", { class: "section" }, h("h2", { class: "type-h3" }, "Activity"), listBox)));
  let vKey = "";
  const draw = () => {
    const run = running(events);
    title.textContent = run || !snap.preview ? "Building your video" : "Preview ready";
    lead.textContent = "Nothing to do here. Watch it come together; the preview opens for your notes when it's done.";
    panel.update(snap, events);
    listBox.replaceChildren(activityList(events));
    // Stills appear scene by scene while the build runs; the preview video takes over once there is one.
    const p = snap.preview;
    const stills = snap.stills || [];
    const k = p ? p.file + p.mtime : `stills:${stills.map((s) => s.name + s.mtime).join(",")}`;
    if (k !== vKey) {
      vKey = k;
      videoBox.replaceChildren(...(p ? [h("video", { src: fileUrl(p.file), controls: true, preload: "metadata", playsinline: true, "aria-label": "Latest preview" })]
        : stills.length ? [h("ol", { class: "filmstrip", "aria-label": "Still frames so far" }, ...stills.map((s, i) => h("li", {},
          thumbImage(fileUrl(s.file), `Scene ${s.scene ?? i + 1}`), h("span", { class: "hint" }, `Scene ${s.scene ?? i + 1}`))))] : []));
    }
  };
  draw();
  return { update(n) { snap = n.snap; events = n.events; draw(); }, destroy() { panel.destroy(); } };
}
