import { h, getData, submit, bar, sentScreen, fail, fmt, fileUrl, addNote, icons, $ } from "./common.js";

try {
  const { script: s, brand, brandDir } = await getData();
  const app = $("#app");
  const notes = {};
  const edits = new Map();

  for (const f of brand?.fonts || []) {
    if (f.css) document.head.append(h("link", { rel: "stylesheet", href: f.css }));
    else if (f.file && brandDir) {
      const st = h("style");
      st.textContent = `@font-face{font-family:"${f.family}";src:url("${fileUrl(`${brandDir}/${f.file}`)}");font-weight:${(f.weights || [400]).join(" ")};}`;
      document.head.append(st);
    }
  }
  const headFont = brand?.fonts?.[0]?.family;

  // On-screen text and voice are boxes you can type in; what's seen and heard sits under them as plain text.
  const editable = (beat, field, cls, empty) => {
    const el = h("div", { class: `editable ${cls}`, contenteditable: "plaintext-only", spellcheck: "true", role: "textbox", "aria-label": `Beat ${beat.id} ${field === "onScreen" ? "on-screen text" : "voice"}`, "data-empty": empty }, beat[field] || "");
    if (headFont && field === "onScreen") el.style.fontFamily = `"${headFont}", var(--font-sans)`;
    el.addEventListener("input", () => {
      const v = el.innerText.trim();
      const mirror = document.querySelector(`[data-flow="${beat.id}-${field}"]`);
      if (mirror) mirror.textContent = v || (field === "voice" ? "" : "No text on screen");
      const key = `beat ${beat.id} ${field === "onScreen" ? "on-screen" : "voice"}`;
      if (v === (beat[field] || "").trim()) { edits.delete(key); el.classList.remove("changed"); }
      else { edits.set(key, { where: key, from: beat[field] || "", to: v, beat: beat.id, field }); el.classList.add("changed"); }
    });
    return el;
  };

  const beatRow = (b) => {
    const note = h("textarea", { class: "textarea", rows: 2, placeholder: "What should change in this beat?" });
    note.addEventListener("input", () => (notes[`beat ${b.id}`] = note.value));
    return h("article", { class: "beat" },
      h("div", { class: "time" }, h("span", { class: "type-label" }, `Beat ${b.id}`), h("span", {}, `${fmt(b.start, false)}–${fmt(b.end, false)}`)),
      h("div", { class: "col" },
        h("span", { class: "field-label" }, "On screen"),
        editable(b, "onScreen", "onscreen", "No text on screen"),
        b.visual ? h("div", { class: "visual" }, b.visual) : null),
      h("div", { class: "col" },
        h("span", { class: "field-label" }, "Voice"),
        editable(b, "voice", "voice", "No voice"),
        b.sound ? h("div", { class: "visual" }, `Sound: ${b.sound}`) : null),
      h("div", { class: "note-row" }, addNote("Add a note", note)),
    );
  };

  const beatsBox = h("div", { class: "beats", hidden: true }, ...(s.beats || []).map(beatRow));
  const openBtn = h("button", { class: "add", type: "button", "aria-expanded": "false" }, icons.plus(), "Edit beat by beat");
  openBtn.addEventListener("click", () => {
    const open = beatsBox.hidden;
    beatsBox.hidden = !open;
    openBtn.setAttribute("aria-expanded", String(open));
    openBtn.replaceChildren(open ? icons.minus() : icons.plus(), open ? "Hide beat by beat" : "Edit beat by beat");
  });
  const beatsSection = h("section", { class: "section" }, openBtn, beatsBox);

  const total = s.beats?.length ? s.beats[s.beats.length - 1].end : 0;
  const decide = async (decision) => {
    try {
      await submit({ decision, edits: [...edits.values()], notes, general: $("#general").value, project: s.project });
      sentScreen(decision === "approve" ? "Script approved" : "Changes sent", decision === "approve" ? "Claude moves on to music and the build." : "Claude rewrites it and shows it to you again.");
    } catch (e) { fail(e); }
  };

  app.replaceChildren(
    bar(h("span", { class: "type-label" }, "Script review"), h("span", { class: "name" }, s.title || s.project || "")),
    h("main", { class: "page" },
      h("div", { class: "head" },
        h("h1", { class: "type-display" }, s.title || "Script"),
        h("p", { class: "type-lead" }, "Read it through. If a line needs changing, edit it beat by beat below, then approve."),
        h("div", { class: "row", style: { flexWrap: "wrap", gap: ".75rem 1.25rem" } },
          h("span", { class: "hint" }, [s.direction, s.ratio?.replace("x", ":"), `${Math.round(total)} s`, brand?.name].filter(Boolean).join(" · ")),
          brand?.colors?.length ? h("span", { class: "swatch-dots", title: brand.name }, ...brand.colors.slice(0, 8).map((c) => h("span", { title: `${c.name} ${c.hex}`, style: { background: c.hex } }))) : null),
        s.logline ? h("p", { class: "type-quote" }, s.logline) : null),
      // The story first, read top to bottom as it plays. Editing lives under "Beat by beat".
      h("section", { class: "section" },
        h("h2", { class: "type-h3" }, "The story"),
        h("ol", { class: "flow" }, ...(s.beats || []).map((b) => h("li", {},
          h("span", { class: "flow-time" }, fmt(b.start, false)),
          h("div", { class: "flow-lines" },
            h("p", { class: "flow-screen", "data-flow": `${b.id}-onScreen`, style: headFont ? { fontFamily: `"${headFont}", var(--font-sans)` } : {} }, b.onScreen || "No text on screen"),
            h("p", { class: "flow-voice", "data-flow": `${b.id}-voice` }, b.voice || ""),
          ))))),
      beatsSection,
    ),
    h("footer", { class: "actions" },
      h("div", { class: "grow" }, addNote("Add a note for Claude", h("textarea", { id: "general", class: "textarea", rows: 2, placeholder: "Anything else Claude should know" }))),
      h("div", { class: "row" },
        h("button", { class: "btn", type: "button", onclick: () => decide("changes") }, "Send changes"),
        h("button", { class: "btn primary", type: "button", onclick: () => decide("approve") }, "Approve script")),
    ),
  );
} catch (e) { fail(e); }
