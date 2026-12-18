// The Build page. Left: progress with the scene stills stacking up beside it, the script (read-only until "Edit
// script") and the look. Right: Claude's activity in a narrow column of its own. When a preview file appears the
// page moves on to Feedback by itself.
import { h, fileUrl, quiet, toast, addNote } from "./common.js";
import { running, estimate, leftText, ago, quietEvent } from "./live.js";

/** Progress for whatever Claude is running now, with a stack of scene stills on its right. Also used by Final. */
export function progressPanel({ stills = false } = {}) {
  const loader = h("div", { class: "loader", "aria-hidden": "true" }, ...[0, 1, 2, 3, 4].map((i) => h("i", { style: { animationDelay: `${i * 0.14}s` } })));
  const now = h("p", { class: "progress-now" }, "Getting ready");
  const fill = h("i");
  const barEl = h("div", { class: "progress-bar", role: "progressbar", "aria-valuemin": "0", "aria-valuemax": "100", "aria-label": "Progress" }, fill);
  const pctEl = h("span", { class: "mono" });
  const left = h("span", {});
  const age = h("span", { class: "hint" });
  const stack = stills ? h("div", { class: "still-stack empty", role: "img", "aria-label": "Scenes appear here as they are built" }) : null;
  const el = h("div", { class: "progress-panel" },
    h("div", { class: "progress-main" }, h("div", { class: "progress-top" }, loader, now), barEl, h("div", { class: "progress-meta" }, h("span", {}, pctEl, left), age)),
    stack);
  let snap = null, events = [];
  const shown = new Set();
  const drawStills = () => {
    if (!stack) return;
    const list = snap?.stills || [];
    if (list.length) stack.setAttribute("aria-label", `${list.length} scenes built so far`);
    list.forEach((s, i) => {
      if (shown.has(s.name + s.mtime)) return;
      shown.add(s.name + s.mtime);
      // Newest on top, each a little turned and offset, so the pile grows.
      const rot = ((i * 37) % 7) - 3;
      stack.append(h("figure", { class: "still", style: { "--rot": `${rot * 0.8}deg`, "--dx": `${((i * 13) % 9) - 4}px`, "--dy": `${((i * 7) % 7) - 3}px`, zIndex: String(i + 1) } },
        h("img", { src: fileUrl(s.file), alt: "" }), h("figcaption", {}, `Scene ${s.scene ?? i + 1}`)));
    });
    stack.classList.toggle("empty", !list.length);
  };
  const draw = () => {
    const cols = (snap?.brand?.colors || []).map((c) => c.hex).filter((c) => !/^#(f[0-9a-f]){3}$/i.test(c) && c.toLowerCase() !== "#ffffff");
    loader.querySelectorAll("i").forEach((i, n) => (i.style.background = cols.length ? cols[n % cols.length] : ""));
    const run = running(events);
    const last = events[events.length - 1];
    const est = estimate(run, events, snap?.timings || {});
    // Right after an answer, say what comes next until the new round reports progress.
    const work = [...events].reverse().find((e) => !quietEvent(e));
    const next = !run && work?.kind === "answered"
      ? (work.step === "feedback" ? (/final/i.test(work.msg) ? "Making the final video" : "Working on your notes") : work.step === "final" ? "Making the new format" : work.step === "script" ? "Rebuilding the scenes you changed" : "Starting the build")
      : null;
    now.textContent = run ? run.last?.msg || "Working" : next || work?.msg || "Waiting for Claude to start";
    el.classList.toggle("idle", !run);
    if (est) {
      fill.style.width = `${est.pct}%`;
      barEl.setAttribute("aria-valuenow", String(Math.round(est.pct)));
      pctEl.textContent = `${Math.round(est.pct)}%`;
      left.textContent = est.left != null ? ` · ${leftText(est.left)}` : "";
    } else { fill.style.width = "0%"; pctEl.textContent = ""; left.textContent = ""; }
    barEl.classList.toggle("off", !run);
    age.textContent = last ? `Last update ${ago(Date.now() - last.t)}` : "";
    drawStills();
  };
  const timer = setInterval(draw, 1000);
  return { el, update(s, e) { snap = s; events = e; draw(); }, destroy() { clearInterval(timer); } };
}

export function activityList(events, max = 80) {
  const shown = events.filter((e) => e.msg && !quietEvent(e)).slice(-max).reverse();
  return h("ol", { class: "activity-list", "aria-label": "What Claude has done" },
    ...shown.map((e) => h("li", { class: `k-${e.kind}` },
      h("span", { class: "a-mark", "aria-hidden": "true" }, e.kind === "done" || e.kind === "answered" ? "✓" : e.kind === "error" ? "!" : "·"),
      h("span", { class: "a-msg" }, e.msg),
      h("span", { class: "a-time hint" }, new Date(e.t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })))));
}

/** The script as plain text: each beat's on-screen words, one line per beat (a beat with two lines keeps its \n). */
export const scriptText = (script) => (script?.beats || []).map((b) => (b.onScreen || "").trim()).filter(Boolean).join("\n");

/** "The look": swatches, the headline font, and the motion personality words. */
export function lookCard(brand) {
  const b = brand || {};
  const cols = b.colors || [];
  const head = (b.fonts || [])[0];
  const mood = [].concat(b.motion_tokens?.personality || []);
  if (!cols.length && !head) return null;
  return h("section", { class: "look-card", "aria-label": "The look" },
    h("h2", { class: "card-title" }, "The look"),
    cols.length ? h("div", { class: "look-swatches" }, ...cols.slice(0, 10).map((c) => h("span", { title: `${c.name} ${c.hex}`, style: { background: c.hex } }))) : null,
    head ? h("p", { class: "look-type", style: { fontFamily: `"${head.family}", var(--font-sans)`, fontWeight: (head.weights || [400])[0], letterSpacing: head.tracking || "normal" } }, b.sample_headline || b.name || head.family) : null,
    head ? h("p", { class: "hint" }, (b.fonts || []).map((f) => f.family).join(" · ")) : null,
    mood.length ? h("div", { class: "words" }, ...mood.map((w) => h("span", { class: "word" }, w))) : null);
}

export function mountPreview(el, ctx) {
  let snap = ctx.snap, events = ctx.events;
  const panel = progressPanel({ stills: true });
  const title = h("h1", { class: "type-display" }, ctx.readOnly ? "The build" : "Building your video");
  const lead = h("p", { class: "type-lead" }, ctx.readOnly ? "The script and the look this video was built from." : "Nothing to do here. The preview opens for your notes as soon as it's ready.");

  /* the script: read-only text; "Edit script" turns it into a box with Save */
  const text = h("pre", { class: "script-text", tabindex: "0", "aria-label": "The script" });
  const box = h("textarea", { class: "textarea script-edit", rows: 8, "aria-label": "Edit the script, one line per beat", hidden: true });
  const edit = h("button", { class: "btn small", type: "button" }, "Edit script");
  const save = h("button", { class: "btn small primary", type: "button", hidden: true }, "Save");
  const cancel = quiet("Cancel", () => setEditing(false), { hidden: true });
  let editing = false;
  const setEditing = (on) => {
    editing = on;
    text.hidden = on; box.hidden = !on; edit.hidden = on; save.hidden = !on; cancel.hidden = !on;
    if (on) { box.value = scriptText(snap.script); box.rows = Math.max(4, box.value.split("\n").length + 1); box.focus(); }
  };
  edit.addEventListener("click", () => setEditing(true));
  save.addEventListener("click", async () => {
    const v = box.value.replace(/\r/g, "").split("\n").map((l) => l.replace(/[ \t]+/g, " ").trim()).join("\n").trim();
    if (v === scriptText(snap.script)) return setEditing(false);
    save.disabled = true;
    try { await ctx.send("script", { decision: "edit", text: v, previous: scriptText(snap.script) }); toast("Saved. Claude rebuilds the scenes you changed"); setEditing(false); text.textContent = v; edited = v; }
    catch (e) { toast(String(e.message || e)); }
    save.disabled = false;
  });
  let edited = null; // what the user saved, shown until script.json catches up
  const note = h("textarea", { class: "textarea", rows: 2, placeholder: "Anything Claude should change", "aria-label": "Note for Claude" });
  const sendNote = h("button", { class: "btn small", type: "button", hidden: true }, "Send note");
  note.addEventListener("focus", () => (sendNote.hidden = false));
  sendNote.addEventListener("click", async () => {
    if (!note.value.trim()) return note.focus();
    try { await ctx.send("script", { decision: "note", general: note.value.trim() }); note.value = ""; toast("Note sent"); } catch (e) { toast(String(e.message || e)); }
  });
  const scriptCard = h("section", { class: "script-card", "aria-label": "The script" },
    h("div", { class: "card-head" }, h("h2", { class: "card-title" }, "The script"), ctx.readOnly ? null : h("div", { class: "row card-actions" }, cancel, edit, save)),
    text, box,
    ctx.readOnly ? null : h("div", { class: "note-row" }, addNote("Add note", note), sendNote));
  const lookBox = h("div", {});
  const activityBox = h("div", { class: "activity-scroll" });

  el.replaceChildren(h("div", { class: "page build" },
    h("div", { class: "head" }, title, lead),
    h("div", { class: "build-grid" },
      h("div", { class: "build-main" }, panel.el, scriptCard, lookBox),
      h("aside", { class: "build-side", "aria-label": "Activity" }, h("h2", { class: "card-title" }, "Activity"), activityBox))));

  let lookKey = "";
  const draw = () => {
    panel.update(snap, events);
    const current = scriptText(snap.script);
    if (edited && current === edited) edited = null;
    if (!editing) text.textContent = edited || current || "Claude is writing the script.";
    const lk = JSON.stringify([snap.brand?.colors, snap.brand?.fonts, snap.brand?.motion_tokens]);
    if (lk !== lookKey) { lookKey = lk; lookBox.replaceChildren(lookCard(snap.brand) || ""); }
    const top = activityBox.scrollTop;
    activityBox.replaceChildren(activityList(events));
    activityBox.scrollTop = top;
  };
  draw();
  return { update(n) { snap = n.snap; events = n.events; draw(); }, destroy() { panel.destroy(); } };
}
