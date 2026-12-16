import { h, getData, submit, bar, sentScreen, fail, fileUrl, addNote, icons, toast, $ } from "./common.js";

try {
  const { brand: b, dir } = await getData();
  const app = $("#app");
  const edits = [];
  const notes = {};
  const inBrand = (p) => (p && !/^https?:/.test(p) ? fileUrl(`${dir}/${p}`) : p);

  // Load the brand's own fonts so the specimens show the real type.
  for (const f of b.fonts || []) {
    if (f.css) document.head.append(h("link", { rel: "stylesheet", href: f.css }));
    else if (f.file) {
      const style = h("style");
      style.textContent = `@font-face{font-family:"${f.family}";src:url("${inBrand(f.file)}");font-weight:${(f.weights || [400]).join(" ")};}`;
      document.head.append(style);
    }
  }

  // Each section can take a note. The box stays hidden until asked for, so the board reads as the brand, not a form.
  const section = (key, title, ...body) => {
    const box = h("textarea", { class: "textarea", rows: 2, placeholder: `What's wrong with the ${title.toLowerCase()}?` });
    box.addEventListener("input", () => (notes[key] = box.value));
    return h("section", { class: "section" },
      h("h2", { class: "type-h3" }, title),
      ...body, addNote("Add a note", box));
  };

  const removed = new Set();
  // Each colour: click the swatch for a colour picker, or type the code. Both stay in step.
  const swatch = (c, i) => {
    const toHex6 = (v) => (/^#[0-9a-f]{6}$/i.test(v) ? v : /^#[0-9a-f]{3}$/i.test(v) ? "#" + [...v.slice(1)].map((x) => x + x).join("") : null);
    const picker = h("input", { type: "color", value: toHex6(c.hex) || "#000000", "aria-label": `Pick ${c.name}` });
    const chip = h("label", { class: "chip-colour", title: "Click to pick a colour", style: { background: c.hex } }, picker, h("span", { class: "pick", "aria-hidden": "true" }, icons.edit()));
    const hex = h("input", { class: "input mono", value: c.hex, "aria-label": `${c.name} colour code`, spellcheck: "false" });
    const record = (v) => {
      const e = edits.find((x) => x.where === `colour ${c.name}`);
      if (v.toLowerCase() === c.hex.toLowerCase()) { if (e) edits.splice(edits.indexOf(e), 1); return; }
      if (e) e.to = v; else edits.push({ where: `colour ${c.name}`, from: c.hex, to: v, index: i });
    };
    picker.addEventListener("input", () => { hex.value = picker.value; chip.style.background = picker.value; record(picker.value); });
    hex.addEventListener("input", () => {
      const v = hex.value.trim();
      if (CSS.supports("color", v)) chip.style.background = v;
      const six = toHex6(v);
      if (six) picker.value = six;
      record(v);
    });
    // Remove: the card dims with an Undo, so a slip is one click to take back.
    const remove = h("button", { class: "tool remove", type: "button", title: "Remove", "aria-label": `Remove ${c.name}` }, icons.trash());
    const undo = h("button", { class: "tool wide undo", type: "button", hidden: true }, "Undo");
    const card = h("div", { class: "swatch" }, chip, h("div", { class: "meta" }, h("div", { class: "row spread", style: { gap: ".25rem" } }, h("span", {}, c.name), remove, undo), hex, c.role ? h("span", { class: "hint" }, c.role) : null));
    const set = (gone) => {
      card.classList.toggle("removed", gone);
      remove.hidden = gone; undo.hidden = !gone;
      hex.disabled = picker.disabled = gone;
      if (gone) removed.add(c.name); else removed.delete(c.name);
    };
    remove.addEventListener("click", () => set(true));
    undo.addEventListener("click", () => set(false));
    return card;
  };

  // Anything Claude found can be taken out: a bin on hover, then the item dims with an Undo.
  const removedItems = new Map(); // what -> label for Claude
  const removable = (el, what, { onChange } = {}) => {
    const bin = h("button", { class: "tool remove-item", type: "button", title: "Remove", "aria-label": `Remove ${what}` }, icons.trash());
    const undo = h("button", { class: "tool wide undo-item", type: "button", hidden: true }, "Undo");
    const set = (gone) => {
      el.classList.toggle("removed", gone);
      bin.hidden = gone; undo.hidden = !gone;
      if (gone) removedItems.set(what, what); else removedItems.delete(what);
      onChange?.(gone);
    };
    bin.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); set(true); });
    undo.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); set(false); });
    el.classList.add("removable");
    el.append(h("span", { class: "remove-ctl" }, bin, undo));
    return el;
  };

  const specimen = (f) => removable(h("div", { class: "specimen" },
    h("div", { class: "row spread" }, h("span", {}, f.family), h("span", { class: "hint" }, [f.role, (f.weights || []).join(", ")].filter(Boolean).join(" · "))),
    h("div", { class: "big", style: { fontFamily: `"${f.family}", var(--font-sans)`, fontWeight: (f.weights || [400])[0], letterSpacing: f.tracking ?? "normal", textTransform: f.case === "upper" ? "uppercase" : "none" } }, b.sample_headline || b.name || "The quick brown fox"),
    h("div", { class: "abc", style: { fontFamily: `"${f.family}", var(--font-sans)` } }, "Aa Bb Cc Dd Ee Ff Gg 0123456789"),
  ), `font ${f.family}${f.role ? ` (${f.role})` : ""}`);

  const scale = (b.type_scale || []).length ? h("div", { class: "scale" }, ...b.type_scale.map((s) => {
    const f = (b.fonts || []).find((x) => x.role === s.font || x.family === s.font) || (b.fonts || [])[0] || {};
    return removable(h("div", {},
      h("span", { style: { fontFamily: `"${f.family}", var(--font-sans)`, fontSize: `${Math.min(s.size * 0.5, 48)}px`, fontWeight: s.weight || 400, lineHeight: 1.15, letterSpacing: s.tracking != null ? `${s.tracking}em` : "normal" } }, s.name),
      h("span", { class: "hint mono" }, `${s.size} px · ${s.weight || 400}`)), `type style ${s.name}`);
  })) : null;

  const items = (arr, what) => h("ul", { class: "bullets" }, ...arr.map((x) => {
    const text = typeof x === "string" ? x : x.text;
    return removable(h("li", {}, text, x.image ? h("img", { src: inBrand(x.image), alt: "" }) : null), `${what}: ${text}`);
  }));
  const words = (arr, no) => h("div", { class: "words" }, ...arr.map((w) => h("span", { class: `word${no ? " no" : ""}` }, w)));

  // Logos Claude found, plus an "Add files" tile: pick or drop a logo, font or any brand file.
  const uploads = [];
  const IMG = /\.(svg|png|jpe?g|webp|gif)$/i;
  const tile = (file, label, on, opts) => removable(h("figure", { class: `logo-tile ${on === "dark" ? "dark" : "light"}` },
    IMG.test(file) ? h("img", { src: inBrand(file), alt: label || "logo" }) : h("span", { class: "file-name" }, file.split("/").pop()),
    label ? h("figcaption", {}, label) : null), `file ${file}`, opts);
  const picker = h("input", { type: "file", multiple: true, hidden: true, accept: ".svg,.png,.jpg,.jpeg,.webp,.gif,.pdf,.ai,.eps,.woff,.woff2,.ttf,.otf,.mp4,.mov" });
  const drop = h("label", { class: "logo-tile drop", tabindex: "0" }, icons.plus(), h("span", {}, "Add files"), h("span", { class: "hint" }, "Logos, fonts, guidelines"), picker);
  drop.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); picker.click(); } });
  const send = async (files) => {
    for (const f of files) {
      drop.classList.add("busy");
      try {
        const r = await fetch(`/api/upload?name=${encodeURIComponent(f.name)}`, { method: "POST", body: f });
        if (!r.ok) throw new Error(await r.text());
        const { file } = await r.json();
        const u = { file, label: f.name };
        uploads.push(u);
        // A file you added and then removed is simply dropped from the list Claude gets.
        drop.before(tile(file, "Added by you", "light", { onChange: (gone) => {
          removedItems.delete(`file ${file}`);
          if (gone) uploads.splice(uploads.indexOf(u), 1); else uploads.push(u);
        } }));
      } catch (e) { toast(String(e.message || e)); }
      drop.classList.remove("busy");
    }
  };
  picker.addEventListener("change", () => { send([...picker.files]); picker.value = ""; });
  for (const ev of ["dragenter", "dragover"]) drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add("over"); });
  for (const ev of ["dragleave", "drop"]) drop.addEventListener(ev, () => drop.classList.remove("over"));
  drop.addEventListener("drop", (e) => { e.preventDefault(); send([...e.dataTransfer.files]); });
  const logos = h("div", { class: "logos" }, ...(b.logos || []).map((l) => tile(l.file, l.label, l.on)), drop);

  // "Add colour": a dashed tile like "Add files". It makes a new swatch: name it, then click it to pick the colour.
  const added = [];
  const addTile = h("button", { class: "swatch add-swatch", type: "button" }, icons.plus(), h("span", {}, "Add colour"));
  const swatches = h("div", { class: "swatches" }, ...(b.colors || []).map(swatch), addTile);
  addTile.addEventListener("click", () => {
    const c = { name: "", hex: "#7f7f7f", role: "" };
    added.push(c);
    const picker = h("input", { type: "color", value: c.hex, "aria-label": "Pick the new colour" });
    const chip = h("label", { class: "chip-colour", title: "Click to pick a colour", style: { background: c.hex } }, picker, h("span", { class: "pick", "aria-hidden": "true" }, icons.edit()));
    const hex = h("input", { class: "input mono", value: c.hex, "aria-label": "New colour code", spellcheck: "false" });
    const name = h("input", { class: "name-input", placeholder: "Name", "aria-label": "Colour name" });
    const role = h("input", { class: "role-input", placeholder: "What it's for", "aria-label": "What the colour is for" });
    const remove = h("button", { class: "tool remove", type: "button", title: "Remove", "aria-label": "Remove this colour" }, icons.trash());
    const card = h("div", { class: "swatch new" }, chip, h("div", { class: "meta" }, h("div", { class: "row spread", style: { gap: ".25rem" } }, name, remove), hex, role));
    picker.addEventListener("input", () => { c.hex = hex.value = picker.value; chip.style.background = c.hex; });
    hex.addEventListener("input", () => { const v = hex.value.trim(); c.hex = v; if (CSS.supports("color", v)) chip.style.background = v; if (/^#[0-9a-f]{6}$/i.test(v)) picker.value = v; });
    name.addEventListener("input", () => (c.name = name.value.trim()));
    role.addEventListener("input", () => (c.role = role.value.trim()));
    remove.addEventListener("click", () => { added.splice(added.indexOf(c), 1); card.remove(); });
    addTile.before(card);
    name.focus();
  });

  const decide = async (decision) => {
    const general = $("#general").value;
    try {
      await submit({ decision, edits, notes, general, uploads, addedColors: added.filter((c) => c.hex), removedColors: (b.colors || []).filter((c) => removed.has(c.name)).map((c) => ({ name: c.name, hex: c.hex })), removedItems: [...removedItems.keys()], brand: b.slug || b.name });
      sentScreen(decision === "approve" ? "Brand approved" : "Changes sent", decision === "approve" ? "Claude moves on to the story." : "Claude fixes the brand and shows it to you again.");
    } catch (e) { fail(e); }
  };

  app.replaceChildren(
    bar(h("span", { class: "type-label" }, "Brand review"), h("span", { class: "name" }, b.name || "")),
    h("main", { class: "page" },
      h("div", { class: "head" },
        h("h1", { class: "type-display" }, b.name || "Brand"),
        h("p", { class: "type-lead" }, b.proposed
          ? "There was no website or guideline to read, so Claude proposed this from your idea. Change anything, or add your own logo below."
          : "Is this the brand? Fix anything that's off, or add a note to any section."),
        b.source?.length ? h("p", { class: "hint" }, `From ${[].concat(b.source).join(", ")}`) : null),
      section("colours", "Colours", h("p", { class: "hint" }, "Click a colour to pick a new one, or type its code."), swatches),
      b.fonts?.length ? section("type", "Type", ...b.fonts.map(specimen), scale) : null,
      section("logo", "Logo and files", logos),
      (b.patterns?.length || b.gradients != null || b.radius) ? section("patterns", "Shapes and patterns", items([
        ...(b.radius != null ? [`Corners: ${b.radius}`] : []),
        ...(b.gradients != null ? [b.gradients ? "Gradients are part of the brand" : "Flat colour only, no gradients"] : []),
        ...(b.patterns || []),
      ], "pattern")) : null,
      b.motion?.length ? section("motion", "Motion", items(b.motion, "motion")) : null,
      b.voice ? section("voice", "Voice",
        b.voice.tone ? h("p", { class: "type-quote" }, b.voice.tone) : null,
        b.voice.samples?.length ? items(b.voice.samples.map((s) => `“${s}”`), "voice sample") : null,
        b.voice.use?.length ? h("div", { class: "field" }, h("span", { class: "field-label" }, "Words they use"), words(b.voice.use)) : null,
        b.voice.avoid?.length ? h("div", { class: "field" }, h("span", { class: "field-label" }, "Words they avoid"), words(b.voice.avoid, true)) : null,
      ) : null,
      b.rules ? section("rules", "Rules", items([...(b.rules.do || []), ...(b.rules.dont || []).map((x) => `Never: ${x}`)], "rule")) : null,
    ),
    h("footer", { class: "actions" },
      h("div", { class: "grow" }, addNote("Add a note for Claude", h("textarea", { id: "general", class: "textarea", rows: 2, placeholder: "Anything else Claude should know" }))),
      h("div", { class: "row" },
        h("button", { class: "btn", type: "button", onclick: () => decide("changes") }, "Send changes"),
        h("button", { class: "btn primary", type: "button", onclick: () => decide("approve") }, "Approve brand")),
    ),
  );
} catch (e) { fail(e); }
