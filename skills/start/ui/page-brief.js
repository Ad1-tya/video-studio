// Page 1, the brief. Used by the studio page (serve) and the one-shot `start` page.
import { h, chips, chipsCustom, field, icons, quiet } from "./common.js";

/**
 * buildBrief(data, { onSend, onChat, readOnly, answer, projects, onContinue })
 * data: { brands: [{slug,name,status}], brief? } — brief pre-fills the fields (read-only view of a sent brief).
 */
export function buildBrief(data, opts = {}) {
  const prev = opts.answer?.brief || data.brief || {};
  const brands = data.brands || [];
  const what = h("textarea", { class: "textarea big", rows: 3, placeholder: "A 30 second launch video for https://your-product.com", "aria-label": "The video" }, prev.what || "");
  const brandSel = h("select", { class: "input", "aria-label": "Brand" },
    ...brands.map((b) => h("option", { value: b.slug }, `${b.name}${b.status === "approved" || b.status === "kit" ? "" : " (draft)"}`)),
    h("option", { value: "__new" }, "A new brand"));
  const brandSrc = h("input", { class: "input", placeholder: "https://your-site.com, or a path to a PDF or brand guideline", "aria-label": "Where Claude can find the brand", value: prev.brand_source || "" });
  const brandNew = field("Where can Claude find the brand?", brandSrc, { hint: "Claude reads the colours, fonts, logo and voice from it, then shows you what it found." });
  const syncBrand = () => (brandNew.hidden = brandSel.value !== "__new");
  brandSel.addEventListener("change", syncBrand);
  brandSel.value = prev.brand && brands.some((b) => b.slug === prev.brand) ? prev.brand : brands.length ? brands[0].slug : "__new";
  if (prev.brand_source) brandSel.value = "__new";
  syncBrand();

  const type = chips([["launch", "Launch"], ["feature", "Feature"], ["explainer", "Explainer"], ["reel", "Reel"], ["talking-head", "Talking head"], ["testimonial", "Testimonial"], ["teaser", "Teaser"]], { value: prev.type || "" });
  const ratio = chipsCustom([["16x9", "16:9 wide"], ["9x16", "9:16 vertical"], ["4x5", "4:5 feed"], ["1x1", "1:1 square"]], { multi: true, value: prev.ratios || ["16x9"], placeholder: "e.g. 1200×628" });
  const length = chipsCustom([["15", "15 s"], ["30", "30 s"], ["45", "45 s"], ["60", "60 s"]], { value: prev.length || "30", placeholder: "e.g. 90 s" });
  // Music + text is the default. Captions only make sense when someone speaks (a voiceover or their own footage).
  const voice = chips([["text", "Music + text"], ["voiceover", "Voiceover"], ["footage", "My own footage"]], { value: prev.voice || "text" });
  const voiceHint = h("p", { class: "hint", hidden: true }, "A voiceover needs a voice tool, such as the ElevenLabs connector. Claude checks before recording.");
  const captions = chips([["yes", "Captions"], ["no", "No captions"]], { value: prev.captions === false ? "no" : "yes" });
  const captionsField = field("Captions", captions);
  const syncVoice = () => { voiceHint.hidden = voice.get() !== "voiceover"; captionsField.hidden = !["voiceover", "footage"].includes(voice.get()); };
  voice.addEventListener("click", syncVoice);
  syncVoice();
  const footage = h("input", { class: "input", placeholder: "Assets/interviews", "aria-label": "Footage folder", value: prev.footage || "" });
  const refs = h("input", { class: "input", placeholder: "Links to videos you like", "aria-label": "References", value: [].concat(prev.references || []).join(", ") });
  const slug = h("input", { class: "input", placeholder: "launch-film", "aria-label": "Project folder name" });
  what.addEventListener("input", () => {
    if (slug.dataset.touched) return;
    slug.value = what.value.replace(/https?:\/\/(www\.)?/, "").split(/[\s/.]+/).filter(Boolean).slice(0, 3).join("-").toLowerCase().replace(/[^a-z0-9-]/g, "");
  });
  slug.addEventListener("input", () => (slug.dataset.touched = "1"));
  // A length in the text ("25 second", "30s", "1 min") picks the Length, until the user picks one themselves.
  const fromBrief = h("span", { class: "from-brief", hidden: true }, "From your brief");
  let lengthTouched = !!prev.length;
  length.addEventListener("click", () => { lengthTouched = true; fromBrief.hidden = true; });
  const syncLength = () => {
    if (lengthTouched) return;
    const s = lengthIn(what.value);
    if (s) { length.set(String(s)); fromBrief.hidden = false; }
    else if (!fromBrief.hidden) { length.set("30"); fromBrief.hidden = true; }
  };
  what.addEventListener("input", syncLength);

  const hasMore = prev.footage || prev.references;
  const more = h("div", { class: "group", hidden: !hasMore },
    field("Footage folder", footage, { opt: true }),
    field("References", refs, { opt: true }),
    opts.projects ? field("Project folder name", slug, { opt: true }) : null);
  const toggle = h("button", { class: "add", type: "button", "aria-expanded": "false", hidden: !!hasMore }, icons.plus(), opts.projects ? "Add footage, references or a project name" : "Add footage or references");
  toggle.addEventListener("click", () => { more.hidden = false; toggle.hidden = true; footage.focus(); });

  const go = h("button", { class: "btn primary", type: "button" }, "Start");
  go.addEventListener("click", async () => {
    if (!what.value.trim()) { what.focus(); return; }
    go.disabled = true;
    const lengthV = length.get();
    const v = voice.get();
    const brief = {
      title: what.value.trim().split("\n")[0].slice(0, 80),
      slug: slug.value.trim(),
      what: what.value.trim(),
      brand: brandSel.value === "__new" ? "" : brandSel.value,
      brand_source: brandSel.value === "__new" ? brandSrc.value.trim() : "",
      type: type.get(), ratios: ratio.get(), length: lengthV, length_s: Number(String(lengthV).match(/\d+/)?.[0]) || null,
      voice: v, captions: ["voiceover", "footage"].includes(v) ? captions.get() !== "no" : false,
      footage: footage.value.trim(), references: refs.value.trim(),
    };
    try { await opts.onSend(brief); } catch (e) { go.disabled = false; throw e; }
  });

  const form = h("div", { class: "form" },
    field("The video", what, { hint: "An idea or a link. Say who it's for if it matters." }),
    field("Brand", [brandSel]),
    brandNew,
    field("Type", type),
    field("Format", ratio, { hint: "Pick more than one to get each version." }),
    field(["Length", fromBrief], length),
    field("Sound", [voice, voiceHint]),
    captionsField,
    h("div", {}, toggle),
    more,
    opts.readOnly ? null : h("div", { class: "row page-actions" }, go, opts.onChat ? quiet("Use chat instead", opts.onChat) : null),
    opts.projects?.length ? h("div", { class: "field", style: { marginTop: "1.5rem" } },
      h("h2", { class: "type-h3" }, "Or continue a project"),
      h("div", { class: "list" }, ...opts.projects.map((p) => h("button", { type: "button", onclick: () => opts.onContinue(p) },
        h("span", {}, p.title), h("span", { class: "type-label" }, p.stage))))) : null);
  if (opts.readOnly) for (const el of form.querySelectorAll("input, textarea, select, button")) el.disabled = true;
  return {
    el: h("div", {},
      h("div", { class: "head" },
        h("h1", { class: "type-display" }, "What are we making?"),
        h("p", { class: "type-lead" }, "You'll approve the brand and the script before anything is built.")),
      form),
    focus: () => what.focus(),
  };
}

/** Seconds named in a brief: "25 second", "30s", "45 sec", "1 min", "1.5 minutes", "90-second". */
export function lengthIn(text) {
  const t = String(text || "").toLowerCase();
  const m = t.match(/(\d+(?:\.\d+)?)\s*-?\s*(minutes?|mins?|m)\b/);
  if (m) return Math.round(Number(m[1]) * 60);
  const s = t.match(/(\d+(?:\.\d+)?)\s*-?\s*(seconds?|secs?|s)\b/);
  return s ? Math.round(Number(s[1])) : null;
}

/** The studio page's brief step. */
export function mountBrief(el, ctx) {
  const render = () => {
    const b = buildBrief({ brands: ctx.snap.brands || [], brief: ctx.snap.brief }, {
      readOnly: ctx.readOnly,
      answer: ctx.snap.answers?.brief,
      onSend: async (brief) => { await ctx.send("brief", { brief }); },
      onChat: () => ctx.useChat("brief"),
    });
    el.replaceChildren(h("div", { class: "page narrow" }, b.el));
    if (!ctx.readOnly) b.focus();
  };
  render();
  return { update() {}, destroy() {} };
}
