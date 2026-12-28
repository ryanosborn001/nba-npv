/* NPV dashboard: players, player profiles, on/off, about. Data: window.NPV (data.js). */
(function () {
  "use strict";
  const D = window.NPV, M = D.meta;
  const app = document.getElementById("app");
  const phone = window.matchMedia("(max-width: 760px)");
  D.players.forEach(p => { p.off = p.oe + p.op; p.def = p.de + p.dp; p.off_g = p.oe_g + p.op_g; p.def_g = p.de_g + p.dp_g; });
  let SEAS = null;   // every finished season, once seasonsLoad() is done
  const byId = Object.fromEntries(D.players.map(p => [p.id, p]));
  const teamOf = Object.fromEntries(D.teams.map(t => [t.tm, t]));
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const sg = (v, d = 1) => { if (v == null || isNaN(v)) return "–"; const r = +Number(v).toFixed(d); return (r > 0 ? "+" : r < 0 ? "−" : "") + Math.abs(r).toFixed(d); };
  const sgb = v => sg(v).replace(/^[+−]/, c => `<i class="sg">${c}</i>`);   // the same for the big numbers, with room after the sign
  const cls = (v, d = 1) => { const r = +Number(v).toFixed(d); return r > 0 ? "pos" : r < 0 ? "neg" : ""; };   // coloured by the number shown, so every −0.1 is red
  const money = v => (v < 0 ? "−" : "") + "$" + (Math.abs(v) / 1e6).toFixed(1) + "M";
  const fold = t => String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  // names as typed into a search: no accents, apostrophes or full stops, so "oneal" finds O'Neal; every word typed must be in the name
  const plain = t => fold(t).replace(/['’‘.]/g, "").replace(/-/g, " ");
  const named = typed => { const ws = plain(typed).split(/\s+/).filter(Boolean); return name => { const n = plain(name); return ws.every(w => n.includes(w)); }; };
  const ordinal = r => r + (r % 100 >= 11 && r % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][r % 10] || "th");
  const teamHref = tm => (teamOf[tm] && teamOf[tm].oe != null ? "#/team/" : "#/onoff/") + tm;   // this season's team page, or On/Off if today's team numbers are missing
  const teamName = tm => { const t = teamOf[tm]; return t ? t.city + " " + t.name : tm; };
  const fmtDate = s => { const d = new Date(s + "T12:00:00"); return isNaN(d) ? s : d.toLocaleDateString("en-AU", { day: "numeric", month: "short" }); };
  const pool500 = () => D.players.filter(x => x.poss >= 500);
  const N500 = pool500().length;

  // ---------------- motion. Everything still works, without movement, for anyone who has asked their device for less of it
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)"), EASE = "cubic-bezier(.16, 1, .3, 1)";
  const move = (el, frames, ms, delay = 0) => { if (el && el.animate && !calm.matches) return el.animate(frames, { duration: Math.min(ms, 260), delay, easing: EASE, fill: "backwards" }); };   // short on purpose, and only ever on top of a page that is already there
  // anything that travels across the screen: starts gently, slows gently, and lands exactly where the real thing sits
  const GLIDE = "cubic-bezier(.35, 0, .1, 1)", travelTo = (el, frames, ms) => { if (el && el.animate && !calm.matches) return el.animate(frames, { duration: ms, easing: GLIDE, fill: "backwards" }); };
  const settle = (els, step = 10, from = 0) => [...els].forEach((el, i) => move(el, [{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }], 260, from + Math.min(i, 5) * step));
  const onScreen = r => r.bottom > 0 && r.top < window.innerHeight && r.width > 0;
  // redraw a list and let everything glide from where it was to where it is now; newcomers fade up
  function glide(find, draw) {
    const was = new Map(); if (!calm.matches) find().forEach((el, k) => { const b = el.getBoundingClientRect(); if (onScreen(b)) was.set(k, b); });
    draw(); if (calm.matches) return;
    let n = 0; const go = [];
    find().forEach((el, k) => { const b = el.getBoundingClientRect(); if (onScreen(b)) go.push([el, was.get(k), b]); });      // measure everything first, then move
    go.forEach(([el, a, b]) => {
      if (!a) { move(el, [{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }], 220, Math.min(n++, 10) * 8); return; }
      const x = a.left - b.left, y = a.top - b.top; if (Math.abs(x) + Math.abs(y) < 1) return;
      el.classList.add("gliding"); el.style.zIndex = y > 0 ? 2 : 1;
      const m = travelTo(el, [{ transform: `translate(${x}px, ${y}px)` }, { transform: "none" }], 280); if (m) m.onfinish = m.oncancel = () => { el.classList.remove("gliding"); el.style.zIndex = ""; };
    });
  }

  // ---------------- small building blocks
  const CHEV = `<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 3.5 5 6.5 8 3.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const CHECK = `<svg class="ck" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 6.2 5 8.6 9.5 3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const LENS = `<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="5.2" stroke="currentColor" stroke-width="1.5" fill="none"/><path d="M11 11l3.6 3.6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`;
  const RO = cl => `<svg class="${cl}" viewBox="0 0 249 161" aria-hidden="true"><use href="#ro"/></svg>`;
  // a label with an explanation: dotted underline, shown on hover, focus or tap
  const tl = (l, t) => t ? `<span class="tl" tabindex="0" data-tip="${esc(t)}" aria-description="${esc(t)}">${l}</span>` : l;
  // logos a team has dropped: the last season each was worn, oldest first (files: logos/<team>-<season>.webp). Made by scripts/build_logos.py
  const WORN = {ATL:[2007,2015,2020],BKN:[2012,2024],CHA:[2012,2014],CLE:[2010,2017,2022],DAL:[2017],DEN:[2008,2018],DET:[2005,2017],GSW:[2010,2019],HOU:[2019],IND:[2017],LAC:[2010,2015,2024],MEM:[2004,2018],MIL:[2006,2015],MIN:[2008,2017,2026],NOP:[2008,2013,2023],OKC:[2008],ORL:[2010,2025],PHI:[2009,2015],PHX:[2013,2023],POR:[2017],SAS:[2017],SAC:[2016],TOR:[2008,2015,2020],UTA:[2010,2016,2022,2025],WAS:[2011,2015]};
  const badge = o => "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect y="25" width="120" height="70" rx="14" fill="${o[5]}"/><text x="60" y="73" fill="#fff" font-family="Arial,sans-serif" font-size="38" font-weight="700" text-anchor="middle">${o[3]}</text></svg>`);   // no picture of an old logo: the team's letters on its colour
  const logo = (tm, v, y) => { const o = y && y < 2004 && once(tm, y); if (o) return o[6] === "today" ? crest(tm, v) : o[6] || badge(o); const w = y && (WORN[tm] || []).find(w => y <= w); return w ? `logos/${tm}-${w}.webp` : crest(tm, v); };
  const crest = (tm, v) => `https://a.espncdn.com/combiner/i?img=/i/teamlogos/nba/${v}/${({ GSW: "gs", NOP: "no", NYK: "ny", SAS: "sa", UTA: "utah", WAS: "wsh" })[tm] || tm.toLowerCase()}.png&h=120&w=120`;
  // players ESPN has no headshot of: a 600 x 436 picture in site/, or the NBA's own
  const OWN = { "5106708": "photo-5106708.webp", "4997530": "https://cdn.nba.com/headshots/nba/latest/1040x760/1631215.png" };
  // older players: scripts/build_photos.py puts three lists in seasons.js. photos: the NBA's number, where ESPN has no headshot. bare: no headshot
  // anywhere, so initials. dated: the NBA's headshots in one team's shirt, by season
  const face0 = (id, w) => { const q = OWN[id] || SEAS && SEAS.photos[id]; return typeof q === "string" ? q : q ? `https://cdn.nba.com/headshots/nba/latest/${w ? "260x190" : "1040x760"}/${q}.png`
    : w ? `https://a.espncdn.com/combiner/i?img=/i/headshots/nba/players/full/${id}.png&w=${w}&h=${Math.round(w * .727)}` : `https://a.espncdn.com/i/headshots/nba/players/full/${id}.png`; };   // small copies load far faster
  const NBAT = Object.fromEntries("ATL BOS CLE NOP CHI DAL DEN GSW HOU LAC LAL MIA MIL MIN BKN NYK ORL IND PHI PHX POR SAC SAS OKC TOR UTA MEM WAS DET CHA".split(" ").map((t, i) => [t, 1610612737 + i])), worn = {};
  const dated = id => worn[id] || !SEAS ? worn[id] || [] : worn[id] = (([n, ...t]) => !n ? [] : t.flatMap(x => x.slice(3).split(",").flatMap(q => { const [ys, hd] = q.split(":"), [a, b = a] = ys.split("-").map(Number); return Array.from({ length: b - a + 1 }, (_, i) => ({ n, tm: x.slice(0, 3), y: 2000 + a + i, h: parseInt(hd[i], 36) })); })))((SEAS.dated[id] || "").split(" "));
  // the picture for a player in a season: [address, how far to move it so every head sits at the same height]. In that team's shirt if there is one
  // (the nearest season he wore it), otherwise his usual photo. "" = no picture
  const picks = {}, HEAD = window.NPVHEADS || {}, lift = h => `--y:${(h == null || isNaN(h) ? -3 : h < 1 ? 0 : Math.max(-13, 7 - 1.13 * h)).toFixed(1)}%`;   // h = the top of his head in the photo, in % (measured by scripts/build_heads.py)
  function pic(id, y, tm, w) {
    const bare = SEAS && SEAS.bare.has(id) && !OWN[id], usual = () => [face0(id, w), lift(parseInt(HEAD[id], 36))];
    if (!y || y === NOW || !SEAS) return bare ? ["", ""] : usual();
    const k = id + y + tm; let x = picks[k];
    if (x === undefined) { const D = dated(id), near = xs => xs.reduce((a, b) => !a || Math.abs(b.y - y) < Math.abs(a.y - y) ? b : a, null); x = picks[k] = !once(tm, y) && near(D.filter(d => d.tm === tm)) || (bare ? near(D) : null); }
    return x ? [`https://cdn.nba.com/headshots/nba/${NBAT[x.tm]}/${x.y - 1}/${w ? "260x190" : "1040x760"}/${x.n}.png`, lift(x.h)] : bare ? ["", ""] : usual();
  }
  const hs = (id, y, tm) => pic(id, y, tm)[0], hsm = (id, w, y, tm) => pic(id, y, tm, w)[0];
  // Photos and logos are fetched ahead of time and held here, so a page that needs one can show it in its first frame.
  // want(url) asks for one now; later(urls) lines them up in the background, a few at a time. small(id) is the list-size photo.
  const kept = new Map(), queue = []; let busy = 0;
  const want = u => { let im = kept.get(u); if (!im) { im = new Image(); im.decoding = "sync"; im.src = u; kept.set(u, im); } return im; };
  const ready = u => { const im = kept.get(u); return !!im && im.complete && im.naturalWidth > 0; };
  function pump() {
    while (busy < 8 && queue.length) {
      const u = queue.shift(); if (kept.has(u)) continue;
      const im = want(u), next = () => { busy--; pump(); }; busy++; im.addEventListener("load", next, { once: true }); im.addEventListener("error", next, { once: true });
    }
  }
  const thrifty = () => { const c = navigator.connection; return !!c && (c.saveData || /2g|3g/.test(c.effectiveType || "")); };   // slow or metered: only fetch what's on screen
  const later = us => { if (!thrifty()) { queue.push(...us); pump(); } };
  const small = (id, y, tm) => hsm(id, 144, y, tm);
  // no picture: his initials on his team's colour
  const tint = (tm, y) => { const c = tm && teamOf[tm] ? (once(tm, y) || [])[5] || teamOf[tm].color : "#5b6b86"; return c === "#000000" ? "#2a3142" : c; };
  const inits = n => n.replace(/ (jr\.?|sr\.?|i{2,3}|iv|v)$/i, "").split(/[ -]/).map(w => w[0]).filter((c, i, a) => i === 0 || i === a.length - 1).join("").toUpperCase();
  const ini = (n, tm, y) => `<b class="ini" style="background-color:${tint(tm, y)}" aria-hidden="true">${esc(inits(n))}</b>`;
  window.NPVnone = im => { const h = im.parentElement; im.remove(); if (h && !h.querySelector("img, .ini")) { h.insertAdjacentHTML("beforeend", ini(h.dataset.n || "", h.dataset.tm, +h.dataset.y || 0)); } };
  const tagOf = (n, tm, y) => `data-n="${esc(n)}" data-tm="${tm || ""}" data-y="${y || ""}"`;   // kept on the frame in case the picture fails
  const av = (p, lg, wait) => { const [u, c] = pic(p.id, p.y, p.tm, 144); return `<span class="av${lg ? " lg" : ""}" ${tagOf(p.name, p.tm, p.y)}>${u ? `<img src="${u}" style="${c}" alt="" decoding="sync"${wait ? ` loading="lazy"` : ""} onerror="NPVnone(this)">` : ini(p.name, p.tm, p.y)}</span>`; };
  // a bigger photo: until it has arrived the small one stands in, so the space is never blank
  const photo = (id, w, n, tm, y, alt = "") => { const [u, c] = pic(id, y, tm, w), s = small(id, y, tm); return !u ? ini(n, tm, y) : `${ready(u) || s === u ? "" : `<img class="lo" src="${s}" style="${c}" alt="" decoding="sync" onerror="NPVnone(this)">`}<img src="${u}" style="${c}" alt="${esc(alt)}" decoding="sync" onload="NPVphoto(this)" onerror="NPVnone(this)">`; };
  window.NPVphoto = im => { const b = im.previousElementSibling; if (!b) return; const m = move(im, [{ opacity: 0 }, { opacity: 1 }], 160); if (m) m.onfinish = () => b.remove(); else b.remove(); };
  const ARW = `<svg class="arw" width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9h12M10 4l5 5-5 5"/></svg>`;

  const TIP = {
    npv: "Net Possession Value: points he adds per 100 possessions compared with a league-average player. The sum of the four factors.",
    oe: "O-Eff: points per scoring opportunity. How many more points his team scores per shot chance with him on court, adjusted for teammates and opponents.",
    op: "O-Poss: scoring opportunities per possession. How many more chances his team gets with him on court (fewer turnovers, more offensive rebounds), in points.",
    de: "D-Eff: opponent points per scoring opportunity. How many fewer points the opponent scores per shot chance with him on court.",
    dp: "D-Poss: opponent scoring opportunities per possession. How many fewer chances the opponent gets with him on court (forced turnovers, defensive rebounds), in points.",
    off: "Offence: O-Eff + O-Poss.",
    def: "Defence: D-Eff + D-Poss.",
    g: "Games played.",
    ppg: "Possessions he’s on court for a game, garbage time removed.",
    poss: "Possessions he’s been on court for this season, garbage time removed.",
    ts: "True shooting: scoring efficiency with twos, threes and free throws all counted. Points ÷ (2 × (shots + 0.44 × free throws)).",
    sal: "His salary this season.",
    val: "What his season is worth: the minimum salary plus his wins over replacement (projected to 82 games) at what the league pays per win. No upper or lower limit.",
    sur: "Value of his season minus his salary. Positive: outperforming his contract."
  };
  const PARTS = [["oe", "O-Eff"], ["op", "O-Poss"], ["de", "D-Eff"], ["dp", "D-Poss"]];

  // custom dropdown: dd(id, label, [[value, text] | {grp}], current, extraClass); its handler goes in DDH[id]
  const DDH = {};
  function dd(id, label, opts, cur, extra) {
    const curOpt = opts.find(o => Array.isArray(o) && String(o[0]) === String(cur));
    return `<div class="dd ${extra || ""}" data-dd="${id}"><button type="button" class="dd-btn" aria-haspopup="listbox" aria-expanded="false">${label ? `<span class="lbl">${label}</span>` : ""}<span class="cur">${esc(curOpt ? curOpt[1] : "")}</span>${CHEV}</button>
      <div class="dd-menu" role="listbox">${opts.map(o => Array.isArray(o)
        ? `<button type="button" role="option" data-v="${esc(o[0])}" aria-selected="${String(o[0]) === String(cur)}"><span>${esc(o[1])}</span>${CHECK}</button>`
        : `<div class="grp">${esc(o.grp)}</div>`).join("")}</div></div>`;
  }
  // choose in place, without redrawing the page, so the menu closes softly
  function setDD(id, v) { const d = document.querySelector(`[data-dd="${id}"]`); if (!d) return;
    d.querySelectorAll(".dd-menu button").forEach(b => { const on = b.dataset.v === String(v); b.setAttribute("aria-selected", on); if (on) d.querySelector(".cur").textContent = b.firstElementChild.textContent; }); move(d.querySelector(".cur"), [{ opacity: 0 }, { opacity: 1 }], 260); }
  function closeDD(d) { d.classList.remove("open"); d.querySelector(".dd-btn").setAttribute("aria-expanded", "false"); }
  document.addEventListener("click", e => {
    const b = e.target.closest(".dd-btn"), o = e.target.closest(".dd-menu button");
    document.querySelectorAll(".dd.open").forEach(d => { if (!b || d !== b.parentNode) closeDD(d); });
    if (b) {
      const d = b.parentNode, open = !d.classList.contains("open");
      d.classList.toggle("open", open); b.setAttribute("aria-expanded", String(open));
      if (open && d.matches(".sgrid")) { const m = d.querySelector(".dd-menu"); m.style.setProperty("--room", Math.max(260, window.innerHeight - b.getBoundingClientRect().bottom - 24) + "px"); }   // a long list of seasons scrolls inside the screen
      if (open) { const sel = d.querySelector('[aria-selected="true"]') || d.querySelector(".dd-menu button"); if (sel) { sel.scrollIntoView({ block: "nearest" }); sel.focus({ preventScroll: true }); } }
    }
    if (o) { const d = o.closest(".dd"); closeDD(d); const h = DDH[d.dataset.dd]; if (h) h(o.dataset.v); }
  });
  document.addEventListener("keydown", e => {
    const d = e.target.closest && e.target.closest(".dd"); if (!d) return;
    const items = [...d.querySelectorAll(".dd-menu button")], i = items.indexOf(document.activeElement);
    if (e.key === "Escape") { closeDD(d); d.querySelector(".dd-btn").focus(); }
    else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!d.classList.contains("open")) { d.querySelector(".dd-btn").click(); return; }
      const n = items[Math.max(0, Math.min(items.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)))]; if (n) n.focus();
    } else if (e.key.length === 1 && d.classList.contains("open")) {
      const n = items.find(x => fold(x.textContent).startsWith(fold(e.key))); if (n) n.focus();
    }
  });

  // shared tooltip for the underlined labels
  const tipbox = document.getElementById("tipbox");
  function showTip(el) {
    tipbox.style.left = "0"; tipbox.textContent = el.dataset.tip; tipbox.classList.add("on");
    const r = el.getBoundingClientRect(), w = tipbox.offsetWidth, h = tipbox.offsetHeight;
    let y = r.top - h - 8; if (y < 64) y = r.bottom + 8;
    tipbox.style.left = Math.max(10, Math.min(window.innerWidth - w - 10, r.left + r.width / 2 - w / 2)) + "px"; tipbox.style.top = y + "px";
  }
  const hideTip = () => tipbox.classList.remove("on");
  document.addEventListener("mouseover", e => { const el = e.target.closest("[data-tip]"); if (el) showTip(el); else hideTip(); });
  document.addEventListener("focusin", e => { const el = e.target.closest("[data-tip]"); if (el) showTip(el); else hideTip(); });
  window.addEventListener("scroll", hideTip, { passive: true });

  // theme, top bar, menu
  let recolour = null;
  document.getElementById("theme").onclick = () => {
    const t = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    const flip = () => { document.documentElement.dataset.theme = t; };
    // one fade of the whole page: every element's own colour transition is off while it runs (styles.css, data-recolour)
    const root = document.documentElement, turn = recolour = {}, done = () => { if (recolour !== turn) return; delete root.dataset.recolour; if (root.dataset.vt === "theme") delete root.dataset.vt; };
    root.dataset.recolour = "";
    if (document.startViewTransition && !calm.matches) { root.dataset.vt = "theme"; const v = document.startViewTransition(flip); v.ready.catch(() => {}); v.finished.finally(done); } else { flip(); requestAnimationFrame(() => requestAnimationFrame(done)); }
    try { localStorage.setItem("npv-theme", t); } catch (e) { /* private browsing */ }
  };

  // ---------------- ranks and grades (players with 500+ possessions, against others in the same season)
  const pools = {}, poolFor = p => !p.y || p.y === NOW ? pool500() : pools[p.y] || (pools[p.y] = [...past.values()].flat().filter(x => x.y === p.y && x.poss >= 500));
  function rankBy(p, get, hi = 1) {
    if (p.poss < 500) return null;
    const v = get(p); if (v == null || isNaN(v)) return null;
    return 1 + poolFor(p).map(get).filter(x => x != null && (hi ? x > v : x < v)).length;
  }
  const rankNum = (p, k) => rankBy(p, x => x[k]);
  function grade(p, k) {
    if (p.poss < 500) return "Small sample";
    const pool = poolFor(p), pct = pool.filter(x => x[k] < p[k]).length / pool.length;
    return pct >= 0.95 ? "Elite" : pct >= 0.8 ? "Very good" : pct >= 0.6 ? "Above average" : pct >= 0.4 ? "Average" : pct >= 0.2 ? "Below average" : "Poor";
  }
  const medal = r => r === 1 ? "m-gold" : r === 2 ? "m-silver" : r === 3 ? "m-bronze" : "";
  const rankTxt = (r, p) => !r ? "Under 500 poss." : `<b>${ordinal(r)}</b> ` + (r <= 10 ? "in the league" : "of " + (p ? poolFor(p).length : N500));
  function banners() { return [].concat(M.warnings || []).map(w => `<div class="banner"><span class="ic">!</span><span>${esc(w)}</span></div>`).join(""); }
  function seg(name, opts, cur) {
    return `<div class="seg" role="group" aria-label="${name}">${opts.map(([v, l]) =>
      `<button type="button" data-seg="${name}" data-v="${v}" aria-pressed="${String(v) === String(cur)}">${l}</button>`).join("")}</div>`;
  }

  // ---------------- players
  const fresh = () => ({ sort: "npv", dir: -1, mode: "rate", team: "ALL", yr: [], pos: [], find: "", when: 0, three: false, est: false }), LISTS = { players: fresh(), peak: fresh(), playoffs: { ...fresh(), view: "best", all: false } };
  let L = LISTS.players; const peak = () => L === LISTS.peak, post = () => L === LISTS.playoffs, old = () => peak() || post();
  const MIN_POSS = 250;   // the table only lists players with this many possessions
  // past seasons: seasons.js, made by scripts/build_past_seasons.R, fetched when Peak or a profile first needs it
  const NOW = 2000 + +M.season.slice(-2), FIRST = 1974, REAL = 1997, PEAK_POSS = 2000, YEAR_POSS = 500, PEAK_POSS3 = 6000, YEAR_POSS3 = 1500, yrs3 = y => `${y - 3}–${String(y).slice(2)}`, yrs = y => `${y - 1}–${String(y).slice(2)}`, years = (a, b) => `${a - 1}–${a <= 2000 && b > 2000 ? b : String(b).slice(2)}`;   // years: from one season to a later one
  // FIRST: the first season on the site, as it’s the first with steals, blocks and offensive rebounds, which the four factors need. REAL: the first with play-by-play; before it NPV is an estimate from box scores, with no factor breakdowns or On/Off
  const est = y => !!y && y < REAL, EST = `<small class="est">estimate</small>`;
  const est3 = y => !!y && y < REAL + 2, estL = y => L.three ? est3(y) : est(y);   // three seasons in a row are real only if all three are (y = the last)
  const DOUBT = { 1997: "it’s the first season with play-by-play", 2004: "it was rated without the season before it", 2016: "the play-by-play is missing some made shots" };   // seasons to treat with more care, and why
  // seasons.js has 2003-04 onwards, early.js the seasons before (scripts/build_early_seasons.py). They download together and are used as one
  let seas = null; const seasonsLoad = () => seas || (seas = Promise.all([ooScript("seasons.js?v=2006"), ooScript("early.js?v=1974")]).then(() => { const P = window.NPVPAST, E = window.NPVEARLY;
    P.players = { ...E.players, ...P.players }; P.seasons = { ...E.seasons, ...P.seasons }; P.photos = { ...E.photos, ...P.photos }; Object.assign(HEAD, E.heads); P.bare = new Set([...P.bare, ...E.bare]); P.then = Object.fromEntries(Object.entries(E.teams).map(([t, xs]) => [t, xs.map(o => [t, ...o])])); SEAS = P; }).catch(e => { seas = null; throw e; }));
  const threeLoad = () => ooScript("three.js?v=1976");   // three.js: three seasons rated together, made by scripts/build_three.py
  const postLoad = () => ooScript("playoffs.js?v=2005");   // playoffs.js: every playoff run and career since 1997, real from 1997 and estimated from 1974, made by scripts/build_playoffs.py
  // teams under the name they had that season: [team today, first and last season, short name, full name, colour]
  const ONCE = [["OKC", 0, 2008, "SEA", "Seattle SuperSonics", "#00653a"], ["BKN", 0, 2012, "NJN", "New Jersey Nets", "#002a60"], ["NOP", 2006, 2007, "NOK", "New Orleans/Oklahoma City Hornets", "#00778b"],
    ["NOP", 0, 2013, "NOH", "New Orleans Hornets", "#00778b"], ["CHA", 2005, 2014, "CHA", "Charlotte Bobcats", "#b8481a"]];
  const once = (tm, y) => y && (y < 2004 ? ((SEAS || {}).then || {})[tm] || [] : ONCE).find(o => o[0] === tm && y >= o[1] && y <= o[2]);   // before 2003-04 the list is in early.js
  const tmAb = x => (once(x.tm, x.y) || [])[3] || x.tm, tmLong = x => (once(x.tm, x.y) || [])[4] || teamName(x.tm);
  let past = null;   // id -> his finished seasons, oldest first
  function pastOf(id) {
    if (!past) { past = new Map(); for (let y = FIRST; y < NOW; y++) (SEAS.seasons[y] || []).forEach(([i, tm, g, poss, oe, op, de, dp, npv, pos]) => { const x = { y, est: est(y), id: i, tm, g, poss, oe, op, de, dp, npv, pos: pos || SEAS.players[i][1], off: oe + op, def: de + dp, ppg: poss / g, when: yrs(y) }; if (past.has(i)) past.get(i).push(x); else past.set(i, [x]); }); }
    return past.get(id) || [];
  }
  const posIn = (id, y) => { const x = pastOf(id).find(x => x.y === y); return x ? x.pos : (SEAS.players[id] || [])[1]; };   // the position he was listed at that season
  const best = xs => xs.filter(x => x.poss >= PEAK_POSS).reduce((a, x) => !a || x.npv > a.npv ? x : a, null);
  // the season a row of Peak opens: the one it shows, or the best of its three
  const seasonOf = p => !p.y ? 0 : L.three ? pastOf(p.id).filter(x => x.y > p.y - 3 && x.y <= p.y).reduce((a, x) => !a || x.npv > a.npv && x.poss >= YEAR_POSS || a.poss < YEAR_POSS ? x : a, null)?.y || 0 : p.y;
  const playerHref = p => { const y = p.runs ? 0 : seasonOf(p); return `#/player/${p.id}${y ? "/" + y : ""}`; };
  const peaks = {};   // "best": each player's best finished season with real NPV; "beste": estimates too; or one year
  const bests = e => { const k = e ? "beste" : "best"; return peaks[k] || (pastOf(""), peaks[k] = [...past].flatMap(([id, xs]) => { const x = best(e ? xs : xs.filter(x => !x.est)); return x ? [{ ...x, name: (byId[id] || { name: SEAS.players[id][0] }).name }] : []; })); };
  // the Playoffs section: the best runs, one year's playoffs, or whole careers with how far each beat what his regular season says to expect
  const VIEWS = [["best", "Peak"], ["career", "Career"], ["year", "By year"]], FIN = ["", "Round 1", "Round 2", "Conf. finals", "Finals", "Won title"], POST_POSS = 250, POST_G = 30, postRuns = y => NPVPO.runs[y] || NPVPO.old.runs[y], postYears = e => [NPVPO.runs, ...(e ? [NPVPO.old.runs] : [])].flatMap(x => Object.keys(x).map(Number)).sort((a, b) => b - a), postWhen = () => L.view === "year" ? L.when || postYears()[0] : 0;
  const whole = () => post() && L.view === "career";   // whole: one row per career
  // careers with estimates: whole careers from 1973-74 take the place of the row that starts in 1997
  let every = null; const careers = e => !e ? NPVPO.career : every || (every = (o => [...NPVPO.old.career, ...NPVPO.career.filter(x => !o.has(x[0]))])(new Set(NPVPO.old.career.map(x => x[0]))));
  function poolPost() {
    const v = L.view, w = postWhen(), key = "post" + (whole() ? "career" : v) + (v === "best" && L.all ? "all" : w) + (L.est && v !== "year" ? "est" : ""); if (peaks[key]) return peaks[key];
    const one = (id, tm, y, g, poss, oe, op, de, dp, npv, exp, more) => ({ id, tm, y, g, poss, oe, op, de, dp, npv, exp, chg: npv - exp, off: oe + op, def: de + dp, ppg: poss / g, name: (byId[id] || { name: SEAS.players[id][0] }).name, pos: posIn(id, y), when: String(y), est: est(y), ...more });
    const run = y => postRuns(y).map(([id, tm, ...x]) => one(id, tm, y, ...x.slice(0, 8), { fin: x[8] }));
    if (whole()) return peaks[key] = careers(L.est).map(([id, tm, y, n, a, b, ...x]) => one(id, tm, y, ...x, { runs: n, est: est(a), when: a === b ? String(a) : `${a}–${b}` }));
    if (w) return peaks[key] = run(w);
    const all = postYears(L.est).flatMap(run).filter(p => p.fin >= 3); if (L.all) return peaks[key] = all;
    const top = new Map(); all.forEach(p => { const b = top.get(p.id); if (!b || p.npv > b.npv) top.set(p.id, p); }); return peaks[key] = [...top.values()];
  }
  const atLeast = () => whole() ? `${POST_G}+ games` : `${least().toLocaleString()}+ possessions${post() && L.view === "best" ? ", conference finals or further" : ""}`;
  function pool() {
    if (post()) return poolPost();
    if (!peak()) return D.players;
    if (L.three) return pool3();
    const k = L.when || "best"; if (k === "best") return bests(L.est);
    if (!peaks[k]) { pastOf(""); const out = peaks[k] = [];
      past.forEach((xs, id) => { const b = byId[id], q = SEAS.players[id];
        xs.filter(a => a.y === L.when).forEach(a => out.push({ ...a, name: b ? b.name : q[0] })); }); }
    return peaks[k];
  }
  // the same for three seasons in a row (y = the last of them)
  function pool3() {
    const k = "three" + (L.when || (L.est ? "beste" : "best")); if (peaks[k]) return peaks[k];
    const top = new Map(), one = ([id, tm, g, poss, oe, op, de, dp, npv], y) => ({ y, id, tm, g, poss, oe, op, de, dp, npv, off: oe + op, def: de + dp, ppg: poss / g, when: yrs3(y), est: est3(y) });
    (L.when ? [L.when] : Object.keys(NPV3).map(Number).filter(y => L.est || !est3(y))).forEach(y => NPV3[y].forEach(r => { if (!L.when && r[3] < PEAK_POSS3) return; const b = top.get(r[0]); if (!b || r[8] > b.npv) top.set(r[0], one(r, y)); }));
    return peaks[k] = [...top.values()].map(a => { const b = byId[a.id], q = SEAS.players[a.id]; return { ...a, name: b ? b.name : q[0], pos: posIn(a.id, a.y) }; });
  }
  const least = () => post() ? POST_POSS : !peak() ? MIN_POSS : L.three ? (L.when ? YEAR_POSS3 : PEAK_POSS3) : L.when ? YEAR_POSS : PEAK_POSS;
  // per game = the per-100 rate x the possessions he plays a game / 100
  const PG = ["oe", "op", "de", "dp", "off", "def", "npv", "exp", "chg"];
  const lv = (p, k) => L.mode === "game" && PG.includes(k) && p[k] != null ? p[k] * p.ppg / 100 : p[k];
  const ledePost = () => { const per = L.mode === "game" ? "game" : "100 possessions";
    const from = L.est ? FIRST : REAL, note = L.est ? ` Playoffs before ${REAL} are estimates from box scores.` : "";
    return `Net points added per ${per} vs. the average ${L.view === "career" ? "playoff player" : "player in those playoffs"}, from playoff games only.` + { best: ` Every ${L.all ? "" : "player’s best "}run to the conference finals or further since ${from}.${note}`, year: est(postWhen()) ? ` These playoffs are an estimate from box scores, as there’s no play-by-play before ${REAL}.` : "", career: ` All of a player’s playoff games since ${from} together. Change is how much better or worse he was than his regular season form says to expect.${note}` }[L.view]; };
  const lede = () => post() ? ledePost() : `Net points added per ${L.mode === "game" ? "game" : "100 possessions"} vs. league average, by four-factor component.${peak() && L.three ? (L.when ? est3(L.when) ? ` These three seasons are an estimate from box scores, as ${L.when < REAL ? "there’s no play-by-play" : "not all of them have play-by-play"}.` : " Three seasons rated together as one sample, against everyone who played in them." : ` Every player’s best three seasons in a row since ${yrs(L.est ? FIRST : REAL)}, rated together as one sample.${L.est ? ` Any that start before ${yrs(REAL)} are estimates from box scores.` : ""}`) : peak() ? (L.when ? est(L.when) ? ` This season is an estimate from box scores, as there’s no play-by-play before ${yrs(REAL)}.` : DOUBT[L.when] ? ` This season is less certain, as ${DOUBT[L.when]}.` : "" : ` Every player’s best finished season since ${yrs(L.est ? FIRST : REAL)}.${L.est ? ` Seasons before ${yrs(REAL)} are estimates from box scores.` : ""}`) : ""}`;
  // rookies = a rook, sophomores = the knight that stands next to it; either or both can be on
  const YRS = [[1, "Rookies", `<path d="M5 3h3.2v2.3h2.2V3h3.2v2.3h2.2V3H19v5.2l-2.2 1.9v5.6l1.6 2.1H5.6l1.6-2.1v-5.6L5 8.2z"/><path d="M4 19.2h16V22H4z"/>`],
    [2, "Sophomores", `<path fill-rule="evenodd" d="M8.7 1.8 11.3 3.4C16.4 3.9 19.3 7.7 19.3 12.9c0 1.900-.3 3.500-.8 4.900H7.300c.1-3.500 4.500-4.600 4.700-7.700-1.200 1.100-2.700 1.400-4 1.700L6.300 13.900 3.900 12.500C3.900 10.300 5.500 8.500 6.500 6.600 7 5.600 7.500 4.900 8.400 4.300zM10.200 6.300a1 1 0 1 0 0 2 1 1 0 0 0 0-2z"/><path d="M4 19.2h16V22H4z"/>`]];
  const POS = [["G", "Guards"], ["F", "Forwards"], ["C", "Centres"]];
  // choosing a team: all 30 logos in one panel, and a cross on the button to go back to everyone
  const TEAMS = D.teams.slice().sort((a, b) => `${a.city} ${a.name}`.localeCompare(`${b.city} ${b.name}`));
  const mark = t => `<span class="tmk"><img class="lt" src="${logo(t.tm, "500")}" alt="" width="34" height="34"><img class="dk" src="${logo(t.tm, "500-dark")}" alt="" width="34" height="34"></span>`;
  const X = `<svg viewBox="0 0 14 14" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M3 3l8 8M11 3l-8 8"/></svg>`;
  const full = t => `${t.city} ${t.name}`;
  function pickTeam(v) { if (v === L.team) return; L.team = v; paintTeam(); fillPlayers(1); app.querySelectorAll(".pcell img").forEach(x => want(x.src)); }
  const gridTeam = () => `<div class="dd tgrid" data-dd="team"><button type="button" class="dd-btn" aria-haspopup="listbox" aria-expanded="false"><span class="cur"></span><svg class="chev" width="10" height="6" viewBox="0 0 10 6" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M1 1l4 4 4-4"/></svg></button><button type="button" class="tclear" aria-label="Back to all teams" title="Back to all teams">${X}</button>
      <div class="dd-menu" role="listbox" aria-label="Team"><button type="button" class="every" role="option" data-v="ALL">All teams</button>${TEAMS.map(t => `<button type="button" role="option" data-v="${t.tm}" aria-label="${esc(full(t))}" title="${esc(full(t))}">${mark(t)}<small>${t.tm}</small></button>`).join("")}</div></div>`;
  function paintTeam() {
    const t = teamOf[L.team];
    const d = app.querySelector(".tgrid"), c = d.querySelector(".cur"); d.classList.toggle("has", !!t); c.innerHTML = t ? mark(t) + esc(t.name) : "All teams"; move(c, [{ opacity: 0 }, { opacity: 1 }], 260);
      d.querySelectorAll(".dd-menu button").forEach(b => b.setAttribute("aria-selected", b.dataset.v === L.team));
  }
  // arrow keys inside the team and season grids
  function gridKeys(d) {
      d.addEventListener("keydown", e => { const k = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 }[e.key]; if (!k || !d.classList.contains("open")) return; const it = [...d.querySelectorAll(".dd-menu button")], i = it.indexOf(document.activeElement); if (i < 0) return;
        e.preventDefault(); e.stopPropagation(); if (!/Up|Down/.test(e.key)) return void (it[i + k] || it[i]).focus();
        const at = it.map(x => { const b = x.getBoundingClientRect(); return [b.top, b.left + b.width / 2]; }), rows = at.map(a => a[0]).filter(y => k * (y - at[i][0]) > 2), row = k > 0 ? Math.min(...rows) : Math.max(...rows);   // the nearest one in the next row
        let n = i; at.forEach((a, j) => { if (Math.abs(a[0] - row) < 2 && (n === i || Math.abs(a[1] - at[i][1]) < Math.abs(at[n][1] - at[i][1]))) n = j; }); it[n].focus(); });
  }
  // choosing a season, from the title of the Peak page
  const whenMenu = () => L.three ? Object.keys(NPV3).map(Number).sort((a, b) => b - a) : Array.from({ length: NOW - FIRST }, (_, i) => NOW - 1 - i);
  // seasons as buttons, newest first, the estimated ones under a heading of their own
  const yearBtns = (ys, say) => ys.map((y, i) => `${estL(y) && !estL(ys[i - 1]) ? `<div class="grp">Estimates</div>` : ""}<button type="button" role="option" data-v="${y}">${say(y)}</button>`).join("");
  const gridWhen = () => `<div class="dd sgrid" data-dd="when"><button type="button" class="dd-btn" aria-haspopup="listbox" aria-expanded="false"><span class="cur"></span>${CHEV}</button>
      <div class="dd-menu" role="listbox" aria-label="Season"><button type="button" class="every" role="option" data-v="0">All seasons</button>${yearBtns(whenMenu(), L.three ? yrs3 : yrs)}</div></div>`;
  function wireTeam() {
    DDH.team = pickTeam; const d = app.querySelector(".tgrid"); d.querySelector(".tclear").onclick = () => { closeDD(d); pickTeam("ALL"); d.querySelector(".dd-btn").focus({ preventScroll: true }); };
      // arrow keys follow the grid
      gridKeys(d);
    paintTeam();
  }

  function renderPeak() {
    if (SEAS) return void renderList();
    app.innerHTML = `<div class="stub">Loading…</div>`;
    return seasonsLoad().then(() => { if (cut(location.hash).p === "peak") renderList(); }, () => { if (cut(location.hash).p === "peak") app.innerHTML = `<div class="stub">Couldn’t load past seasons. Refresh to try again.</div>`; });
  }
  // the playoffs for the home page's picture: every real career since 1997
  let hp = null; const homePost = () => hp || !SEAS || !window.NPVPO ? hp : hp = { careers: NPVPO.career.map(r => ({ id: r[0], name: (byId[r[0]] || { name: SEAS.players[r[0]][0] }).name, tm: r[1], y: r[2], g: r[6], npv: r[12], when: r[4] === r[5] ? String(r[4]) : `${r[4]}–${r[5]}`, career: 1 })) };
  function renderPlayoffs() {
    if (SEAS && window.NPVPO) return void renderList();
    app.innerHTML = `<div class="stub">Loading…</div>`; const here = () => cut(location.hash).p === "playoffs";
    return Promise.all([seasonsLoad(), postLoad()]).then(() => { if (here()) renderList(); }, () => { if (here()) app.innerHTML = `<div class="stub">Couldn’t load the playoffs. Refresh to try again.</div>`; });
  }
  function headPost() {
    const w = postWhen(), say = v => v ? String(v) : "All", eb = `<button type="button" class="withest postest" aria-pressed="${!!L.est}" title="Add the playoffs from ${FIRST} to ${REAL - 1}, which are estimated from box scores">With estimates</button>`;
    return `<div class="ttl"><h1>Playoffs</h1>${L.view === "year" ? `<div class="dd sgrid" data-dd="when"><button type="button" class="dd-btn" aria-haspopup="listbox" aria-expanded="false" aria-label="Playoffs: ${say(w)}"><span class="cur">${say(w)}${est(w) ? EST : ""}</span>${CHEV}</button>
      <div class="dd-menu" role="listbox" aria-label="Year">${yearBtns(postYears(1), String)}</div></div>` : ""}</div>
      <div class="seg spans" role="group" aria-label="What to show">${VIEWS.map(([v, l]) => `<button type="button" data-view="${v}" aria-pressed="${v === L.view}">${l}</button>`).join("")}</div>${L.view === "best" ? `<div class="tog"><button type="button" class="withest allruns" aria-pressed="${!!L.all}" title="Show every run, not just each player’s best">All runs</button>${eb}</div>` : L.view === "career" ? `<div class="tog">${eb}</div>` : ""}`;
  }
  function wirePost() {
    const redo = sel => { L.when = 0; L.sort = "npv"; L.dir = -1; if (whole()) L.team = "ALL"; L.need = 0;
      renderList(); app.querySelector(sel).focus({ preventScroll: true }); app.querySelectorAll(".lede, .sgrid .cur, #pcount, .table-wrap").forEach(c => move(c, [{ opacity: 0 }, { opacity: 1 }], 220)); };
    app.querySelectorAll("[data-view]").forEach(b => b.onclick = () => { if (b.dataset.view === L.view) return; L.view = b.dataset.view; redo(`[data-view="${L.view}"]`); });
    [["allruns", "all"], ["postest", "est"]].forEach(([c, k]) => { const b = app.querySelector("." + c); if (b) b.onclick = () => { L[k] = !L[k]; b.setAttribute("aria-pressed", L[k]); const l = app.querySelector(".lede"); l.textContent = lede(); move(l, [{ opacity: .2 }, { opacity: 1 }], 320); fillPlayers(1); }; });
    const d = app.querySelector(".sgrid"); if (!d) return;
    DDH.when = v => { L.when = +v; if (L.when && L.sort === "y") { L.sort = "chg"; L.dir = -1; } const w = postWhen(), c = d.querySelector(".cur"); c.innerHTML = w + (est(w) ? EST : ""); d.querySelector(".dd-btn").setAttribute("aria-label", "Playoffs: " + w); const l = app.querySelector(".lede"); l.textContent = lede(); move(l, [{ opacity: .2 }, { opacity: 1 }], 320); d.querySelectorAll(".dd-menu button").forEach(b => b.setAttribute("aria-selected", +b.dataset.v === w)); move(c, [{ opacity: 0 }, { opacity: 1 }], 260); fillPlayers(1); d.querySelector(".dd-btn").focus({ preventScroll: true }); };
    gridKeys(d);
  }
  function renderPlayers(preset) {
    if (preset === "off" || preset === "def") { L.sort = preset; L.dir = -1; L.yr = []; }
    if (preset === "rookies") { L.yr = [1]; L.sort = "npv"; L.dir = -1; }
    if (preset) { L.pos = []; history.replaceState(null, "", "#/players"); }
    renderList();
  }
  function renderList() {
    app.innerHTML = `<div class="pg pg-players"><div class="side"><div class="page-head">${post() ? headPost() : peak() ? `<div class="ttl"><h1>Peak</h1>${gridWhen()}</div><div class="seg spans" role="group" aria-label="Seasons rated together">${[["", "1yr NPV"], ["1", "3yr NPV"]].map(([v, l]) => `<button type="button" data-span="${v}" aria-pressed="${!!v === L.three}">${l}</button>`).join("")}</div><button type="button" class="withest" aria-pressed="${L.est}" title="Add ${yrs(FIRST)} to ${yrs(REAL - 1)}, which are estimated from box scores">With estimates</button>` : "<h1>Players</h1>"}<span class="count" id="pcount"></span></div>
      <p class="lede">${lede()}</p>${!old() && M.games < 600 ? `<p class="early">Early in the season, so small gaps in NPV don’t mean much yet.</p>` : ""}
      <div class="toolbar ptools">
        <label class="field"><span class="sr-only">Filter players by name</span>${LENS}<input class="input" id="pfind" type="search" placeholder="Find a player" autocomplete="off" value="${esc(L.find)}"></label>
        <div class="seg" role="group" aria-label="Positions (pick one or more)"><button type="button" data-pos="">All</button>${POS.map(([k, l]) => `<button type="button" data-pos="${k}">${l}</button>`).join("")}</div>
        ${old() ? "" : `<div class="yrs" role="group" aria-label="Experience (pick either or both)">${YRS.map(([k, l, i]) => `<button type="button" class="yr" data-yr="${k}" aria-label="${l}" title="${l}"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${i}</svg></button>`).join("")}</div>`}
        <div class="dds">${whole() ? "" : gridTeam()}
        ${dd("view", "", [["rate", "Per 100 possessions"], ["game", "Per game"]], L.mode, "right")}</div>
      </div>
      </div><div class="main">${old() ? "" : banners()}<div class="table-wrap"><table class="players-table"><thead id="phead"></thead><tbody id="psize" aria-hidden="true"></tbody><tbody id="pbody"></tbody></table></div></div></div>`;
    DDH.view = v => { L.mode = v; setDD("view", v); const l = app.querySelector(".lede"); l.textContent = lede(); move(l, [{ opacity: .2 }, { opacity: 1 }], 320); fillPlayers(1);
      app.querySelectorAll("#pbody tr:nth-child(-n+20) .num:not(.faint)").forEach(c => move(c, [{ opacity: 0 }, { opacity: 1 }], 320)); };
    if (peak()) { const d = app.querySelector(".sgrid"), name = v => v ? (L.three ? yrs3(v) : yrs(v)) : "All seasons";
      app.querySelectorAll("[data-span]").forEach(b => { b.onclick = () => { const on = !!b.dataset.span; if (on === L.three) return;
          const go = () => { if (!peak() || !b.isConnected) return; L.three = on; L.when = 0; renderList(); const x = app.querySelector(`[data-span="${b.dataset.span}"]`); x.focus({ preventScroll: true }); app.querySelectorAll(".lede, .sgrid .cur, #pcount, .table-wrap").forEach(c => move(c, [{ opacity: 0 }, { opacity: 1 }], 220)); };
          if (on && !window.NPV3) threeLoad().then(go, () => { app.querySelector(".lede").textContent = "Couldn’t load the 3yr numbers. Click again to retry."; }); else go(); };
        if (b.dataset.span) ["pointerenter", "focus", "touchstart"].forEach(ev => b.addEventListener(ev, () => { threeLoad().catch(() => {}); }, { once: true, passive: true })); });
      const we = app.querySelector(".withest"); we.onclick = () => { L.est = !L.est; we.setAttribute("aria-pressed", L.est); const l = app.querySelector(".lede"); l.textContent = lede(); move(l, [{ opacity: .2 }, { opacity: 1 }], 320); fillPlayers(1); };
      const paint = () => { we.hidden = !!L.when; d.querySelector(".cur").innerHTML = name(L.when) + (estL(L.when) ? EST : ""); d.querySelector(".dd-btn").setAttribute("aria-label", "Season: " + name(L.when)); d.querySelectorAll(".dd-menu button").forEach(b => b.setAttribute("aria-selected", +b.dataset.v === L.when)); };
      DDH.when = v => { L.when = +v; if (L.when && L.sort === "y") { L.sort = "npv"; L.dir = -1; } paint(); move(d.querySelector(".cur"), [{ opacity: 0 }, { opacity: 1 }], 260); app.querySelector(".lede").textContent = lede(); fillPlayers(1); d.querySelector(".dd-btn").focus({ preventScroll: true }); };
      gridKeys(d); paint(); }
    // any mix of positions; none picked (or all three) is "All"
    const posBtns = [...app.querySelectorAll("[data-pos]")], paintPos = () => posBtns.forEach(b => b.setAttribute("aria-pressed", b.dataset.pos ? L.pos.includes(b.dataset.pos) : !L.pos.length));
    posBtns.forEach(b => b.onclick = () => { const k = b.dataset.pos;
      L.pos = !k ? [] : L.pos.includes(k) ? L.pos.filter(x => x !== k) : [...L.pos, k]; if (L.pos.length === POS.length) L.pos = [];
      paintPos(); fillPlayers(1); });
    paintPos();
    const yrBtns = [...app.querySelectorAll("[data-yr]")], paintYr = () => yrBtns.forEach(b => b.setAttribute("aria-pressed", L.yr.includes(+b.dataset.yr)));
    yrBtns.forEach(b => b.onclick = () => { const k = +b.dataset.yr; L.yr = L.yr.includes(k) ? L.yr.filter(x => x !== k) : [...L.yr, k]; paintYr(); fillPlayers(1); });
    paintYr();
    document.getElementById("pfind").oninput = e => { L.find = e.target.value; fillPlayers(1); };
    if (!whole()) wireTeam(); if (post()) wirePost();
    fillPlayers();
  }
  const idle = window.requestIdleCallback ? f => window.requestIdleCallback(f, { timeout: 400 }) : f => setTimeout(f, 0);
  // how many rows are needed to fill the screen where the visitor is now
  const inView = () => { const b = document.getElementById("pbody"); if (!b || window.scrollY < 200) return 0; const q = b.getBoundingClientRect(); return Math.ceil((window.innerHeight - q.top) / (q.height / b.rows.length)) + 20; };
  window.addEventListener("scroll", () => { const b = document.getElementById("pbody"); if (b && L.more) while (b.getBoundingClientRect().bottom < window.innerHeight * 4 && L.more(40)); }, { passive: true });
  const rowsNow = () => new Map([...document.querySelectorAll("#pbody tr[data-id]")].map(x => [x.dataset.key, x]));
  // moving = 1 when a filter or sort changed the list the visitor is looking at
  function fillPlayers(moving) { if (moving) L.need = inView(); if (moving) glide(rowsNow, drawPlayers); else drawPlayers(); }
  function drawPlayers() {
    const all = pool().filter(p => p.poss >= least() && (!L.yr.length || L.yr.includes(p.yr)) && (!L.pos.length || L.pos.includes(p.pos))), list = L.team === "ALL" ? all : all.filter(p => p.tm === L.team);
    const by = (k, dir) => (a, b) => { const x = lv(a, k), y = lv(b, k);
      if (typeof x === "string") return dir * x.localeCompare(y); if (x == null || y == null) return (x == null) - (y == null); return dir * (x - y); };
    // ranks are set before the team and name filters, so picking a team or searching never renumbers anyone; sorting by name or team keeps the NPV rank
    const alpha = ["name", "tm", "y", "fin"].includes(L.sort), rankOf = new Map(all.slice().sort(alpha ? by("npv", -1) : by(L.sort, L.dir)).map((p, i) => [p, i + 1]));
    const found = named(L.find), rows = list.filter(p => !L.find || found(p.name)).sort(by(L.sort, L.dir));
    const dg = L.mode === "game" ? 2 : 1;
    // on a phone the NPV columns come first, so nobody has to scroll sideways to see them
    const F4 = [["oe", "O-Eff", TIP.oe], ["op", "O-Poss", TIP.op], ["de", "D-Eff", TIP.de], ["dp", "D-Poss", TIP.dp]], TOT = [["off", "Offence", TIP.off], ["def", "Defence", TIP.def]],
      ID = [["rank", "#"], ["name", "Player"]], PL = [...(whole() ? [["runs", "Runs", `How many playoffs he has played in since ${L.est ? FIRST : REAL}.`]] : [...(peak() && !L.when || post() && !postWhen() ? [["y", post() ? "Year" : "Season"]] : []), ["tm", "Team"], ...(post() ? [["fin", "Finish", "How far his team got."]] : [])]), ["g", "G", TIP.g], ["ppg", "Poss/G", TIP.ppg]], N = [["npv", "NPV", TIP.npv]];
    const MV = whole() ? [["exp", "Expected", "What a player with his regular season form usually does over that many playoff games. It’s on the playoff scale, so it won’t match his normal NPV."], ["chg", "Change", "His playoff NPV minus Expected. Click to sort by the biggest risers, and again for the biggest fallers."]] : [];
    const cols = phone.matches ? [...ID, ...N, ...MV.slice().reverse(), ...TOT, ...F4, ...PL] : [...ID, ...PL, ...F4, ...TOT, ...N, ...MV];
    document.getElementById("phead").innerHTML = `<tr>${cols.map(([k, l, t]) => {
      if (k === "rank") return `<th class="r c-rank">#</th>`;
      const r = ["name", "tm", "y", "fin"].includes(k) ? "" : " r", sc = ["off", "def"].includes(k) ? " side-col-cell" : "";
      const aria = L.sort === k ? ` aria-sort="${L.dir < 0 ? "descending" : "ascending"}"` : "";
      const tip = L.mode === "game" && PG.includes(k) && k !== "exp" ? t + " Shown per game: the per-100 rate scaled by the possessions he plays a game." : t;
      return `<th class="sortable${r}${sc} c-${k}" data-sort="${k}"${aria}><span class="thl">${tl(l, t && tip)}<span class="arrow${L.dir < 0 ? "" : " up"}"></span></span></th>`;
    }).join("")}</tr>`;
    const CELL = {
      rank: p => `<td class="r num faint c-rank">${rankOf.get(p)}</td>`,
      name: (p, i) => `<td class="c-name"><span class="pcell">${av(p, 0, i > 24 && !ready(small(p.id, p.y, p.tm)))}<span class="nmw"><a class="plink" href="${playerHref(p)}">${esc(p.name)}</a><small>${p.runs ? p.when : p.when && !(post() ? postWhen() : L.when) ? p.when + " · " : ""}${p.runs ? "" : p.when ? `<span class="tf">${esc(tmLong(p))}</span><span class="ts">${tmAb(p)}</span>` : `<span class="tl">${esc(tmLong(p))}</span><span class="tp">${p.tm}</span>`}${p.est && !L.when ? " " + EST : ""}</small></span></span></td>`,
      y: p => `<td class="c-y num">${p.when}${p.est ? EST : ""}</td>`,
      tm: p => `<td class="c-tm">${old() ? `<a class="tmtag" href="${teamHref(p.tm)}">${tmAb(p)}</a>` : `<a class="tmtag" href="${teamHref(p.tm)}">${p.tm}</a>`}</td>`,
      fin: p => `<td class="c-tm c-fin">${FIN[p.fin]}</td>`,
      runs: p => `<td class="r num c-runs">${p.runs}${p.est ? EST : ""}</td>`, exp: p => `<td class="r num ${cls(lv(p, "exp"), dg)}">${sg(lv(p, "exp"), dg)}</td>`, chg: p => `<td class="r num ${cls(lv(p, "chg"), dg)}">${sg(lv(p, "chg"), dg)}</td>`,
      g: p => `<td class="r num">${p.g}</td>`, ppg: p => `<td class="r num">${p.ppg.toFixed(0)}</td>`,
      npv: p => `<td class="r num signed c-npv ${cls(lv(p, "npv"), dg)}">${sg(lv(p, "npv"), dg)}</td>` };
    ["oe", "op", "de", "dp"].forEach(k => { CELL[k] = p => p[k] == null ? `<td class="r num">–</td>` : `<td class="r num ${cls(lv(p, k), dg)}">${sg(lv(p, k), dg)}</td>`; });
    ["off", "def"].forEach(k => { CELL[k] = p => `<td class="r num side-col-cell ${cls(lv(p, k), dg)}">${sg(lv(p, k), dg)}</td>`; });
    const pbody = document.getElementById("pbody"), rowsOf = (a, b) => rows.slice(a, b).map((p, n) => `<tr data-id="${p.id}" data-key="${p.id}-${p.y || ""}">${cols.map(([k]) => CELL[k](p, a + n)).join("")}</tr>`).join("");
    let drawn = Math.max(Math.ceil(window.innerHeight / 60) + 3, L.need || 0); L.need = 0;   // a screenful first; the rest follows once the page has arrived
    L.more = n => { if (drawn >= rows.length || !pbody.isConnected) return false; pbody.insertAdjacentHTML("beforeend", rowsOf(drawn, drawn + n)); drawn += n; return drawn < rows.length; };
    clearTimeout(L.fill); L.fill = setTimeout(function rest() { if (root.dataset.in) return void (L.fill = setTimeout(rest, 200)); idle(() => { if (pbody.rows.length < 300 && L.more(15)) L.fill = setTimeout(rest, 40); }); }, 480);
    const pen = L.pen || (L.pen = document.createElement("canvas").getContext("2d")); pen.font = "500 16px " + getComputedStyle(document.body).fontFamily; const wide = L.wide || (L.wide = new Map()), long = f => rows.reduce((m, p) => { const s = f(p); let n = wide.get(s); if (n === undefined) wide.set(s, n = pen.measureText(s).width); return n > m[0] ? [n, p] : m; }, [0, rows[0]])[1], bare = h => h.replace(/<[^>]*>/g, "");
    const ends = (k, f) => { let a = rows[0], b = a, x = lv(a, k) ?? 0, y = x; for (const p of rows) { const v = lv(p, k) ?? 0; if (v < x) { x = v; a = p; } if (v > y) { y = v; b = p; } } const w = p => pen.measureText(bare(f(p, 0))).width; return [w(a) > w(b) ? a : b]; };
    document.getElementById("psize").innerHTML = rows.length ? `<tr>${cols.map(([k]) => { const f = CELL[k], ps = k === "name" ? [long(p => p.name), long(tmLong)] : k === "rank" ? [rows.reduce((a, p) => rankOf.get(p) > rankOf.get(a) ? p : a)] : k === "fin" ? [rows.find(p => p.fin === 3) || rows.find(p => p.fin === 5) || rows[0]] : k === "tm" || k === "y" ? [long(p => k === "y" ? p.when : old() ? tmAb(p) : p.tm)] : ends(k, f);   // a number column is as wide as its smallest or its largest number
      return f(ps[0], 0).replace(/>/, `><div>${ps[1] ? f(ps[1], 0).replace(/^<td[^>]*>|<\/td>$/g, "") : ""}`).replace(/<\/td>$/, "</div></td>"); }).join("")}</tr>` : "";
    pbody.innerHTML = rowsOf(0, drawn) ||
      `<tr><td colspan="${cols.length}" class="muted" style="padding:28px;text-align:center">No players match. The list shows ${peak() ? "seasons" : post() ? (whole() ? "careers" : "runs") : "players"} with ${atLeast()}${old() ? "" : "; use the search at the top of the page to find anyone else"}.</td></tr>`;
    const who = L.yr.length === 1 ? (L.yr[0] === 1 ? ["rookie", "rookies"] : ["sophomore", "sophomores"]) : L.yr.length ? ["rookie or sophomore", "rookies and sophomores"] : post() && L.view === "best" && L.all ? ["run", "runs"] : ["player", "players"];
    document.getElementById("pcount").textContent = `${rows.length.toLocaleString()} ${who[+(rows.length !== 1)]} · ${atLeast()}`;
    document.getElementById("pbody").onclick = e => { const tr = e.target.closest("tr[data-id]"); if (tr && !e.target.closest("a") && !String(getSelection())) location.hash = tr.querySelector(".plink").hash; };
    // pointing at a player fetches his profile photo
    document.getElementById("pbody").onpointerover = e => { const tr = e.target.closest("tr[data-id]"); if (tr) { const f = heroOf(tr.dataset.id, +tr.querySelector(".plink").hash.split("/")[3]); if (f) want(f); if (!thrifty() && byId[tr.dataset.id]) shotsLoad(byId[tr.dataset.id].tm).catch(() => {}); } };
    app.querySelectorAll("th[data-sort]").forEach(th => th.onclick = () => {
      const k = th.dataset.sort; if (L.sort === k) L.dir *= -1; else { L.sort = k; L.dir = ["name", "tm"].includes(k) ? 1 : -1; } fillPlayers(1);
    });
  }

  phone.addEventListener("change", () => { if (document.getElementById("pbody")) fillPlayers(); });

  // ---------------- player profile
  // season stats on a player's page, with percentiles among players at his position (worked out in R/18_profile.R)
  // [key, label, explanation, style]: style stats describe how he plays, so their percentile is never green or red
  const STATS = [
    ["Shooting", [["usg", "Usage", "Share of his team’s plays he finishes while on court, with a shot, free throws or a turnover.", 1], ["sm", "Shot making", "Points he scores per 100 shots above what an average player would from the same spots. Free throws not included."], ["rim_pct", "Rim FG%", "Field-goal % within 4 feet of the basket."],
      ["mid_pct", "Mid FG%", "Field-goal % on every other two, floaters and short jumpers included."], ["fg3", "3P%"], ["ft", "FT%"]]],
    ["Shot selection", [["sq", "Shot quality", "Points an average player would score per 100 shots from the spots he shoots from. The league average is about 108."], ["rim_rate", "Rim rate", "Share of his shots taken within 4 feet of the basket. Rim, mid and 3PA rate add up to 100%.", 1],
      ["mid_rate", "Mid rate", "Share of his shots that are any other two, floaters and short jumpers included.", 1], ["tpar", "3PA rate", "Share of his shots that are threes.", 1],
      ["ftr", "FT rate", "Free throws attempted per 100 shots."], ["unast", "Unast%", "Share of his made shots that nobody assisted: the ones he created himself.", 1]]],
    ["Playmaking and defence", [["ast", "AST%", "Share of teammates' made shots he assisted while on court."],
      ["tov", "TOV%", "Turnovers per 100 plays he finishes. A high percentile means few turnovers."], ["orb", "OREB%", "Share of available offensive rebounds he took while on court."], ["drb", "DREB%", "Share of available defensive rebounds he took while on court."],
      ["stl", "STL%", "Steals per 100 opponent possessions while he’s on court."], ["blk", "BLK%", "Share of opponents' twos he blocked while on court."]]]];
  // what each factor is made of (R/22_elements.R)
  const MADE = {
    oe: ["Shot quality", "Getting to the line", "Finishing at the rim", "Mid-range", "Three-point shooting", "Free-throw shooting"],
    op: ["Turnovers stolen", "Other turnovers", "Offensive rebounds"],
    de: ["Shot quality allowed", "Keeping them off the line", "Rim defence", "Mid-range defence", "Three-point defence"],
    dp: ["Steals", "Other forced turnovers", "Defensive rebounds"] };
  // percentile in the league, among the same players as the ranks (500+ possessions)
  const elPool = {};
  function elPct(p, k, i) {
    if (p.poss < 500) return null;
    const key = (p.y || NOW) + k + i, xs = elPool[key] || (elPool[key] = poolFor(p).filter(x => x.poss >= 500 && x.el && x.el[k]).map(x => x.el[k][i])), v = p.el[k][i];
    const below = xs.filter(x => x < v).length, same = xs.filter(x => x === v).length;
    return Math.min(99, Math.max(1, Math.round(100 * (below + same / 2) / xs.length)));
  }
  // round the pieces so that what's shown adds up to the factor as shown
  function tidy(xs, total) {
    const t = xs.map(x => x * 10), out = t.map(Math.floor); let left = Math.round(+total.toFixed(1) * 10) - out.reduce((a, x) => a + x, 0);
    t.map((x, i) => [x - out[i], i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (left > 0) { out[i]++; left--; } });
    return left ? xs : out.map(x => x / 10);
  }
  // past seasons: pieces/<year>.js, made by backtest/12_pieces.R
  const piecesLoad = y => ooScript(`pieces/${y}.js`).then(() => { if (piecesLoad[y]) return; piecesLoad[y] = 1; const P = NPVPIECES[y]; past.forEach(xs => xs.forEach(x => { const v = x.y === y && P[x.id]; if (v) x.el = { oe: v[0], op: v[1], de: v[2], dp: v[3] }; })); });
  const madeOf = (p, k) => { const v = tidy(p.el[k], p[k]);
    return `<div class="made-h"><span>Made up of</span><span>percentile</span></div><ul>${MADE[k].map((name, i) => { const q = elPct(p, k, i);
      return `<li><b>${name}</b><span class="${cls(v[i])}">${sg(v[i])}</span><span class="pc${q == null ? "" : q >= 75 ? " pos" : q <= 25 ? " neg" : ""}">${q == null ? "–" : q}</span></li>`; }).join("")}</ul>`; };
  // his ratings season by season, each with where it ranked that year; a click on a season opens it under Impact
  function seasonTable(rows, on) {
    const top = Math.max(6, ...rows.map(x => Math.abs(x.npv)));
    const c = (x, k) => { const q = rankNum(x, k); return `<td class="r num hv"><b class="${cls(x[k])}">${sg(x[k])}</b><small class="${medal(q)}"><span class="rk">${q ? ordinal(q) : "–"}</span></small></td>`; };
    return `<div class="table-wrap"><table class="hist"><thead><tr><th>Season</th><th>Team</th><th class="r hx">G</th><th class="r hx">Poss</th><th class="r">Offence</th><th class="r">Defence</th><th class="hb"></th><th class="r">NPV</th></tr></thead><tbody>${rows.slice().reverse().map(x => {
      const w = 50 * Math.abs(x.npv) / top;
      return `<tr class="${x.poss < 500 ? "few" : ""}${x.y === on ? " on" : ""}" data-y="${x.y}"><td class="num"><button type="button" aria-label="Show ${x.when}">${x.when}</button>${x.est ? EST : ""}</td><td><span class="tmtag">${tmAb(x)}</span></td><td class="r num hx">${x.g}</td><td class="r num hx">${Math.round(x.poss).toLocaleString()}</td>${c(x, "off")}${c(x, "def")}<td class="hb"><div><i class="${x.npv < 0 ? "dn" : "up"}" style="width:${w.toFixed(1)}%"></i></div></td>${c(x, "npv").replace("hv", "hv hn")}</tr>`; }).join("")}</tbody></table></div>`;
  }
  const histNote = rows => `Points added per 100 possessions, and where he ranked that season. Click a season to see it above.${rows.some(x => x.poss < 500) ? " Faded seasons have under 500 possessions and aren’t ranked." : ""}${rows.some(x => x.est) ? ` Seasons before ${yrs(REAL)} are estimates from box scores.` : ""}${rows[0].y === FIRST ? ` NPV starts in ${yrs(FIRST)}, so any seasons before that aren’t shown.` : ""}`;
  // his playoff runs, on every profile that has any: from playoff games only, ranked against everyone with 250+ possessions in those playoffs
  function drawRuns(id) {
    const el = document.getElementById("po"); if (!el) return; if (!window.NPVPO) return void postLoad().then(() => { if (el.isConnected) drawRuns(id); }, () => {});
    const of = (list, x, f) => 1 + list.filter(z => f(z) > f(x)).length, xs = postYears(1).flatMap(y => { const l = postRuns(y), x = l.find(r => r[0] === id); return x ? [{ y, l, x, o: 4, fin: x[10] }] : []; }), all = careers(1), k = all.find(r => r[0] === id), old = xs.some(r => est(r.y));
    if (!xs.length) return; const rows = [...(k ? [{ l: all, x: k, o: 8 }] : []), ...xs], top = Math.max(6, ...rows.map(r => Math.abs(r.x[r.o + 4])));
    el.innerHTML = sec("Playoffs", `<div class="table-wrap"><table class="hist po"><thead><tr><th>Year</th><th>Team</th><th class="hx">Finish</th><th class="r hx">G</th><th class="r hx">Poss</th><th class="r">Offence</th><th class="r">Defence</th><th class="hb"></th><th class="r">NPV</th></tr></thead><tbody>${rows.map(({ y, l, x, o, fin }) => {
      const c = (f, m = "") => { const v = f(x), q = of(l, x, f); return `<td class="r num hv${m}"><b class="${cls(v)}">${sg(v)}</b><small class="${medal(q)}"><span class="rk">${ordinal(q)}</span></small></td>`; }, v = x[o + 4];
      return `<tr${y ? "" : ` class="sum"`}><td class="num">${y || "Career"}${est(y || x[4]) ? EST : ""}${y ? `<small class="pf">${FIN[fin]}</small>` : ""}</td><td>${y ? `<span class="tmtag">${tmAb({ tm: x[1], y })}</span>` : ""}</td><td class="hx">${y ? FIN[fin] : ""}</td><td class="r num hx">${x[o - 2]}</td><td class="r num hx">${x[o - 1].toLocaleString()}</td>${c(r => r[o] + r[o + 1])}${c(r => r[o + 2] + r[o + 3])}<td class="hb"><div><i class="${v < 0 ? "dn" : "up"}" style="width:${(50 * Math.abs(v) / top).toFixed(1)}%"></i></div></td>${c(r => r[o + 4], " hn")}</tr>`; }).join("")}</tbody></table></div>`,
      `Points added per 100 possessions compared with the average player in those playoffs, from playoff games only, and where he ranked. Shows runs since ${FIRST} with 250+ possessions.${old ? ` Those before ${REAL} are estimates from box scores.` : ""}${k ? " Each year leans on his whole playoff career, because one run is only a few games." : ""}`, "wide");
  }
  const back = () => `<div class="crumbs"><a href="#/${from === "home" ? "" : from}">Back to ${from === "home" ? "home" : from === "peak" ? "Peak" : from === "playoffs" ? "Playoffs" : from === "query" ? "your query" : from.startsWith("team/") ? `the ${teamOf[from.slice(5)].name}` : "all players"}</a></div>`;
  const sec = (h, body, note = "", c = "") => `<section class="sec ${c}"><div class="sec-h"><h2>${h}</h2>${note ? `<p>${note}</p>` : ""}</div><div class="sec-b">${body}</div></section>`;
  // offence and defence with their factors, for this season or a past one
  const canOpen = p => p.y && p.y !== NOW ? p.y >= REAL : p.el && p.el.oe;   // the four factors open up to show what they're made of
  function half(p, k, l, f) {
    const rk = rankNum(p, k), open = canOpen(p);
    return `<div class="half"><div class="h-top ${medal(rk)}"><h3>${l}</h3><div class="big ${cls(p[k])}">${sgb(p[k])}</div><div class="rk">${rankTxt(rk, p)}<span>${grade(p, k)}</span></div></div>
      ${p[f[0][0]] == null ? "" : `<div class="h-f">${f.map(([kk, ll]) => { const q = rankNum(p, kk); return `<${open ? `button type="button" data-made="${kk}" aria-expanded="false" aria-controls="made-${k}"` : "div"} class="${medal(q)}"><div class="k">${open ? `<span class="tl">${ll}</span>${CHEV}` : tl(ll, TIP[kk])}</div><div class="mid ${cls(p[kk])}">${sg(p[kk])}</div><div class="rk">${rankTxt(q, p)}</div></${open ? "button" : "div"}>`; }).join("")}</div>`}${open ? `<div class="made" id="made-${k}" hidden></div>` : ""}</div>`;
  }
  const halves = p => half(p, "off", "Offence", [["oe", "O-Eff"], ["op", "O-Poss"]]) + half(p, "def", "Defence", [["de", "D-Eff"], ["dp", "D-Poss"]]);
  function wireHalves(p) {
    const old = p.y && p.y !== NOW; if (old && canOpen(p)) piecesLoad(p.y).catch(() => { /* tried again on click */ });
    app.querySelectorAll("[data-made]").forEach(b => b.onclick = () => {
      const k = b.dataset.made, box = document.getElementById(b.getAttribute("aria-controls")), on = b.getAttribute("aria-expanded") !== "true";
      b.parentNode.querySelectorAll("[data-made]").forEach(x => x.setAttribute("aria-expanded", x === b && on)); box.hidden = !on; if (!on) return;
      const show = () => { box.innerHTML = p.el ? madeOf(p, k) : "No breakdown for this season."; move(box, [{ opacity: 0, transform: "translateY(-6px)" }, { opacity: 1, transform: "none" }], 220); };
      if (p.el || !old) show(); else piecesLoad(p.y).then(() => { if (b.isConnected && b.getAttribute("aria-expanded") === "true") show(); }, () => { box.textContent = "Couldn’t load the breakdown. Click again to retry."; }); });
  }
  const IMPACT = p => p.est ? `Estimate. There’s no play-by-play before ${yrs(REAL)}, so this is worked out from box scores: points added per 100 possessions compared with a league-average player.` : "Points added per 100 possessions compared with a league-average player.";
  const gridMine = xs => `<div class="dd sgrid mine" data-dd="mine"><button type="button" class="dd-btn" aria-haspopup="listbox" aria-expanded="false"><span class="cur"></span>${CHEV}</button>
      <div class="dd-menu" role="listbox" aria-label="Season">${yearBtns(xs.map(x => x.y).reverse(), yrs)}</div></div>`;
  // per game and season stats for the season being looked at. Past seasons: stats/<year>.js, made by backtest/16_profile_past.R
  const statsLoad = y => ooScript(`stats/${y}.js`);
  let lgNow = 0; const lgTS = () => lgNow || (lgNow = (() => { let a = 0, b = 0; D.players.forEach(p => { const x = p.box, ts = p.st && p.st.ts; if (x && ts) { a += x.pts * p.g; b += x.pts * p.g / ts; } }); return a / b; })());   // the league's true shooting this season
  function statsOf(id, y) {
    if (y === NOW) { const p = byId[id]; return p && p.box && p.box.g ? { b: p.box, st: p.st, pc: p.pc, lg: lgTS() } : null; }
    const S = (window.NPVSTATS || {})[y], q = S && S.p[id]; if (!q) return null; const zip = (ks, v) => Object.fromEntries(ks.map((k, i) => [k, v[i]]));
    return { b: zip(["min", "pts", "reb", "ast", "stl", "blk", "tov"], q[0]), st: zip(S.k, q[1]), pc: q[2].some(v => v != null) ? zip(S.k, q[2]) : null, lg: S.ts, no: S.no };   // no = numbers nobody kept that season
  }
  function yearSecs(d, y, pos) {
    if (!d) return "";
    const { b, st, pc, lg, no = [] } = d, n = (v, l, tip = "", c = "") => `<span><b class="${c}">${v}</b>${tl(l, tip)}</span>`, f = v => v == null ? "–" : (+v).toFixed(1);
    const val = k => st[k] == null ? "–" : k === "sm" ? sg(st[k]) : st[k].toFixed(st[k] === 100 && k !== "sq" ? 0 : 1) + (k === "sq" ? "" : "%");
    const row = ([k, l, tip, style]) => { const q = pc && pc[k], tone = q == null || style ? "" : q >= 75 ? " pos" : q <= 25 ? " neg" : "";
      return `<div><dt>${tl(l, tip)}</dt><dd>${val(k)}</dd>${pc ? `<dd class="pc${tone}">${q == null ? "–" : q}</dd>` : ""}</div>`; };
    const has = st && st.ts != null, r = has ? st.ts - lg : 0, who = `${POSN[pos] || "players"} in ${yrs(y)}`;
    return sec("Per game", `<div class="line">${["min", "pts", "reb", "ast", "stl", "blk", "tov"].filter(k => !no.includes(k)).map(k => n(f(b[k]), k)).join("")}${has ? n(f(st.ts) + "%", "true shooting", TIP.ts + (pc && pc.ts != null ? ` Percentile among ${who}: ${pc.ts}.` : "")) + n(sg(r), "rTS", `Relative true shooting: his true shooting minus the league average that season (${lg.toFixed(1)}%). Plus is better than average.`, cls(r)) : ""}</div>`, `${yrs(y)} season.`)
      + (st ? sec("Season stats", `<div class="stcards">${STATS.map(([h, rows]) => [h, rows.filter(r => r[0] in st)]).filter(x => x[1].length).reduce((a, x) => { if (a.length === 1 && x[1].length === 1) a[0][1].push(...x[1]); else a.push(x); return a; }, []).map(([h, rows]) => `<div class="stcard"><h3>${h}${pc ? `<span>percentile</span>` : ""}</h3><dl>${rows.map(row).join("")}</dl></div>`).join("")}</div>`, `${yrs(y)} season.${pc ? ` Percentiles are against other ${who}.` : ""}`, "wide") : "");
  }
  function drawYear(id, y, pos, fade) {
    const el = document.getElementById("ofyear"); if (!el) return; el.dataset.y = y;
    const put = () => { if (!el.isConnected || +el.dataset.y !== y) return; el.innerHTML = yearSecs(statsOf(id, y), y, pos); if (fade) el.querySelectorAll(".line b, .stcard dd").forEach(c => move(c, [{ opacity: .2 }, { opacity: 1 }], 220)); };
    if (y === NOW || (window.NPVSTATS || {})[y]) put(); else statsLoad(y).then(put, () => { if (el.isConnected && +el.dataset.y === y) el.innerHTML = sec("Per game", `<p class="muted">Couldn’t load this season’s stats. Pick the season again to retry.</p>`); });
  }
  // the season menu next to Impact and the table of seasons below it, kept in step
  function wireSeasons(xs, y, id, pos) {
    const h = app.querySelector(".impact .sec-h h2"), box = app.querySelector(".impact .halves"), hist = document.getElementById("hist");
    h.insertAdjacentHTML("afterend", gridMine(xs)); const d = app.querySelector(".mine"); gridKeys(d);
    hist.innerHTML = seasonTable(xs, y); hist.closest(".sec").querySelector(".sec-h p").textContent = histNote(xs);
    const paint = () => { const x = xs.find(x => x.y === y); d.querySelector(".cur").innerHTML = x.when + (x.est ? EST : ""); d.querySelector(".dd-btn").setAttribute("aria-label", "Season: " + x.when);
      d.querySelectorAll(".dd-menu button").forEach(b => b.setAttribute("aria-selected", +b.dataset.v === y)); hist.querySelectorAll("tbody tr").forEach(r => r.classList.toggle("on", +r.dataset.y === y)); };
    const go = v => { if (+v === y) return; y = +v; const x = xs.find(x => x.y === y); box.innerHTML = halves(x); app.querySelector(".impact .sec-h p").textContent = IMPACT(x); wireHalves(x); paint(); drawYear(id, y, x.pos || pos, 1); app.querySelectorAll(".impact .big, .impact .mid, .impact .rk, .mine .cur").forEach(c => move(c, [{ opacity: .2 }, { opacity: 1 }], 220)); };
    DDH.mine = v => { go(v); d.querySelector(".dd-btn").focus({ preventScroll: true }); };
    hist.querySelectorAll("tbody tr").forEach(r => r.onclick = () => { go(r.dataset.y); const s = app.querySelector(".impact"), t = s.getBoundingClientRect().top; if (t < 60) window.scrollBy({ top: t - 80, behavior: calm.matches ? "auto" : "smooth" }); });
    paint();
  }
  // the photo at the top of his profile: this season's, or his best season's if he hasn't played
  const topOf = xs => best(xs) || xs.reduce((a, x) => x.poss > a.poss ? x : a), heroOf = (id, y) => { const at = y && pastOf(id).find(x => x.y === y); if (at) return hs(id, y, at.tm); if (byId[id]) return hs(id); const xs = SEAS ? pastOf(id) : []; return xs.length ? hs(id, topOf(xs).y, topOf(xs).tm) : ""; };
  const totOf = (x, xs) => { const r = rankNum(x, "npv"); return `<div class="tot"><div class="k">${best(xs) === x ? xs[0].y === FIRST ? "Best season shown" : "Best season" : !best(xs) && topOf(xs) === x ? "Most-played season" : "Season"}, ${x.when}</div><div class="big">${sgb(x.npv)}</div><div class="rk">NPV ${x.est ? "estimate" : "per 100 possessions"}</div>${r ? `<div class="${medal(r)}"><div class="rk">${rankTxt(r, x)}</div></div>` : ""}</div>`; };
  // someone who hasn't played this season
  function renderPast(id, y) {
    const xs = pastOf(id), q = SEAS.players[id];
    if (!xs.length) { app.innerHTML = `<div class="stub">Player not found. <a href="#/players">Back to players</a></div>`; return; }
    const top = xs.find(x => x.y === y) || topOf(xs), z = xs[xs.length - 1], oo = xs.filter(x => x.y >= REAL);
    app.innerHTML = `<div class="pg pg-player" style="${teamInk(top.tm, top.y)}"><div class="side">${back()}
        <div class="hero"><div class="shot" ${tagOf(q[0], top.tm, top.y)}>${photo(id, 0, q[0], top.tm, top.y, q[0])}</div>
          <div class="who"><h1>${esc(q[0])}</h1><p class="sub">${esc(tmLong(top))}<span>Last played ${z.when}</span></p>
            ${oo.length ? `<a class="btn" href="#/onoff/${ooKey(new Set(oo.map(x => x.tm)).size === 1 ? z.tm : "ALL", oo[0].y, z.y)}/${id}">See his On/Off</a>` : ""}</div>
          ${totOf(top, xs)}</div>
      </div><div class="main">${sec("Impact", `<div class="halves">${halves(top)}</div>`, IMPACT(top), "impact")}${sec("NPV history", `<div id="hist"></div>`, " ", "wide")}<div id="po"></div><div class="ofyear" id="ofyear"></div></div></div>`;
    wireHalves(top); wireSeasons(xs, top.y, id, q[1]); drawYear(id, top.y, top.pos); drawRuns(id);
    document.title = q[0] + " · NPV";
  }
  const POSN = { G: "guards", F: "forwards", C: "centres" };
  // the banner behind a player's photo, in his team's colour (black would disappear on the dark theme)
  const teamInk = (tm, y) => { const c = (once(tm, y) || [])[5] || teamOf[tm].color; return `--team:${c === "#000000" ? "#2a3142" : c}`; };
  function renderPlayer(id, y) {   // y: open on a past season, from Peak
    const p = byId[id];
    const here = () => location.hash.startsWith("#/player/") && location.hash.split("/")[2] === id;
    if (!p || y && y !== NOW && !SEAS) {
      if (SEAS) return void renderPast(id, y);
      app.innerHTML = `<div class="stub">Loading…</div>`;
      return seasonsLoad().then(() => { if (here()) renderPlayer(id, y); }, () => { if (here()) app.innerHTML = `<div class="stub">Couldn’t load this player. <a href="#/players">Back to players</a></div>`; });
    }
    const x = y && y !== NOW ? pastOf(id).find(x => x.y === y) : null, r = rankNum(p, "npv"), n = (v, l, t = "", c = "") => `<span><b class="${c}">${v}</b>${tl(l, t)}</span>`;
    app.innerHTML = `<div class="pg pg-player" style="${x ? teamInk(x.tm, y) : teamInk(p.tm)}"><div class="side">
        ${back()}
        <div class="hero"><div class="shot" ${x ? tagOf(p.name, x.tm, y) : tagOf(p.name, p.tm)}>${x ? photo(p.id, 0, p.name, x.tm, y, p.name) : photo(p.id, 0, p.name, p.tm, 0, p.name)}</div>
          <div class="who"><h1>${esc(p.name)}</h1><p class="sub">${x ? esc(tmLong(x)) : `<a href="${teamHref(p.tm)}">${esc(teamName(p.tm))}</a>${p.pt ? `<span>Stats with ${esc(teamName(p.pt))}</span>` : ""}`}<span>${(x || p).g} games</span><span>${Math.round((x || p).poss).toLocaleString()} possessions</span></p>
            ${r || x ? "" : `<p class="warn">Fewer than 500 possessions so far: treat with care</p>`}
            <a class="btn" href="#/onoff/${p.pt || p.tm}/${p.id}">See his On/Off</a></div>
          ${x ? totOf(x, pastOf(id)) : `<div class="tot"><div class="k">${tl("NPV per 100 possessions", TIP.npv)}</div><div class="big">${sgb(p.npv)}</div><div class="rk">${rankTxt(r)}</div></div>`}</div>
      </div><div class="main">
      ${sec("Impact", `<div class="halves">${halves(x || p)}</div>`, IMPACT(x || p), "impact")}
      ${sec("NPV history", `<div id="hist"></div>`, " ", "wide")}
      <div id="po"></div>
      <div class="ofyear" id="ofyear"></div>
      ${sec("Shot chart", `<div id="shots" class="shots-wait"></div>`, `${yrs(NOW)} season. Bigger hexagons mean more shots. Colour compares his points per shot with the league from the same distance.`, "wide")}
      ${p.sal != null && p.val != null ? sec("Contract", `<div class="line">${n(money(p.sal), "salary", TIP.sal)}${n(money(p.val), "value of his season", TIP.val)}${n((p.sur > 0 ? "+" : "") + money(p.sur), "difference", TIP.sur, p.sur >= 0 ? "pos" : "neg")}</div>`, esc(M.season.replace("-", "–")) + " season.") : ""}
      </div></div>`;
    const oo = app.querySelector(".hero .btn"); ["pointerenter", "focus", "touchstart"].forEach(ev => oo.addEventListener(ev, () => { ooLoad(p.pt || p.tm).catch(() => {}); ooCareer(id).catch(() => {}); }, { once: true, passive: true }));
    wireHalves(x || p); drawYear(id, x ? y : NOW, (x || p).pos); drawRuns(id);
    const hist = () => { if (!here() || !document.getElementById("hist")) return;
      const xs = [...pastOf(id), ...(p.poss ? [{ ...p, y: NOW, when: yrs(NOW), tm: p.pt || p.tm }] : [])]; if (xs.length) wireSeasons(xs, x ? y : p.poss ? NOW : xs[xs.length - 1].y, id, p.pos); };
    if (SEAS) hist(); else seasonsLoad().then(hist, () => { const el = here() && document.getElementById("hist"); if (el) el.innerHTML = `<p class="muted">Couldn’t load past seasons. Refresh to try again.</p>`; });
    const put = () => { if (here() && document.getElementById("shots")) drawShots(p); };
    if ((window.NPVSHOTS || {})[p.tm]) put(); else shotsLoad(p.tm).then(put, () => { const e = document.getElementById("shots"); if (e) { e.className = ""; e.innerHTML = `<p class="muted">Couldn’t load the shot chart. Refresh to try again.</p>`; } });
  }

  // ---------------- shot chart: shots/<team>.js, made by R/21_shots.R, fetched when a profile is opened or pointed at
  const shotsLoad = tm => ooScript(`shots/${tm}.js`);
  const ZONES = ["At the rim", "Short twos", "Long twos", "Corner threes", "Other threes"];
  const ZTIP = ["Within 4 feet of the basket.", "5 to 15 feet.", "Beyond 15 feet."];
  function drawShots(p) {
    const el = document.getElementById("shots"), L = NPVSHOTS[p.tm], d = L.p[p.id]; el.className = "";
    if (!d) { el.innerHTML = `<p class="muted">Shown once he has taken 20 shots.</p>`; return; }
    const many = d.h.map(h => h[2]).sort((a, b) => a - b), top = Math.max(3, many[Math.floor(many.length * .96)]);
    const hex = (x, y, r) => "M" + [[0, 1.333], [-1, .667], [-1, -.667], [0, -1.333], [1, -.667], [1, .667]].map(([a, b]) => (x + a * r).toFixed(2) + " " + (y + b * r).toFixed(2)).join("L") + "Z";
    const heat = e => e >= 20 ? "h5" : e >= 8 ? "h4" : e > -8 ? "h3" : e > -20 ? "h2" : "h1", by = {};
    d.h.forEach(([x, y, n, e]) => { (by[heat(e)] = by[heat(e)] || []).push(hex(x / 2, y / 2, .34 + .6 * Math.sqrt(Math.min(1, n / top)))); });
    const court = `<g class="court"><path d="M-25 -5.25H25V32H-25Z"/><path d="M-8 -5.25V13.75H8V-5.25M-6 13.75A6 6 0 0 0 6 13.75M-3 -1.25H3M-22 -5.25V8.95A23.75 23.75 0 0 0 22 8.95V-5.25M-4 -1.25V0A4 4 0 0 0 4 0V-1.25"/><circle r=".75"/></g>`;
    const key = `<div class="sh-key"><span>Below league</span><i class="h1"></i><i class="h2"></i><i class="h3"></i><i class="h4"></i><i class="h5"></i><span>Above</span></div>`;
    el.innerHTML = `<div class="shots"><div><svg viewBox="-25.2 -5.45 50.4 37.65" role="img" aria-label="Shot chart for ${esc(p.name)}, ${d.n} shots">${Object.keys(by).map(k => `<path class="${k}" d="${by[k].join("")}"/>`).join("")}${court}</svg>${key}</div>
      <table class="zt"><thead><tr><th>${d.n.toLocaleString()} shots</th><th>${tl("Share", "Share of his shots from here. The league’s share is in grey.")}</th><th>FG%</th><th>League</th></tr></thead><tbody>${ZONES.map((z, k) => { const [n, m] = d.z[k], f = n ? 100 * m / n : null, q = n >= 15 ? (f - L.fg[k] >= 2 ? "pos" : f - L.fg[k] <= -2 ? "neg" : "") : "";
        return `<tr><td>${tl(z, ZTIP[k] || "")}</td><td>${(100 * n / d.n).toFixed(0)}% <small>${L.sh[k]}%</small></td><td><b class="${q}">${f == null ? "–" : f.toFixed(1)}</b> <small>${m}/${n}</small></td><td>${L.fg[k].toFixed(1)}</td></tr>`; }).join("")}</tbody></table></div>`;
  }

  // ---------------- on/off: a team's results with two teammates on or off the floor (onoff_calc.js adds up onoff/<team>.js)
  const VQ = ((document.currentScript && document.currentScript.src.match(/\?.*$/)) || [""])[0];
  const OO_SMALL = 200;   // possessions: below this a row is greyed and marked
  const OO_TIP = {
    min: "Minutes of game time in this combination. Games a player missed count as off.",
    off: "Points the team scores per 100 possessions. Underneath: compared with the league average, then the team’s 3-point percentage.",
    def: "Points the team allows per 100 possessions. Underneath: how many fewer it allows than the league average (plus is good), then the opponents' 3-point percentage.",
    net: "Points scored minus points allowed, per 100 possessions. The four factors add up to it.",
    oe: "O-Eff: how many more points the team scores per scoring opportunity than an average team, per 100 possessions.",
    op: "O-Poss: how many more scoring opportunities the team gets than an average team (fewer turnovers, more offensive rebounds), in points per 100 possessions.",
    de: "D-Eff: how many fewer points opponents score per scoring opportunity than against an average team, per 100 possessions.",
    dp: "D-Poss: how many fewer scoring opportunities opponents get than against an average team (forced turnovers, defensive rebounds), in points per 100 possessions."
  };
  // the switches above the table; they stay as set until the page is reloaded, and older links can carry them (#/onoff/BOS/123~l3p)
  const OO_SET = { low: true, luck: false, pad: false };
  const OO_SW = [["low", "Low leverage", "Includes garbage time: a margin over 20 with 5 minutes or less left in the 4th quarter or overtime."],
    ["luck", "3PT luck adjusted", "Each three counts for what its shooter usually makes instead of whether it went in, for the team and its opponents. The 3P% shown is the expected one."],
    ["pad", "Padded", "Mixes in 3,000 possessions of the team’s overall results, so small samples move most of the way to the team’s average. The more a player has played, the less it matters."]];
  const ooOpts = () => ({ garbage: OO_SET.low, luck: OO_SET.luck, pad: OO_SET.pad });
  const ooSay = Y => [ooSpan(Y), OO_SET.low ? "low leverage included" : "low leverage removed", OO_SET.luck && "3PT luck adjusted", OO_SET.pad && "padded for sample size", "plus is good"].filter(Boolean).join(" · ");
  // seasons in an address: BOS = this season, BOS@2008 = 2007-08, BOS@2008-2013 = 2007-08 to 2012-13, ALL@2008-2013 = one player with every team he had
  const ooArg = a => { const [, tm = "", p, q] = /^([A-Z]*)(?:@(\d{4})(?:-(\d{4}))?)?$/.exec(a || "") || [], fit = v => Math.min(NOW, Math.max(REAL, +v)); if (!p) return { tm, y0: NOW, y1: NOW };
    const v = [fit(p), fit(q || p)].sort((x, y) => x - y); return { tm, y0: v[0], y1: v[1] }; };
  const ooKey = (tm, y0, y1) => tm + (y0 === NOW && y1 === NOW ? "" : "@" + y0 + (y1 === y0 ? "" : "-" + y1));
  const ooSpan = Y => Y.y0 === Y.y1 ? yrs(Y.y0) : `${yrs(Y.y0)} to ${yrs(Y.y1)}`;
  const played = (tm, y) => tm === "CHA" ? y < 2003 || y > 2004 : tm !== "NOP" || y > 2002;   // Charlotte's first team moved to New Orleans in 2002, and its next one started in 2004
  const span = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
  const asOf = (tm, y) => { const o = once(tm, y); return o ? { name: o[4], color: o[5] } : { name: teamName(tm), color: teamOf[tm].color }; };
  // an address with settings on the end: apply them and tidy the address
  const ooTake = () => { const m = location.hash.match(/^(#\/onoff\/[^~]*)~(.*)$/); if (!m) return; Object.assign(OO_SET, { low: !m[2].includes("l"), luck: m[2].includes("3"), pad: m[2].includes("p") }); history.replaceState(null, "", m[1]); };
  const OO_F = [["oEff", "O-Eff", "oe"], ["oPoss", "O-Poss", "op"], ["dEff", "D-Eff", "de"], ["dPoss", "D-Poss", "dp"]];
  const ooLoads = {};
  const ooScript = src => ooLoads[src] || (ooLoads[src] = new Promise((ok, no) => {
    const el = document.createElement("script"); el.async = false; el.src = src + VQ; el.onload = ok; el.onerror = () => { delete ooLoads[src]; el.remove(); no(new Error(src)); }; document.head.appendChild(el); }));
  // the files download together and run in this order
  const ooReady = new Set(), ooLoad = tm => Promise.all(["onoff_calc.js", "onoff/index.js", `onoff/${tm}.js`].map(ooScript)).then(() => { ooReady.add(tm); });
  const ooPast = (tm, y) => y === NOW ? ooLoad(tm) : Promise.all(["onoff_calc.js", `onoff_past/${y}/index.js`, `onoff_past/${y}/${tm}.js`].map(ooScript)).then(() => { ooReady.add(tm + y); });
  const ooGet = (tm, Y) => Promise.all([Y.y0 < NOW ? seasonsLoad() : 0, ...span(Y.y0, Y.y1).filter(y => played(tm, y)).map(y => ooPast(tm, y))]);   // the seasons file also has the older players' photos
  const ooHas = (tm, Y) => span(Y.y0, Y.y1).filter(y => played(tm, y)).every(y => ooReady.has(y === NOW ? tm : tm + y));
  const ooList = (tm, Y) => span(Y.y0, Y.y1).filter(y => played(tm, y)).map(y => ({ y, tm, data: y === NOW ? ONOFF : ONOFFP[y] }));
  // one player's on and off totals for every season and team; this season is added here
  const ooDone = {}, ooMine = {}, ooCareer = id => ooMine[id] || (ooMine[id] = Promise.all([ooScript("onoff_calc.js"), ooScript("onoff_past/league.js"), seasonsLoad(), pastSome(id).then(k => k ? ooScript(`onoff_past/p/${id}.js`) : 0), byId[id] ? ooLoad(byId[id].pt || byId[id].tm) : 0]).then(() => {
    const p = byId[id], tm = p && (p.pt || p.tm), now = p && ONOFF.teams[tm] && ONOFF_CALC.roster(tm).some(x => x.id === id) ? [ONOFF_CALC.entry(tm, id, ONOFF, NOW)].filter(Boolean) : [];
    if (now.length) ONOFFL.s[NOW] = ONOFF_CALC.leagueOf(ONOFF);
    return ooDone[id] = [...((window.ONOFFC || {})[id] || []), ...now].sort((a, b) => a.y - b.y); }).catch(e => { delete ooMine[id]; throw e; }));
  const pastSome = id => seasonsLoad().then(() => pastOf(id).some(x => x.y >= REAL));
  // fetch a team before it's opened: its numbers, and with photos = true its headshots too
  const ooWarm = (tm, photos) => ooLoad(tm).then(() => { if (photos) ONOFF_CALC.roster(tm).forEach(p => { const u = hsm(p.id, 200); if (u) want(u); }); }).catch(() => { /* it’s tried again when the team is opened */ });
  // every team's numbers, about 9 KB each
  let ooAll = null;
  const ooWarmAll = () => ooAll || (thrifty() ? Promise.resolve() : ooAll = D.teams.reduce((q, t) => q.then(() => ooWarm(t.tm)), Promise.resolve()));
  const surname = n => { const w = n.split(" "); return w.length > 2 && /^(jr\.?|sr\.?|i{2,3}|iv|v)$/i.test(w[w.length - 1]) ? w.slice(-2).join(" ") : w.slice(1).join(" ") || n; };

  // #/onoff = pick a team, #/onoff/<team> = pick players, then #/onoff/<team>/<player>[/<player>] = the results for one player or two
  // a menu of seasons; first = an extra choice above them
  const ooYears = (id, y, label, first = "") => `<div class="dd sgrid ooy" data-dd="${id}"><button type="button" class="dd-btn" aria-haspopup="listbox" aria-expanded="false" aria-label="${label}"><span class="cur">${y ? yrs(y) : "another season"}</span>${CHEV}</button>
      <div class="dd-menu" role="listbox" aria-label="${label}">${first}${span(REAL, NOW).reverse().map(v => `<button type="button" role="option" data-v="${v}" aria-selected="${v === y}">${yrs(v)}</button>`).join("")}</div></div>`;
  const ooWhen = Y => `<div class="oo-when">${ooYears("oofrom", Y.y0, "First season")}<span>to</span>${ooYears("ooto", Y.y1 === Y.y0 ? 0 : Y.y1, "Last season", Y.y1 === Y.y0 ? "" : `<button type="button" class="every" role="option" data-v="0">Just ${yrs(Y.y0)}</button>`)}</div>`;
  function ooWire(Y, go) {
    app.querySelectorAll(".ooy").forEach(gridKeys);
    DDH.oofrom = v => go(+v, Y.y1 === Y.y0 ? +v : Math.max(+v, Y.y1)); DDH.ooto = v => { v = +v || Y.y0; go(Math.min(v, Y.y0), v); };
  }
  function renderOnOffTeams(Y) {
    const T = D.teams.filter(t => played(t.tm, Y.y0)).map(t => { const n = once(t.tm, Y.y0), w = n ? n[4].split(" ") : 0; return n && n[4] !== full(t) ? { ...t, city: w.slice(0, -1).join(" "), name: w.slice(-1).join(" "), color: n[5], ab: n[3] } : { ...t, color: n ? n[5] : t.color, ab: t.tm }; }).sort((x, y) => (x.city + x.name).localeCompare(y.city + y.name));
    app.innerHTML = `<div class="pg pg-teams"><div class="side"><div class="oo-head"><div class="ttl"><h1>On/Off</h1>${ooYears("ooland", Y.y0, "Season")}</div><label class="field"><span class="sr-only">Find a team</span>${LENS}<input class="input" id="oofind" type="search" placeholder="Find a team" autocomplete="off"></label></div>
      <p class="oo-sub">How a team does with a player, or two teammates, on and off the floor. Pick a team.</p></div><div class="main">
      <div class="oo-teams">${T.map(t => `<a href="#/onoff/${ooKey(t.tm, Y.y0, Y.y0)}" data-tm="${t.tm}" data-n="${esc(fold(`${t.city} ${t.name} ${t.ab} ${t.tm}`))}" style="--team:${t.color}"><span class="tlogo">${["500", "500-dark"].map((v, i) => `<img class="${i ? "dk" : "lt"}" src="${logo(t.tm, v, Y.y0)}" alt="" decoding="sync" width="52" height="52">`).join("")}</span><span class="t"><small>${esc(t.city)}</small><b>${esc(t.name)}</b></span>${ARW}</a>`).join("")}</div>
      <p class="stub" id="oonone" hidden>No teams match.</p></div></div>`;
    const inp = document.getElementById("oofind"), cells = [...app.querySelectorAll(".oo-teams a")];
    inp.oninput = () => { const t = fold(inp.value.trim()); glide(() => new Map(cells.map(c => [c.dataset.n, c])), () => cells.forEach(c => { c.hidden = !c.dataset.n.includes(t); })); document.getElementById("oonone").hidden = cells.some(c => !c.hidden); };
    inp.onkeydown = e => { if (e.key === "Enter") { const c = cells.find(x => !x.hidden); if (c) location.hash = c.getAttribute("href"); } };
    cells.forEach(c => ["pointerenter", "focus", "touchstart"].forEach(ev => c.addEventListener(ev, () => { if (Y.y0 === NOW) ooWarm(c.dataset.tm, true); else ooGet(c.dataset.tm, Y).catch(() => {}); }, { once: true, passive: true })));
    app.querySelectorAll(".ooy").forEach(gridKeys); DDH.ooland = v => { location.hash = "#/onoff/" + ooKey("", +v, +v); };
    ooWarmAll();
  }
  // quick ways to a player's other seasons: his years with each team, and his whole career
  let flying = null;   // a promise while a picture is on its way
  let ooPrev = null;   // { id, key } the seasons he was on before a button was used
  function ooLinks(id, tm, Y, here) {
    const draw = E => {
      const el = document.getElementById("oomore"); if (!el || !here() || !E.length) return;
      const by = new Set(E.map(e => e.tm)), spells = [];   // years in a row with one team make one button
      E.forEach(e => { const q = spells.find(q => q[0] === e.tm && e.y - q[2] <= 1); if (q) q[2] = e.y; else spells.push([e.tm, e.y, e.y]); });
      const ys = E.map(e => e.y), L = spells.map(([t, p, q]) => [t, p, q, `${spells.length > 6 ? tmAb({ tm: t, y: q }) : asOf(t, q).name.split(" ").pop()} ${p === q ? yrs(p) : years(p, q)}`]);
      if (E.length > 1) L.push(["ALL", ys[0], ys[ys.length - 1], by.size > 1 || spells.length > 1 ? (ys[0] === REAL && pastOf(id).some(x => x.y < REAL) ? `All teams since ${yrs(REAL)}` : "Career, all teams") : ""]);
      const z = E[E.length - 1], now = ooKey(tm, Y.y0, Y.y1), is = ([t, p, q]) => t === tm && p === Y.y0 && q === Y.y1, back = ooPrev && ooPrev.id === id && ooPrev.key !== now ? ooPrev.key : ooKey(z.tm, z.y, z.y);
      el.innerHTML = L.filter(x => x[3]).map(x => `<a href="#/onoff/${is(x) ? back : ooKey(x[0], x[1], x[2])}/${id}"${is(x) ? ` aria-current="true" title="Click again to go back"` : ""}>${esc(x[3])}${is(x) && back !== now ? X : ""}</a>`).join("");
      if (!L.some(is)) ooPrev = { id, key: now };
    };
    if (ooDone[id]) draw(ooDone[id]); else ooCareer(id).then(E => (flying || Promise.resolve()).then(() => { const b = app.querySelector("#oo > .main"), y = b && b.getBoundingClientRect().top; draw(E); if (b && b.isConnected) { const d = y - b.getBoundingClientRect().top; if (Math.abs(d) > 1) travelTo(b, [{ transform: `translateY(${d}px)` }, { transform: "none" }], 300); } })).catch(() => { /* the page works without them */ });
  }
  function renderOnOff(arg, ia, ib) {
    const Y = ooArg(arg); if (Y.y0 < 2004 && !SEAS) { app.innerHTML = `<div class="stub">Loading…</div>`; return seasonsLoad().then(() => { if (location.hash.split("/")[2] === arg) return renderOnOff(arg, ia, ib); }, () => { app.innerHTML = `<div class="stub">Couldn’t load past seasons. Refresh to try again.</div>`; }); }   // team names and logos of the time come with the seasons
    const tm = Y.tm, one = tm === "ALL" && ia;   // one = one player's seasons with every team he had
    if (!one && !teamOf[tm]) { if (tm || arg && Y.y0 === NOW) history.replaceState(null, "", "#/onoff"); renderOnOffTeams(Y); return; }
    const here = () => location.hash.split("/")[2] === (arg || ""), many = Y.y1 > Y.y0;
    const who = one ? (byId[ia] ? byId[ia].name : SEAS && SEAS.players[ia] ? SEAS.players[ia][0] : "") : "", team = one ? { name: who, color: "#5b6b86" } : asOf(tm, Y.y1), color = team.color;
    const go = (y0, y1) => { location.hash = `#/onoff/${ooKey(tm, y0, y1)}${location.hash.split("/").slice(3).map(x => "/" + x).join("")}`; };
    const top = picked => `<div class="crumbs oo-crumbs">${one ? `<a href="#/player/${ia}">Back to his profile</a>` : `<a href="#/onoff/${many ? "" : ooKey("", Y.y0, Y.y0)}">Back to all teams</a>`}</div><div class="oo-head"><h1>${one ? "" : `<img class="tl-logo lt" src="${logo(tm, "500", Y.y1)}" alt="" decoding="sync"><img class="tl-logo dk" src="${logo(tm, "500-dark", Y.y1)}" alt="" decoding="sync">`}${esc(team.name)}</h1></div>${ooWhen(Y)}${picked ? `<p class="oo-note" id="oonote" aria-live="polite">${esc(ooSay(Y))}</p><p class="oo-more" id="oomore"></p>` : `<p class="oo-sub">Pick one player to see the team with him on and off the floor, or two to see them together and apart.</p>`}`;
    // not fetched yet: show the team's heading straight away, the players follow
    if (one || !ooHas(tm, Y)) { app.innerHTML = `<div id="oo" class="pg pg-oo"><div class="side">${top(ia)}</div><div class="main oo-wait" aria-busy="true"></div></div>`; ooWire(Y, go); }
    const early = !!app.querySelector(".oo-wait");
    const links = ia && !ib && !one ? Promise.race([ooCareer(ia).catch(() => {}), new Promise(r => setTimeout(r, 120))]) : 0;   // his other seasons, if they come quickly
    return (one ? ooCareer(ia) : links ? Promise.all([ooGet(tm, Y), links]) : ooGet(tm, Y)).then(mine => early && flying ? flying.then(() => mine) : mine).then(mine => {
      if (!here()) return;
      if (one && !mine.length) { app.innerHTML = `<div class="stub">No on/off numbers for this player. <a href="#/onoff">Back to On/Off</a></div>`; return; }
      if (one && !who) { if (SEAS.players[ia]) renderOnOff(arg, ia); return; }   // his name has arrived with the past seasons
      const list = one ? [] : ooList(tm, Y), sum = new Map();
      list.forEach(x => { const m = ONOFF_CALC.minutes(x.tm, x.data); ONOFF_CALC.roster(x.tm, x.data).forEach(p => { const q = sum.get(p.id) || { ...p, min: 0 }; q.name = p.name; q.y = x.y; q.min += m[p.id] || 0; sum.set(p.id, q); }); });
      if (one) sum.set(ia, { id: ia, name: who, min: 1 });
      const all = [...sum.values()].map(p => ({ ...p, short: surname(p.name) })).filter(p => p.min > 0).sort((x, y) => y.min - x.min);
      // which season and team his photo is from: the last one shown, or the last with any team
      const at1 = p => { if (!one) return [p.y || Y.y1, tm]; const x = pastOf(p.id).filter(x => x.y <= Y.y1).pop(); return Y.y1 === NOW && byId[p.id] || !x ? [NOW, (byId[p.id] || {}).tm || ""] : [x.y, x.tm]; };
      const get = id => all.find(p => p.id === String(id));
      const sel = [...new Set([ia, ib])].map(get).filter(Boolean), [a, b] = sel;
      const url = `#/onoff/${arg}${sel.map(p => "/" + p.id).join("")}`;
      if (location.hash !== url) history.replaceState(null, "", url);
      if (b && a.short === b.short) { a.short = a.name; b.short = b.name; }
      const grid = one ? "" : `<div class="oo-pick">${sel.length ? `<p>${b ? "Click a player to swap or remove him" : "Add a second player"}</p>` : ""}<div class="oo-players">${all.map(p => `<button type="button" data-id="${p.id}" aria-pressed="${sel.includes(p)}"><span class="pic" ${tagOf(p.name, tm, Y.y1)} style="--team:${color}">${photo(p.id, 200, p.name, ...at1(p).reverse())}</span><span class="n">${esc(p.name)}</span></button>`).join("")}</div></div>`;
      // click a headshot: picks him, or drops him if he's already picked; with two picked, a third takes the second one's place
      // photos already on screen are kept, so they don't blink when the page redraws
      const pics = new Map([...app.querySelectorAll(".oo-players button")].map(x => [x.dataset.id, x.querySelector(".pic")]));
      const wire = () => app.querySelectorAll(".oo-players button").forEach(x => { if (pics.has(x.dataset.id)) x.querySelector(".pic").replaceWith(pics.get(x.dataset.id)); x.onclick = () => {
        const id = x.dataset.id, ids = sel.map(p => p.id), next = ids.includes(id) ? ids.filter(i => i !== id) : [...ids.slice(0, 1), id];
        location.hash = `#/onoff/${arg}${next.map(i => "/" + i).join("")}`; if (window.scrollY > 60) toTop = true; }; });
      if (!a) { app.innerHTML = `<div id="oo" class="pg pg-oo pick"><div class="side">${top(0)}</div><div class="main">${grid}</div></div>`; wire(); ooWire(Y, go); return; }
      const table = () => {
      const R = one ? ONOFF_CALC.career(mine.filter(x => x.y >= Y.y0 && x.y <= Y.y1), ONOFFL, ooOpts()) : ONOFF_CALC.range(list, sel.map(p => p.id), ooOpts()); if (!R || !R.games.together) return [`<p class="stub">${b ? "They weren’t on the team together" : "He didn’t play"} in ${ooSpan(Y)}. Try other seasons.</p>`, ""];
      const Q = R.states, st = b ? { both: Q["11"], onlyA: Q["10"], onlyB: Q["01"], neither: Q["00"] } : { on: R.states["1"], off: R.states["0"] };
      const face = (p, on) => `<span class="oo-face${on ? "" : " off"}" data-id="${p.id}"><span class="pic"><span class="in" ${tagOf(p.name, ...at1(p).reverse())} style="--team:${color}">${photo(p.id, 200, p.name, ...at1(p).reverse())}</span>${on ? "" : `<i>OFF</i>`}</span><span class="n">${esc(p.short)}</span></span>`;
      const p1 = v => v == null ? "–" : v.toFixed(1) + "%";
      const cell = (v, c, mid, low, x = "") => `<td class="${x}"><b class="${c}">${v}</b><small class="${mid == null ? "" : cls(mid)}">${mid == null ? "" : sg(mid)}</small><small class="tp">${low}</small></td>`;
      const rows = (b ? [["both", 1, 1], ["onlyA", 1, 0], ["onlyB", 0, 1], ["neither", 0, 0]] : [["on", 1], ["off", 0]]).map(([k, x, y]) => {
        const s = st[k], none = s.net == null, small = Math.min(s.possO, s.possD) < OO_SMALL, tag = small ? (s.min ? "small sample" : "no minutes yet") : "";
        return `<tr class="${small ? "small" : ""}"><td class="l"><div class="oo-pair">${face(a, x)}${b ? face(b, y) : ""}</div></td>${cell(Math.round(s.min).toLocaleString(), "", null, none ? "" : "3P%:")
          + cell(none ? "–" : s.ortg.toFixed(1), "", none ? null : s.ortg - s.lgO, none ? "" : p1(s.team.fg3))
          + cell(none ? "–" : s.drtg.toFixed(1), "", none ? null : s.lgD - s.drtg, none ? "" : p1(s.opp.fg3)) + cell(sg(s.net), cls(s.net), null, tag, "net")
          + OO_F.map(([f, n]) => `<td class="f" data-l="${n}"><b class="${cls(s[f])}">${sg(s[f])}</b></td>`).join("")}</tr>`; }).join("");
      // bottom line: the first row minus the last. Defence is flipped so plus is good, so offence + defence = net, and so do the four factors
      const [hi, lo] = b ? [st.both, st.neither] : [st.on, st.off], gap = f => hi.net == null || lo.net == null ? null : f(hi) - f(lo);
      const thin = [hi, lo].some(s => Math.min(s.possO, s.possD) < OO_SMALL), dv = f => { const v = gap(f); return `<b class="${cls(v)}">${sg(v)}</b>`; };
      const diff = `<tr class="diff${thin ? " small" : ""}"><td class="l"><b>${b ? "Both − Neither" : "On − Off"}</b>${thin ? `<small class="tp">small sample</small>` : ""}</td><td></td>${[s => s.ortg, s => -s.drtg, s => s.net].map(f => `<td>${dv(f)}</td>`).join("")}${OO_F.map(([f, n]) => `<td class="f" data-l="${n}">${dv(s => s[f])}</td>`).join("")}</tr>`;
      const th = (l, k, c = "") => `<th class="${c}">${tl(l, OO_TIP[k])}</th>`;
      const G = R.games, had = b ? (G.allPlayed < G.together ? `both played ${G.allPlayed}` : "") : G.missed[0] ? `${esc(a.short)} played ${G.allPlayed}` : "";
      return [`<table class="oo"><thead><tr><th class="l"><span class="team-chip" style="--team:${color}"></span>Lineup</th>${th("Min", "min")}${th("Off", "off")}${th("Def", "def")}${th("Net", "net")}${OO_F.map(([, l, k]) => th(l, k, "f")).join("")}</tr></thead><tbody>${rows}${diff}</tbody></table>`, `<b>${G.together.toLocaleString()}</b> game${G.together === 1 ? "" : "s"}${many ? ` · ${R.seasons.length} season${R.seasons.length === 1 ? "" : "s"}` : ""}${had ? ` · ${had}` : ""}`];
      };
      const [tbl, games] = table();
      app.innerHTML = `<div id="oo" class="pg pg-oo"><div class="side">${top(1)}</div><div class="main"><div class="oo-bar"><p class="oo-games" id="oogames">${games}</p><div class="oo-sws" role="group" aria-label="Settings">${OO_SW.map(([k, l, t]) => `<button type="button" class="oo-sw" role="switch" data-k="${k}" aria-checked="${OO_SET[k]}" data-tip="${esc(t)}" aria-description="${esc(t)}"><i></i>${l}</button>`).join("")}</div></div><div class="oo-card2">${tbl}</div>${grid}</div></div>`;
      wire(); ooWire(Y, go); if (!b) ooLinks(a.id, tm, Y, here);
      app.querySelectorAll(".oo-sw").forEach(x => { x.onclick = () => {
        OO_SET[x.dataset.k] = !OO_SET[x.dataset.k]; x.setAttribute("aria-checked", OO_SET[x.dataset.k]);
        const card = app.querySelector(".oo-card2"), faces = [...card.querySelectorAll(".oo-face")], [h, g] = table();
        card.innerHTML = h; [...card.querySelectorAll(".oo-face")].forEach((f, i) => f.replaceWith(faces[i]));   // same photos, so they don't blink
        document.getElementById("oogames").innerHTML = g; document.getElementById("oonote").textContent = ooSay(Y);
        card.querySelectorAll("td:not(.l) b, td:not(.l) small").forEach(c => move(c, [{ opacity: .25 }, { opacity: 1 }], 240));
      }; });
    }).catch(e => { console.error(e); if (here()) { const el = document.getElementById("oo"); if (el) el.innerHTML = `<div class="stub">The on/off numbers didn’t load. Refresh the page to try again.</div>`; } });
  }

  // ---------------- about (short; linked from the footer)
  // ---------------- teams, this season only (numbers from R/23_teams.R)
  // off/def/net: what happened on the scoreboard; noff/ndef/nnet: the players' NPV added up
  const TMS = D.teams.filter(t => t.oe != null).map(t => ({ ...t, off: t.oe + t.op, def: t.de + t.dp, net: t.oe + t.op + t.de + t.dp, noff: t.noe + t.nop, ndef: t.nde + t.ndp, nnet: t.noe + t.nop + t.nde + t.ndp, pct: t.w / Math.max(1, t.w + t.l), full: t.city + " " + t.name }));
  ["East", "West"].forEach(c => TMS.filter(t => t.conf === c).sort((a, b) => (a.cs || 99) - (b.cs || 99) || b.pct - a.pct || b.net - a.net).forEach((t, i) => { t.seed = i + 1; }));   // place in the conference now, ties broken by the NBA’s rules (cs, from wins/05_simulate.R)
  const tmsOf = Object.fromEntries(TMS.map(t => [t.tm, t])), hasProj = TMS.some(t => t.pw != null), T = { sort: hasProj ? "pw" : "net", dir: -1, conf: "", psort: "wins", pdir: -1 };
  if (!TMS.length) document.querySelector('.nav [data-route="teams"]').remove();
  const tmRank = (t, k) => t[k] == null ? null : 1 + TMS.filter(x => x[k] > t[k]).length, tmRk = (t, k) => { const r = tmRank(t, k); return r ? `<div class="${medal(r)}"><div class="rk"><b>${ordinal(r)}</b> of ${TMS.length}</div></div>` : ""; };
  const rec = t => `${Math.round(t.pw)}–${82 - Math.round(t.pw)}`, odds = v => v == null ? "–" : v >= .995 ? ">99%" : v > 0 && v < .01 ? "<1%" : Math.round(100 * v) + "%";
  const TT = { rec: "Games won and lost so far.", pw: "The record they’re most likely to finish with. The rest of the season is played out 10,000 times, using results so far, the players’ NPV, injuries, who’s left to play, home games and rest.", po: "How often they reach the playoffs in those 10,000 seasons, play-in included.",
    off: "Points scored per 100 possessions compared with the league average. Garbage time is left out.", def: "Points kept off the board per 100 possessions compared with the league average. Plus is good. Garbage time is left out.", net: "Offence and defence together: points better or worse than an average team per 100 possessions.",
    nnet: "The NPV of the five players on the floor, averaged over the season. It rates the players, so a team can be above or below it.",
    wins: "Wins he has been worth so far this season, compared with a fringe player in his minutes." };
  const crestImgs = tm => ["500", "500-dark"].map((v, i) => `<img class="${i ? "dk" : "lt"}" src="${logo(tm, v)}" alt="" decoding="sync">`).join("");
  const bigCrest = tm => crest(tm, "500").replace(/=120/g, "=500");
  const sorter = (get, dir) => (a, b) => { const x = get(a), y = get(b); return typeof x === "string" ? dir * x.localeCompare(y) : dir * ((x ?? -1e9) - (y ?? -1e9)); };
  const thOf = (cols, s, dir) => `<tr>${cols.map(([k, l, tip, c = "r"]) => k === "rank" ? `<th class="r c-rank">#</th>` : `<th class="sortable ${c} c-${k}" data-sort="${k}"${s === k ? ` aria-sort="${dir < 0 ? "descending" : "ascending"}"` : ""}><span class="thl">${tl(l, tip)}<span class="arrow${dir < 0 ? "" : " up"}"></span></span></th>`).join("")}</tr>`;

  function renderTeams() {
    app.innerHTML = `<div class="pg pg-players pg-tms"><div class="side"><div class="page-head"><h1>Teams</h1><span class="count">${yrs(NOW)} season</span></div>
      <p class="lede">${hasProj ? "Where every team stands, where it should finish, and how good its players are." : "Where every team stands, and how good its players are."}</p>
      <div class="toolbar ptools">${seg("conf", [["", "All"], ["East", "East"], ["West", "West"]], T.conf)}</div></div>
      <div class="main"><div class="table-wrap"><table class="players-table tms"><thead id="thead"></thead><tbody id="tbody"></tbody></table></div></div></div>`;
    const cols = [["rank"], ["full", "Team", "", ""], ["pct", "Record", TT.rec], ...(hasProj ? [["pw", "Projected", TT.pw], ["po", "Playoffs", TT.po]] : []), ["off", "Offence", TT.off], ["def", "Defence", TT.def], ["net", "Net", TT.net], ["nnet", "Players’ NPV", TT.nnet]];
    const draw = () => {
      const alpha = T.sort === "full", key = alpha ? (hasProj ? "pw" : "net") : T.sort, seeds = T.conf && (key === "pw" || key === "pct"), today = seeds && key === "pct", place = new Map(TMS.filter(t => !T.conf || t.conf === T.conf).sort(sorter(t => t[key], alpha || seeds ? -1 : T.dir)).map((t, i) => [t.tm, i + 1]));   // its place in the league, or in the conference picked: the projected seed there, or today's when sorted by record
      document.getElementById("thead").innerHTML = thOf(cols, T.sort, T.dir).replace(">#<", seeds ? ">" + tl("Seed", today ? "Where they stand in the conference today. Ties are broken by the NBA’s rules." : "Where they’re projected to finish in the conference.") + "<" : ">#<");
      const v = (t, k, c = "") => `<td class="r num ${c} ${cls(t[k])}">${sg(t[k])}</td>`;
      document.getElementById("tbody").innerHTML = TMS.filter(t => !T.conf || t.conf === T.conf).sort(sorter(t => today ? -t.seed : t[T.sort], T.dir)).map(t => `<tr data-tm="${t.tm}"><td class="r num faint c-rank">${today ? t.seed : place.get(t.tm)}</td>
        <td class="c-name"><span class="pcell"><span class="tlogo">${crestImgs(t.tm)}</span><span class="nmw"><a class="plink" href="#/team/${t.tm}"><span class="tf">${esc(t.city)} </span>${esc(t.name)}</a><small>${esc(t.city)}</small></span></span></td>
        <td class="r num">${t.w}–${t.l}</td>${hasProj ? `<td class="r num c-npv">${rec(t)}</td><td class="r num">${odds(t.po)}</td>` : ""}${v(t, "off")}${v(t, "def")}${v(t, "net", "signed")}${v(t, "nnet", "signed")}</tr>`).join("");
      document.querySelectorAll("#thead th[data-sort]").forEach(th => th.onclick = () => { const k = th.dataset.sort; if (T.sort === k) T.dir *= -1; else { T.sort = k; T.dir = k === "full" ? 1 : -1; } again(); });
    }, again = () => glide(() => new Map([...document.querySelectorAll("#tbody tr")].map(x => [x.dataset.tm, x])), draw);
    draw();
    app.querySelectorAll('[data-seg="conf"]').forEach(b => b.onclick = () => { T.conf = b.dataset.v; app.querySelectorAll('[data-seg="conf"]').forEach(x => x.setAttribute("aria-pressed", x === b)); again(); });
    document.getElementById("tbody").onpointerover = e => { const tr = e.target.closest("tr[data-tm]"); if (tr) want(bigCrest(tr.dataset.tm)); };
    document.getElementById("tbody").onclick = e => { const tr = e.target.closest("tr[data-tm]"); if (tr && !e.target.closest("a") && !String(getSelection())) location.hash = "#/team/" + tr.dataset.tm; };
  }

  function renderTeam(tm) {
    const t = tmsOf[tm], roster = D.players.filter(p => p.tm === tm && p.poss > 0).map(p => ({ ...p, wins: p.wa ? p.wa[0] + p.wa[1] : null, off: p.oe + p.op, def: p.de + p.dp }));
    const both = (l, a, b, tip) => `<tr><th scope="row">${tl(l, tip)}</th>${[a, b].map(k => `<td><b class="${cls(t[k])}">${sg(t[k])}</b>${tmRk(t, k)}</td>`).join("")}</tr>`, fig = (v, l, s = "", tip = "") => `<div><b>${v}</b><span class="k">${tl(l, tip)}</span>${s ? `<small>${s}</small>` : ""}</div>`;
    const better = t.net - t.nnet;
    app.innerHTML = `<div class="pg pg-player pg-tm" style="${teamInk(tm)}"><div class="side"><div class="crumbs"><a href="#/teams">Back to all teams</a></div>
        <div class="hero"><div class="crest"><span class="tlogo"><img class="sm" src="${crest(tm, "500")}" alt="" decoding="sync"><img src="${bigCrest(tm)}" alt="" decoding="sync" onload="this.previousSibling.remove()"></span></div>
          <div class="who"><h1>${esc(t.full)}</h1><p class="sub"><span>${t.w}–${t.l}</span><span>${t.conf}ern Conference</span></p></div>
          <div class="tot">${t.pw != null ? `<div class="k">${tl("Projected record", TT.pw)}</div><div class="big">${rec(t)}</div>${tmRk(t, "pw")}` : `<div class="k">${tl("Net points per 100 possessions", TT.net)}</div><div class="big">${sgb(t.net)}</div>${tmRk(t, "net")}`}</div></div>
      </div><div class="main">
      ${sec("Team impact", `<table class="tmx"><thead><tr><td></td><th scope="col">${tl("Results", "What has happened on the scoreboard, garbage time left out.")}</th><th scope="col">${tl("Players’ NPV", TT.nnet)}</th></tr></thead><tbody>${both("Offence", "off", "noff", TT.off)}${both("Defence", "def", "ndef", TT.def)}${both("Overall", "net", "nnet", TT.net)}</tbody></table>`,
        `Points per 100 possessions compared with an average team. ${Math.abs(better) < 1 ? "Results are about what the players’ ratings suggest." : `Results are ${Math.abs(better).toFixed(1)} points ${better > 0 ? "better" : "worse"} than the players’ ratings suggest.`}`)}
      ${sec("Four factors", `<div class="fours half">${[["oe", "O-Eff", "Points the team scores from each chance, compared with the league average."], ["op", "O-Poss", "Extra chances the team gets from offensive rebounds and looking after the ball."], ["de", "D-Eff", "Points the team keeps opponents from scoring on each chance."], ["dp", "D-Poss", "Chances the team takes away with turnovers and defensive rebounds."]].map(([k, l, tip]) => `<div><div class="k">${tl(l, tip)}</div><div class="mid ${cls(t[k])}">${sg(t[k])}</div>${tmRk(t, k)}</div>`).join("")}</div>`, "Where the results come from. The four add up to the team’s net points per 100 possessions.")}
      ${t.pw != null ? sec("Where they should finish", `<div class="figs">${fig(odds(t.po), "make the playoffs", `${odds(t.t6)} top six, ${odds(t.pi)} play-in`, TT.po)}${fig(ordinal(t.sd), `most likely place in the ${t.conf}`, `${odds(t.sp)} chance of that exact place`)}${fig(`${t.lo} to ${t.hi}`, "likely range of wins", `${t.w} so far, ${82 - t.w - t.l} games left`, "Eight times in ten, they finish with a number of wins in this range.")}</div>`, "From 10,000 run-throughs of the rest of the season. Tested on past seasons, they missed by about 4.6 wins a team with 52 games left, and 2.8 with 30 left.") : ""}
      ${sec("Players", `<div class="table-wrap"><table class="players-table roster"><thead id="thead"></thead><tbody id="tbody"></tbody></table></div>`, "Points added per 100 possessions compared with a league-average player, and the wins each has been worth so far.", "wide")}
      </div></div>`;
    const NM = ["name", "Player", "", ""], GP = [["g", "G", TIP.g], ["ppg", "Poss/G", TIP.ppg]], OD = [["off", "Offence", TIP.off], ["def", "Defence", TIP.def]], NPVC = ["npv", "NPV", TIP.npv], WC = roster.some(p => p.wins != null) ? [["wins", "Wins added", TT.wins]] : [];
    const cols = phone.matches ? [NM, NPVC, ...OD, ...WC, ...GP] : [NM, ...GP, ...OD, NPVC, ...WC];   // on a phone the ratings come first, as on Players
    if (!cols.some(c => c[0] === T.psort)) T.psort = "npv";
    const draw = () => {
      document.getElementById("thead").innerHTML = thOf(cols, T.psort, T.pdir);
      const v = (p, k, c = "") => `<td class="r num ${c} ${cls(p[k])}">${sg(p[k])}</td>`;
      document.getElementById("tbody").innerHTML = roster.sort(sorter(p => p[T.psort], T.pdir)).map(p => `<tr data-id="${p.id}">${cols.map(([k]) => k === "name" ? `<td class="c-name"><span class="pcell">${av(p)}<span class="nmw"><a class="plink" href="#/player/${p.id}">${esc(p.name)}</a></span></span></td>` : k === "g" ? `<td class="r num">${p.g}</td>` : k === "ppg" ? `<td class="r num">${p.ppg.toFixed(0)}</td>` : v(p, k, k === "wins" ? "c-npv" : k === "npv" ? "signed" : "")).join("")}</tr>`).join("");
      document.querySelectorAll("#thead th[data-sort]").forEach(th => th.onclick = () => { const k = th.dataset.sort; if (T.psort === k) T.pdir *= -1; else { T.psort = k; T.pdir = k === "name" ? 1 : -1; } glide(() => new Map([...document.querySelectorAll("#tbody tr")].map(x => [x.dataset.id, x])), draw); });
    };
    draw();
    const body = document.getElementById("tbody"); body.onclick = e => { const tr = e.target.closest("tr[data-id]"); if (tr && !e.target.closest("a") && !String(getSelection())) location.hash = "#/player/" + tr.dataset.id; };
    body.onpointerover = e => { const tr = e.target.closest("tr[data-id]"); if (tr) { const f = heroOf(tr.dataset.id); if (f) want(f); } };
  }

  function renderAbout() {
    app.innerHTML = `<div class="pg pg-about"><div class="side"><h1>About NPV</h1></div><div class="main prose">
      <p class="lede">NPV (Net Possession Value) is how many points a player adds per 100 possessions compared with a league-average player.</p>
      <p>It’s the sum of four factors: how many chances a team gets and how many points it makes from each one, on both ends of the floor. Plus is always good.</p>
      <ul>${PARTS.map(([k, l]) => `<li><b>${l}:</b> ${TIP[k].replace(/^[^:]+: /, "")}</li>`).join("")}</ul>
      <p><b>How it works.</b> Every play is matched to the ten players on the floor, and a regression separates each player’s effect from his teammates’ and opponents’. Each player starts from what his own stats suggest, and his on-court results count for more the more he plays. Each play from last season counts ${Math.round(M.prev_weight * 100)}% as much as one from this season.</p>
      <p><b>How far to trust it.</b> Tested on 2003–04 to 2024–25, it predicted the rest of a season better than team averages did (correlation 0.46 against 0.39). Early-season ratings are still noisy, so treat small gaps between players as a tie. The total is more reliable than the split between factors.</p>
      <p><b>Inside each factor.</b> On a player’s page, each factor opens to show its pieces, such as rim finishing or steals. They’re worked out the same way as the factor and add up to it.</p>
      <p><b>3yr NPV,</b> on the Peak page, rates three seasons in a row as one sample, with every play counting the same. Players are compared with everyone who played in those three seasons. Spans that start before 1996–97 are estimates: the player’s seasons averaged by possessions, then scaled to match how real 3yr NPV spreads out. Tested on 1996–97 to 2002–03, they missed real 3yr NPV by about 0.9 points.</p>
      <p><b>Older seasons.</b> NPV goes back to 1996–97, the first season with play-by-play. The seasons up to 2002–03 use the NBA’s own play-by-play, and later ones use ESPN’s. Seasons from 1973–74 to 1995–96 have no play-by-play, so they are estimates, and are marked that way everywhere. 1973–74 is where it starts, as the league didn’t record steals, blocks or offensive rebounds before then, and all four factors need them. The estimate looks at a player’s box-score stats and how good his team was, and it was tuned on the seasons where real NPV is known. Trained on 2003–04 onwards and tested on 1996–97 to 2002–03, it matched real NPV closely with the stats kept since 1973–74 (correlation 0.92, a typical miss of 0.8 points). Treat an estimate as a good guess, most of all on defence, which box scores say little about.</p>
      <p><b>Playoffs</b> are rated from playoff games alone, so 0 is the average player in those playoffs and nothing carries over from the regular season. Every playoffs a player has been in is rated together: one run is only a few games, so each year leans on his whole playoff career, and small samples are held closer to 0. His career number is the average of his years. From 1997 on they use play-by-play. Those from 1974 to 1996 are estimates from playoff box scores and how far each team beat its opponents. Trained on 2004 onwards and tested on 1997 to 2003, the estimates matched real playoff NPV with a correlation of 0.85 and a typical miss of 0.9 points for a run. Careers were about as close (0.83, 0.9 points).</p>
      <p><b>On/Off is different.</b> It shows a team’s actual results with a player on and off the floor, not adjusted for who else was playing. It goes back to 1996–97. Low-leverage minutes can be switched on or off there.</p>
      <p><b>Projected records</b> play out the rest of the season 10,000 times, using each team’s results so far, its players’ NPV and expected minutes, injuries, the games left, home court and rest. Tested on 2018–19 to 2025–26, they missed by 4.6 wins a team on average with 52 games left and 2.8 with 30 left. Adding last season’s results, recent form or three-point luck didn’t help, so they’re left out.</p>
      <p><b>Contract value</b> is the minimum salary plus a player’s wins over replacement, at what the league pays per win.</p>
      <p>Garbage time is removed from NPV. Updated every night from ESPN’s public play-by-play. Everything outside Playoffs is the regular season only. The full method is <a href="https://github.com/ryanosborn001/nba-npv#how-it-works">on GitHub</a>.</p>
      <p class="by">Created by Ryan Osborn</p></div></div>`;
  }

  // ---------------- search palette (button, "/" or Cmd/Ctrl+K)
  const pal = document.getElementById("palette"), q = document.getElementById("q"), res = document.getElementById("results");
  let pAct = 0, pHits = [];
  let gone = null;   // players with past seasons who haven't played this season
  function retired() {
    if (!SEAS) return [];
    if (!gone) { pastOf(""); gone = []; past.forEach((xs, id) => { if (!byId[id]) { const z = xs[xs.length - 1]; gone.push({ id, name: SEAS.players[id][0], tm: z.tm, y: z.y, poss: xs.reduce((a, x) => a + x.poss, 0), span: years(xs[0].y, z.y) }); } }); }
    return gone;
  }
  function drawPalette() {
    const s = fold(q.value.trim());
    let html = "";
    if (!s) {
      pHits = pool500().sort((a, b) => b.npv - a.npv).slice(0, 6).map(p => ["#/player/" + p.id, p]);
      html = `<div class="hd">Top players</div>`;
    } else {
      const T = D.teams.filter(t => fold(t.city + " " + t.name + " " + t.tm).includes(s)).slice(0, 3).map(t => [teamHref(t.tm), t]);
      // names with a word that starts with what was typed come first, then the players with the most possessions since the first season tracked
      const found = named(s), first = plain(s).split(/\s+/)[0], starts = n => plain(n).split(" ").some(w => w.startsWith(first));
      const career = p => p.span ? p.poss : p.poss + (SEAS ? pastOf(p.id).reduce((a, x) => a + x.poss, 0) : 0);
      const P = D.players.concat(retired()).filter(p => found(p.name)).map(p => [p, (plain(p.name).includes(plain(s)) ? 2 : 0) + +starts(p.name), career(p)]).sort((a, b) => b[1] - a[1] || b[2] - a[2]).slice(0, 40).map(([p]) => ["#/player/" + p.id, p]);
      pHits = P.concat(T);
    }
    pAct = Math.min(pAct, Math.max(0, pHits.length - 1));
    html += pHits.map(([h, x], i) => x.tm && x.id
      ? `<a class="opt-row${i === pAct ? " active" : ""}" href="${h}">${av(x)}<span class="nm">${esc(x.name)}</span><span class="meta">${x.span ? `${esc(tmLong(x))} · ${x.span}` : `${esc(teamName(x.tm))} · NPV ${sg(x.npv)}`}</span></a>`
      : `<a class="opt-row${i === pAct ? " active" : ""}" href="${h}"><span class="av" style="display:grid;place-items:center"><span class="team-chip" style="--team:${x.color}"></span></span><span class="nm">${esc(x.city)} ${esc(x.name)}</span><span class="meta">${x.w != null ? `${x.w}–${x.l}` : "On/Off"}</span></a>`).join("");
    res.innerHTML = pHits.length ? html : `<div class="hd">No players or teams match</div>`;
  }
  const openPal = () => { pal.classList.add("open"); pal.setAttribute("aria-hidden", "false"); q.value = ""; pAct = 0; drawPalette(); q.focus(); seasonsLoad().then(() => { if (q.value.trim()) drawPalette(); }, () => {}); };
  const closePal = () => { pal.classList.remove("open"); pal.setAttribute("aria-hidden", "true"); };
  document.getElementById("open-search").onclick = openPal;
  q.addEventListener("input", () => { pAct = 0; drawPalette(); });
  q.addEventListener("keydown", e => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); pAct = Math.max(0, Math.min(pHits.length - 1, pAct + (e.key === "ArrowDown" ? 1 : -1))); drawPalette(); const on = res.querySelector(".active"); if (on) on.scrollIntoView({ block: "nearest" }); }
    else if (e.key === "Enter" && pHits[pAct]) { location.hash = pHits[pAct][0]; closePal(); }
  });
  pal.addEventListener("click", e => { if (e.target === pal || e.target.closest("a")) closePal(); });
  document.addEventListener("keydown", e => {
    const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
    if ((e.key === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !typing)) { e.preventDefault(); openPal(); }
    else if (e.key === "Escape") { closePal(); }
  });

  // ---------------- query: every player season with stats, and the limits set on them. The query is kept in the address, so a link brings it back
  // [key, label, step, (not used), percentile kept (1), explanation]
  const statTip = Object.fromEntries(STATS.flatMap(g => g[1]).map(r => [r[0], r[2]]));
  const QG = [["Rating", [["npv", "NPV", .5, 1.5, 1, TIP.npv], ["off", "Offence", .5, 1.2, 1, TIP.off], ["def", "Defence", .5, 1.2, 1, TIP.def], ["oe", "O-Eff", .5, 1, 1, TIP.oe], ["op", "O-Poss", .5, .6, 1, TIP.op], ["de", "D-Eff", .5, 1, 1, TIP.de], ["dp", "D-Poss", .5, .6, 1, TIP.dp]]],
    ["Per game", [["pts", "Points", 1, 3], ["reb", "Rebounds", 1, 2], ["ast_g", "Assists", 1, 1.5], ["stl_g", "Steals", .5, .4], ["blk_g", "Blocks", .5, .5], ["tov_g", "Turnovers", .5, .7], ["min", "Minutes", 1, 4], ["g", "Games", 5, 10, 0, "Games with a rating that season."]]],
    ["Shooting", [["ts", "True shooting", 1, 2.5, 1, TIP.ts], ["rts", "rTS", 1, 2.5, 0, "Relative true shooting: his true shooting minus the league average that season."], ["fg3", "3P%", 1, 3, 1], ["tpa", "3PA per 100", 1, 2, 0, "Threes he takes per 100 possessions on court. Always per 100, whatever the other stats are set to."], ["ft", "FT%", 1, 5, 1], ["rim_pct", "Rim FG%", 1, 5, 1], ["mid_pct", "Mid FG%", 1, 4, 1], ["sm", "Shot making", 1, 5, 1]]],
    ["Shot selection", [["usg", "Usage", 1, 3, 1], ["tpar", "3PA rate", 5, 8, 1], ["ftr", "FT rate", 5, 8, 1], ["rim_rate", "Rim rate", 5, 8, 1], ["mid_rate", "Mid rate", 5, 8, 1], ["sq", "Shot quality", 1, 4, 1], ["unast", "Unast%", 5, 10, 1]]],
    ["Playmaking and defence", [["ast", "AST%", 1, 5, 1], ["atr", "Assist/turnover", .5, .5, 0, "Assists for every turnover."], ["tov", "TOV%", 1, 2.5, 1], ["orb", "OREB%", 1, 2, 1], ["drb", "DREB%", 1, 3.5, 1], ["stl", "STL%", .5, .5, 1], ["blk", "BLK%", .5, 1, 1]]],
    ["Player", [["age", "Age", 1, 2, 0, "His age on 1 February of that season."], ["ht", "Height", 1, 2, 0, "Listed height. Type it as 6-10."]]]];
  const QS = Object.fromEntries(QG.flatMap(g => g[1]).map(([k, l, step, give, pct, tip]) => [k, { k, l, step, give, pct, tip: tip || statTip[k] || "" }]));
  const RATE = ["npv", "off", "def", "oe", "op", "de", "dp"], BOXK = { min: 0, pts: 1, reb: 2, ast_g: 3, stl_g: 4, blk_g: 5, tov_g: 6, atr: 7 }, BOXN = ["min", "pts", "reb", "ast", "stl", "blk", "tov", "atr"], OPS = [["ge", "at least"], ["le", "at most"], ["in", "between"]];
  let Q = { s: "now", a: 0, b: 0, pos: [], tm: "ALL", min: 500, rows: [{ k: "pts", op: "ge", v: 25 }, { k: "ast", op: "ge", v: 30 }], sort: "npv", dir: -1, drawn: 0, who: null, one: false, est: false, per: false };
  // the seasons looked at, and one season's players: x = the rating line, q = [per game, stats, percentiles]
  const qSpan = () => Q.s === "now" ? [NOW] : span(Q.est ? FIRST : REAL, NOW);
  const qSea = {}, qBio = () => window.NPVBIO || {};
  function seasonRows(y) {
    if (qSea[y]) return qSea[y];
    if (y === NOW) { const ks = STATS.flatMap(g => g[1].map(r => r[0])).concat("ts");
      return qSea[y] = { y, k: Object.fromEntries(ks.map((k, i) => [k, i])), no: [], lg: lgTS(), rows: D.players.map(p => ({ y, x: p, q: [BOXN.map(k => p.box ? p.box[k] : null), ks.map(k => p.st ? p.st[k] : null), ks.map(k => p.pc ? p.pc[k] : null)] })) }; }
    pastOf(""); const S = (window.NPVSTATS || {})[y]; if (!S) return null;
    if (!qSea.by) { qSea.by = {}; past.forEach((xs, id) => xs.forEach(x => { x.name = x.name || (byId[id] || { name: SEAS.players[id][0] }).name; (qSea.by[x.y] = qSea.by[x.y] || []).push(x); })); }
    return qSea[y] = { y, k: Object.fromEntries(S.k.map((k, i) => [k, i])), no: S.no || [], lg: S.ts, rows: (qSea.by[y] || []).map(x => ({ y, x, q: S.p[x.id] || null })) };
  }
  const NOKEY = { stl_g: "stl", blk_g: "blk", tov_g: "tov", atr: "tov" };
  // is this number kept that season at all?
  const kept_ = (S, k) => RATE.includes(k) ? true : k in NOKEY ? !S.no.includes(NOKEY[k]) : k in BOXK || k === "g" || k === "age" || k === "ht" ? true : k === "rts" ? "ts" in S.k : k === "tpa" ? "tpar" in S.k : k in S.k;
  // per 100 possessions: his minutes at his team's pace. The pace comes from the team's seven busiest players (possessions on court over minutes; the middle one of the seven, so one odd line can't move it)
  // 2015-16 is the exception: some possessions there have no line-up, so the players' counts are short and the teams' own are used
  const P16 = Object.fromEntries("ATL93.4 BKN93.2 BOS96 CHA93.4 CHI94.2 CLE91.6 DAL91 DEN93 DET94 GSW96.8 HOU95.3 IND93.6 LAC92.8 LAL94.1 MEM92 MIA91.6 MIL89.7 MIN92.6 NOP94.5 NYK93 OKC94 ORL93.6 PHI95.4 PHX97 POR93.7 SAC97 SAS90.6 TOR90.3 UTA90.5 WAS96".split(" ").map(t => [t.slice(0, 3), t.slice(3) / 48]));
  const PER = new Set(["pts", "reb", "ast_g", "stl_g", "blk_g", "tov_g"]), perOf = S => { if (S.pace) return S.pace; const by = {}; S.rows.forEach(({ x, q }) => { const m = q && q[0][0]; if (m) (by[x.tm] = by[x.tm] || []).push([m * x.g, x.poss / (m * x.g)]); });
    return S.pace = S.y === 2016 ? P16 : Object.fromEntries(Object.entries(by).map(([t, xs]) => { const ps = xs.sort((a, b) => b[0] - a[0]).slice(0, 7).map(z => z[1]).sort((a, b) => a - b); return [t, ps[ps.length >> 1]]; })); };
  // threes tried per 100: his shots, worked back from points, true shooting and the free-throw rate, times the share that were threes
  const shotsOf = (S, r) => { const v = j => raw(S, r, j), pts = v("pts"), ts = v("ts"); return pts && ts ? pts / (2 * ts / 100) / (1 + .44 * (v("ftr") || 0) / 100) : null; };
  const val = (S, r, k, per = Q.per) => { if (k === "tpa") { const a = shotsOf(S, r), n = r.q && r.q[0][0] * perOf(S)[r.x.tm], t = raw(S, r, "tpar"); return a == null || t == null || !n ? null : a * t / n; } const v = raw(S, r, k); if (!per || v == null || !PER.has(k)) return v; const n = r.q[0][0] * perOf(S)[r.x.tm]; return n ? 100 * v / n : null; };
  const raw = (S, r, k) => RATE.includes(k) || k === "g" ? r.x[k] : k === "age" ? (qBio()[r.x.id] ? r.y - qBio()[r.x.id][0] : null) : k === "ht" ? (qBio()[r.x.id] || [])[1] || null : !r.q ? null : k in BOXK ? r.q[0][BOXK[k]] ?? null : k === "rts" ? (r.q[1][S.k.ts] == null ? null : +(r.q[1][S.k.ts] - S.lg).toFixed(1)) : k in S.k ? r.q[1][S.k[k]] : null;
  const qSorted = {};   // ratings have no stored percentile: worked out here, against everyone with 500+ possessions that season
  const pctOf = (S, r, k) => { if (!RATE.includes(k)) return r.q && k in S.k ? r.q[2][S.k[k]] : null; const v = r.x[k]; if (v == null || r.x.poss < 500) return null;
    const xs = qSorted[S.y + k] || (qSorted[S.y + k] = S.rows.filter(z => z.x.poss >= 500 && z.x[k] != null).map(z => z.x[k]).sort((a, b) => a - b)); let lo = 0, hi = xs.length; while (lo < hi) { const m = lo + hi >> 1; if (xs[m] < v) lo = m + 1; else hi = m; } return Math.min(99, Math.round(100 * lo / xs.length)); };
  const feet = v => `${Math.floor(v / 12)}-${v % 12}`, qNum = (k, t) => { t = String(t).replace("−", "-").trim(); const m = k === "ht" && t.match(/^(\d)\s*[-'’ ]\s*(\d{1,2})/); const v = m ? +m[1] * 12 + +m[2] : parseFloat(t.replace(",", ".")); return isNaN(v) ? null : k === "ht" && v > 100 ? Math.round(v / 2.54) : k === "ht" && v < 9 ? Math.round(v * 12) : v; };
  const qShow = (k, v) => v == null ? "–" : k === "ht" ? feet(v) : k === "g" || k === "age" ? v : RATE.includes(k) || k === "sm" || k === "rts" ? sg(v) : (+v).toFixed(1);
  // a number counts as the reader sees it, to one decimal, and the limit itself always counts: a shown 7.6 passes "at least 7.6"
  const passes = (c, u) => { const v = u == null ? null : +(+u).toFixed(1); return v != null && (c.op === "ge" ? v >= c.v : c.op === "le" ? v <= c.v : c.w == null ? v >= c.v : v >= Math.min(c.v, c.w) && v <= Math.max(c.v, c.w)); };   // a range with no top yet is still "at least"
  // a shooting number only counts with enough attempts over the season: 1 a scheduled game for threes, rim and mid-range, half a free throw, 3 shots for the rest. Attempts are worked back from points, true shooting and the rates
  const SHOTS = { fg3: ["tpar", 1], rim_pct: ["rim_rate", 1], mid_pct: ["mid_rate", 1], ft: ["ftr", .5], ts: ["", 3], rts: ["", 3], sm: ["", 3] };
  const enough = (S, r, k) => { if (!SHOTS[k]) return true; const [of, need] = SHOTS[k], v = j => raw(S, r, j), n = shotsOf(S, r); if (n == null) return false; S.len = S.len || Math.max(...S.rows.map(z => z.x.g));
    return n * (of ? (v(of) || 0) / 100 : 1) * r.x.g >= need * S.len; };
  const fitsOne = (S, r, c) => passes(c, val(S, r, c.k)) && enough(S, r, c.k);
  const set = c => c.v != null;
  // the address
  const qWrite = () => [`s_${Q.s}`, Q.pos.length ? "p_" + Q.pos.join("") : "", Q.one ? "b" : "", Q.est ? "e" : "", Q.per ? "h" : "", Q.who ? `w_${Q.who.id}_${Q.who.y}` : "", Q.sort !== "npv" || Q.dir !== -1 ? `o_${Q.sort.replace("_", ".")}_${Q.dir < 0 ? "d" : "a"}` : "", ...Q.rows.filter(set).map(c => [c.k.replace("_", "."), c.op, c.v, ...(c.op === "in" ? [c.w ?? ""] : [])].join("_"))].filter(Boolean).join("~");
  function qRead(s) {
    const n = { ...Q, s: "now", pos: [], rows: [], sort: "npv", dir: -1, who: null, one: false, est: false, per: false }, num = v => v !== "" && isFinite(v) ? +v : null, key = k => k.replace(".", "_");
    decodeURIComponent(s).split("~").forEach(t => { const [k, a, b, c] = t.split("_"), K = key(k);
      if (k === "s") n.s = a === "now" ? "now" : "all"; else if (k === "p") n.pos = ["G", "F", "C"].filter(p => (a || "").includes(p)).slice(0, 1); else if (k === "b") n.one = true; else if (k === "e") n.est = true; else if (k === "h") n.per = true;
      else if (k === "w") { if (+b >= FIRST && +b <= NOW) n.who = { id: a, y: +b }; }
      else if (k === "o") { const q = key(t.slice(2, -2)); if (QS[q] || ["name", "y"].includes(q)) { n.sort = q; n.dir = /a$/.test(t) ? 1 : -1; } }
      else if (QS[K] && OPS.some(o => o[0] === a) && num(b) != null) n.rows.push({ k: K, op: a, v: num(b), w: num(c) }); });
    n.rows = n.rows.slice(0, 12); return n;
  }
  let qLater = 0; const qSave = () => { clearTimeout(qLater); qLater = setTimeout(() => { if (cut(location.hash).p === "query") { history.replaceState(null, "", "#/query/" + qWrite()); at = location.hash; } }, 250); };
  const qReady = ys => ys.every(y => y === NOW || SEAS && (window.NPVSTATS || {})[y]) && !!window.NPVBIO;
  const qGet = ys => Promise.all([ooScript("bio.js?v=1974"), ys.some(y => y < NOW) ? seasonsLoad() : 0, ...ys.filter(y => y < NOW).map(statsLoad)]);
  function renderQuery(arg) {
    if (arg) { const was = qWrite(); if (was !== arg) { Q = qRead(arg); Q.drawn = 0; } }
    // a switch keeps its buttons and only moves the marker, so it changes over like the ones on the other pages
    const seg = (name, aria, o) => `<span class="seg" data-g="${name}" role="group" aria-label="${aria}">${o.map(([v, l]) => `<button type="button" data-do="${name}" data-v="${v}">${l}</button>`).join("")}</span>`;
    app.innerHTML = `<div class="pg pg-players pg-query"><div class="side"><div id="qrows"></div>
      <div class="qend" data-g="end"><button type="button" class="btn ghost sm" id="qadd" data-do="add" aria-haspopup="true">Add a stat</button><button type="button" class="qlink" id="qclear" data-do="clear">Clear</button></div>
      <div class="qset">${seg("era", "Seasons", [["now", "This season"], ["all", "All seasons"]])}<button type="button" class="withest" id="qone" data-g="one" data-do="one" title="Show each player once, in his best season that fits">One per player</button><button type="button" class="withest" id="qest" data-g="est" data-do="est" title="Add ${yrs(FIRST)} to ${yrs(REAL - 1)}, which are estimates from box scores">With estimates</button>${seg("pos", "Position", [["", "All"], ["G", "G"], ["F", "F"], ["C", "C"]])}${seg("per", "How counting stats are shown", [["", "Per game"], ["1", "Per 100"]])}<div id="qwho" data-g="who"></div></div></div>
      <div class="qmain"><div class="qhead"><h1 id="qsay"></h1><span class="count" id="qcount" data-g="count" aria-live="polite"></span></div><div class="main"><div class="table-wrap"><table class="players-table"><thead id="qhead"></thead><tbody id="qbody"></tbody></table></div><p class="qnote" id="qnote" hidden></p></div></div></div>`;
    const $ = s => app.querySelector(s), $$ = s => app.querySelectorAll(s), page = app.firstElementChild, fade = (el, from = .2) => move(el, [{ opacity: from }, { opacity: 1 }], 170);
    const WORD = { "": "Players", G: "Guards", F: "Forwards", C: "Centres" }, low = l => /[A-Z]{2}|%|\d/.test(l) || l === "NPV" ? l : l[0].toLowerCase() + l.slice(1), num = (k, v) => v == null ? "…" : k === "ht" ? feet(v) : String(v).replace("-", "−");
    const field = (c, i, w) => { const v = w ? c.w : c.v; return `<input class="qv" data-i="${i}" data-w="${w}" ${c.k === "ht" ? `type="text" placeholder="6-10"` : `type="number" step="any" inputmode="decimal"`} aria-label="${esc(QS[c.k].l)}${w ? ", highest" : c.op === "in" ? ", lowest" : ""}" value="${v == null ? "" : c.k === "ht" ? feet(v) : v}">`; };
    const nameOf = id => (byId[id] || {}).name || (SEAS && SEAS.players[id] || [""])[0], per = c => Q.per && PER.has(c.k) ? " per 100" : "", box = (i, w = 0) => `.qv[data-i="${i}"][data-w="${w}"]`;
    // a small list under what was clicked: opens and closes like the other menus
    let shutPop = () => {};
    function pop(at, html, done) {
      shutPop(); const p = document.createElement("div"); p.className = "qpop"; p.innerHTML = html; page.append(p); const b = at.getBoundingClientRect(), r = page.getBoundingClientRect(), w = p.offsetWidth, below = b.bottom + 8 + p.offsetHeight < innerHeight || b.top < p.offsetHeight + 90;
      p.style.left = Math.max(0, Math.min(b.left - r.left, r.width - w)) + "px"; p.style.top = (below ? b.bottom - r.top + 8 : b.top - r.top - p.offsetHeight - 8) + "px"; p.style.transformOrigin = below ? "0 0" : "0 100%"; at.setAttribute("aria-expanded", "true"); move(p, [{ opacity: 0, transform: `translateY(${below ? -8 : 8}px) scale(.97)` }, { opacity: 1, transform: "none" }], 140);
      const off = e => { if (!e || !p.contains(e.target) && e.target !== at) shutPop(); }, esc_ = e => { if (e.key === "Escape") { shutPop(); if (at.isConnected) at.focus(); return; } const bs = [...p.querySelectorAll("button:not([disabled])")], n = bs.indexOf(document.activeElement), d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (d && n >= 0) { e.preventDefault(); bs[(n + d + bs.length) % bs.length].focus(); } };
      shutPop = () => { shutPop = () => {}; p.inert = true; const m = move(p, [{ opacity: 1 }, { opacity: 0 }], 90); if (m) { p.style.opacity = 0; m.onfinish = m.oncancel = () => p.remove(); } else p.remove(); if (at.isConnected) at.setAttribute("aria-expanded", "false"); document.removeEventListener("pointerdown", off, true); document.removeEventListener("keydown", esc_, true); };
      document.addEventListener("pointerdown", off, true); document.addEventListener("keydown", esc_, true);
      p.onclick = e => { const x = e.target.closest("[data-v]"); if (x) { shutPop(); done(x.dataset.v); } }; const f = p.querySelector("button:not([disabled])"); if (f) f.focus({ preventScroll: true });
    }
    const statList = (at, done, drop) => pop(at, `<div class="qcols">${QG.map(([h, ks]) => `<div><p>${h === "Per game" && Q.per ? "Per 100 possessions" : h}</p>${ks.map(([k, l]) => `<button type="button" data-v="${k}"${Q.rows.some(c => c.k === k) ? " disabled" : ""}>${Q.per && k === "min" ? "Minutes per game" : l}</button>`).join("")}</div>`).join("")}</div>${drop ? `<button type="button" class="qoff" data-v="-">Remove this stat</button>` : ""}`, done);
    // ---- the query, said as a sentence: the title of the page
    const said = c => `${c.op === "in" && c.w != null ? `between <b>${num(c.k, c.v)}</b> and <b>${num(c.k, c.w)}</b>` : `${c.op === "le" ? "at most" : "at least"} <b>${num(c.k, c.v)}</b>`} ${esc(low(QS[c.k].l))}${per(c)}`;
    const title = () => `${WORD[Q.pos[0] || ""]} ${Q.s === "now" ? "this season" : Q.est ? "in any season" : "in any season since " + yrs(REAL)}${Q.who ? ` with at least the numbers of <b>${esc(nameOf(Q.who.id) || "…")}</b> in ${yrs(Q.who.y)}` : Q.rows.map(said).reduce((a, b, i, xs) => a + (i === 0 ? " with " : i === xs.length - 1 ? " and " : ", ") + b, "")}`;
    const row = (c, i) => `<div class="qr" data-g="r_${c.k}"><span><button type="button" class="qk" data-do="k" data-i="${i}" aria-haspopup="true">${esc(QS[c.k].l)}${per(c)}</button><button type="button" class="qx" data-do="x" data-i="${i}" aria-label="Remove ${esc(QS[c.k].l)}">${X}</button></span><span><button type="button" class="qop" data-do="op" data-i="${i}">${{ ge: "at least", le: "at most", in: "between" }[c.op]}</button>${field(c, i, 0)}${c.op === "in" ? `<em>and</em>${field(c, i, 1)}` : ""}</span></div>`;
    let spoken = "";
    // live = while a number is being typed: everything but the box it is typed in
    function paint(focus, live) {
      if (!live) { shutPop(); const a = document.activeElement, was = a && $("#qrows").contains(a) && a.dataset.do ? `[data-do="${a.dataset.do}"][data-i="${a.dataset.i}"]` : ""; $("#qrows").innerHTML = Q.rows.map(row).join(""); $("#qrows").classList.toggle("many", Q.rows.length > 4); const f = focus || was; if (f && $(f) && !(phone.matches && f.startsWith(".qv"))) $(f).focus({ preventScroll: true }); }
      const now = { era: Q.s, pos: Q.pos[0] || "", per: Q.per ? "1" : "" }; $$(".seg button").forEach(b => b.setAttribute("aria-pressed", now[b.dataset.do] === b.dataset.v));
      ["one", "est"].forEach(k => { const b = $("#q" + k); b.hidden = Q.s === "now"; b.setAttribute("aria-pressed", Q[k]); }); $("#qclear").hidden = !Q.rows.length && !Q.who; matchBar();
      const h = $("#qsay"), t = title(); h.classList.toggle("many", !Q.who && Q.rows.length > 3); if (t !== spoken) { h.innerHTML = t; if (spoken && !live) fade(h, .35); spoken = t; }
      const s = $(".side"); s.style.top = Math.min(74, innerHeight - s.offsetHeight) + "px";   // a long list of stats can still be read to its end
    }
    // everything that can change place, so a change is one movement: the stats and switches on the left, the count, the players
    const parts = () => new Map([...$$("[data-g], #qhead tr, #qbody tr[data-key]")].map(x => [x.dataset.g || x.dataset.key || "head", x]));
    const dirty = (focus, live) => glide(parts, () => { paint(focus, live); run(1); });
    const drop = i => { Q.rows.splice(i, 1); if (!Q.rows.length) Q.who = null; dirty("#qadd"); };
    const DO = {
      era: v => { Q.s = v; dirty(); }, pos: v => { Q.pos = v ? [v] : []; dirty(); }, per: v => perTo(!!v), one: () => { Q.one = !Q.one; dirty(); }, est: () => { Q.est = !Q.est; dirty(); },
      op: (v, i) => { const c = Q.rows[i]; c.op = { ge: "le", le: "in", in: "ge" }[c.op]; Q.who = null; dirty(c.op === "in" && c.w == null ? box(i, 1) : `[data-do="op"][data-i="${i}"]`); const r = $$(".qr")[i]; if (r) fade(r.lastElementChild); },
      k: (v, i, b) => statList(b, k => { if (k === "-") return drop(i); Q.rows[i] = fresh(k); dirty(box(i)); }, true), x: (v, i) => drop(i),
      add: (v, i, b) => statList(b, k => { Q.rows.push(fresh(k)); dirty(box(Q.rows.length - 1)); }),
      clear: () => { Q.rows = []; Q.who = null; if (!["name", "y", "npv"].includes(Q.sort)) { Q.sort = "npv"; Q.dir = -1; } dirty("#qadd"); }
    };
    page.addEventListener("click", e => { const b = e.target.closest("[data-do]"); if (b && !(b.closest(".seg") && b.getAttribute("aria-pressed") === "true")) DO[b.dataset.do](b.dataset.v, +b.dataset.i, b); });
    page.addEventListener("input", e => { const x = e.target, c = x.matches(".qv") && Q.rows[+x.dataset.i]; if (!c) return; c[+x.dataset.w ? "w" : "v"] = qNum(c.k, x.value); Q.loose = !!Q.who; dirty(0, 1); });
    page.addEventListener("focusin", e => { if (e.target.matches(".qv")) e.target.select(); });
    page.addEventListener("change", e => { const x = e.target; if (x.matches(".qv") && Q.loose) { Q.loose = false; Q.who = null; dirty(box(x.dataset.i, x.dataset.w)); } });
    page.addEventListener("keydown", e => { if (e.key === "Enter" && e.target.matches(".qv")) e.target.blur(); });
    // a new stat starts at a number about one player in ten reaches; while matching, at his own number
    function fresh(k) {
      if (Q.who) { const c = his([k])[0]; if (c) return c; } const S = seasonRows(NOW), xs = S.rows.filter(r => r.x.poss >= 500 && enough(S, r, k)).map(r => val(S, r, k)).filter(v => v != null).sort((a, b) => a - b), v = xs[Math.floor(xs.length * .9)];
      return { k, op: "ge", v: v == null ? null : +(QS[k].step >= 1 ? Math.round(v) : v.toFixed(1)), w: null };
    }
    // ---- match a player: his own numbers become the limits
    const MATCH = ["usg", "rts", "tpar", "ast", "orb", "drb", "stl", "blk"];
    const seasonsOf = id => [...(SEAS ? pastOf(id) : []).filter(x => x.poss >= 500), ...(byId[id] && byId[id].poss >= 500 ? [{ ...byId[id], y: NOW }] : [])];
    function his(ks) { const w = Q.who, S = seasonRows(w.y), r = S && S.rows.find(r => r.x.id === w.id); if (!r) return [];
      return ks.filter(k => kept_(S, k) && val(S, r, k) != null && enough(S, r, k)).map(k => ({ k, op: "ge", v: +(+val(S, r, k)).toFixed(1), w: null })); }
    const reach = () => { const w = Q.who; if (w.y !== NOW) Q.s = "all"; if (w.y < REAL) Q.est = true; Q.pos = []; };   // so he is in his own results
    function matched(ks) { const w = Q.who, go = () => { if (page.isConnected && Q.who === w) { Q.rows = his(ks); dirty(); } }; paint(); qReady([w.y]) ? go() : qGet([w.y]).then(go, failed); }
    function matchBar() {
      const box = $("#qwho"), w = Q.who, ss = w ? seasonsOf(w.id).map(x => x.y).sort((a, b) => b - a) : [], is = w ? [w.id, w.y, ss.length, nameOf(w.id)].join() : ""; if (w && box.dataset.is === is) return; box.dataset.is = is;
      if (!w) { if (box.querySelector("#qname")) return; box.className = "qfind"; box.innerHTML = `<label class="field"><span class="sr-only">Match a player</span>${LENS}<input class="input" id="qname" type="search" placeholder="Match a player" autocomplete="off"></label>`; const inp = $("#qname"); let hits_ = [];
        const people = () => { const f = named(inp.value); if (!inp.value.trim()) return []; const seen = new Set(), xs = []; const add = (id, n) => { if (!seen.has(id) && f(n)) { seen.add(id); const s = seasonsOf(id); if (s.length) xs.push([id, n, Math.max(...s.map(x => x.npv)), s]); } }; D.players.forEach(p => add(p.id, p.name)); if (SEAS) Object.entries(SEAS.players).forEach(([id, p]) => add(id, p[0])); return xs.sort((a, b) => b[2] - a[2]).slice(0, 7); };
        const list = () => { box.querySelector(".qhits")?.remove(); if (!inp.value.trim()) return; hits_ = people(); box.insertAdjacentHTML("beforeend", `<div class="qpop qhits">${hits_.map(([id, n, , s], i) => `<button type="button" data-n="${i}" tabindex="-1"${i ? "" : ` class="on"`}>${av({ ...(byId[id] || s[s.length - 1]), id, name: n }, 0, 0)}<span>${esc(n)}<small>${years(Math.min(...s.map(x => x.y)), Math.max(...s.map(x => x.y)))}</small></span></button>`).join("") || `<p>${SEAS ? "No player with 500+ possessions by that name" : "Loading older players\u2026"}</p>`}</div>`); };
        const take = i => { const h = hits_[i]; if (!h) return; const best = h[3].reduce((a, b) => b.npv > a.npv ? b : a), y = Q.s === "now" && h[3].some(x => x.y === NOW) ? NOW : best.y; Q.who = { id: h[0], y }; Q.sort = "npv"; Q.dir = -1; Q.rows = []; reach(); matched(MATCH); };
        inp.oninput = list; inp.onfocus = () => { if (!SEAS) seasonsLoad().then(() => { if (inp.isConnected && document.activeElement === inp) list(); }).catch(() => {}); list(); }; inp.onblur = () => setTimeout(() => box.querySelector(".qhits")?.remove(), 120);
        inp.onkeydown = e => { const bs = [...box.querySelectorAll(".qhits button")], n = bs.findIndex(b => b.matches(".on")); if (e.key === "Enter") { e.preventDefault(); take(Math.max(0, n)); } else if (e.key === "Escape") { inp.value = ""; list(); } else if (/Arrow(Up|Down)/.test(e.key) && bs.length) { e.preventDefault(); bs[n].classList.remove("on"); bs[(n + (e.key === "ArrowDown" ? 1 : -1) + bs.length) % bs.length].classList.add("on"); } };
        box.onpointerdown = e => { const b = e.target.closest(".qhits button"); if (b) { e.preventDefault(); take(+b.dataset.n); } }; return; }
      box.className = "qon"; box.onpointerdown = null; const keep = () => Q.rows.map(c => c.k);
      box.innerHTML = `<p>Matching <b>${esc(nameOf(w.id) || "…")}</b></p>${dd("qy", "", (ss.length ? ss : [w.y]).map(y => [y, yrs(y)]), w.y)}`;
      DDH.qy = v => { Q.who = { ...w, y: +v }; reach(); matched(MATCH.filter(k => Q.rows.some(c => c.k === k)).concat(keep().filter(k => !MATCH.includes(k)))); };
    }
    // changing between per game and per 100: a typed limit becomes what players around that number do on the other scale, and comes back as it was
    function perTo(on) { if (on === Q.per) return; const was = Q.per, S = seasonRows(NOW); Q.per = on;
      const turn = (k, v) => { if (v == null) return v; const xs = S.rows.filter(r => r.x.poss >= 500 && raw(S, r, k)).map(r => [val(S, r, k, was), val(S, r, k, on)]).sort((a, b) => Math.abs(a[0] - v) - Math.abs(b[0] - v)).slice(0, 15).map(z => z[1] / z[0]).sort((a, b) => a - b), n = v * xs[xs.length >> 1]; return QS[k].step >= 1 ? Math.round(n) : +n.toFixed(1); };
      if (Q.who) return matched(Q.rows.map(c => c.k)); Q.rows.forEach(c => { if (!PER.has(c.k)) return; const o = c.was, now = [c.v, c.w]; if (o && o.to[0] === c.v && o.to[1] === c.w) [c.v, c.w] = o.from; else { c.v = turn(c.k, c.v); c.w = turn(c.k, c.w); } c.was = { from: now, to: [c.v, c.w] }; }); dirty(); }
    const failed = () => { if (page.isConnected) { $("#qbody").innerHTML = `<tr><td class="muted qnone">Couldn’t load every season. Refresh to try again.</td></tr>`; $("#qcount").textContent = ""; } };
    let turn = 0, hits = [], more = null, sig = "";
    function run(moving) {
      qSave(); const ys = qSpan(), mine = ++turn; if (moving) { const b = $("#qbody"), q = b.getBoundingClientRect(); Q.drawn = scrollY < 200 || !b.rows.length ? 0 : Math.max(0, Math.ceil((innerHeight - q.top) / (q.height / b.rows.length)) + 20); }   // enough to fill the screen where the visitor is
      if (!qReady(ys)) { $("#qcount").textContent = ys.length > 1 ? "Loading every season…" : "Loading…"; qGet(ys).then(() => { if (mine === turn && page.isConnected) moving ? glide(parts, () => run(1)) : run(); }, failed); return; }
      const conds = Q.rows.filter(set), left = new Map(), ok = fitsOne; hits = [];
      ys.forEach(y => { const S = seasonRows(y); if (!S) return; const gone = conds.filter(c => !kept_(S, c.k)); gone.forEach(c => left.set(c.k, [...(left.get(c.k) || []), y]));
        S.rows.forEach(r => { const x = r.x; if (x.poss < Q.min || Q.pos.length && !Q.pos.includes(x.pos)) return;
          if (conds.every(c => ok(S, r, c))) hits.push([S, r]); }); });
      const keyOf = ([S, r]) => Q.sort === "name" ? r.x.name : Q.sort === "y" ? r.y : val(S, r, Q.sort); const ks = new Map(hits.map(h => [h, keyOf(h)]));
      hits.sort((a, b) => { const x = ks.get(a), y = ks.get(b); return typeof x === "string" ? Q.dir * x.localeCompare(y) : x == null || y == null ? (x == null) - (y == null) : Q.dir * (x - y) || b[1].x.npv - a[1].x.npv; });
      const many = ys.length > 1; if (many && Q.one) { const best = new Map(); hits.forEach(h => { const b = best.get(h[1].x.id); if (!b || h[1].x.npv > b[1].x.npv) best.set(h[1].x.id, h); }); hits = hits.filter(h => best.get(h[1].x.id) === h); }
      const people = many ? new Set(hits.map(h => h[1].x.id)).size : hits.length;
      $("#qcount").textContent = !hits.length ? "Nobody" : many && !Q.one ? `${hits.length.toLocaleString()} ${hits.length === 1 ? "season" : "seasons"} by ${people.toLocaleString()} ${people === 1 ? "player" : "players"}` : `${hits.length.toLocaleString()} ${hits.length === 1 ? "player" : "players"}`;
      // what is missing, and why
      const gone = [...new Set([...left.values()].flat())].sort((a, b) => a - b), names = [...left.keys()].map(k => QS[k].l), and = xs => xs.length < 2 ? xs.join("") : xs.slice(0, -1).join(", ") + " and " + xs[xs.length - 1];
      const notes = !gone.length ? [] : [gone.length === ys.length ? `No ${and(names)} on record for ${many ? "those seasons" : "that season"}.` : `${gone.length} ${gone.length === 1 ? "season is" : "seasons are"} left out (${gone.reduce((a, y, i) => (i && gone[i - 1] === y - 1 ? a[a.length - 1][1] = y : a.push([y, y]), a), []).map(([a, b]) => years(a, b)).join(" and ")}), with no ${and(names)} on record.`];
      if (conds.some(c => SHOTS[c.k])) notes.push("Shooting numbers only count with enough attempts.");
      if (ys.some(y => est(y)) && conds.some(c => RATE.includes(c.k))) notes.push(`NPV before ${yrs(REAL)} is an estimate.`);
      const nt = $("#qnote"); nt.textContent = notes.join(" "); nt.hidden = !notes.length;
      draw(conds, many);
    }
    const room = () => $(".table-wrap").clientWidth;
    function draw(conds, many) {
      const cols = [...new Set(conds.map(c => c.k))], extra = ["g", "min", "pts", "reb", "ast_g"].filter(k => !cols.includes(k)), seen = [...cols, ...extra.slice(0, phone.matches ? Math.max(2, 8 - cols.length) : Math.max(0, Math.min(8, Math.floor((room() - 432) / 72)) - cols.filter(k => k !== "npv").length))].filter(k => k !== "npv"), pcs = new Set(conds.filter(c => c.pc).map(c => c.k));
      const n = seen.length, W = room(), need = 432 + 60 * n, wide = !phone.matches && need > W, one = phone.matches ? 0 : Math.min(98, Math.floor(((wide ? need : W) - 432) / Math.max(1, n)));   // even columns that stay put from one query to the next
      const tb = $(".players-table"); tb.style.cssText = phone.matches ? "" : `table-layout:fixed${wide ? `;min-width:${need}px` : ""}`; tb.parentNode.classList.toggle("qwide", wide); tb.classList.toggle("tight", n > 6);
      const head = (k, l, tip, c) => `<th class="sortable${k === "name" ? "" : " r"} ${c}" data-k="${k}"${one && k !== "name" ? ` style="width:${k === "npv" ? 96 : one}px"` : ""}${Q.sort === k ? ` aria-sort="${Q.dir < 0 ? "descending" : "ascending"}"` : ""}><span class="thl">${tl(l, tip)}<span class="arrow${Q.dir < 0 ? "" : " up"}"></span></span></th>`, npvH = head("npv", "NPV", TIP.npv, "c-npv");
      $("#qhead").innerHTML = `<tr><th class="r c-rank">#</th>${head("name", "Player", "", "c-name")}${phone.matches ? npvH : ""}${seen.map(k => head(k, (({ g: "G", min: "Min", pts: "Pts", reb: "Reb", ast_g: "Ast", stl_g: "Stl", blk_g: "Blk", tov_g: "TO", atr: "AST/TO", tpa: "3PA/100", ts: "TS%", usg: "Usage" })[k] || QS[k].l) + (Q.per && PER.has(k) ? "/100" : ""), Q.per && PER.has(k) ? "Per 100 possessions, from his minutes and his team’s pace." : QS[k].tip, cols.includes(k) ? "q-on" : "")).join("")}${phone.matches ? "" : npvH}</tr>`;
      const cell = (S, r, k) => { const v = val(S, r, k), p = pcs.has(k) ? pctOf(S, r, k) : null; return `<td class="r num${cols.includes(k) ? " q-on" : ""}${RATE.includes(k) ? " " + cls(v) : ""}">${qShow(k, v)}${p == null ? "" : `<small class="q-pc">${ordinal(p)}</small>`}</td>`; };
      const line = ([S, r], i) => { const x = r.x, now = r.y === NOW, p = now ? x : { ...x, name: x.name }, e = est(r.y), npv = `<td class="r num signed c-npv ${cls(x.npv)}">${sg(x.npv)}${pcs.has("npv") ? `<small class="q-pc">${ordinal(pctOf(S, r, "npv") ?? 0)}</small>` : ""}</td>`;
        return `<tr data-id="${x.id}" data-key="${x.id}-${r.y}"${Q.who && Q.who.id === x.id && Q.who.y === r.y ? ` class="q-me"` : ""}><td class="r num faint c-rank">${i + 1}</td><td class="c-name"><span class="pcell">${av(p, 0, i > 12)}<span class="nmw"><a class="plink" href="#/player/${x.id}${now ? "" : "/" + r.y}">${esc(x.name)}</a><small>${many ? yrs(r.y) + " · " : ""}<span class="tf">${esc(now ? teamName(x.tm) : tmLong(x))}</span><span class="ts">${now ? x.tm : tmAb(x)}</span>${e ? " " + EST : ""}</small></span></span></td>${phone.matches ? npv : ""}${seen.map(k => cell(S, r, k)).join("")}${phone.matches ? "" : npv}</tr>`; };
      const body = $("#qbody"), first = Math.max(Q.drawn, Math.ceil(innerHeight / 60) + 6);
      body.innerHTML = hits.slice(0, first).map(line).join("") || `<tr><td colspan="${seen.length + 3}" class="qnone">Nobody. Loosen a number or remove a stat.</td></tr>`;
      Q.drawn = Math.min(first, hits.length); more = n => { if (Q.drawn >= hits.length) return false; body.insertAdjacentHTML("beforeend", hits.slice(Q.drawn, Q.drawn + n).map((h, i) => line(h, Q.drawn + i)).join("")); Q.drawn += n; return true; };
      body.onclick = e => { const tr = e.target.closest("tr[data-id]"); if (tr && !e.target.closest("a") && !String(getSelection())) location.hash = tr.querySelector(".plink").hash; };
      $$("th[data-k]").forEach(th => th.onclick = () => { const k = th.dataset.k; if (Q.sort === k) Q.dir *= -1; else { Q.sort = k; Q.dir = k === "name" ? 1 : -1; } dirty(); });
      const is = Q.per + seen.join(); if (sig && sig !== is) $$("#qbody tr:nth-child(-n+20) .num:not(.c-rank):not(.c-npv)").forEach(c => fade(c, 0)); sig = is;
    }
    const down = () => { if (!page.isConnected) return window.removeEventListener("scroll", down); const b = $("#qbody"); while (more && b.getBoundingClientRect().bottom < innerHeight * 3 && more(40)); }; window.addEventListener("scroll", down, { passive: true });
    let was = innerWidth, late = 0; const fit = () => { if (!page.isConnected) return window.removeEventListener("resize", fit); if (innerWidth === was) return; was = innerWidth; clearTimeout(late); late = setTimeout(() => { if (page.isConnected) { paint(0, 1); run(1); } }, 120); }; window.addEventListener("resize", fit);
    paint(); run(); if (Q.who && !nameOf(Q.who.id)) seasonsLoad().then(() => { if (page.isConnected) paint(); }).catch(() => {});
    if (!thrifty()) idle(() => { if (page.isConnected) qGet(span(FIRST, NOW)).catch(() => {}); });   // the rest of history follows quietly, so "All seasons" has nothing to wait for
  }

  // ---------------- router
  // from: the list a profile was opened from
  let leaveHome = null, lastPage = null, toTop = false, from = "players"; const spots = new Map();
  if ("scrollRestoration" in history) { history.scrollRestoration = "manual"; window.addEventListener("pagehide", () => { history.scrollRestoration = "auto"; }); }

  // the top bar slips away while reading down and comes back on the way up; the line under the open tab slides across
  const root = document.documentElement, bar = document.querySelector(".topbar"), nav = document.querySelector(".nav"), line = nav.appendChild(Object.assign(document.createElement("i"), { className: "nav-ink" }));
  let lastY = 0;
  const jump = y => { window.scrollTo(0, y); lastY = window.scrollY; root.classList.toggle("bar-up", false); };
  window.addEventListener("scroll", () => { const y = Math.max(0, window.scrollY), d = y - lastY; if (Math.abs(d) < 6) return; lastY = y; root.classList.toggle("bar-up", d > 0 && y > 140 && !bar.contains(document.activeElement)); }, { passive: true });
  bar.addEventListener("focusin", () => root.classList.remove("bar-up"));
  function ink() { const a = nav.querySelector('[aria-current="page"]'); line.style.opacity = a ? 1 : 0; if (a) line.style.transform = `translateX(${a.offsetLeft}px) scaleX(${a.offsetWidth / 100})`; }
  window.addEventListener("resize", ink); if (window.ResizeObserver) new ResizeObserver(ink).observe(nav); if (document.fonts) document.fonts.ready.then(ink);
  // the tabs and the logo always start at the top, even when that page is already open
  document.querySelectorAll(".brand, .nav a").forEach(a => a.addEventListener("click", () => { const same = new URL(a.href).hash === (location.hash || "#/"); if (same) window.scrollTo({ top: 0, behavior: calm.matches ? "auto" : "smooth" }); else toTop = true; }));

  // moving between pages: the new page is put up at once, then eases in; the photo or logo that was clicked flies to its place on top of it
  const shown = sel => { const el = [...document.querySelectorAll(sel)].find(x => { const b = x.getBoundingClientRect(); return onScreen(b) && b.bottom > 40; }); return el || null; };
  const cut = h => { const [p, a, b, c] = h.replace(/^#\/?/, "").split("/"); return { p: ["player", "onoff", "peak", "playoffs", "teams", "team", "query"].includes(p) ? p : p === "about" || p === "players" ? p : "home", a: p === "onoff" ? (a || "").split("@")[0] : a, ids: [b, c].filter(Boolean) }; };
  // where a player's photo, or a team's logo, sits on a page
  const spot = (v, id, tm, landing) => v.p === "home" ? (tm ? null : shown(`.h-pic[data-id="${id}"] .h-face`)) : tm && v.p === "teams" ? shown(`#tbody tr[data-tm="${tm}"] .tlogo img:is(.lt, .dk)`) : tm && v.p === "team" ? shown(".crest .tlogo") : v.p === "team" ? shown(`#tbody tr[data-id="${id}"] .av`) : tm ? (v.a ? shown(".tl-logo:is(.lt, .dk)") : shown(`.oo-teams a[data-tm="${tm}"] .tlogo img`))
    : v.p === "query" ? shown(`#qbody tr[data-id="${id}"] .av`) : v.p === "players" || v.p === "peak" || v.p === "playoffs" ? shown(`#pbody tr[data-id="${id}"] .av`) : v.p === "player" ? shown(".hero .shot")
    : v.ids.includes(id) ? shown(`.oo-face[data-id="${id}"] .in`) : shown(`.oo-players [data-id="${id}"] .pic`);
  let at = location.hash, flight = null;
  // The flying picture is an exact copy of the one it lands on, at its final size, so nothing shifts when the real one takes over.
  // a = where it starts, src = the picture that was there (kept if it's the sharper of the two)
  const LOOK = ["width", "height", "border-radius", "overflow", "background-color", "background-image", "object-fit", "object-position", "transform", "transform-origin", "filter", "opacity", "position", "inset", "display", "mask-image", "mask-composite", "-webkit-mask-image", "-webkit-mask-composite"];
  const dress = (to, from) => { const c = getComputedStyle(from); LOOK.forEach(k => to.style.setProperty(k, c.getPropertyValue(k))); to.style.transition = to.style.animation = "none"; };
  function fly(a, src, land) {
    const b = land.getBoundingClientRect(), tag = land.matches("img"), copy = land.cloneNode(true), box = document.createElement("div"); if (!b.width || !a.width) return;
    const own = getComputedStyle(land), w = parseFloat(own.width) || b.width, h = parseFloat(own.height) || b.height, k = a.height / h;   // its true size, fractions included
    const ims = tag ? [land] : [...land.querySelectorAll("img")], cps = tag ? [copy] : [...copy.querySelectorAll("img")]; dress(copy, land); if (!tag) ims.forEach((m, i) => dress(cps[i], m));
    Object.assign(copy.style, { width: w + "px", height: h + "px", margin: 0, ...(tag ? { position: "static", transform: "none" } : { position: "relative", inset: "auto" }) });
    if (cps.length && a.height > h && src) cps[cps.length - 1].src = src;   // going from big to small: keep the sharp one on the way
    cps.forEach(m => { m.removeAttribute("loading"); m.decoding = "sync"; });
    box.className = "flyer"; box.setAttribute("aria-hidden", "true"); box.style.cssText = `left:${b.left + (b.width - w) / 2}px;top:${b.top + (b.height - h) / 2}px;width:${w}px;height:${h}px`; box.append(copy); document.body.append(box); land.style.visibility = "hidden";
    let ok; flying = new Promise(r => { ok = r; });
    const y0 = window.scrollY, follow = () => { box.style.marginTop = y0 - window.scrollY + "px"; };   // stays with the page if it's scrolled mid-flight
    window.addEventListener("scroll", follow, { passive: true });
    const end = () => { if (flight !== end) return; flight = flying = null; window.removeEventListener("scroll", follow); land.style.visibility = ""; box.remove(); ok(); }; flight = end;
    const far = Math.hypot(a.left - b.left, a.top - b.top), ms = Math.round(Math.min(440, 320 + far / 8));   // unhurried, so the eye can follow it; the page underneath is already there
    const m = travelTo(box, [{ transform: `translate(${a.left + a.width / 2 - b.left - b.width / 2}px, ${a.top + a.height / 2 - b.top - b.height / 2}px) scale(${k})` }, { transform: "none" }], ms);
    if (m) { m.onfinish = m.oncancel = end; setTimeout(end, ms + 250); } else end();
  }
  // changing pages: the page being left stays on screen for a moment, above the new one, and fades while the new one arrives. Rows out of sight are dropped first, so it is light to move
  let ghost = null;
  function leave(page) {
    if (ghost) ghost(1);
    const rows = [...page.querySelectorAll("tbody tr")], seen = rows.filter(r => onScreen(r.getBoundingClientRect())), first = seen[0], keep = new Set(seen), r = page.getBoundingClientRect(), y = first && first.getBoundingClientRect().top, box = document.createElement("div");
    box.className = "ghost"; box.inert = true; box.setAttribute("aria-hidden", "true");
    rows.forEach(x => { if (!keep.has(x) && x.parentNode.id !== "psize") x.remove(); }); page.querySelectorAll("[id]").forEach(x => { if (x.id !== "psize") x.removeAttribute("id"); });
    page.style.cssText += `;position:absolute;margin:0;left:${r.left}px;top:${r.top}px;width:${r.width}px`; box.append(page); document.body.append(box);
    if (first && r.top < 0) page.style.top = r.top + y - first.getBoundingClientRect().top + "px";
    let going = false; const end = () => { box.remove(); if (ghost === go) ghost = null; };
    const go = ghost = now => { if (now) return end(); if (going) return; going = true; box.style.opacity = 0;
      const a = box.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 170, easing: "ease-out" }); a.onfinish = a.oncancel = end; setTimeout(end, 400);
      if (page.matches(".home")) page.querySelector("canvas").animate([{ transform: "none" }, { transform: "scaleY(0)" }], { duration: 170, easing: "ease-in", fill: "forwards" }); };
    return go;
  }
  // the menu word on the home page and the heading of the page it opens are the same word: one grows into the other
  const word = v => app.querySelector(v.p === "home" ? `.h-menus [data-k="${v.w}"]` : "h1"), ink0 = n => { const r = document.createRange(); r.selectNodeContents(n); return r.getBoundingClientRect(); };
  const around = n => { const out = []; for (; n && n !== app.firstElementChild; n = n.parentElement) out.push(...[...n.parentElement.children].filter(x => x !== n)); return out; };
  function travel() {
    if (flight) flight();
    ooTake();
    const A = cut(at), B = cut(location.hash); at = location.hash;
    if (lastPage) spots.set(lastPage, window.scrollY); if (["players", "peak", "playoffs"].includes(lastPage)) L.need = inView();
    if (calm.matches || document.hidden) return route();
    const same = A.p === "onoff" && B.p === "onoff" && A.a && A.a === B.a, tm = A.p === "onoff" && B.p === "onoff" && !same ? A.a || B.a : A.p === "teams" && B.p === "team" ? B.a : A.p === "team" && B.p === "teams" ? A.a : "";
    const id = same ? B.ids.find(i => !A.ids.includes(i)) || A.ids.find(i => !B.ids.includes(i)) : A.p === "player" ? A.a : B.p === "player" ? B.a : "";
    const el = !(id || tm) || (A.p === B.p && !same && !tm) ? null : spot(A, id, tm), img = el && (el.matches("img") ? el : el.querySelector("img:last-of-type")), a = el && el.getBoundingClientRect(), src = img && (img.currentSrc || img.src);
    const here = at, was = app.firstElementChild, W = ["players", "peak", "playoffs", "teams", "onoff"], key = v => W.includes(v.p) && !v.a ? v.p : "", w1 = A.p === "home" ? key(B) : B.p === "home" ? key(A) : "", n0 = w1 && word({ ...A, w: w1 }), r0 = n0 && ink0(n0);
    const parts = () => new Map([".oo-card2", ".oo-players"].map(q => [q, app.querySelector(q)]).filter(x => x[1])), old = same ? new Map([...parts()].map(([q, x]) => [q, x.getBoundingClientRect()])) : null;
    // everything is measured where it will finally sit, before anything on the new page starts to move
    const gone = same || !was ? null : leave(was); if (gone) { if (r0 && onScreen(r0)) n0.style.visibility = "hidden"; if (img) img.style.visibility = "hidden"; }
    const arrive = () => { if (gone) gone(); if (at !== here) return;
      const n1 = r0 && onScreen(r0) && word({ ...B, w: w1 }), r1 = n1 && ink0(n1);
      const land = el && spot(B, id, tm, 1), blocks = same ? [...parts()].map(([q, x]) => [x, old.get(q), x.getBoundingClientRect()]) : [];
      if (land) fly(a, src, land);
      if (same) blocks.forEach(([x, o, n]) => { const dy = o ? o.top - n.top : 0; if (!o) move(x, [{ opacity: 0 }, { opacity: 1 }], 240); else if (Math.abs(dy) > 1) travelTo(x, [{ transform: `translateY(${dy}px)` }, { transform: "none" }], 260); });
      else if (B.p === "player" || B.p === "team" && tm) settle(app.querySelectorAll(".hero .who, .hero .tot, .main > .sec"));
      else if (r1 && r1.width) { const b = n1.getBoundingClientRect(), k = r0.height / r1.height; n1.style.transformOrigin = `${r1.left - b.left}px ${r1.top - b.top}px`;
        around(n1).forEach(x => x.matches("canvas") ? move(x, [{ opacity: 0, transform: "scaleY(.02)" }, { opacity: 1, transform: "none" }], 260) : move(x, [{ opacity: 0 }, { opacity: 1 }], 240, 20)); travelTo(n1, [{ transform: `translate(${r0.left - r1.left}px, ${r0.top - r1.top}px) scale(${k})` }, { transform: "none" }], 340); }
      else if (land) move(app.firstElementChild, [{ opacity: 0 }, { opacity: 1 }], 240);   // only fades: a page that slid would carry the landing spot with it
      else settle([app.firstElementChild].filter(Boolean)); };
    const w = route(); if (w && w.then && (!app.firstElementChild || app.firstElementChild === was || el && !spot(B, id, tm, 1))) w.then(arrive, () => { if (gone) gone(); }); else arrive();   // some pages, or the picture's place on them, arrive a moment later
    return w;
  }
  // old addresses still work: everything that was removed opens the home page
  function route() {
    let waitFor, [page, arg, arg2, arg3] = location.hash.replace(/^#\/?/, "").split("/");
    if (page === "teams" && !TMS.length || page === "team" && !tmsOf[arg]) { page = teamOf[arg] ? "onoff" : TMS.length ? "teams" : "home"; arg2 = arg3 = ""; if (page !== "onoff") arg = ""; history.replaceState(null, "", `#/${page === "home" ? "" : page}${arg ? "/" + arg : ""}`); }
    else if (!["player", "players", "peak", "playoffs", "teams", "team", "onoff", "query", "about"].includes(page)) { if (page) history.replaceState(null, "", "#/"); page = "home"; arg = ""; }
    if (page === "home" && !window.NPVhome) page = "players";   // home.js didn't load
    if (leaveHome) { leaveHome(); leaveHome = null; } root.dataset.page = page;
    if (["players", "peak", "playoffs"].includes(page)) { from = page; L = LISTS[page]; }
    if (page === "team") from = "team/" + arg; if (page === "query") from = "query"; if (page === "home") from = "home";
    const nav = page === "team" || page === "player" && from.startsWith("team/") ? "teams" : page === "player" ? from === "home" ? "players" : from : page;
    document.querySelectorAll("[data-route]").forEach(a => a.setAttribute("aria-current", a.dataset.route === nav ? "page" : "false"));
    const key = page === "player" || page === "team" ? page + "/" + arg : page === "onoff" ? "onoff/" + (arg || "").split("@")[0] : page;
    if (page === "player") waitFor = renderPlayer(arg, +arg2 || 0);
    else if (page === "peak") waitFor = renderPeak();
    else if (page === "playoffs") waitFor = renderPlayoffs();
    else if (page === "query") renderQuery(arg);
    else if (page === "onoff") waitFor = renderOnOff(arg, arg2, arg3);
    else if (page === "teams") renderTeams();
    else if (page === "team") renderTeam(arg);
    else if (page === "about") renderAbout();
    else if (page === "home") leaveHome = window.NPVhome(app, { pic: (p, w) => pic(p.id, p.y || 0, p.y ? p.tm : "", w), none: p => ini(p.name, p.tm, p.y), team: tmLong, bests: () => SEAS ? bests() : null, since: yrs(REAL), lg: lgTS(), thrifty, load: seasonsLoad, post: homePost, loadPost: () => Promise.all([seasonsLoad(), postLoad()]), logo: tm => logo(tm, root.dataset.theme === "dark" ? "500-dark" : "500") });
    else renderPlayers(arg);
    closePal(); hideTip();
    // back to a list from something opened from it: return to the same spot. Everywhere else starts at the top
    if (key !== lastPage) { const back = !toTop && lastPage && (((["players", "peak", "playoffs", "query"].includes(key) || key.startsWith("team/")) && lastPage.startsWith("player/")) || (key === "teams" && lastPage.startsWith("team/")) || (key === "onoff/" && lastPage.startsWith("onoff/"))); jump(back ? spots.get(key) || 0 : 0); }
    else if (toTop) jump(0);
    toTop = false; lastPage = key; ink();
    document.title = page === "home" ? "NPV: NBA player impact" : (page === "players" ? "Players" : page === "player" && byId[arg] ? byId[arg].name : page === "about" ? "About" : page === "onoff" ? "On/Off" : page === "peak" ? "Peak" : page === "playoffs" ? "Playoffs" : page === "query" ? "Query" : page === "teams" ? "Teams" : page === "team" ? teamName(arg) : page === "player" && SEAS && SEAS.players[arg] ? SEAS.players[arg][0] : "Player") + " · NPV";
    return waitFor;
  }
  document.getElementById("foot-updated").textContent = `Updated ${M.updated} (Melbourne time), through games of ${M.through}.`;
  window.addEventListener("hashchange", travel);
  ooTake(); at = location.hash; route();

  // once the first page is up, get everything else ready in the background: the list's photos, team logos, then On/Off
  function warm() {
    const dark = document.documentElement.dataset.theme === "dark", ids = D.players.filter(p => p.poss >= MIN_POSS).sort((a, b) => b.npv - a.npv).map(p => p.id);
    later(ids.slice(0, 50).map(small));
    later(D.teams.map(t => logo(t.tm, dark ? "500-dark" : "500")));
    later(ids.slice(50).map(small));
    if (!thrifty()) seasonsLoad().then(() => { idle(() => pastOf("")); return postLoad(); }).catch(() => {});   // and sorted by player, so the first look at Peak has nothing to wait for
    ooWarmAll();
  }
  if (root.dataset.in && !window.NPVhome) delete root.dataset.in;   // the opening didn't load: show the page
  const soon = () => Promise.resolve(window.NPVopen).then(() => (window.requestIdleCallback || (f => setTimeout(f, 150)))(warm));
  if (document.readyState === "complete") soon(); else window.addEventListener("load", soon, { once: true });
})();
