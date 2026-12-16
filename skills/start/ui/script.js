import { h, getData, submit, bar, sentScreen, fail, fmt, fileUrl, $ } from "./common.js";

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

  const editable = (beat, field, cls) => {
    const el = h("div", { class: cls, contenteditable: "plaintext-only", spellcheck: "true", "data-field": field }, beat[field] || "");
    if (headFont && field === "onScreen") el.style.fontFamily = `"${headFont}", var(--font-sans)`;
    el.addEventListener("input", () => {
      const v = el.innerText.trim();
      const key = `beat ${beat.id} ${field === "onScreen" ? "on-screen" : "voice"}`;
      if (v === (beat[field] || "").trim()) { edits.delete(key); el.classList.remove("changed"); }
      else { edits.set(key, { where: key, from: beat[field] || "", to: v, beat: beat.id, field }); el.classList.add("changed"); }
    });
    return el;
  };

  const beatRow = (b) => {
    const note = h("textarea", { class: "textarea", rows: 1, placeholder: "Note on this beat", hidden: true });
    note.addEventListener("input", () => (notes[`beat ${b.id}`] = note.value));
    const toggle = h("button", { class: "btn small note-toggle", type: "button", onclick: () => { note.hidden = !note.hidden; if (!note.hidden) note.focus(); } }, "Note");
    return h("article", { class: "beat" },
      h("div", { class: "time" }, h("div", {}, `${fmt(b.start, false)}–${fmt(b.end, false)}`), h("div", { class: "type-label" }, `Beat ${b.id}`)),
      h("div", { class: "stack", style: { "--gap": ".5rem" } },
        h("span", { class: "type-label" }, "On screen"),
        editable(b, "onScreen", "onscreen"),
        b.visual ? h("div", { class: "visual" }, b.visual) : null),
      h("div", { class: "stack", style: { "--gap": ".5rem" } },
        h("span", { class: "type-label" }, "Voice"),
        editable(b, "voice", "voice"),
        b.sound ? h("div", { class: "visual" }, b.sound) : null,
        toggle, note),
    );
  };

  const total = s.beats?.length ? s.beats[s.beats.length - 1].end : 0;
  const decide = async (decision) => {
    try {
      await submit({ decision, edits: [...edits.values()], notes, general: $("#general").value, project: s.project });
      sentScreen(decision === "approve" ? "Script approved" : "Changes sent", decision === "approve" ? "Claude moves on to music and the build." : "Claude rewrites and brings it back.");
    } catch (e) { fail(e); }
  };

  app.replaceChildren(
    bar(h("span", { class: "type-label" }, "Script review"), h("span", { class: "name" }, s.title || s.project || "")),
    h("main", { class: "page" },
      h("div", { class: "stack", style: { "--gap": "1rem", marginBottom: "3rem" } },
        h("h1", { class: "type-display" }, s.title || "Script"),
        h("p", { class: "type-label" }, [s.direction, s.ratio?.replace("x", ":"), `${Math.round(total)} s`, brand?.name].filter(Boolean).join("  ·  ")),
        s.logline ? h("p", { class: "type-quote" }, s.logline) : null),
      brand?.colors?.length ? h("div", { class: "row", style: { marginBottom: "2rem", gap: ".5rem" } },
        ...brand.colors.slice(0, 8).map((c) => h("span", { title: `${c.name} ${c.hex}`, style: { width: "1.5rem", height: "1.5rem", borderRadius: "999px", background: c.hex, border: "1px solid var(--border)" } }))) : null,
      ...(s.beats || []).map(beatRow),
    ),
    h("footer", { class: "actions" },
      h("textarea", { id: "general", class: "textarea", rows: 1, placeholder: "Anything else" }),
      h("div", { class: "row" },
        h("button", { class: "btn", type: "button", onclick: () => decide("changes") }, "Send changes"),
        h("button", { class: "btn primary", type: "button", onclick: () => decide("approve") }, "Approve script")),
    ),
  );
} catch (e) { fail(e); }
