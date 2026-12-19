// Page 2: direction, music and brand on one page, in the order they arrive. Sections fill in as directions.json,
// music/track.json and brand.json appear. Nothing to fill in: check it and press Approve.
import { h, icons, quiet, assetUrl, thumbImage, skeleton, addNote, toast, fileUrl, stepsBar, paintLoader } from "./common.js";
import { running, creeper, expectedSeconds, learnDuration } from "./live.js";

const IMG = /\.(svg|png|jpe?g|webp|gif|avif)$/i;
const hex6 = (v) => (/^#[0-9a-f]{6}$/i.test(v) ? v : /^#[0-9a-f]{3}$/i.test(v) ? "#" + [...v.slice(1)].map((x) => x + x).join("") : "#888888");
// A track can be played when it names a sound: a short preview, or the file itself (whatever the kit wrote).
const soundOf = (t) => (t ? t.preview || t.preview_url || t.preview_file || t.file || t.audio || t.audio_url || null : null);
const playable = (t) => !!soundOf(t);
const trackSrc = (t) => { const f = soundOf(t); return /^https?:/.test(f) ? f : fileUrl(f.startsWith("/") ? f : `${t._project}/${f}`); };

export function mountBrand(el, ctx) {
  let snap = ctx.snap, events = ctx.events;
  const ro = ctx.readOnly;
  const prev = snap.answers?.brand || {};
  // What the user has changed so far; kept across live updates.
  let colors = null; // working copy of brand.colors once the user touches a colour
  const edits = new Map(); // original name -> { name, from, to }
  const removed = [];
  const added = [];
  const uploads = [];
  let direction = prev.direction ?? null;
  let track = prev.track?.id ?? null;
  let general = "";

  const lead = h("p", { class: "type-lead" });
  const brandBox = h("section", { class: "section", "aria-labelledby": "brand-h" });
  const dirBox = h("section", { class: "section", "aria-labelledby": "dir-h" });
  const musicBox = h("section", { class: "section", "aria-labelledby": "music-h" });
  const approve = h("button", { class: "btn primary", type: "button" }, "Approve");
  const why = h("span", { class: "hint" });
  const note = h("textarea", { class: "textarea", rows: 2, placeholder: "Anything Claude should change", "aria-label": "Note for Claude" });
  note.addEventListener("input", () => { general = note.value; syncApprove(); });
  const footer = h("footer", { class: "actions sticky" },
    h("div", { class: "grow" }, addNote("Add a note", note)),
    h("div", { class: "row" }, why, quiet("Use chat instead", () => ctx.useChat("brand")), approve));

  // While Claude is still finding things: Directions · Music · Brand, each ticking the moment its data is there.
  const finding = stepsBar("Finding the brand, directions and music");
  finding.el.classList.add("finding");
  finding.el.hidden = true;

  // Wide screens: Direction and Music on the left, Brand on the right (CSS); narrow: one column in this order.
  el.replaceChildren(h("div", { class: "page brand-page" },
    h("div", { class: "head" }, h("h1", { class: "type-display" }, "Direction, music and brand"), lead),
    finding.el, h("div", { class: "brand-grid" }, h("div", { class: "brand-main" }, dirBox, musicBox), h("div", { class: "brand-side" }, brandBox))), ro ? null : footer);

  const busy = (...steps) => { const r = running(events); return r && steps.includes(r.step); };
  const brandBusy = () => !!snap.brand && (snap.brand.partial === true || snap.brand.status === "partial" || busy("brand", "brand-scout"));

  /* ---------- brand card */
  let brandKey = "";
  function drawBrand() {
    const b = snap.brand;
    const key = JSON.stringify(b) + (colors ? "c" : "");
    if (key === brandKey) return;
    brandKey = key;
    const head = h("div", { class: "section-head" }, h("h2", { class: "type-h3", id: "brand-h" }, b?.name ? `Brand · ${b.name}` : "Brand"));
    if (!b) {
      brandBox.replaceChildren(head, h("div", { class: "brand-card" },
        h("div", { class: "swatches-v2" }, ...[0, 1, 2, 3, 4].map(() => skeleton("chip-sk", "Finding colours"))),
        skeleton("line-sk", "Finding fonts"), skeleton("line-sk short", "Finding the logo")));
      return;
    }
    const logos = (b.logos || []).filter((l) => l.file);
    const noLogo = !logos.length && (!brandBusy() || [].concat(b.notes?.missing || []).some((m) => /logo/i.test(String(m))));
    const shots = [].concat(b.images || [], b.posters || [], b.screenshots || []).map((x) => (typeof x === "string" ? { file: x } : x)).filter((x) => x?.file && IMG.test(x.file));
    brandBox.replaceChildren(head, h("div", { class: "brand-card" },
      h("div", { class: "brand-row" },
        h("span", { class: "field-label" }, "Logo"),
        logos.length || noLogo
          ? h("div", { class: "thumbs" }, noLogo ? h("p", { class: "hint no-logo" }, ro ? "No logo found" : "No logo found, add one") : null, ...logos.map((l) => IMG.test(l.file) ? logoTile(l) : h("span", { class: "hint" }, l.file.split("/").pop())), ro ? null : uploadTile())
          : skeleton("logo-sk", "Finding the logo")),
      h("div", { class: "brand-row" }, h("span", { class: "field-label" }, "Colours"), drawColours(b)),
      h("div", { class: "brand-row" }, h("span", { class: "field-label" }, "Fonts"),
        b.fonts?.length ? h("div", { class: "fonts" }, ...b.fonts.map((f) => h("div", { class: "font-line" },
          h("p", { class: "font-sample", style: { fontFamily: `"${f.family}", var(--font-sans)`, fontWeight: (f.weights || [400])[0], letterSpacing: f.tracking || "normal" } }, b.sample_headline || b.name || "The quick brown fox"),
          h("span", { class: "hint" }, [f.family, f.role].filter(Boolean).join(" · ")))))
          : brandBusy() ? skeleton("line-sk", "Finding fonts") : h("p", { class: "hint" }, "No fonts found")),
      shots.length ? h("div", { class: "brand-row" }, h("span", { class: "field-label" }, "From the site"), h("div", { class: "thumbs" }, ...shots.map((s) => thumbImage(assetUrl(s.file), s.label || "Image")))) : null,
      advanced(b)));
  }

  // A logo sits on the tile its `on` asks for (light / dark). For SVGs the tile follows the logo's own colours, so
  // a pale logo never lands on white, whatever the label says. currentColor draws black inside <img>.
  function logoTile(l) {
    const tile = thumbImage(assetUrl(l.file), l.label || "Logo", l.on === "dark" ? "on-dark" : "on-light");
    if (/\.svg$/i.test(l.file)) fetch(assetUrl(l.file)).then((r) => r.text()).then((svg) => {
      const lum = (x) => { const n = parseInt(x.length === 4 ? [...x.slice(1)].map((c) => c + c).join("") : x.slice(1), 16); return (0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255; };
      const inks = [...svg.matchAll(/(?:fill|stroke|color)\s*[=:]\s*["']?(#[0-9a-f]{6}|#[0-9a-f]{3})\b/gi)].map((m) => lum(m[1]));
      if (/currentColor/i.test(svg) && !/\bcolor\s*=\s*["']#/i.test(svg)) inks.push(0);
      if (/(?:fill|stroke)\s*=\s*["']?white\b/i.test(svg)) inks.push(1);
      if (!inks.length) return;
      const light = inks.every((v) => v > 0.7), dark = inks.every((v) => v < 0.4);
      if (light || dark) { tile.classList.toggle("on-dark", light); tile.classList.toggle("on-light", dark); }
    }).catch(() => {});
    return tile;
  }

  function drawColours(b) {
    const list = colors || (b.colors || []).map((c) => ({ ...c, orig: c.name }));
    const wrap = h("div", { class: "swatches-v2", role: "list" });
    list.forEach((c, i) => {
      const picker = h("input", { type: "color", value: hex6(c.hex), tabindex: "-1", "aria-hidden": "true" });
      const chip = h("button", { class: "chip-v2", type: "button", style: { background: c.hex }, "aria-label": `${c.name || "Colour"} ${c.hex}. Change colour`, disabled: ro, onclick: () => picker.click() });
      picker.addEventListener("input", () => { chip.style.background = picker.value; hexEl.textContent = picker.value; });
      picker.addEventListener("change", () => setColour(i, picker.value));
      const del = h("button", { class: "chip-x", type: "button", "aria-label": `Remove ${c.name || "colour"}`, title: "Remove", onclick: () => removeColour(i) }, icons.close());
      const hexEl = h("span", { class: "chip-hex" }, c.hex);
      wrap.append(h("div", { class: "swatch-v2", role: "listitem", title: c.role || "" }, chip, picker, ro ? null : del, h("span", { class: "chip-name" }, c.name || "New"), hexEl));
    });
    if (!ro) {
      const picker = h("input", { type: "color", value: "#888888", tabindex: "-1", "aria-hidden": "true" });
      picker.addEventListener("change", () => addColour(picker.value));
      wrap.append(h("div", { class: "swatch-v2" }, h("button", { class: "chip-v2 chip-add", type: "button", "aria-label": "Add a colour", title: "Add a colour", onclick: () => picker.click() }, icons.plus()), picker, h("span", { class: "chip-name" }, "Add")));
    }
    if (brandBusy() && !(b.colors || []).length) return h("div", { class: "swatches-v2" }, ...[0, 1, 2, 3].map(() => skeleton("chip-sk", "Finding colours")));
    return wrap;
  }
  // Keep the keyboard where it was after a colour changes: on the same chip, or the one that took its place.
  const refocus = (i) => { const chips = brandBox.querySelectorAll(".chip-v2"); chips[Math.min(i, chips.length - 1)]?.focus(); };
  const working = () => (colors ||= (snap.brand?.colors || []).map((c) => ({ ...c, orig: c.name })));
  function setColour(i, v) {
    const c = working()[i];
    if (c.orig) {
      const first = edits.get(c.orig)?.from ?? (snap.brand.colors || []).find((x) => x.name === c.orig)?.hex;
      if (first && first.toLowerCase() === v.toLowerCase()) edits.delete(c.orig); else edits.set(c.orig, { name: c.orig, from: first, to: v });
    } else { const a = added.find((x) => x === c); if (a) a.hex = v; }
    c.hex = v;
    brandKey = ""; drawBrand(); syncApprove(); refocus(i);
  }
  function removeColour(i) {
    const list = working();
    const [c] = list.splice(i, 1);
    if (c.orig) { removed.push({ name: c.orig, hex: (snap.brand.colors || []).find((x) => x.name === c.orig)?.hex || c.hex }); edits.delete(c.orig); }
    else added.splice(added.indexOf(c), 1);
    brandKey = ""; drawBrand(); syncApprove(); refocus(i);
    toast(`${c.name || "Colour"} removed`);
  }
  function addColour(v) {
    const c = { name: `Colour ${working().length + 1}`, hex: v, role: "" };
    working().push(c); added.push(c);
    brandKey = ""; drawBrand(); syncApprove(); refocus(working().length - 1);
  }

  function uploadTile() {
    const picker = h("input", { type: "file", multiple: true, hidden: true, accept: ".svg,.png,.jpg,.jpeg,.webp,.gif,.pdf,.ai,.eps,.woff,.woff2,.ttf,.otf" });
    const tile = h("button", { class: "thumb-img add-file", type: "button", "aria-label": "Add a logo or brand file", onclick: () => picker.click() }, icons.plus(), h("span", {}, "Add"));
    picker.addEventListener("change", async () => {
      for (const f of picker.files) {
        try {
          const r = await fetch(`/api/upload?name=${encodeURIComponent(f.name)}`, { method: "POST", body: f });
          if (!r.ok) throw new Error(await r.text());
          const { file } = await r.json();
          uploads.push({ file, label: f.name });
          tile.before(IMG.test(file) ? thumbImage(assetUrl(file), f.name) : h("span", { class: "hint" }, f.name));
          syncApprove();
        } catch (e) { toast(String(e.message || e)); }
      }
      picker.value = "";
    });
    return h("span", { class: "add-wrap" }, tile, picker);
  }

  function advanced(b) {
    const rows = [];
    if (b.type_scale?.length) rows.push(["Type scale", h("ul", { class: "bullets" }, ...b.type_scale.map((s) => h("li", {}, `${s.name}: ${s.size} px, ${s.weight || 400}${s.font ? ` · ${s.font}` : ""}`)))]);
    const pats = [...(b.radius != null ? [`Corners: ${b.radius}`] : []), ...(b.gradients != null ? [b.gradients ? "Gradients are part of the brand" : "Flat colour only, no gradients"] : []), ...(b.patterns || [])];
    if (pats.length) rows.push(["Shapes and patterns", h("ul", { class: "bullets" }, ...pats.map((p) => h("li", {}, typeof p === "string" ? p : p.text, p.image ? thumbImage(assetUrl(p.image), p.text || "Pattern") : null)))]);
    const mt = b.motion_tokens;
    const motion = [...(b.motion || []), ...(mt ? [`Feels ${[].concat(mt.personality || []).join(", ")}`, mt.transition && `Transitions: ${[mt.transition, ...(mt.transitions_ok || [])].join(", ")}`, mt.dont?.length && `Never: ${mt.dont.join(", ")}`] : [])].filter(Boolean);
    if (motion.length) rows.push(["Motion", h("ul", { class: "bullets" }, ...motion.map((m) => h("li", {}, typeof m === "string" ? m : m.text)))]);
    if (b.voice) rows.push(["Voice", h("div", {}, b.voice.tone ? h("p", { class: "type-quote" }, b.voice.tone) : null,
      b.voice.use?.length ? h("p", { class: "hint" }, `Words they use: ${b.voice.use.join(", ")}`) : null,
      b.voice.avoid?.length ? h("p", { class: "hint" }, `Words they avoid: ${b.voice.avoid.join(", ")}`) : null)]);
    if (b.rules) rows.push(["Rules", h("ul", { class: "bullets" }, ...[...(b.rules.do || []), ...(b.rules.dont || []).map((x) => `Never: ${x}`)].map((x) => h("li", {}, x)))]);
    if (!rows.length) return null;
    return h("details", { class: "disclosure" }, h("summary", {}, "Advanced"),
      h("div", { class: "adv" }, ...rows.map(([t, body]) => h("div", { class: "adv-row" }, h("span", { class: "field-label" }, t), body))));
  }

  /* ---------- directions */
  let dirKey = "";
  function drawDirections() {
    const ds = snap.directions || [];
    if (direction == null && ds.length) direction = (ds.find((d) => d.recommended) || ds[0]).id;
    const key = JSON.stringify(ds) + direction + busy("story-writer", "story", "directions", "script");
    if (key === dirKey) return;
    dirKey = key;
    const waiting = ds.length < 3 && (busy("story-writer", "story", "directions") || !ds.length);
    const cards = ds.map((d) => {
      const on = d.id === direction;
      const card = h("div", { class: `dir-card${on ? " on" : ""}`, role: "radio", "aria-checked": String(on), tabindex: on || (direction == null) ? "0" : "-1", "aria-disabled": ro ? "true" : null },
        h("div", { class: "dir-top" }, h("h3", { class: "dir-name" }, d.name), d.recommended ? h("span", { class: "tag" }, "Recommended") : null),
        d.logline ? h("p", { class: "dir-pitch" }, d.logline) : null,
        d.hook ? h("p", { class: "dir-hook" }, h("span", { class: "field-label" }, "Opens on"), d.hook) : null,
        d.beats?.length ? h("ol", { class: "dir-beats" }, ...d.beats.map((x) => h("li", {}, typeof x === "string" ? x : x.story || x.text || ""))) : null,
        d.why ? h("p", { class: "hint" }, d.why) : null);
      if (!ro) {
        card.addEventListener("click", () => { direction = d.id; dirKey = ""; drawDirections(); syncApprove(); dirBox.querySelector(".dir-card.on")?.focus(); });
        card.addEventListener("keydown", (e) => {
          const i = ds.indexOf(d);
          if (e.key === " " || e.key === "Enter") { e.preventDefault(); card.click(); }
          if (["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp"].includes(e.key)) {
            e.preventDefault();
            const n = ds[(i + (e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : ds.length - 1)) % ds.length];
            direction = n.id; dirKey = ""; drawDirections(); syncApprove(); dirBox.querySelector(".dir-card.on")?.focus();
          }
        });
      }
      return card;
    });
    const sk = waiting ? [...Array(Math.max(0, 3 - ds.length))].map(() => skeleton("dir-sk", "Writing a direction")) : [];
    dirBox.replaceChildren(
      h("div", { class: "section-head" }, h("h2", { class: "type-h3", id: "dir-h" }, "Direction")),
      h("div", { class: "dirs", role: "radiogroup", "aria-labelledby": "dir-h" }, ...cards, ...sk));
  }

  /* ---------- music */
  const audio = new Audio();
  let playing = null;
  audio.addEventListener("ended", () => { playing = null; musicKey = ""; drawMusic(); });
  // Every track that can be played has a play button; one plays at a time. A track with no sound has no button.
  const playBtn = (t) => {
    if (!playable(t)) return h("span", { class: "play-none", "aria-hidden": "true" });
    const on = playing === t.id;
    return h("button", { class: `play-round${on ? " on" : ""}`, type: "button", "aria-label": `${on ? "Pause" : "Play"} ${t.title || "track"}`,
      onclick: () => {
        if (on) { audio.pause(); playing = null; }
        else { audio.pause(); audio.src = trackSrc({ ...t, _project: snap.project }); audio.currentTime = 0; audio.play().catch(() => { playing = null; musicKey = ""; drawMusic(); toast("Couldn't play this track"); }); playing = t.id; }
        musicKey = ""; drawMusic();
      } }, on ? icons.pause() : icons.play());
  };
  let musicKey = "";
  let sentReq = null, searchErr = null; // the "Find tracks" request just sent, until the page's data carries it
  function drawMusic() {
    const t = snap.track, alts = snap.alternatives || [];
    if (track == null && t) track = t.id;
    const key = JSON.stringify([t, alts, track, playing, snap.state?.music_search, snap.musicRequest?.id, sentReq, searchErr, !!snap.brand]);
    if (key === musicKey) return;
    musicKey = key;
    const head = h("div", { class: "section-head" }, h("h2", { class: "type-h3", id: "music-h" }, "Music"));
    if (!t) { musicBox.replaceChildren(head, skeleton("track-sk", "Picking a track")); return; }
    // Claude's pick first, then the others, in a fixed order: choosing one never reshuffles the list.
    const all = [t, ...alts];
    const one = all.length === 1;
    const row = (x) => {
      const on = x.id === track;
      return h("div", { class: `track-row${on ? " on" : ""}` },
        playBtn(x),
        h("div", { class: "track-meta" },
          h("p", { class: "track-title" }, x.title || x.id, x.artist ? h("span", { class: "hint" }, ` · ${x.artist}`) : null),
          x.reason ? h("p", { class: "hint" }, x.reason) : null),
        one ? null : ro ? (on ? h("span", { class: "tag" }, "Chosen") : null)
          : h("button", { class: `btn small use${on ? " on" : ""}`, type: "button", "aria-pressed": String(on), onclick: () => { track = x.id; musicKey = ""; drawMusic(); syncApprove(); } }, on ? "✓ Chosen" : "Use this"));
    };
    // Tracks a "Find tracks" request added: one group per query, the newest on top, under a small divider.
    const ms = snap.state?.music_search || null;
    const added = new Set([].concat(ms?.added || []).map(String));
    const groupOf = (x) => x.query || (added.has(String(x.id)) ? ms?.query : null);
    const found = alts.filter((x) => groupOf(x));
    const plain = [t, ...alts.filter((x) => !groupOf(x))];
    const queries = [...new Set(found.map(groupOf))].reverse();
    const req = snap.musicRequest || sentReq;
    const waiting = !ro && req && (!ms || ms.id !== req.id || ms.status === "searching");
    const outcome = !waiting && ms && req && ms.id === req.id ? ms.status : null;
    const finding = () => { const l = h("div", { class: "loader", "aria-hidden": "true" }, ...[0, 1, 2, 3, 4].map((i) => h("i", { style: { animationDelay: `${i * 0.14}s` } }))); paintLoader(l, snap.brand); return h("div", { class: "music-finding", role: "status" }, l, h("span", {}, "Finding tracks")); };
    const groups = [
      waiting ? h("div", { class: "alts music-group" }, h("p", { class: "group-q" }, req.query), finding()) : null,
      outcome === "none" ? h("div", { class: "alts music-group" }, h("p", { class: "group-q" }, ms.query || req.query), h("p", { class: "hint" }, "Nothing found for that. Try other words.")) : null,
      outcome === "failed" ? h("div", { class: "alts music-group" }, h("p", { class: "group-q" }, ms.query || req.query), h("p", { class: "hint" }, ms.note || "The search didn't work. Try again.")) : null,
      ...queries.map((q) => h("div", { class: "alts music-group" }, h("p", { class: "group-q" }, q), ...found.filter((x) => groupOf(x) === q).map(row))),
    ].filter(Boolean);
    const input = h("input", { class: "input", type: "text", maxlength: 200, placeholder: "Describe the music you want", "aria-label": "Describe the music you want", disabled: waiting });
    const go = h("button", { class: "btn small", type: "button", disabled: waiting }, "Find tracks");
    const submit = async () => {
      const q = input.value.trim();
      if (!q) return input.focus();
      go.disabled = input.disabled = true;
      try {
        const r = await fetch("/api/music-request", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query: q }) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !j.ok) throw new Error(j.error || "Couldn't send that.");
        sentReq = { id: j.id, query: q };
      } catch (e) { go.disabled = input.disabled = false; toast(String(e.message || e)); return; }
      musicKey = ""; drawMusic();
    };
    go.addEventListener("click", submit);
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); submit(); } });
    const list = ro ? all.filter((x) => x.id === track || one) : plain;
    musicBox.replaceChildren(head, ...groups, h("div", { class: "alts" }, ...list.map(row)), ro ? null : h("div", { class: "music-find" }, input, go));
  }

  /* ---------- approve */
  // Ready when each file is there and complete; worker events only decide where placeholders show.
  const ready = () => {
    const missing = [];
    if (!snap.brand?.colors?.length || snap.brand.partial === true || snap.brand.status === "partial") missing.push("the brand");
    if (!(snap.directions || []).length) missing.push("the directions");
    if (!snap.track && snap.state?.choices?.music !== false) missing.push("the music");
    return missing;
  };
  // The bar is alive while things are found: each part creeps toward done at its usual pace, then ticks for real.
  const findCreep = creeper();
  const foundBefore = new Map();
  function drawFinding() {
    const wantMusic = snap.state?.choices?.music !== false;
    const dirs = (snap.directions || []).length;
    const parts = [
      ["directions", "Directions", dirs >= 3 || (dirs > 0 && !busy("story-writer", "story", "directions"))],
      ...(wantMusic ? [["music", "Music", !!snap.track]] : []),
      ["brand", "Brand", !!snap.brand?.colors?.length && snap.brand.partial !== true && snap.brand.status !== "partial"],
    ];
    const all = parts.every(([, , ok]) => ok);
    // Finding starts when the brief is sent.
    const start = Date.parse(snap.answers?.brief?.at) || events.find((e) => e.kind === "answered" && e.step === "brief")?.t || events[0]?.t || Date.now();
    const elapsed = Math.max(0, (Date.now() - start) / 1000);
    for (const [id, , ok] of parts) {
      if (ok && foundBefore.get(id) === false) learnDuration(id, elapsed);
      foundBefore.set(id, ok);
    }
    finding.el.hidden = ro || all;
    if (finding.el.hidden) return;
    const done = parts.filter(([, , ok]) => ok).length;
    const real = (100 * done) / parts.length;
    const creep = parts.reduce((x, [id, , ok]) => x + (ok ? 1 : 0.9 * (1 - Math.exp(-elapsed / expectedSeconds(id)))), 0);
    // The three are found side by side, so everything still missing is in progress.
    finding.update(parts.map(([, label, ok]) => ({ label, status: ok ? "done" : "active" })), findCreep.next(real, (100 * creep) / parts.length, 1, 1e6, String(start)));
  }
  const findTimer = ro ? 0 : setInterval(() => { if (!finding.el.hidden) drawFinding(); }, 1000);
  function syncApprove() {
    drawFinding();
    const missing = ready();
    approve.disabled = missing.length > 0;
    why.textContent = missing.length ? `Waiting for ${missing.join(", ").replace(/, ([^,]*)$/, " and $1")}` : "";
    const changed = edits.size || removed.length || added.length || uploads.length || general.trim();
    approve.textContent = changed ? "Approve with changes" : "Approve";
    lead.textContent = missing.length && !ro ? "Claude is still finding things. They appear here as they're ready." : ro ? "What you approved." : "Nothing to fill in. Play the tracks, check it and press Approve.";
  }
  approve.addEventListener("click", async () => {
    approve.disabled = true;
    const all = [snap.track, ...(snap.alternatives || [])].filter(Boolean);
    const t = all.find((x) => x.id === track) || snap.track;
    try {
      await ctx.send("brand", {
        decision: "approve",
        direction,
        track: t ? { id: t.id, title: t.title, changed: t.id !== snap.track?.id } : null,
        edits: [...edits.values()], removedColors: removed, addedColors: added.map(({ name, hex }) => ({ name, hex })), uploads,
        colors: colors ? colors.map(({ name, hex, role }) => ({ name, hex, role })) : undefined,
        general,
      });
      audio.pause();
    } catch (e) { approve.disabled = false; toast(String(e.message || e)); }
  });

  const draw = () => { drawBrand(); drawDirections(); drawMusic(); syncApprove(); };
  draw();
  return {
    update(n) { snap = n.snap; events = n.events; draw(); },
    destroy() { audio.pause(); clearInterval(findTimer); },
  };
}
