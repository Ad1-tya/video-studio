// The Build page. Left: one progress bar with the build's named steps ticking off, the scene stills stacking up
// beside it, the script (the story as prose, the on-screen titles behind "Timeline") and the look. Right: Claude's
// activity in a narrow column of its own. The page moves on to Feedback only when state.json says the stage is
// feedback, which is after Claude's own review and fixes.
import { h, fileUrl, quiet, toast, addNote, fmt, stepsBar, paintLoader } from "./common.js";
import { running, estimate, leftText, ago, quietEvent, buildProgress, stepLabel, scriptTimeline, scriptText, creeper, sceneBoundary, expectedSeconds, learnDuration } from "./live.js";

export { scriptText };

/**
 * Progress. With { build: true } it is the Build page's bar: named steps from state.json, one percent, scene stills.
 * Without it (Final) it follows whatever Claude is running. Either way nothing moves once the work is done.
 */
export function progressPanel({ stills = false, build = false } = {}) {
  const loader = h("div", { class: "loader", "aria-hidden": "true" }, ...[0, 1, 2, 3, 4].map((i) => h("i", { style: { animationDelay: `${i * 0.14}s` } })));
  const now = h("p", { class: "progress-now" }, "Getting ready");
  const age = h("p", { class: "hint progress-age" });
  const pctEl = h("span", { class: "progress-pct mono" });
  const steps = build ? stepsBar("Build progress") : null;
  const fill = h("i");
  const barEl = steps ? steps.bar : h("div", { class: "progress-bar", role: "progressbar", "aria-valuemin": "0", "aria-valuemax": "100", "aria-label": "Progress" }, fill);
  const sceneGrid = h("ol", { class: "scene-grid", "aria-label": "Scenes", hidden: true });
  const stack = stills ? h("div", { class: "still-stack empty", hidden: true, role: "img", "aria-label": "Scenes appear here as they are built" }) : null;
  const el = h("div", { class: "progress-panel" },
    h("div", { class: "progress-main" }, h("div", { class: "progress-top" }, loader, h("div", { class: "progress-text" }, now, age), pctEl), steps ? steps.el : barEl, sceneGrid),
    stack);
  // The overall bar and each scene's own bar creep between real updates; they never run backwards.
  const overall = creeper();
  const sceneCreep = new Map();
  let creepKey = "";
  const seenSteps = new Map(); // step id -> { status, at }: how long each step took, for the next build's pace
  const learn = (bp) => {
    for (const st of bp.steps) {
      const was = seenSteps.get(st.id);
      if (was && was.status === "active" && st.status === "done" && was.live) learnDuration(st.id, (Date.now() - was.at) / 1000);
      if (!was || was.status !== st.status) seenSteps.set(st.id, { status: st.status, at: Date.now(), live: !!was });
    }
  };
  const drawScenes = (bp, elapsed) => {
    const list = bp.done ? [] : bp.scenes;
    sceneGrid.hidden = !list.length;
    if (!list.length) return;
    if (sceneGrid.children.length !== list.length || [...sceneGrid.children].some((li, i) => li.dataset.id !== list[i].id)) {
      sceneGrid.replaceChildren(...list.map((c) => h("li", { class: "scene-cell", "data-id": c.id },
        h("span", { class: "scene-name" }, c.label), h("span", { class: "scene-pct mono" }),
        h("div", { class: "progress-bar mini", role: "progressbar", "aria-valuemin": "0", "aria-valuemax": "100", "aria-label": c.label }, h("i")))));
    }
    list.forEach((c, i) => {
      const li = sceneGrid.children[i];
      if (!sceneCreep.has(c.id)) sceneCreep.set(c.id, creeper());
      // A scene nobody has started yet stays at 0; one under way creeps toward its next stage.
      const v = c.pct >= 100 ? 100 : c.status === "waiting" || c.status === "pending" ? c.pct : sceneCreep.get(c.id).next(c.pct, sceneBoundary(c.pct), expectedSeconds("scene") / 2, elapsed, bp.key);
      li.classList.toggle("is-done", c.pct >= 100);
      li.classList.toggle("is-idle", v <= 0);
      li.querySelector(".scene-pct").textContent = `${Math.floor(v)}%`;
      li.querySelector("i").style.width = `${v.toFixed(2)}%`;
      const bar = li.querySelector(".progress-bar");
      bar.setAttribute("aria-valuenow", String(Math.floor(v)));
      bar.classList.toggle("alive", v > 0 && v < 100);
    });
  };
  let snap = null, events = [], readOnly = false;
  const mounted = Date.now();
  const shown = new Set();
  const drawStills = () => {
    if (!stack) return;
    const list = snap?.stills || [];
    if (list.length) stack.setAttribute("aria-label", `${list.length} scenes built`);
    list.forEach((s, i) => {
      if (shown.has(s.name + s.mtime)) return;
      shown.add(s.name + s.mtime);
      // Newest on top, each a little turned and offset, so the pile grows. Stills that were already there when the
      // page opened (a revision, or looking back) are simply in place: only new ones drop in.
      const rot = ((i * 37) % 7) - 3;
      const old = s.mtime < mounted - 3000;
      stack.append(h("figure", { class: `still${old ? " settled" : ""}`, style: { "--rot": `${rot * 0.8}deg`, "--dx": `${((i * 13) % 9) - 4}px`, "--dy": `${((i * 7) % 7) - 3}px`, zIndex: String(i + 1) } },
        h("img", { src: fileUrl(s.file), alt: "", onload: (e) => { const { naturalWidth: w, naturalHeight: ht } = e.target; if (w && ht) stack.style.setProperty("--ar", `${w} / ${ht}`); } }), h("figcaption", {}, h("span", { class: "cap" }, `Scene ${s.scene ?? i + 1}`))));
    });
    stack.classList.toggle("empty", !list.length);
    stack.hidden = !list.length;
  };
  const draw = () => {
    const run = running(events);
    const last = events[events.length - 1];
    const work = [...events].reverse().find((e) => !quietEvent(e));
    drawStills();
    paintLoader(loader, snap?.brand);
    if (build) {
      const bp = buildProgress(snap || {}, events, { readOnly });
      el.classList.toggle("done", bp.done);
      el.classList.remove("idle");
      if (bp.key !== creepKey) { creepKey = bp.key; sceneCreep.clear(); seenSteps.clear(); }
      learn(bp);
      const elapsed = Math.max(0, (Date.now() - (bp.since || mounted)) / 1000);
      const shownPct = bp.done ? 100 : overall.next(bp.percent, bp.boundary, bp.tau, elapsed, bp.key);
      steps.update(bp.steps.map((s) => ({ label: stepLabel(s), status: s.status })), shownPct, { stopped: bp.done });
      drawScenes(bp, elapsed);
      now.textContent = bp.done ? "All steps done" : bp.opening && bp.active ? `${stepLabel(bp.active)} · Opening feedback` : bp.active ? stepLabel(bp.active) : bp.kind === "revision" ? "Applying your notes" : "Getting ready";
      pctEl.textContent = bp.done ? "" : `${Math.floor(shownPct)}%`;
      age.textContent = !bp.done && last ? `Last update ${ago(Date.now() - last.t)}` : "";
      age.hidden = !age.textContent;
      return;
    }
    const est = estimate(run, events, snap?.timings || {});
    // Right after an answer, say what comes next until the new round reports progress.
    const next = !run && work?.kind === "answered"
      ? (work.step === "feedback" ? (/final/i.test(work.msg) ? "Making the final video" : "Working on your notes") : work.step === "final" ? "Making the new format" : "Starting")
      : null;
    now.textContent = run ? run.last?.msg || "Working" : next || work?.msg || "Waiting for Claude to start";
    el.classList.toggle("idle", !run);
    if (est) {
      fill.style.width = `${est.pct}%`;
      barEl.setAttribute("aria-valuenow", String(Math.round(est.pct)));
      pctEl.textContent = `${Math.round(est.pct)}%${est.left != null ? ` · ${leftText(est.left)}` : ""}`;
    } else { fill.style.width = "0%"; pctEl.textContent = ""; }
    barEl.classList.toggle("off", !run);
    barEl.classList.toggle("alive", !!run);
    age.textContent = run && last ? `Last update ${ago(Date.now() - last.t)}` : "";
    age.hidden = !age.textContent;
  };
  const timer = setInterval(draw, 1000);
  return { el, update(s, e, o = {}) { snap = s; events = e; readOnly = !!o.readOnly; draw(); }, destroy() { clearInterval(timer); } };
}

/** What Claude has done, newest first. The same line said several times in a row shows once, with its latest time. */
export function activityLines(events, max = 80) {
  const out = [];
  for (const e of events) {
    if (!e.msg || quietEvent(e)) continue;
    const last = out[out.length - 1];
    if (last && last.msg === e.msg && last.kind === e.kind) last.t = e.t; else out.push({ msg: e.msg, kind: e.kind, t: e.t });
  }
  return out.slice(-max).reverse();
}
export function activityList(events, max = 80) {
  return h("ol", { class: "activity-list", "aria-label": "What Claude has done" },
    ...activityLines(events, max).map((e) => h("li", { class: `k-${e.kind}` },
      h("span", { class: "a-mark", "aria-hidden": "true" }, e.kind === "done" || e.kind === "answered" ? "✓" : e.kind === "error" ? "!" : "·"),
      h("span", { class: "a-msg" }, e.msg),
      h("span", { class: "a-time hint" }, new Date(e.t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })))));
}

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
  const panel = progressPanel({ stills: true, build: true });
  const title = h("h1", { class: "type-display" });
  const lead = h("p", { class: "type-lead" });

  /* The script: the story as prose. "Timeline" opens the on-screen titles shot by shot, with their times.
     "Edit script" turns the titles into a box (one per line) with Save. Without a story it is the old line list. */
  const story = h("div", { class: "script-story", tabindex: "0", "aria-label": "The story" });
  const text = h("pre", { class: "script-text", tabindex: "0", "aria-label": "The script" });
  const timeline = h("ol", { class: "script-timeline", id: "script-timeline", "aria-label": "On-screen titles", hidden: true });
  const box = h("textarea", { class: "textarea script-edit", rows: 8, "aria-label": "Edit the on-screen titles, one per line", hidden: true });
  const timelineBtn = h("button", { class: "btn small", type: "button", "aria-expanded": "false", "aria-controls": "script-timeline", hidden: true }, "Timeline");
  const edit = h("button", { class: "btn small", type: "button" }, "Edit script");
  const save = h("button", { class: "btn small primary", type: "button", hidden: true }, "Save");
  const cancel = quiet("Cancel", () => setEditing(false), { hidden: true });
  let editing = false, open = false;
  let edited = null; // what the user saved, shown until script.json catches up
  timelineBtn.addEventListener("click", () => { open = !open; draw(); });
  const setEditing = (on) => {
    editing = on;
    box.hidden = !on; edit.hidden = on; save.hidden = !on; cancel.hidden = !on;
    if (on) { box.value = edited ?? scriptText(snap.script); box.rows = Math.max(4, box.value.split("\n").length + 1); }
    draw();
    if (on) box.focus();
  };
  edit.addEventListener("click", () => setEditing(true));
  save.addEventListener("click", async () => {
    const v = box.value.replace(/\r/g, "").split("\n").map((l) => l.replace(/[ \t]+/g, " ").trim()).join("\n").trim();
    const before = edited ?? scriptText(snap.script);
    if (v === before) return setEditing(false);
    save.disabled = true;
    try { await ctx.send("script", { decision: "edit", text: v, previous: before }); toast("Saved. Claude rebuilds the scenes you changed"); edited = v; setEditing(false); }
    catch (e) { toast(String(e.message || e)); }
    save.disabled = false;
  });
  const note = h("textarea", { class: "textarea", rows: 2, placeholder: "Anything Claude should change", "aria-label": "Note for Claude" });
  const sendNote = h("button", { class: "btn small", type: "button", hidden: true }, "Send note");
  note.addEventListener("focus", () => (sendNote.hidden = false));
  sendNote.addEventListener("click", async () => {
    if (!note.value.trim()) return note.focus();
    try { await ctx.send("script", { decision: "note", general: note.value.trim() }); note.value = ""; toast("Note sent"); } catch (e) { toast(String(e.message || e)); }
  });
  const scriptCard = h("section", { class: "script-card", "aria-label": "The script" },
    h("div", { class: "card-head" }, h("h2", { class: "card-title" }, "The script"), h("div", { class: "row card-actions" }, timelineBtn, ...(ctx.readOnly ? [] : [cancel, edit, save]))),
    story, text, timeline, box,
    ctx.readOnly ? null : h("div", { class: "note-row" }, addNote("Add note", note), sendNote));
  const lookBox = h("div", {});
  const activityBox = h("div", { class: "activity-scroll" });

  el.replaceChildren(h("div", { class: "page build" },
    h("div", { class: "head" }, title, lead),
    h("div", { class: "build-grid" },
      h("div", { class: "build-main" }, panel.el, scriptCard, lookBox),
      h("aside", { class: "build-side", "aria-label": "Activity" }, h("h2", { class: "card-title" }, "Activity"), activityBox))));

  let lookKey = "", scriptKey = "", activityKey = "";
  const drawScript = () => {
    const sc = snap.script;
    const current = scriptText(sc);
    if (edited != null && current === edited) edited = null;
    const prose = String(sc?.story || "").trim();
    const shots = scriptTimeline(sc);
    const hasTimeline = !!prose && shots.length > 0;
    const k = JSON.stringify([prose, shots, edited, editing, open]);
    if (k === scriptKey) return;
    scriptKey = k;
    story.hidden = editing || !prose;
    text.hidden = editing || !!prose;
    timelineBtn.hidden = editing || !hasTimeline;
    timelineBtn.setAttribute("aria-expanded", String(open && hasTimeline));
    timeline.hidden = editing || !hasTimeline || !open;
    if (prose) story.replaceChildren(...prose.split(/\n\s*\n/).map((para) => h("p", {}, para.trim())));
    text.textContent = edited ?? (current || "Claude is writing the script.");
    // After an edit the timeline shows the saved words in order until script.json catches up.
    const lines = edited != null ? edited.split("\n") : null;
    let n = 0;
    timeline.replaceChildren(...shots.map((s, i) => h("li", { class: "tl-shot" },
      h("span", { class: "tl-n", "aria-label": `Shot ${i + 1}` }, h("span", { class: "cap" }, String(i + 1))),
      h("div", { class: "tl-titles" }, ...s.titles.map((t) => h("p", { class: "tl-title" },
        h("span", { class: "tl-t mono" }, t.t_s == null ? "" : fmt(Number(t.t_s))),
        h("span", { class: "tl-words" }, lines ? lines[n++] ?? t.text : (n++, t.text))))))));
  };
  const draw = () => {
    const bp = buildProgress(snap, events, { readOnly: ctx.readOnly });
    title.textContent = ctx.readOnly ? "The build" : bp.title;
    lead.textContent = ctx.readOnly ? "The script and the look this video was built from."
      : bp.kind === "revision" ? "The new preview opens here when your notes are in."
      : "The preview opens for your notes once Claude has reviewed and fixed it.";
    panel.update(snap, events, { readOnly: ctx.readOnly });
    drawScript();
    const lk = JSON.stringify([snap.brand?.colors, snap.brand?.fonts, snap.brand?.motion_tokens]);
    if (lk !== lookKey) { lookKey = lk; lookBox.replaceChildren(lookCard(snap.brand) || ""); }
    const ak = `${events.length}:${events[events.length - 1]?.t}`;
    if (ak !== activityKey) {
      activityKey = ak;
      const top = activityBox.scrollTop;
      activityBox.replaceChildren(activityList(events));
      activityBox.scrollTop = top;
    }
  };
  draw();
  return { update(n) { snap = n.snap; events = n.events; draw(); }, destroy() { panel.destroy(); } };
}
