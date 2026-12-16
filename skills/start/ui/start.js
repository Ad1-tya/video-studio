import { h, getData, submit, bar, sentScreen, fail, chips, chipsCustom, field, icons, $ } from "./common.js";

const STEPS = ["Brief", "Brand", "Story and script", "Music and look", "Build", "Review", "Your notes"];

try {
  const data = await getData();
  const app = $("#app");

  const what = h("textarea", { class: "textarea big", rows: 3, placeholder: "A 30 second launch video for https://your-product.com" });
  const brandSel = h("select", { class: "input" },
    ...data.brands.map((b) => h("option", { value: b.slug }, `${b.name}${b.status === "approved" || b.status === "kit" ? "" : " (draft)"}`)),
    h("option", { value: "__new" }, "A new brand"),
  );
  const brandSrc = h("input", { class: "input", placeholder: "https://your-site.com, or a path to a PDF or brand guideline" });
  const brandNew = field("Where can Claude find the brand?", brandSrc, { hint: "Claude reads the colours, fonts, logo and voice from it, then shows you what it found." });
  const syncBrand = () => (brandNew.hidden = brandSel.value !== "__new");
  brandSel.addEventListener("change", syncBrand);
  if (!data.brands.length) brandSel.value = "__new";
  syncBrand();

  const type = chips([["launch", "Launch"], ["feature", "Feature"], ["explainer", "Explainer"], ["reel", "Reel"], ["talking-head", "Talking head"], ["testimonial", "Testimonial"], ["teaser", "Teaser"]]);
  const ratio = chipsCustom([["16x9", "16:9 wide"], ["9x16", "9:16 vertical"], ["4x5", "4:5 feed"], ["1x1", "1:1 square"]], { multi: true, value: ["16x9"], placeholder: "e.g. 1200×628" });
  const length = chipsCustom([["15", "15 s"], ["30", "30 s"], ["45", "45 s"], ["60", "60 s"]], { value: "30", placeholder: "e.g. 90 s" });
  // On-screen text is the default: a voiceover needs a voice tool (such as the ElevenLabs connector) that not everyone has.
  const voice = chips([["text", "On-screen text only"], ["voiceover", "Voiceover"], ["footage", "My own footage"]], { value: "text" });
  const voiceHint = h("p", { class: "hint", hidden: true }, "A voiceover needs a voice tool, such as the ElevenLabs connector. Claude checks before recording.");
  voice.addEventListener("click", () => (voiceHint.hidden = voice.get() !== "voiceover"));
  const footage = h("input", { class: "input", placeholder: "Assets/interviews" });
  const refs = h("input", { class: "input", placeholder: "Links to videos you like" });
  const slug = h("input", { class: "input", placeholder: "launch-film" });
  what.addEventListener("input", () => {
    if (slug.dataset.touched) return;
    slug.value = what.value.replace(/https?:\/\/(www\.)?/, "").split(/[\s/.]+/).filter(Boolean).slice(0, 3).join("-").toLowerCase().replace(/[^a-z0-9-]/g, "");
  });
  slug.addEventListener("input", () => (slug.dataset.touched = "1"));

  const more = h("div", { class: "group", hidden: true },
    field("Footage folder", footage, { opt: true }),
    field("References", refs, { opt: true }),
    field("Project folder name", slug, { opt: true }));
  const toggle = h("button", { class: "add", type: "button", "aria-expanded": "false" }, icons.plus(), "Add footage, references or a project name");
  toggle.addEventListener("click", () => {
    more.hidden = false;
    toggle.hidden = true;
    footage.focus();
  });

  const go = h("button", { class: "btn primary", type: "button" }, "Start");
  go.addEventListener("click", async () => {
    if (!what.value.trim()) { what.focus(); return; }
    go.disabled = true;
    const brief = {
      title: what.value.trim().split("\n")[0].slice(0, 80),
      slug: slug.value.trim(),
      what: what.value.trim(),
      brand: brandSel.value === "__new" ? "" : brandSel.value,
      brand_source: brandSel.value === "__new" ? brandSrc.value.trim() : "",
      type: type.get(), ratios: ratio.get(), length: length.get(), voice: voice.get(),
      footage: footage.value.trim(), references: refs.value.trim(),
    };
    try {
      await submit({ action: "new", brief });
      sentScreen("Sent to Claude", "Next, Claude checks the brand and brings you the script to approve.");
    } catch (e) { go.disabled = false; fail(e); }
  });

  app.replaceChildren(
    bar(h("span", { class: "type-label" }, "New video"), h("span", { class: "name" }, data.root)),
    h("main", { class: "page" },
      h("div", { class: "start" },
        h("ol", { class: "steps", "aria-label": "Steps" }, ...STEPS.map((s, i) => h("li", { class: i === 0 ? "on" : "", "aria-current": i === 0 ? "step" : null }, h("span", {}, s)))),
        h("div", {},
          h("div", { class: "head" },
            h("h1", { class: "type-display" }, "What are we making?"),
            h("p", { class: "type-lead" }, "You'll approve the brand and the script before anything is built.")),
          h("div", { class: "form" },
            field("The video", what, { hint: "An idea or a link. Say who it's for if it matters." }),
            field("Brand", [brandSel]),
            brandNew,
            field("Type", type),
            field("Format", ratio, { hint: "Pick more than one to get each version." }),
            field("Length", length),
            field("Sound", [voice, voiceHint]),
            h("div", {}, toggle),
            more,
            h("div", { class: "row" }, go),
            data.projects.length ? h("div", { class: "field", style: { marginTop: "1.5rem" } },
              h("h2", { class: "type-h3" }, "Or continue a project"),
              h("div", { class: "list" }, ...data.projects.map((p) => h("button", {
                type: "button",
                onclick: async () => { await submit({ action: "continue", project: p.slug }); sentScreen("Sent to Claude", `Picking up ${p.title}.`); },
              }, h("span", {}, p.title), h("span", { class: "type-label" }, p.stage))))) : null,
          ),
        ),
      ),
    ),
  );
  what.focus();
} catch (e) { fail(e); }
