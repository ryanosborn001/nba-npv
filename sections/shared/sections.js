// On a player's page the section links go to the same player, where he has a page in that section. Light or dark follows across pages already open or got ready.
addEventListener("pagereveal", e => e.viewTransition && e.viewTransition.ready.catch(() => {}));
(() => {
  const root = document.documentElement, at = root.dataset.section, has = Object.fromEntries(Object.entries(window.NPVIDS || {}).map(([k, L]) => [k, new Set(L)])), links = [...document.querySelectorAll(".sections a")], home = new Map(links.map(a => [a, a.getAttribute("href")]));
  const aim = () => { const m = location.hash.match(/^#\/player\/([^/?]+)/), id = m && m[1]; links.forEach(a => { const k = a.dataset.k; a.setAttribute("href", home.get(a) + (id && k !== at && has[k]?.has(id) ? "player/" + id : "")); }); };
  addEventListener("hashchange", aim); aim();
  const theme = () => { let t; try { t = localStorage.getItem("npv-theme"); } catch { } if (t && t !== root.dataset.theme) document.querySelector("#theme, #mode")?.click(); }; addEventListener("pageshow", theme); document.addEventListener("prerenderingchange", theme);
})();

// the line under the page menu slides to the page you are on, as it does in Season
(() => {
  const nav = document.querySelector(".topbar .nav"); if (!nav || document.documentElement.dataset.section === "season" || nav.querySelector(".nav-ink")) return; const line = nav.appendChild(Object.assign(document.createElement("i"), { className: "nav-ink" })); let on = null; nav.style.position = "relative";
  const put = () => { const a = nav.querySelector("[aria-current]"); if (!a) { line.style.opacity = 0; on = null; return; } line.style.transition = on ? "" : "none"; line.style.opacity = 1; line.style.width = a.offsetWidth + "px"; line.style.transform = `translateX(${a.offsetLeft}px)`; on = a; };
  new MutationObserver(put).observe(nav, { subtree: true, attributes: true, attributeFilter: ["aria-current"] }); put(); document.fonts?.ready.then(put); new ResizeObserver(put).observe(nav);
})();
