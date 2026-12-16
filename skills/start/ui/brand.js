import { h, getData, submit, bar, sentScreen, fail, fileUrl, $ } from "./common.js";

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

  const noteBox = (key) => {
    const t = h("textarea", { class: "textarea", rows: 1, placeholder: "Anything wrong here?" });
    t.addEventListener("input", () => (notes[key] = t.value));
    return h("div", { class: "note" }, t);
  };
  const section = (key, title, ...body) => h("section", { class: "stack", style: { "--gap": "1rem" } },
    h("div", { class: "section-head" }, h("h2", { class: "type-h3" }, title)), ...body, noteBox(key), h("hr"));

  const swatch = (c, i) => {
    const chip = h("div", { class: "chip-colour", style: { background: c.hex } });
    const hex = h("input", { class: "input mono", value: c.hex, "aria-label": `${c.name} hex` });
    hex.addEventListener("change", () => {
      const v = hex.value.trim();
      chip.style.background = v;
      const e = edits.find((x) => x.where === `colour ${c.name}`);
      if (e) e.to = v; else edits.push({ where: `colour ${c.name}`, from: c.hex, to: v, index: i });
    });
    return h("div", { class: "swatch" }, chip, h("div", { class: "meta" }, h("span", {}, c.name), hex, c.role ? h("span", { class: "type-label" }, c.role) : null));
  };

  const specimen = (f) => h("div", { class: "specimen" },
    h("div", { class: "row spread" }, h("span", {}, f.family), h("span", { class: "type-label" }, [f.role, (f.weights || []).join(" / ")].filter(Boolean).join("  ·  "))),
    h("div", { class: "big", style: { fontFamily: `"${f.family}", var(--font-sans)`, fontWeight: (f.weights || [400])[0], letterSpacing: f.tracking ?? "normal", textTransform: f.case === "upper" ? "uppercase" : "none" } }, b.sample_headline || b.name || "The quick brown fox"),
    h("div", { style: { fontFamily: `"${f.family}", var(--font-sans)` } }, "ABCDEFGHIJKLMNOPQRSTUVWXYZ abcdefghijklmnopqrstuvwxyz 0123456789"),
  );

  const scale = (b.type_scale || []).length ? h("div", { class: "list" }, ...b.type_scale.map((s) => {
    const f = (b.fonts || []).find((x) => x.role === s.font || x.family === s.font) || (b.fonts || [])[0] || {};
    return h("div", {},
      h("span", { style: { fontFamily: `"${f.family}", var(--font-sans)`, fontSize: `${Math.min(s.size, 72)}px`, fontWeight: s.weight || 400, lineHeight: 1.15, letterSpacing: s.tracking != null ? `${s.tracking}em` : "normal" } }, s.name),
      h("span", { class: "type-label mono" }, `${s.size}px · ${s.weight || 400}${s.tracking != null ? ` · ${s.tracking}em` : ""}`));
  })) : null;

  const items = (arr) => h("ul", { class: "bullets" }, ...arr.map((x) => h("li", {}, typeof x === "string" ? x : x.text, x.image ? h("img", { src: inBrand(x.image), style: { display: "block", maxWidth: "100%", marginTop: ".75rem", borderRadius: "4px" } }) : null)));

  const decide = async (decision) => {
    const general = $("#general").value;
    try {
      await submit({ decision, edits, notes, general, brand: b.slug || b.name });
      sentScreen(decision === "approve" ? "Brand approved" : "Changes sent", decision === "approve" ? "Claude locks it in and moves on to the story." : "Claude updates the brand and brings it back.");
    } catch (e) { fail(e); }
  };

  app.replaceChildren(
    bar(h("span", { class: "type-label" }, "Brand review"), h("span", { class: "name" }, b.name || "")),
    h("main", { class: "page" },
      h("div", { class: "stack", style: { "--gap": "1rem", marginBottom: "4rem" } },
        h("h1", { class: "type-display" }, b.name || "Brand"),
        b.source?.length ? h("p", { class: "type-label" }, [].concat(b.source).join("  ·  ")) : null),
      b.colors?.length ? section("colours", "Colours", h("div", { class: "swatches" }, ...b.colors.map(swatch))) : null,
      b.fonts?.length ? section("type", "Type", ...b.fonts.map(specimen), scale) : null,
      b.logos?.length ? section("logo", "Logo", h("div", { class: "logos" }, ...b.logos.flatMap((l) => [
        h("figure", { class: `logo-tile ${l.on === "dark" ? "dark" : "light"}`, style: { margin: 0 } }, h("img", { src: inBrand(l.file), alt: l.label || "logo" })),
      ]))) : null,
      (b.patterns?.length || b.gradients != null || b.radius) ? section("patterns", "Shapes and patterns", items([
        ...(b.radius != null ? [`Corner radius ${b.radius}`] : []),
        ...(b.gradients != null ? [b.gradients ? "Gradients are part of the brand" : "No gradients: flat colour only"] : []),
        ...(b.patterns || []),
      ])) : null,
      b.motion?.length ? section("motion", "Motion", items(b.motion)) : null,
      b.voice ? section("voice", "Voice",
        b.voice.tone ? h("p", { class: "type-quote" }, b.voice.tone) : null,
        b.voice.samples?.length ? items(b.voice.samples.map((s) => `“${s}”`)) : null,
        b.voice.use?.length ? h("p", {}, h("span", { class: "type-label" }, "Use  "), b.voice.use.join(", ")) : null,
        b.voice.avoid?.length ? h("p", {}, h("span", { class: "type-label" }, "Avoid  "), b.voice.avoid.join(", ")) : null,
      ) : null,
      b.rules ? section("rules", "Rules", items([...(b.rules.do || []), ...(b.rules.dont || []).map((x) => `Never: ${x}`)])) : null,
    ),
    h("footer", { class: "actions" },
      h("textarea", { id: "general", class: "textarea", rows: 1, placeholder: "Anything else" }),
      h("div", { class: "row" },
        h("button", { class: "btn", type: "button", onclick: () => decide("changes") }, "Send changes"),
        h("button", { class: "btn primary", type: "button", onclick: () => decide("approve") }, "Approve brand")),
    ),
  );
} catch (e) { fail(e); }
