import { h, getData, submit, bar, sentScreen, fail, chips, $ } from "./common.js";

const STEPS = ["Brief", "Brand", "Story and script", "Music and look", "Build", "Review", "Your feedback"];

try {
  const data = await getData();
  const app = $("#app");

  const what = h("textarea", { class: "textarea big", rows: 3, placeholder: "An idea, or a link to the product" });
  const brandSel = h("select", { class: "input" },
    h("option", { value: "" }, data.brands.length ? "Choose a brand" : "No brands yet"),
    ...data.brands.map((b) => h("option", { value: b.slug }, `${b.name}${b.status === "approved" || b.status === "kit" ? "" : " (draft)"}`)),
    h("option", { value: "__new" }, "New brand"),
  );
  const brandSrc = h("input", { class: "input", placeholder: "Website, PDF or brand guideline path" });
  const brandNew = h("div", { class: "field", hidden: true }, brandSrc);
  brandSel.addEventListener("change", () => (brandNew.hidden = brandSel.value !== "__new"));
  if (!data.brands.length) { brandSel.value = "__new"; brandNew.hidden = false; }

  const type = chips([["launch", "Launch"], ["feature", "Feature"], ["explainer", "Explainer"], ["reel", "Reel"], ["talking-head", "Talking head"], ["testimonial", "Testimonial"], ["teaser", "Teaser"]]);
  const ratio = chips([["16x9", "16:9"], ["9x16", "9:16"], ["4x5", "4:5"]], { multi: true, value: ["16x9"] });
  const length = chips([["15", "15 s"], ["30", "30 s"], ["45", "45 s"], ["60", "60 s"]], { value: "30" });
  const voice = chips([["voiceover", "Voiceover"], ["text", "On-screen text"], ["footage", "My footage"]], { value: "voiceover" });
  const footage = h("input", { class: "input", placeholder: "Footage folder" });
  const refs = h("input", { class: "input", placeholder: "Reference videos or sites" });
  const slug = h("input", { class: "input", placeholder: "project-name" });
  what.addEventListener("input", () => {
    if (slug.dataset.touched) return;
    const s = what.value.replace(/https?:\/\/(www\.)?/, "").split(/[\s/.]+/).filter(Boolean).slice(0, 3).join("-").toLowerCase().replace(/[^a-z0-9-]/g, "");
    slug.value = s;
  });
  slug.addEventListener("input", () => (slug.dataset.touched = "1"));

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
      type: type.get(), ratios: ratio.get(), length_s: Number(length.get()) || null, voice: voice.get(),
      footage: footage.value.trim(), references: refs.value.trim(),
    };
    try {
      await submit({ action: "new", brief });
      sentScreen("Sent to Claude", "Claude starts with the brand, then brings you the story and script to approve.");
    } catch (e) { go.disabled = false; fail(e); }
  });

  const field = (label, ...kids) => h("div", { class: "field" }, h("span", { class: "type-label" }, label), ...kids);

  app.replaceChildren(
    bar(h("span", { class: "type-label" }, data.root)),
    h("main", { class: "page" },
      h("div", { class: "grid-2" },
        h("aside", {}, h("ol", { class: "steps" }, ...STEPS.map((s, i) => h("li", { class: i === 0 ? "on" : "" }, s)))),
        h("div", { class: "stack", style: { "--gap": "2.5rem" } },
          h("h1", { class: "type-display" }, "What are we making?"),
          what,
          field("Brand", brandSel, brandNew),
          field("Type", type),
          field("Format", ratio),
          field("Length", length),
          field("Sound", voice),
          field("Footage", footage),
          field("References", refs),
          field("Project", slug),
          h("div", { class: "row" }, go),
          data.projects.length ? h("hr") : null,
          data.projects.length ? h("div", { class: "stack", style: { "--gap": "1rem" } },
            h("h2", { class: "type-h3" }, "Continue"),
            h("div", { class: "list" }, ...data.projects.map((p) => h("button", {
              type: "button",
              onclick: async () => { await submit({ action: "continue", project: p.slug }); sentScreen("Sent to Claude", `Picking up ${p.title}.`); },
            }, h("span", {}, p.title), h("span", { class: "type-label" }, p.stage)))),
          ) : null,
        ),
      ),
    ),
  );
  what.focus();
} catch (e) { fail(e); }
