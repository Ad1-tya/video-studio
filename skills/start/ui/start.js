// The one-shot `start` page: the brief, or pick up a project. The studio page uses the same form (page-brief.js).
import { h, getData, submit, bar, sentScreen, fail, $ } from "./common.js";
import { buildBrief } from "./page-brief.js";

const STEPS = ["Brief", "Brand & direction", "Script", "Preview", "Feedback", "Final"];

try {
  const data = await getData();
  const b = buildBrief(data, {
    projects: data.projects,
    onSend: async (brief) => {
      try { await submit({ action: "new", brief }); sentScreen("Sent to Claude", "Next, Claude checks the brand and brings you the script to approve."); }
      catch (e) { fail(e); }
    },
    onContinue: async (p) => { await submit({ action: "continue", project: p.slug }); sentScreen("Sent to Claude", `Picking up ${p.title}.`); },
  });
  $("#app").replaceChildren(
    bar(h("span", { class: "type-label" }, "New video"), h("span", { class: "name" }, data.root)),
    h("main", { class: "page" },
      h("div", { class: "start" },
        h("ol", { class: "steps", "aria-label": "Steps" }, ...STEPS.map((s, i) => h("li", { class: i === 0 ? "on" : "", "aria-current": i === 0 ? "step" : null }, h("span", {}, s)))),
        b.el)));
  b.focus();
} catch (e) { fail(e); }
