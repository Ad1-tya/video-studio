{
  const raw = JSON.parse(document.getElementById("raw").textContent);
  const arts = [...document.querySelectorAll("main article")];
  const links = [...document.querySelectorAll(".side a")];
  const toc = document.getElementById("toc");
  const tl = document.querySelector(".tl");

  const sizePlayhead = () => {
    if (!tl) return;
    const lane = tl.querySelector(".lane");
    tl.style.setProperty("--w", (lane ? lane.clientWidth : 500) + "px");
  };
  const ro = new ResizeObserver(sizePlayhead);
  if (tl) ro.observe(tl);

  const show = () => {
    let id = decodeURIComponent(location.hash.slice(1));
    let anchor = null;
    if (!document.getElementById("p-" + id)) {
      const inPage = id && document.querySelector("article:not([hidden]) [id='" + CSS.escape(id) + "']");
      if (inPage) { anchor = inPage; id = inPage.closest("article").dataset.id; }
      else id = "index";
    }
    arts.forEach((a) => (a.hidden = a.dataset.id !== id));
    links.forEach((a) => (a.dataset.id === id ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")));
    const art = document.getElementById("p-" + id);
    const hs = [...art.querySelectorAll("h2[id]")];
    toc.innerHTML = hs.length ? "<p>On this page</p>" + hs.map((h) => `<a href="#${h.id}">${h.textContent.replace(/[<>&]/g, "")}</a>`).join("") : "";
    document.title = (id === "index" ? "Overview" : art.querySelector("h1").textContent) + " · video-studio";
    document.body.classList.remove("nav");
    document.querySelector(".menu").setAttribute("aria-expanded", "false");
    if (anchor) anchor.scrollIntoView(); else window.scrollTo(0, 0);
    sizePlayhead();
  };

  // in-page anchors (#when, #step-02) shouldn't swap pages
  document.addEventListener("click", async (e) => {
    const a = e.target.closest("a[href^='#']");
    if (a) {
      const t = a.getAttribute("href").slice(1);
      const target = document.querySelector("article:not([hidden]) [id='" + CSS.escape(t) + "']");
      if (target && !document.getElementById("p-" + t)) {
        e.preventDefault();
        target.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
        document.querySelectorAll(".tclip").forEach((c) => c.classList.toggle("on", c === a));
        return;
      }
    }
    const b = e.target.closest(".copy,.copypage");
    if (!b) return;
    const text = b.classList.contains("copy") ? b.dataset.copy : raw[b.dataset.page];
    try {
      await navigator.clipboard.writeText(text);
      const old = b.textContent;
      b.textContent = "Copied";
      b.classList.add("ok");
      setTimeout(() => { b.textContent = old; b.classList.remove("ok"); }, 1400);
    } catch { b.textContent = "Select and copy"; }
  });

  document.querySelector(".menu").addEventListener("click", (e) => {
    const open = document.body.classList.toggle("nav");
    e.currentTarget.setAttribute("aria-expanded", String(open));
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") document.body.classList.remove("nav"); });
  document.addEventListener("click", (e) => {
    if (document.body.classList.contains("nav") && !e.target.closest(".side,.menu")) document.body.classList.remove("nav");
  });

  window.addEventListener("hashchange", show);
  show();
}
