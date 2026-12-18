// Page 3: the script as a story, start to finish. Numbered scenes in plain sentences, the exact on-screen words in
// bold and editable in place. Beside it a preview: the rendered preview when there is one, otherwise a simple
// read-through that shows each scene's words in the brand's type and colours, in time with the chosen music.
import { h, icons, quiet, skeleton, addNote, toast, fileUrl, fmt } from "./common.js";
import { running } from "./live.js";

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function mountScript(el, ctx) {
  let snap = ctx.snap, events = ctx.events;
  const ro = ctx.readOnly;
  const edits = new Map(); // `${id}:${field}` -> { beat, field, from, to }
  const notes = {};
  let general = "";
  let showTiming = false;

  const list = h("ol", { class: "scenes", "aria-label": "Scenes" });
  const timingBtn = h("button", { class: "quiet", type: "button", "aria-expanded": "false" }, "Show timing");
  timingBtn.addEventListener("click", () => {
    showTiming = !showTiming;
    timingBtn.setAttribute("aria-expanded", String(showTiming));
    timingBtn.textContent = showTiming ? "Hide timing" : "Show timing";
    list.classList.toggle("timed", showTiming);
  });
  const lead = h("p", { class: "type-lead" });
  const approve = h("button", { class: "btn primary", type: "button" }, "Approve script");
  const noteBox = h("textarea", { class: "textarea", rows: 2, placeholder: "Anything else Claude should know", "aria-label": "Note for Claude" });
  noteBox.addEventListener("input", () => { general = noteBox.value; sync(); });
  const preview = h("div", { class: "script-preview" });
  const title = h("h1", { class: "type-display" }, "Script");
  const meta = h("p", { class: "hint" });

  el.replaceChildren(h("div", { class: "page wide" },
    h("div", { class: "head" }, title, lead, meta),
    h("div", { class: "script-grid" },
      h("div", {}, h("div", { class: "section-head" }, h("h2", { class: "type-h3" }, "The story"), timingBtn), list),
      h("aside", { class: "preview-col" }, preview))),
    ro ? null : h("footer", { class: "actions sticky" },
      h("div", { class: "grow" }, addNote("Add a note", noteBox)),
      h("div", { class: "row" }, quiet("Use chat instead", () => ctx.useChat("script")), approve)));

  const beats = () => snap.script?.beats || [];
  const textOf = (b, field) => edits.get(`${b.id}:${field}`)?.to ?? b[field] ?? "";
  const brandFont = () => (snap.brand?.fonts || [])[0]?.family;

  const editable = (b, field, cls) => {
    const span = h("span", { class: `words ${cls}`, contenteditable: ro ? "false" : "plaintext-only", role: ro ? null : "textbox", spellcheck: "true",
      "aria-label": `Scene ${b.id} ${field === "onScreen" ? "on-screen words" : "story"}`, "data-key": `${b.id}:${field}` }, textOf(b, field));
    if (field === "onScreen" && brandFont()) span.style.fontFamily = `"${brandFont()}", var(--font-sans)`;
    // Enter finishes editing; Shift+Enter starts a new line (kept as \n in the answer).
    span.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); span.blur(); } });
    span.addEventListener("input", () => {
      const v = span.innerText.split("\n").map((l) => l.replace(/[ \t]+/g, " ").trim()).join("\n").replace(/\n{2,}/g, "\n").trim();
      const k = `${b.id}:${field}`;
      if (v === (b[field] || "").trim()) edits.delete(k); else edits.set(k, { beat: b.id, field, from: b[field] || "", to: v });
      span.classList.toggle("changed", edits.has(k));
      sync();
    });
    if (edits.has(`${b.id}:${field}`)) span.classList.add("changed");
    return span;
  };

  // The story sentence with the on-screen words in bold. If the sentence quotes them, they are bolded in place.
  const sceneBody = (b) => {
    const story = b.story || b.visual || "";
    const words = b.onScreen || "";
    if (words && story.includes(words)) {
      const [pre, ...rest] = story.split(new RegExp(esc(words)));
      return h("p", { class: "scene-story" }, pre, editable(b, "onScreen", "bold"), rest.join(words));
    }
    return h("div", {},
      h("p", { class: "scene-story" }, story),
      words || !ro ? h("p", { class: "scene-words" }, h("span", { class: "visually-hidden" }, "On screen: "), editable(b, "onScreen", "bold")) : null);
  };

  const sceneEl = (b, i) => {
    const box = h("textarea", { class: "textarea", rows: 2, placeholder: "What should change in this scene?", "aria-label": `Note on scene ${i + 1}` }, notes[b.id] || "");
    box.addEventListener("input", () => { notes[b.id] = box.value; sync(); });
    return h("li", { class: "scene", "data-id": b.id },
      h("span", { class: "scene-n", "aria-hidden": "true" }, String(i + 1)),
      h("div", { class: "scene-main" },
        h("span", { class: "scene-time hint mono" }, `${fmt(b.start, false)} – ${fmt(b.end, false)}`),
        sceneBody(b),
        ro ? null : addNote("Note", box)));
  };

  // Still writing: a writer step is running, and the script isn't marked complete, has no done event for its
  // writer, and changed in the last 20 s. Otherwise no placeholder row.
  const WRITERS = ["script", "story-writer", "story", "storyboard"];
  function stillWriting() {
    if (!beats().length) return true;
    if (snap.script?.complete === true || snap.script?.partial === false) return false;
    const r = running(events);
    if (!r || !WRITERS.includes(r.step)) return false;
    return Date.now() - (snap.scriptMtime || 0) < 20000;
  }
  setTimeout(function recheck() { if (!el.isConnected) return; key = ""; drawScenes(); sync(); if (stillWriting()) setTimeout(recheck, 5000); }, 21000);

  let key = "";
  function drawScenes() {
    const bs = beats();
    const k = JSON.stringify(bs.map((b) => [b.id, b.story, b.onScreen, b.start, b.end, b.visual])) + brandFont() + stillWriting();
    if (k === key) return;
    // Don't redraw under someone's cursor; pick the update up when they leave the field.
    if (list.contains(document.activeElement)) { list.addEventListener("focusout", () => setTimeout(drawScenes), { once: true }); return; }
    key = k;
    const writing = stillWriting();
    list.replaceChildren(...bs.map(sceneEl), ...(writing || !bs.length ? [h("li", { class: "scene" }, h("span", { class: "scene-n" }, String(bs.length + 1)), skeleton("line-sk", "Writing the next scene"))] : []));
  }

  /* ---------- preview: the render if there is one, else a read-through with the music */
  const audio = new Audio();
  let raf = 0, t0 = 0, playing = false;
  let previewKey = "";
  function drawPreview() {
    const p = snap.preview;
    const k = p ? p.file + p.mtime : `story:${snap.track?.id}:${JSON.stringify([snap.brand?.colors, snap.brand?.fonts, snap.brand?.motion_tokens?.personality])}`;
    if (k === previewKey) return;
    previewKey = k;
    stop();
    if (p) {
      preview.replaceChildren(h("video", { class: "preview-video", src: fileUrl(p.file), controls: true, preload: "metadata", playsinline: true }), h("p", { class: "hint" }, "Preview"));
      return;
    }
    const cols = snap.brand?.colors || [];
    const ink = "var(--fg)";
    const accent = cols.find((c) => /accent/i.test(c.role || ""))?.hex || cols[3]?.hex || ink;
    const words = h("p", { class: "rt-words", style: { color: ink, fontFamily: brandFont() ? `"${brandFont()}", var(--font-sans)` : "" } });
    const bar = h("i", { style: { background: accent } });
    const btn = h("button", { class: "play-round", type: "button", "aria-label": "Play the read-through" }, icons.play());
    // Nothing is built yet, so no video box: a read-through of the words with the music, and the look from brand.json.
    const frame = h("div", { class: "rt-row" }, words, h("div", { class: "rt-bar" }, bar));
    btn.addEventListener("click", () => (playing ? stop() : start()));
    const total = () => beats().reduce((m, b) => Math.max(m, b.end || 0), 0) || 1;
    const show = (t) => {
      const b = beats().find((x) => t >= x.start && t < x.end) || beats()[0];
      const w = b ? textOf(b, "onScreen") : "";
      if (words.textContent !== w) { words.classList.remove("in"); words.textContent = w; void words.offsetWidth; words.classList.add("in"); }
      bar.style.width = `${(100 * t) / total()}%`;
    };
    function start() {
      if (!beats().length) return;
      playing = true; btn.replaceChildren(icons.pause()); btn.setAttribute("aria-label", "Pause the read-through");
      const tr = snap.track;
      if (tr && (tr.file || tr.preview)) { const f = tr.preview || tr.file; audio.src = /^https?:/.test(f) ? f : fileUrl(f.startsWith("/") ? f : `${snap.project}/${f}`); audio.currentTime = 0; audio.play().catch(() => {}); }
      t0 = performance.now();
      const loop = () => { const t = (performance.now() - t0) / 1000; if (t >= total()) return stop(); show(t); raf = requestAnimationFrame(loop); };
      loop();
    }
    function stopIt() { playing = false; cancelAnimationFrame(raf); audio.pause(); btn.replaceChildren(icons.play()); btn.setAttribute("aria-label", "Play the read-through"); }
    stop = stopIt;
    idle = () => { if (!playing) show(0); btn.disabled = !beats().length; };
    show(0);
    const b = snap.brand || {};
    const head = (b.fonts || [])[0];
    const mood = [].concat(b.motion_tokens?.personality || []);
    const look = b.colors?.length || head ? h("div", { class: "look-card" },
      h("p", { class: "type-label" }, "The look"),
      cols.length ? h("div", { class: "look-swatches" }, ...cols.slice(0, 8).map((c) => h("span", { title: `${c.name} ${c.hex}`, style: { background: c.hex } }))) : null,
      head ? h("p", { class: "look-type", style: { fontFamily: `"${head.family}", var(--font-sans)`, fontWeight: (head.weights || [400])[0], letterSpacing: head.tracking || "normal" } }, b.sample_headline || b.name || head.family) : null,
      head ? h("p", { class: "hint" }, [head.family, ...(b.fonts || []).slice(1).map((f) => f.family)].join(" · ")) : null,
      mood.length ? h("div", { class: "words" }, ...mood.map((w) => h("span", { class: "word" }, w))) : null) : null;
    preview.replaceChildren(
      h("div", { class: "rt-card" }, h("p", { class: "type-label" }, snap.track ? `Read-through · ${snap.track.title || "the music"}` : "Read-through"), h("div", { class: "rt-player" }, btn, frame)),
      look);
  }
  let stop = () => {};
  let idle = () => {};

  function sync() {
    const s = snap.script;
    title.textContent = s?.title || "Script";
    const total = beats().reduce((m, b) => Math.max(m, b.end || 0), 0);
    meta.textContent = s ? [s.direction, s.ratio?.replace("x", ":"), total ? `${Math.round(total)} s` : "", `${beats().length} scenes`].filter(Boolean).join(" · ") : "";
    const writing = stillWriting();
    lead.textContent = !beats().length || writing ? "Claude is writing the script. Scenes appear here one by one." : ro ? "What you approved." : "Read it through. Click any bold words to change them, then press Approve.";
    approve.disabled = !beats().length || snap.script?.partial === true;
    const changed = edits.size || Object.values(notes).some((v) => v?.trim()) || general.trim();
    approve.textContent = changed ? "Approve with changes" : "Approve script";
  }

  approve.addEventListener("click", async () => {
    approve.disabled = true;
    try {
      await ctx.send("script", { decision: "approve", edits: [...edits.values()], notes, general });
      stop();
    } catch (e) { approve.disabled = false; toast(String(e.message || e)); }
  });

  const draw = () => { drawScenes(); drawPreview(); idle(); sync(); };
  draw();
  return { update(n) { snap = n.snap; events = n.events; draw(); }, destroy() { stop(); } };
}
