import { h, getData, submit, bar, sentScreen, fail, fmt, fileUrl, toast, $ } from "./common.js";

/*
 * Review a render: play it, click the timeline to comment on a moment, drag across it to comment on a range.
 * Keys: Space play/pause, ←/→ 1 s (Shift: 1 frame), I / O set range in and out, C comment here, Esc clear.
 * Comments are kept in localStorage until sent, so a refresh loses nothing.
 */
const FPS = 30;

try {
  const data = await getData();
  const app = $("#app");
  const KEY = `studio-feedback:${data.video}`;
  let comments = JSON.parse(localStorage.getItem(KEY) || "[]");
  let sel = null; // {t, t2?}
  let activeId = null;
  let editingId = null;
  const save = () => localStorage.setItem(KEY, JSON.stringify(comments));

  const video = h("video", { src: fileUrl(data.video), preload: "auto", playsinline: true });
  let duration = data.duration || 0;
  video.addEventListener("loadedmetadata", () => { duration = video.duration || duration; drawRuler(); drawMarks(); drawBeats(); });

  /* ---------- timeline */
  const ruler = h("div", { class: "ruler" });
  const strip = h("div", { class: "strip" }, ...(data.thumbs || []).map((src) => h("img", { src, alt: "" })));
  const beatsRow = h("div", { class: "beats-row" });
  const marks = h("div", { class: "marks" });
  const playhead = h("div", { class: "playhead" });
  const selection = h("div", { class: "selection", hidden: true });
  const timeline = h("div", { class: "timeline" }, ruler, strip, beatsRow, marks, selection, playhead);
  const pct = (t) => `${(100 * t) / (duration || 1)}%`;
  const timeAt = (x) => {
    const r = strip.getBoundingClientRect();
    return Math.max(0, Math.min(duration, ((x - r.left) / r.width) * duration));
  };
  const beatAt = (t) => (data.beats || []).find((b) => t >= b.start && t < b.end)?.id;

  function drawRuler() {
    if (!duration) return;
    const step = duration > 120 ? 30 : duration > 40 ? 10 : 5;
    ruler.replaceChildren();
    for (let t = 0; t <= duration + 0.01; t += step) ruler.append(h("span", { style: { left: pct(t) } }, fmt(t, false)));
  }
  function drawBeats() {
    beatsRow.replaceChildren(...(data.beats || []).map((b) => h("span", { style: { left: pct(b.start), width: `calc(${pct(b.end - b.start)} - 2px)` }, title: b.onScreen || b.voice || "" }, `${b.id}`)));
    beatsRow.hidden = !(data.beats || []).length;
  }
  function drawMarks() {
    marks.replaceChildren(...comments.map((c) => {
      const m = h("button", { class: `mark${c.t2 != null ? " range" : ""}${c.id === activeId ? " active" : ""}`, title: `${fmt(c.t)} ${c.text}`, style: { left: pct(c.t), ...(c.t2 != null ? { width: pct(c.t2 - c.t) } : {}) } });
      m.addEventListener("click", () => focusComment(c.id));
      return m;
    }));
  }
  function drawSelection() {
    selection.hidden = !sel;
    if (!sel) return;
    const a = sel.t, b = sel.t2 ?? sel.t;
    selection.style.left = pct(Math.min(a, b));
    selection.style.width = sel.t2 != null ? pct(Math.abs(b - a)) : "2px";
  }
  const tick = () => { playhead.style.left = `calc(${pct(video.currentTime)})`; time.textContent = `${fmt(video.currentTime)} / ${fmt(duration)}`; requestAnimationFrame(tick); };

  // Click = a moment. Drag = a range.
  let drag = null;
  strip.addEventListener("pointerdown", (e) => {
    strip.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, t: timeAt(e.clientX) };
    video.pause();
    video.currentTime = drag.t;
  });
  strip.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const t = timeAt(e.clientX);
    if (Math.abs(e.clientX - drag.x) > 4) { sel = { t: Math.min(drag.t, t), t2: Math.max(drag.t, t) }; drawSelection(); video.currentTime = t; }
  });
  strip.addEventListener("pointerup", (e) => {
    if (!drag) return;
    if (Math.abs(e.clientX - drag.x) <= 4) sel = { t: drag.t };
    drag = null;
    drawSelection();
    updateComposer();
    input.focus();
  });

  /* ---------- player */
  const playBtn = h("button", { class: "btn small", type: "button", onclick: () => toggle() }, "Play");
  const time = h("span", { class: "timecode" }, "0:00.0");
  const toggle = () => (video.paused ? video.play() : video.pause());
  video.addEventListener("play", () => (playBtn.textContent = "Pause"));
  video.addEventListener("pause", () => (playBtn.textContent = "Play"));
  video.addEventListener("timeupdate", () => {
    // Highlight comments under the playhead while it plays.
    const t = video.currentTime;
    const hit = comments.find((c) => (c.t2 != null ? t >= c.t && t <= c.t2 : Math.abs(t - c.t) < 0.4));
    const id = hit?.id ?? null;
    if (id !== activeId && !video.paused) { activeId = id; drawMarks(); drawList(); }
  });
  const player = h("div", { class: "player", onclick: () => toggle() }, video);

  /* ---------- comments */
  const list = h("div", { class: "comments" });
  const count = h("span", { class: "type-label" });
  function drawList() {
    comments.sort((a, b) => a.t - b.t);
    count.textContent = comments.length ? String(comments.length) : "";
    const prev = data.previous?.comments || [];
    list.replaceChildren(
      ...(comments.length ? comments.map((c) => {
        const tc = h("button", { class: "tc", type: "button", onclick: () => { video.currentTime = c.t; activeId = c.id; drawMarks(); drawList(); } }, c.t2 != null ? `${fmt(c.t)}–${fmt(c.t2)}` : fmt(c.t));
        const text = editingId === c.id
          ? (() => { const t = h("textarea", { class: "textarea", rows: 2 }, c.text); t.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); c.text = t.value.trim() || c.text; editingId = null; save(); drawList(); } if (e.key === "Escape") { editingId = null; drawList(); } }); setTimeout(() => t.focus()); return t; })()
          : h("div", { class: "text", ondblclick: () => { editingId = c.id; drawList(); } }, c.text);
        return h("div", { class: `comment${c.id === activeId ? " active" : ""}`, id: `c${c.id}` },
          h("div", { class: "top" }, h("div", { class: "row", style: { gap: ".5rem" } }, tc, c.beat ? h("span", { class: "type-label" }, `Beat ${c.beat}`) : null),
            h("div", { class: "row", style: { gap: 0 } },
              h("button", { class: "icon-btn", type: "button", title: "Edit", onclick: () => { editingId = c.id; drawList(); } }, "Edit"),
              h("button", { class: "icon-btn", type: "button", title: "Delete", onclick: () => { comments = comments.filter((x) => x.id !== c.id); save(); drawMarks(); drawList(); } }, "Delete"))),
          text);
      }) : [h("p", { class: "empty" }, "Click the timeline for a moment, drag for a range")]),
      ...(prev.length ? [h("p", { class: "type-label", style: { marginTop: "2rem" } }, `Last round · ${data.previous.video?.split("/").pop() || ""}`),
        ...prev.map((c) => h("div", { class: "comment prev" }, h("div", { class: "top" }, h("span", { class: "tc" }, c.t2 != null ? `${fmt(c.t)}–${fmt(c.t2)}` : fmt(c.t))), h("div", { class: "text" }, c.text)))] : []),
    );
  }
  function focusComment(id) {
    const c = comments.find((x) => x.id === id);
    if (!c) return;
    activeId = id;
    video.currentTime = c.t;
    drawMarks(); drawList();
    document.getElementById(`c${id}`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  /* ---------- composer */
  const where = h("span", { class: "type-label" });
  const input = h("textarea", { class: "textarea", placeholder: "What should change?" });
  const addBtn = h("button", { class: "btn small primary", type: "button" }, "Comment");
  function updateComposer() {
    const s = sel || { t: video.currentTime };
    where.textContent = s.t2 != null ? `${fmt(s.t)} – ${fmt(s.t2)}` : `At ${fmt(s.t)}`;
  }
  function add() {
    const text = input.value.trim();
    if (!text) return input.focus();
    const s = sel || { t: video.currentTime };
    const c = { id: Date.now(), t: +s.t.toFixed(2), ...(s.t2 != null ? { t2: +s.t2.toFixed(2) } : {}), text, beat: beatAt(s.t) };
    comments.push(c);
    save();
    input.value = "";
    sel = null;
    drawSelection(); drawMarks(); drawList(); updateComposer();
    toast("Comment added");
  }
  addBtn.addEventListener("click", add);
  input.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); add(); } if (e.key === "Escape") { input.blur(); sel = null; drawSelection(); updateComposer(); } });
  input.addEventListener("focus", () => { video.pause(); updateComposer(); });
  video.addEventListener("seeked", () => { if (!sel || (sel.t2 == null && Math.abs(sel.t - video.currentTime) > 0.05)) { if (!drag) sel = sel?.t2 != null ? sel : null; } updateComposer(); });

  /* ---------- keys */
  let rangeIn = null;
  document.addEventListener("keydown", (e) => {
    if (e.target.matches("textarea, input")) return;
    if (e.key === " ") { e.preventDefault(); toggle(); }
    else if (e.key === "ArrowRight") { video.currentTime = Math.min(duration, video.currentTime + (e.shiftKey ? 1 / FPS : 1)); }
    else if (e.key === "ArrowLeft") { video.currentTime = Math.max(0, video.currentTime - (e.shiftKey ? 1 / FPS : 1)); }
    else if (e.key === "i" || e.key === "I") { rangeIn = video.currentTime; sel = { t: rangeIn }; drawSelection(); updateComposer(); toast(`In ${fmt(rangeIn)}`); }
    else if (e.key === "o" || e.key === "O") { if (rangeIn != null && video.currentTime > rangeIn) { sel = { t: rangeIn, t2: video.currentTime }; drawSelection(); updateComposer(); input.focus(); } }
    else if (e.key === "c" || e.key === "C") { e.preventDefault(); video.pause(); if (!sel) sel = { t: video.currentTime }; drawSelection(); updateComposer(); input.focus(); }
    else if (e.key === "Escape") { sel = null; rangeIn = null; drawSelection(); updateComposer(); }
  });

  /* ---------- send */
  const general = h("textarea", { class: "textarea", rows: 1, placeholder: "Overall notes" });
  const asText = () => [
    `Feedback on ${data.video}`,
    ...comments.map((c, i) => `${i + 1}. [${c.t2 != null ? `${fmt(c.t)}-${fmt(c.t2)}` : fmt(c.t)}]${c.beat ? ` (beat ${c.beat})` : ""} ${c.text}`),
    general.value.trim() ? `General: ${general.value.trim()}` : "",
  ].filter(Boolean).join("\n");
  const sendBtn = h("button", { class: "btn primary", type: "button" }, "Send feedback");
  sendBtn.addEventListener("click", async () => {
    if (!comments.length && !general.value.trim() && !confirm("No comments. Send it as approved?")) return;
    sendBtn.disabled = true;
    try {
      await submit({ video: data.video, project: data.project, duration, comments: comments.map(({ id, ...c }) => c), general: general.value });
      const text = asText();
      localStorage.removeItem(KEY);
      sentScreen("Sent to Claude", comments.length ? `${comments.length} comment${comments.length > 1 ? "s" : ""}. Claude works through them and brings back the next version.` : "Marked as approved.", text);
    } catch (e) {
      sendBtn.disabled = false;
      // The page can't reach Claude: keep the comments and offer them as text.
      await navigator.clipboard?.writeText(asText()).catch(() => {});
      toast("Couldn't reach Claude. Copied as text: paste it in the chat");
    }
  });

  app.replaceChildren(
    h("div", { class: "fb" },
      bar(h("span", { class: "type-label" }, "Feedback"), h("span", { class: "name" }, data.name)),
      h("div", { class: "fb-main" },
        h("section", { class: "stage" }, player,
          h("div", {},
            h("div", { class: "controls" }, playBtn, time,
              h("span", { class: "kbd" }, h("b", {}, "Space"), " play  ", h("b", {}, "C"), " comment  ", h("b", {}, "I"), " ", h("b", {}, "O"), " range  ", h("b", {}, "←"), " ", h("b", {}, "→"), " seek")),
            timeline)),
        h("aside", { class: "side" },
          h("div", { class: "side-head" }, h("h2", { class: "type-h3" }, "Comments"), count),
          list,
          h("div", { class: "composer" }, where, input, h("div", { class: "row spread" }, h("span", { class: "kbd" }, h("b", {}, "Enter"), " to add"), addBtn)))),
      h("footer", { class: "fb-foot" }, general, sendBtn)),
  );
  drawRuler(); drawBeats(); drawMarks(); drawList(); updateComposer(); tick();
} catch (e) { fail(e); }
