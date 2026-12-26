/* NPV dashboard: players, player profiles, on/off, about. Data: window.NPV (data.js). */
(function () {
  "use strict";
  const D = window.NPV, M = D.meta;
  const app = document.getElementById("app");
  const phone = window.matchMedia("(max-width: 760px)");
  D.players.forEach(p => { p.off = p.oe + p.op; p.def = p.de + p.dp; p.off_g = p.oe_g + p.op_g; p.def_g = p.de_g + p.dp_g; });
  const byId = Object.fromEntries(D.players.map(p => [p.id, p]));
  const teamOf = Object.fromEntries(D.teams.map(t => [t.tm, t]));
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const sg = (v, d = 1) => { if (v == null || isNaN(v)) return "–"; const r = +Number(v).toFixed(d); return (r > 0 ? "+" : r < 0 ? "−" : "") + Math.abs(r).toFixed(d); };
  const cls = v => v > 0.05 ? "pos" : v < -0.05 ? "neg" : "";
  const money = v => (v < 0 ? "−" : "") + "$" + (Math.abs(v) / 1e6).toFixed(1) + "M";
  const fold = t => String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  // names as typed into a search: no accents, apostrophes or full stops, so "oneal" finds O'Neal; every word typed must be in the name
  const plain = t => fold(t).replace(/['’‘.]/g, "").replace(/-/g, " ");
  const named = typed => { const ws = plain(typed).split(/\s+/).filter(Boolean); return name => { const n = plain(name); return ws.every(w => n.includes(w)); }; };
  const ordinal = r => r + (r % 100 >= 11 && r % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][r % 10] || "th");
  const teamName = tm => { const t = teamOf[tm]; return t ? t.city + " " + t.name : tm; };
  const fmtDate = s => { const d = new Date(s + "T12:00:00"); return isNaN(d) ? s : d.toLocaleDateString("en-AU", { day: "numeric", month: "short" }); };
  const pool500 = () => D.players.filter(x => x.poss >= 500);
  const N500 = pool500().length;

  // ---------------- motion. Everything still works, without movement, for anyone who has asked their device for less of it
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)"), EASE = "cubic-bezier(.16, 1, .3, 1)";
  const move = (el, frames, ms, delay = 0) => { if (el && el.animate && !calm.matches) return el.animate(frames, { duration: ms, delay, easing: EASE, fill: "backwards" }); };
  const settle = (els, step = 45, from = 0) => [...els].forEach((el, i) => move(el, [{ opacity: 0, transform: "translateY(14px)" }, { opacity: 1, transform: "none" }], 520, from + Math.min(i, 6) * step));
  const onScreen = r => r.bottom > 0 && r.top < window.innerHeight && r.width > 0;
  // redraw a list and let everything glide from where it was to where it is now; newcomers fade up
  function glide(find, draw) {
    const was = new Map(); if (!calm.matches) find().forEach((el, k) => { const b = el.getBoundingClientRect(); if (onScreen(b)) was.set(k, b); });
    draw(); if (calm.matches) return;
    let n = 0; const go = [];
    find().forEach((el, k) => { const b = el.getBoundingClientRect(); if (onScreen(b)) go.push([el, was.get(k), b]); });      // measure everything first, then move
    go.forEach(([el, a, b]) => {
      if (!a) { move(el, [{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }], 380, Math.min(n++, 10) * 16); return; }
      const x = a.left - b.left, y = a.top - b.top; if (Math.abs(x) + Math.abs(y) < 1) return;
      el.classList.add("gliding"); el.style.zIndex = y > 0 ? 2 : 1;
      const m = move(el, [{ transform: `translate(${x}px, ${y}px)` }, { transform: "none" }], 460); if (m) m.onfinish = m.oncancel = () => { el.classList.remove("gliding"); el.style.zIndex = ""; };
    });
  }

  // ---------------- small building blocks
  const CHEV = `<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 3.5 5 6.5 8 3.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const CHECK = `<svg class="ck" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 6.2 5 8.6 9.5 3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const LENS = `<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="5.2" stroke="currentColor" stroke-width="1.5" fill="none"/><path d="M11 11l3.6 3.6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`;
  const RO = cl => `<svg class="${cl}" viewBox="0 0 249 161" aria-hidden="true"><use href="#ro"/></svg>`;
  // a label with an explanation: dotted underline, shown on hover, focus or tap
  const tl = (l, t) => t ? `<span class="tl" tabindex="0" data-tip="${esc(t)}" aria-description="${esc(t)}">${l}</span>` : l;
  const logo = (tm, v) => `https://a.espncdn.com/combiner/i?img=/i/teamlogos/nba/${v}/${({ GSW: "gs", NOP: "no", NYK: "ny", SAS: "sa", UTA: "utah", WAS: "wsh" })[tm] || tm.toLowerCase()}.png&h=120&w=120`;
  // players ESPN has no headshot of: a 600 x 436 picture in site/, or the NBA's own
  const OWN = { "5106708": "photo-5106708.webp", "4997530": "https://cdn.nba.com/headshots/nba/latest/1040x760/1631215.png" };
  const hs = id => OWN[id] || `https://a.espncdn.com/i/headshots/nba/players/full/${id}.png`;
  const hsm = (id, w) => OWN[id] || `https://a.espncdn.com/combiner/i?img=/i/headshots/nba/players/full/${id}.png&w=${w}&h=${Math.round(w * .727)}`;   // small copies load far faster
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
  const small = id => hsm(id, 144);
  const av = (p, lg, wait) => `<span class="av${lg ? " lg" : ""}"><img src="${small(p.id)}" alt="" decoding="sync"${wait ? ` loading="lazy"` : ""} onerror="this.remove()"></span>`;
  // a bigger photo: until it has arrived the small one stands in, so the space is never blank
  const photo = (id, u, alt = "") => `${ready(u) ? "" : `<img class="lo" src="${small(id)}" alt="" decoding="sync" onerror="this.remove()">`}<img src="${u}" alt="${esc(alt)}" decoding="sync" onload="NPVphoto(this)" onerror="this.remove()">`;
  window.NPVphoto = im => { const b = im.previousElementSibling; if (!b) return; const m = move(im, [{ opacity: 0 }, { opacity: 1 }], 280); if (m) m.onfinish = () => b.remove(); else b.remove(); };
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
    ppg: "Possessions he's on court for a game, garbage time removed.",
    poss: "Possessions he's been on court for this season, garbage time removed.",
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

  // ---------------- ranks and grades (players with 500+ possessions)
  function rankBy(p, get, hi = 1) {
    if (p.poss < 500) return null;
    const v = get(p); if (v == null || isNaN(v)) return null;
    return 1 + pool500().map(get).filter(x => x != null && (hi ? x > v : x < v)).length;
  }
  const rankNum = (p, k) => rankBy(p, x => x[k]);
  function grade(p, k) {
    if (p.poss < 500) return "Small sample";
    const pool = pool500(), pct = pool.filter(x => x[k] < p[k]).length / pool.length;
    return pct >= 0.95 ? "Elite" : pct >= 0.8 ? "Very good" : pct >= 0.6 ? "Above average" : pct >= 0.4 ? "Average" : pct >= 0.2 ? "Below average" : "Poor";
  }
  const medal = r => r === 1 ? "m-gold" : r === 2 ? "m-silver" : r === 3 ? "m-bronze" : "";
  const rankTxt = r => !r ? "Under 500 poss." : r <= 10 ? ordinal(r) + " in the league" : ordinal(r) + " of " + N500;
  function banners() { return [].concat(M.warnings || []).map(w => `<div class="banner"><span class="ic">!</span><span>${esc(w)}</span></div>`).join(""); }
  function seg(name, opts, cur) {
    return `<div class="seg" role="group" aria-label="${name}">${opts.map(([v, l]) =>
      `<button type="button" data-seg="${name}" data-v="${v}" aria-pressed="${String(v) === String(cur)}">${l}</button>`).join("")}</div>`;
  }

  // ---------------- players
  const fresh = () => ({ sort: "npv", dir: -1, mode: "rate", team: "ALL", yr: [], pos: [], find: "", when: 0, multi: false }), LISTS = { players: fresh(), peak: fresh() };
  let L = LISTS.players; const peak = () => L === LISTS.peak;
  const MIN_POSS = 250;   // the table only lists players with this many possessions
  // past seasons: seasons.js, made by scripts/build_past_seasons.R, fetched when Peak or a profile first needs it
  const NOW = 2000 + +M.season.slice(-2), FIRST = 2014, PEAK_POSS = 2000, YEAR_POSS = 500, yrs = y => `${y - 1}–${String(y).slice(2)}`;
  const DOUBT = { 2004: "it’s the first season tracked", 2016: "the play-by-play is missing some made shots" };   // seasons to treat with more care, and why
  const seasonsLoad = () => ooScript("seasons.js?v=" + FIRST);
  // teams under the name they had that season: [team today, first and last season, short name, full name, colour]
  const ONCE = [["OKC", 0, 2008, "SEA", "Seattle SuperSonics", "#00653a"], ["BKN", 0, 2012, "NJN", "New Jersey Nets", "#002a60"], ["NOP", 2006, 2007, "NOK", "New Orleans/Oklahoma City Hornets", "#00778b"],
    ["NOP", 0, 2013, "NOH", "New Orleans Hornets", "#00778b"], ["CHA", 2005, 2014, "CHA", "Charlotte Bobcats", "#b8481a"]];
  const once = (tm, y) => y && ONCE.find(o => o[0] === tm && y >= o[1] && y <= o[2]);
  const tmAb = x => (once(x.tm, x.y) || [])[3] || x.tm, tmLong = x => (once(x.tm, x.y) || [])[4] || teamName(x.tm);
  let past = null;   // id -> his finished seasons, oldest first
  function pastOf(id) {
    if (!past) { past = new Map(); for (let y = FIRST; y < NOW; y++) (NPVPAST.seasons[y] || []).forEach(([i, tm, g, poss, oe, op, de, dp, npv]) => { const x = { y, id: i, tm, g, poss, oe, op, de, dp, npv, off: oe + op, def: de + dp, ppg: poss / g, when: yrs(y) }; if (past.has(i)) past.get(i).push(x); else past.set(i, [x]); }); }
    return past.get(id) || [];
  }
  const best = xs => xs.filter(x => x.poss >= PEAK_POSS).reduce((a, x) => !a || x.npv > a.npv ? x : a, null);
  const peaks = {};   // "best": each player's best finished season; "multi": every finished season; or one year
  function pool() {
    if (!peak()) return D.players;
    const k = L.when || (L.multi ? "multi" : "best");
    if (!peaks[k]) { pastOf(""); const out = peaks[k] = [];
      past.forEach((xs, id) => { const b = byId[id], q = NPVPAST.players[id], x = best(xs);
        (L.when ? xs.filter(a => a.y === L.when) : L.multi ? xs : x ? [x] : []).forEach(a => out.push({ ...a, name: b ? b.name : q[0], pos: b && b.pos || q[1] })); }); }
    return peaks[k];
  }
  const least = () => !peak() ? MIN_POSS : L.when ? YEAR_POSS : PEAK_POSS;
  // per game = the per-100 rate x the possessions he plays a game / 100
  const PG = ["oe", "op", "de", "dp", "off", "def", "npv"];
  const lv = (p, k) => L.mode === "game" && PG.includes(k) ? p[k] * p.ppg / 100 : p[k];
  const lede = () => `Net points added per ${L.mode === "game" ? "game" : "100 possessions"} vs. league average, by four-factor component.${peak() ? (L.when ? ` The ${yrs(L.when)} season${DOUBT[L.when] ? `. It’s less certain, as ${DOUBT[L.when]}` : ""}.` : L.multi ? ` Every finished season since ${yrs(FIRST)}, so a player can appear more than once.` : ` Every player’s best finished season since ${yrs(FIRST)}.`) : ""}`;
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
  function wireTeam() {
    DDH.team = pickTeam; const d = app.querySelector(".tgrid"); d.querySelector(".tclear").onclick = () => { closeDD(d); pickTeam("ALL"); d.querySelector(".dd-btn").focus({ preventScroll: true }); };
      // arrow keys follow the grid
      d.addEventListener("keydown", e => { const k = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 }[e.key]; if (!k || !d.classList.contains("open")) return; const it = [...d.querySelectorAll(".dd-menu button")], i = it.indexOf(document.activeElement); if (i < 0) return;
        const cols = getComputedStyle(d.querySelector(".dd-menu")).gridTemplateColumns.split(" ").length, step = /Up|Down/.test(e.key) ? (i === 0 ? 1 : cols) : 1; e.preventDefault(); e.stopPropagation(); it[Math.max(0, Math.min(it.length - 1, i + k * step))].focus(); });
    paintTeam();
  }

  function renderPeak() {
    if (window.NPVPAST) return void renderList();
    app.innerHTML = `<div class="stub">Loading…</div>`;
    return seasonsLoad().then(() => { if (cut(location.hash).p === "peak") renderList(); }, () => { if (cut(location.hash).p === "peak") app.innerHTML = `<div class="stub">Couldn't load past seasons. Refresh to try again.</div>`; });
  }
  function renderPlayers(preset) {
    if (preset === "off" || preset === "def") { L.sort = preset; L.dir = -1; L.yr = []; }
    if (preset === "rookies") { L.yr = [1]; L.sort = "npv"; L.dir = -1; }
    if (preset) { L.pos = []; history.replaceState(null, "", "#/players"); }
    renderList();
  }
  function renderList() {
    app.innerHTML = `<div class="pg pg-players"><div class="side"><div class="page-head"><h1>${peak() ? "Peak" : "Players"}</h1><span class="count" id="pcount"></span></div>
      <p class="lede">${lede()}</p>
      ${peak() ? `<div class="seasons-wrap"><button type="button" class="sarw prev" data-slide="-1" tabindex="-1" aria-label="Later seasons">${CHEV}</button><div class="seasons" role="group" aria-label="Season"><button type="button" data-when="0">All seasons</button>${Array.from({ length: NOW - FIRST }, (_, i) => NOW - 1 - i).map(y => `<button type="button" data-when="${y}">${yrs(y)}</button>`).join("")}</div><button type="button" class="sarw next" data-slide="1" tabindex="-1" aria-label="Earlier seasons">${CHEV}</button></div>` : ""}
      <div class="toolbar ptools">
        <label class="field"><span class="sr-only">Filter players by name</span>${LENS}<input class="input" id="pfind" type="search" placeholder="Find a player" autocomplete="off" value="${esc(L.find)}"></label>
        <div class="seg" role="group" aria-label="Positions (pick one or more)"><button type="button" data-pos="">All</button>${POS.map(([k, l]) => `<button type="button" data-pos="${k}">${l}</button>`).join("")}</div>
        ${peak() ? "" : `<div class="yrs" role="group" aria-label="Experience (pick either or both)">${YRS.map(([k, l, i]) => `<button type="button" class="yr" data-yr="${k}" aria-label="${l}" title="${l}"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${i}</svg></button>`).join("")}</div>`}
        ${peak() ? `<div class="seg" id="pmulti" role="group" aria-label="Seasons per player"${L.when ? " hidden" : ""}><button type="button" data-multi="">Best per player</button><button type="button" data-multi="1">Multiple seasons</button></div>` : ""}
        <div class="dds">${gridTeam()}
        ${dd("view", "", [["rate", "Per 100 possessions"], ["game", "Per game"]], L.mode, "right")}</div>
      </div>
      </div><div class="main">${peak() ? "" : banners()}<div class="table-wrap"><table class="players-table"><thead id="phead"></thead><tbody id="psize" aria-hidden="true"></tbody><tbody id="pbody"></tbody></table></div></div></div>`;
    DDH.view = v => { L.mode = v; setDD("view", v); const l = app.querySelector(".lede"); l.textContent = lede(); move(l, [{ opacity: .2 }, { opacity: 1 }], 320); fillPlayers(1);
      app.querySelectorAll("#pbody tr:nth-child(-n+20) .num:not(.faint)").forEach(c => move(c, [{ opacity: 0 }, { opacity: 1 }], 320)); };
    const whenBtns = [...app.querySelectorAll("[data-when]")], paintWhen = () => whenBtns.forEach(b => { const on = +b.dataset.when === L.when, row = b.parentNode; b.setAttribute("aria-pressed", on); if (on) row.scrollLeft = b.offsetLeft - row.offsetLeft - (row.clientWidth - b.offsetWidth) / 2; });
    whenBtns.forEach(b => b.onclick = () => { L.when = +b.dataset.when; if (L.when && L.sort === "y") { L.sort = "npv"; L.dir = -1; } paintWhen(); document.getElementById("pmulti").hidden = !!L.when; app.querySelector(".lede").textContent = lede(); fillPlayers(1); });
    paintWhen();
    if (peak()) wireSlide(app.querySelector(".seasons-wrap"));
    const multiBtns = [...app.querySelectorAll("[data-multi]")], paintMulti = () => multiBtns.forEach(b => b.setAttribute("aria-pressed", !!b.dataset.multi === L.multi));
    multiBtns.forEach(b => b.onclick = () => { L.multi = !!b.dataset.multi; paintMulti(); app.querySelector(".lede").textContent = lede(); fillPlayers(1); });
    paintMulti();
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
    wireTeam();
    fillPlayers();
  }
  // the row of seasons is wider than the page: arrows and faded edges show there is more, and the arrows move along it
  function wireSlide(wrap) {
    const row = wrap.querySelector(".seasons"), paint = () => { wrap.classList.toggle("more-l", row.scrollLeft > 2); wrap.classList.toggle("more-r", row.scrollLeft < row.scrollWidth - row.clientWidth - 2); };
    wrap.querySelectorAll("[data-slide]").forEach(b => b.onclick = () => row.scrollBy({ left: +b.dataset.slide * row.clientWidth * .7, behavior: calm.matches ? "auto" : "smooth" }));
    row.addEventListener("scroll", paint, { passive: true });
    if (window.ResizeObserver) new ResizeObserver(paint).observe(row);
    paint();
  }
  const idle = window.requestIdleCallback ? f => window.requestIdleCallback(f, { timeout: 400 }) : f => setTimeout(f, 0);
  // how many rows are needed to fill the screen where the visitor is now
  const inView = () => { const b = document.getElementById("pbody"); if (!b || window.scrollY < 200) return 0; const q = b.getBoundingClientRect(); return Math.ceil((window.innerHeight - q.top) / (q.height / b.rows.length)) + 20; };
  window.addEventListener("scroll", () => { const b = document.getElementById("pbody"); if (b && L.more) while (b.getBoundingClientRect().bottom < window.innerHeight * 4 && L.more(40)); }, { passive: true });
  const rowsNow = () => new Map([...document.querySelectorAll("#pbody tr[data-id]")].map(x => [x.dataset.key, x]));
  // moving = 1 when a filter or sort changed the list the visitor is looking at
  function fillPlayers(moving) { if (moving) L.need = inView(); if (moving) glide(rowsNow, drawPlayers); else drawPlayers(); }
  function drawPlayers() {
    const list = pool().filter(p => p.poss >= least() && (L.team === "ALL" || p.tm === L.team) && (!L.yr.length || L.yr.includes(p.yr)) && (!L.pos.length || L.pos.includes(p.pos)));
    const by = (k, dir) => (a, b) => { const x = lv(a, k), y = lv(b, k);
      if (typeof x === "string") return dir * x.localeCompare(y); return dir * ((x ?? -1e9) - (y ?? -1e9)); };
    // ranks are set before the name search, so searching never renumbers anyone; sorting by name or team keeps the NPV rank
    const alpha = ["name", "tm", "y"].includes(L.sort), rankOf = new Map(list.slice().sort(alpha ? by("npv", -1) : by(L.sort, L.dir)).map((p, i) => [p, i + 1]));
    const found = named(L.find), rows = list.filter(p => !L.find || found(p.name)).sort(by(L.sort, L.dir));
    const dg = L.mode === "game" ? 2 : 1;
    // on a phone the NPV columns come first, so nobody has to scroll sideways to see them
    const F4 = [["oe", "O-Eff", TIP.oe], ["op", "O-Poss", TIP.op], ["de", "D-Eff", TIP.de], ["dp", "D-Poss", TIP.dp]], TOT = [["off", "Offence", TIP.off], ["def", "Defence", TIP.def]],
      ID = [["rank", "#"], ["name", "Player"]], PL = [...(peak() && !L.when ? [["y", "Season"]] : []), ["tm", "Team"], ["g", "G", TIP.g], ["ppg", "Poss/G", TIP.ppg]], N = [["npv", "NPV", TIP.npv]];
    const cols = phone.matches ? [...ID, ...N, ...TOT, ...F4, ...PL] : [...ID, ...PL, ...F4, ...TOT, ...N];
    document.getElementById("phead").innerHTML = `<tr>${cols.map(([k, l, t]) => {
      if (k === "rank") return `<th class="r c-rank">#</th>`;
      const r = ["name", "tm", "y"].includes(k) ? "" : " r", sc = ["off", "def"].includes(k) ? " side-col-cell" : "";
      const aria = L.sort === k ? ` aria-sort="${L.dir < 0 ? "descending" : "ascending"}"` : "";
      const tip = L.mode === "game" && PG.includes(k) ? t + " Shown per game: the per-100 rate scaled by the possessions he plays a game." : t;
      return `<th class="sortable${r}${sc} c-${k}" data-sort="${k}"${aria}><span class="thl">${tl(l, t && tip)}<span class="arrow${L.dir < 0 ? "" : " up"}"></span></span></th>`;
    }).join("")}</tr>`;
    const CELL = {
      rank: p => `<td class="r num faint c-rank">${rankOf.get(p)}</td>`,
      name: (p, i) => `<td class="c-name"><span class="pcell">${av(p, 0, i > 24 && !ready(small(p.id)))}<span class="nmw"><a class="plink" href="#/player/${p.id}">${esc(p.name)}</a><small>${p.when && !L.when ? p.when + " · " : ""}${esc(tmLong(p))}</small></span></span></td>`,
      y: p => `<td class="c-y num">${p.when}</td>`,
      tm: p => `<td class="c-tm">${peak() ? `<span class="tmtag">${tmAb(p)}</span>` : `<a class="tmtag" href="#/onoff/${p.tm}">${p.tm}</a>`}</td>`,
      g: p => `<td class="r num">${p.g}</td>`, ppg: p => `<td class="r num">${p.ppg.toFixed(0)}</td>`,
      npv: p => `<td class="r num signed c-npv ${cls(lv(p, "npv"))}">${sg(lv(p, "npv"), dg)}</td>` };
    ["oe", "op", "de", "dp"].forEach(k => { CELL[k] = p => `<td class="r num ${cls(lv(p, k))}">${sg(lv(p, k), dg)}</td>`; });
    ["off", "def"].forEach(k => { CELL[k] = p => `<td class="r num side-col-cell ${cls(lv(p, k))}">${sg(lv(p, k), dg)}</td>`; });
    const pbody = document.getElementById("pbody"), rowsOf = (a, b) => rows.slice(a, b).map((p, n) => `<tr data-id="${p.id}" data-key="${p.id}-${p.y || ""}">${cols.map(([k]) => CELL[k](p, a + n)).join("")}</tr>`).join("");
    let drawn = Math.max(40, L.need || 0); L.need = 0;
    L.more = n => { if (drawn >= rows.length || !pbody.isConnected) return false; pbody.insertAdjacentHTML("beforeend", rowsOf(drawn, drawn + n)); drawn += n; return drawn < rows.length; };
    clearTimeout(L.fill); L.fill = setTimeout(function rest() { idle(() => { if (L.more(60)) L.fill = setTimeout(rest, 30); }); }, 600);
    const pen = L.pen || (L.pen = document.createElement("canvas").getContext("2d")); pen.font = "500 16px " + getComputedStyle(document.body).fontFamily; const wide = new Map(), long = f => rows.reduce((m, p) => { const s = f(p); let n = wide.get(s); if (n === undefined) wide.set(s, n = pen.measureText(s).width); return n > m[0] ? [n, p] : m; }, [0, rows[0]])[1], bare = h => h.replace(/<[^>]*>/g, "");
    document.getElementById("psize").innerHTML = rows.length ? `<tr>${cols.map(([k]) => { const f = CELL[k], ps = k === "name" ? [long(p => p.name), long(tmLong)] : k === "rank" ? [rows.reduce((a, p) => rankOf.get(p) > rankOf.get(a) ? p : a)] : [long(p => bare(f(p, 0)))];
      return f(ps[0], 0).replace(/>/, `><div>${ps[1] ? f(ps[1], 0).replace(/^<td[^>]*>|<\/td>$/g, "") : ""}`).replace(/<\/td>$/, "</div></td>"); }).join("")}</tr>` : "";
    pbody.innerHTML = rowsOf(0, drawn) ||
      `<tr><td colspan="${cols.length}" class="muted" style="padding:28px;text-align:center">No players match. The list shows ${peak() ? "seasons" : "players"} with ${least().toLocaleString()}+ possessions${peak() ? "" : "; use the search at the top of the page to find anyone else"}.</td></tr>`;
    const who = L.yr.length === 1 ? (L.yr[0] === 1 ? ["rookie", "rookies"] : ["sophomore", "sophomores"]) : L.yr.length ? ["rookie or sophomore", "rookies and sophomores"] : peak() && !L.when && L.multi ? ["season", "seasons"] : ["player", "players"];
    document.getElementById("pcount").textContent = `${rows.length.toLocaleString()} ${who[+(rows.length !== 1)]} · ${least().toLocaleString()}+ possessions`;
    document.getElementById("pbody").onclick = e => { const tr = e.target.closest("tr[data-id]"); if (tr && !e.target.closest("a") && !String(getSelection())) location.hash = "#/player/" + tr.dataset.id; };
    // pointing at a player fetches his profile photo
    document.getElementById("pbody").onpointerover = e => { const tr = e.target.closest("tr[data-id]"); if (tr) { want(hs(tr.dataset.id)); if (!thrifty() && byId[tr.dataset.id]) shotsLoad(byId[tr.dataset.id].tm).catch(() => {}); } };
    app.querySelectorAll("th[data-sort]").forEach(th => th.onclick = () => {
      const k = th.dataset.sort; if (L.sort === k) L.dir *= -1; else { L.sort = k; L.dir = ["name", "tm"].includes(k) ? 1 : -1; } fillPlayers(1);
    });
  }

  phone.addEventListener("change", () => { if (document.getElementById("pbody")) fillPlayers(); });

  // ---------------- player profile
  // season stats on a player's page, with percentiles among players at his position (worked out in R/18_profile.R)
  // [key, label, explanation, style]: style stats describe how he plays, so their percentile is never green or red
  const STATS = [
    ["Shooting", [["usg", "Usage", "Share of his team's plays he finishes while on court, with a shot, free throws or a turnover.", 1], ["sm", "Shot making", "Points he scores per 100 shots above what an average player would from the same spots. Free throws not included."], ["rim_pct", "Rim FG%", "Field-goal % within 4 feet of the basket."],
      ["mid_pct", "Mid FG%", "Field-goal % on every other two, floaters and short jumpers included."], ["fg3", "3P%"], ["ft", "FT%"]]],
    ["Shot selection", [["sq", "Shot quality", "Points an average player would score per 100 shots from the spots he shoots from. The league average is about 108."], ["rim_rate", "Rim rate", "Share of his shots taken within 4 feet of the basket. Rim, mid and 3PA rate add up to 100%.", 1],
      ["mid_rate", "Mid rate", "Share of his shots that are any other two, floaters and short jumpers included.", 1], ["tpar", "3PA rate", "Share of his shots that are threes.", 1],
      ["ftr", "FT rate", "Free throws attempted per 100 shots."], ["unast", "Unast%", "Share of his made shots that nobody assisted: the ones he created himself.", 1]]],
    ["Playmaking and defence", [["ast", "AST%", "Share of teammates' made shots he assisted while on court."],
      ["tov", "TOV%", "Turnovers per 100 plays he finishes. A high percentile means few turnovers."], ["orb", "OREB%", "Share of available offensive rebounds he took while on court."], ["drb", "DREB%", "Share of available defensive rebounds he took while on court."],
      ["stl", "STL%", "Steals per 100 opponent possessions while he's on court."], ["blk", "BLK%", "Share of opponents' twos he blocked while on court."]]]];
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
    const xs = elPool[k + i] || (elPool[k + i] = D.players.filter(x => x.poss >= 500 && x.el && x.el[k]).map(x => x.el[k][i])), v = p.el[k][i];
    const below = xs.filter(x => x < v).length, same = xs.filter(x => x === v).length;
    return Math.min(99, Math.max(1, Math.round(100 * (below + same / 2) / xs.length)));
  }
  // round the pieces so that what's shown adds up to the factor as shown
  function tidy(xs, total) {
    const t = xs.map(x => x * 10), out = t.map(Math.floor); let left = Math.round(+total.toFixed(1) * 10) - out.reduce((a, x) => a + x, 0);
    t.map((x, i) => [x - out[i], i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (left > 0) { out[i]++; left--; } });
    return left ? xs : out.map(x => x / 10);
  }
  const madeOf = (p, k) => { const v = tidy(p.el[k], p[k]);
    return `<div class="made-h"><span>Made up of</span><span>percentile</span></div><ul>${MADE[k].map((name, i) => { const q = elPct(p, k, i);
      return `<li><b>${name}</b><span class="${cls(v[i])}">${sg(v[i])}</span><span class="pc${q == null ? "" : q >= 75 ? " pos" : q <= 25 ? " neg" : ""}">${q == null ? "–" : q}</span></li>`; }).join("")}</ul>`; };
  // his NPV season by season
  function history(rows) {
    const top = Math.max(6, ...rows.map(x => Math.abs(x.npv))), c = v => `<td class="r num hx ${cls(v)}">${sg(v)}</td>`;
    return `<div class="table-wrap"><table class="hist"><thead><tr><th>Season</th><th>Team</th><th class="r">G</th><th class="r hx">Poss</th><th class="r hx">O-Eff</th><th class="r hx">O-Poss</th><th class="r hx">D-Eff</th><th class="r hx">D-Poss</th><th class="hb"></th><th class="r">NPV</th></tr></thead><tbody>${rows.slice().reverse().map(x => {
      const w = 50 * Math.abs(x.npv) / top;
      return `<tr class="${x.poss < 500 ? "few" : ""}"><td class="num">${x.when}</td><td><span class="tmtag">${tmAb(x)}</span></td><td class="r num">${x.g}</td><td class="r num hx">${Math.round(x.poss).toLocaleString()}</td>${c(x.oe)}${c(x.op)}${c(x.de)}${c(x.dp)}<td class="hb"><div><i class="${x.npv < 0 ? "dn" : "up"}" style="width:${w.toFixed(1)}%"></i></div></td><td class="r num hn ${cls(x.npv)}">${sg(x.npv)}</td></tr>`; }).join("")}</tbody></table></div>`;
  }
  const histNote = rows => `NPV per 100 possessions in each season since ${yrs(FIRST)}.${rows.some(x => x.poss < 500) ? " Faded seasons have under 500 possessions." : ""}${rows.filter(x => DOUBT[x.y]).map(x => ` ${yrs(x.y)} is less certain, as ${DOUBT[x.y]}.`).join("")}`;
  const back = () => `<div class="crumbs"><a href="#/${from === "peak" ? "peak" : "players"}">Back to ${from === "peak" ? "Peak" : "all players"}</a></div>`;
  const sec = (h, body, note = "", c = "") => `<section class="sec ${c}"><div class="sec-h"><h2>${h}</h2>${note ? `<p>${note}</p>` : ""}</div><div class="sec-b">${body}</div></section>`;
  // someone who hasn't played this season: his history only
  function renderPast(id) {
    const xs = pastOf(id), q = NPVPAST.players[id];
    if (!xs.length) { app.innerHTML = `<div class="stub">Player not found. <a href="#/players">Back to players</a></div>`; return; }
    const top = best(xs) || xs.reduce((a, x) => x.poss > a.poss ? x : a), z = xs[xs.length - 1];
    app.innerHTML = `<div class="pg pg-player" style="${once(top.tm, top.y) ? `--team:${once(top.tm, top.y)[5]}` : teamInk(top.tm)}"><div class="side">${back()}
        <div class="hero"><div class="shot">${photo(id, hs(id), q[0])}</div>
          <div class="who"><h1>${esc(q[0])}</h1><p class="sub">${esc(tmLong(top))}<span>Last played ${z.when}</span></p></div>
          <div class="tot"><div class="k">${best(xs) ? "Best season" : "Most-played season"}, ${top.when}</div><div class="big">${sg(top.npv)}</div><div class="rk">NPV per 100 possessions</div></div></div>
      </div><div class="main">${sec("NPV history", history(xs), histNote(xs), "wide")}</div></div>`;
    document.title = q[0] + " · NPV";
  }
  const POSN = { G: "guards", F: "forwards", C: "centres" };
  // the banner behind a player's photo, in his team's colour (black would disappear on the dark theme)
  const teamInk = tm => { const c = teamOf[tm].color; return `--team:${c === "#000000" ? "#2a3142" : c}`; };
  function renderPlayer(id) {
    const p = byId[id];
    const here = () => location.hash === "#/player/" + id;
    if (!p) {
      if (window.NPVPAST) return void renderPast(id);
      app.innerHTML = `<div class="stub">Loading…</div>`;
      return seasonsLoad().then(() => { if (here()) renderPast(id); }, () => { if (here()) app.innerHTML = `<div class="stub">Couldn't load this player. <a href="#/players">Back to players</a></div>`; });
    }
    const b = p.box || {}, r = rankNum(p, "npv"), n = (v, l, t = "", c = "") => `<span><b class="${c}">${v}</b>${tl(l, t)}</span>`;
    const open = p.el && p.el.oe;   // the four factors open up to show what they're made of
    const half = (k, l, f) => { const rk = rankNum(p, k); return `<div class="half"><div class="h-top ${medal(rk)}"><h3>${l}</h3><div class="big ${cls(p[k])}">${sg(p[k])}</div><div class="rk">${rankTxt(rk)}<span>${grade(p, k)}</span></div></div>
      <div class="h-f">${f.map(([kk, ll]) => { const q = rankNum(p, kk); return `<${open ? `button type="button" data-made="${kk}" aria-expanded="false" aria-controls="made-${k}"` : "div"} class="${medal(q)}"><div class="k">${open ? `<span class="tl">${ll}</span>${CHEV}` : tl(ll, TIP[kk])}</div><div class="mid ${cls(p[kk])}">${sg(p[kk])}</div><div class="rk">${rankTxt(q)}</div></${open ? "button" : "div"}>`; }).join("")}</div>${open ? `<div class="made" id="made-${k}" hidden></div>` : ""}</div>`; };
    const pc = p.pc, val = k => p.st[k] == null ? "–" : k === "sm" ? sg(p.st[k]) : p.st[k].toFixed(p.st[k] === 100 && k !== "sq" ? 0 : 1) + (k === "sq" ? "" : "%");
    const row = ([k, l, t, style]) => { const q = pc && pc[k], tone = q == null || style ? "" : q >= 75 ? " pos" : q <= 25 ? " neg" : "";
      return `<div><dt>${tl(l, t)}</dt><dd>${val(k)}</dd>${pc ? `<dd class="pc${tone}">${q == null ? "–" : q}</dd>` : ""}</div>`; };
    app.innerHTML = `<div class="pg pg-player" style="${teamInk(p.tm)}"><div class="side">
        ${back()}
        <div class="hero"><div class="shot">${photo(p.id, hs(p.id), p.name)}</div>
          <div class="who"><h1>${esc(p.name)}</h1><p class="sub"><a href="#/onoff/${p.tm}">${esc(teamName(p.tm))}</a>${p.pt ? `<span>Stats with ${esc(teamName(p.pt))}</span>` : ""}<span>${p.g} games</span><span>${p.poss.toLocaleString()} possessions</span></p>
            ${r ? "" : `<p class="warn">Fewer than 500 possessions so far: treat with care</p>`}
            <a class="btn" href="#/onoff/${p.pt || p.tm}/${p.id}">See his On/Off</a></div>
          <div class="tot"><div class="k">${tl("NPV per 100 possessions", TIP.npv)}</div><div class="big">${sg(p.npv)}</div><div class="rk">${rankTxt(r)}</div></div></div>
      </div><div class="main">
      ${sec("Impact", `<div class="halves">${half("off", "Offence", [["oe", "O-Eff"], ["op", "O-Poss"]])}${half("def", "Defence", [["de", "D-Eff"], ["dp", "D-Poss"]])}</div>`, `Points added per 100 possessions compared with a league-average player.`)}
      ${sec("NPV history", `<div id="hist"></div>`, " ", "wide")}
      ${b.g ? sec("Per game", `<div class="line">${n(b.min, "min")}${n(b.pts, "pts")}${n(b.reb, "reb")}${n(b.ast, "ast")}${n(b.stl, "stl")}${n(b.blk, "blk")}${n(b.tov, "tov")}${p.st && p.st.ts != null ? n(p.st.ts.toFixed(1) + "%", "true shooting", TIP.ts + (pc && pc.ts != null ? ` Percentile among ${POSN[p.pos]}: ${pc.ts}.` : "")) : ""}</div>`) : ""}
      ${p.st ? sec("Season stats", `<div class="stcards">${STATS.map(([h, rows]) => `<div class="stcard"><h3>${h}${pc ? `<span>percentile</span>` : ""}</h3><dl>${rows.map(row).join("")}</dl></div>`).join("")}</div>`, "", "wide") : ""}
      ${sec("Shot chart", `<div id="shots" class="shots-wait"></div>`, "Bigger hexagons mean more shots. Colour compares his points per shot with the league from the same distance.", "wide")}
      ${p.sal != null && p.val != null ? sec("Contract", `<div class="line">${n(money(p.sal), "salary", TIP.sal)}${n(money(p.val), "value of his season", TIP.val)}${n((p.sur > 0 ? "+" : "") + money(p.sur), "difference", TIP.sur, p.sur >= 0 ? "pos" : "neg")}</div>`, esc(M.season.replace("-", "–")) + " season.") : ""}
      </div></div>`;
    app.querySelectorAll("[data-made]").forEach(b => b.onclick = () => {
      const k = b.dataset.made, box = document.getElementById(b.getAttribute("aria-controls")), on = b.getAttribute("aria-expanded") !== "true";
      b.parentNode.querySelectorAll("[data-made]").forEach(x => x.setAttribute("aria-expanded", x === b && on)); box.hidden = !on;
      if (on) { box.innerHTML = madeOf(p, k); move(box, [{ opacity: 0, transform: "translateY(-6px)" }, { opacity: 1, transform: "none" }], 320); } });
    const hist = () => { const el = here() && document.getElementById("hist"); if (!el) return;
      const xs = [...pastOf(id), ...(p.poss ? [{ ...p, y: NOW, when: yrs(NOW), tm: p.pt || p.tm }] : [])]; el.innerHTML = history(xs); el.closest(".sec").querySelector(".sec-h p").textContent = histNote(xs); };
    if (window.NPVPAST) hist(); else seasonsLoad().then(hist, () => { const el = here() && document.getElementById("hist"); if (el) el.innerHTML = `<p class="muted">Couldn't load past seasons. Refresh to try again.</p>`; });
    const put = () => { if (location.hash === "#/player/" + id && document.getElementById("shots")) drawShots(p); };
    if ((window.NPVSHOTS || {})[p.tm]) put(); else shotsLoad(p.tm).then(put, () => { const e = document.getElementById("shots"); if (e) { e.className = ""; e.innerHTML = `<p class="muted">Couldn't load the shot chart. Refresh to try again.</p>`; } });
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
      <table class="zt"><thead><tr><th>${d.n.toLocaleString()} shots</th><th>${tl("Share", "Share of his shots from here. The league's share is in grey.")}</th><th>FG%</th><th>League</th></tr></thead><tbody>${ZONES.map((z, k) => { const [n, m] = d.z[k], f = n ? 100 * m / n : null, q = n >= 15 ? (f - L.fg[k] >= 2 ? "pos" : f - L.fg[k] <= -2 ? "neg" : "") : "";
        return `<tr><td>${tl(z, ZTIP[k] || "")}</td><td>${(100 * n / d.n).toFixed(0)}% <small>${L.sh[k]}%</small></td><td><b class="${q}">${f == null ? "–" : f.toFixed(1)}</b> <small>${m}/${n}</small></td><td>${L.fg[k].toFixed(1)}</td></tr>`; }).join("")}</tbody></table></div>`;
  }

  // ---------------- on/off: a team's results with two teammates on or off the floor (onoff_calc.js adds up onoff/<team>.js)
  const VQ = ((document.currentScript && document.currentScript.src.match(/\?.*$/)) || [""])[0];
  const OO_SMALL = 200;   // possessions: below this a row is greyed and marked
  const OO_TIP = {
    min: "Minutes of game time in this combination. Games a player missed count as off.",
    off: "Points the team scores per 100 possessions. Underneath: compared with the league average, then the team's 3-point percentage.",
    def: "Points the team allows per 100 possessions. Underneath: how many fewer it allows than the league average (plus is good), then the opponents' 3-point percentage.",
    net: "Points scored minus points allowed, per 100 possessions. The four factors add up to it.",
    oe: "O-Eff: how many more points the team scores per scoring opportunity than an average team, per 100 possessions.",
    op: "O-Poss: how many more scoring opportunities the team gets than an average team (fewer turnovers, more offensive rebounds), in points per 100 possessions.",
    de: "D-Eff: how many fewer points opponents score per scoring opportunity than against an average team, per 100 possessions.",
    dp: "D-Poss: how many fewer scoring opportunities opponents get than against an average team (forced turnovers, defensive rebounds), in points per 100 possessions."
  };
  // the switches above the table; they stay as set until the page is reloaded, and a copied link carries them (#/onoff/BOS/123~l3p)
  const OO_SET = { low: true, luck: false, pad: false };
  const OO_SW = [["low", "Low leverage", "Includes garbage time: a margin over 20 with 5 minutes or less left in the 4th quarter or overtime."],
    ["luck", "3PT luck adjusted", "Each three counts for what its shooter usually makes instead of whether it went in, for the team and its opponents. The 3P% shown is the expected one."],
    ["pad", "Padded", "Mixes in 3,000 possessions of the team's overall results, so small samples move most of the way to the team's average. The more a player has played, the less it matters."]];
  const ooFlags = () => { const f = (OO_SET.low ? "" : "l") + (OO_SET.luck ? "3" : "") + (OO_SET.pad ? "p" : ""); return f ? "~" + f : ""; };
  const ooOpts = () => ({ garbage: OO_SET.low, luck: OO_SET.luck, pad: OO_SET.pad });
  const ooSay = () => [M.season.replace("-", "–"), OO_SET.low ? "low leverage included" : "low leverage removed", OO_SET.luck && "3PT luck adjusted", OO_SET.pad && "padded for sample size", "plus is good"].filter(Boolean).join(" · ");
  // an address with settings on the end: apply them and tidy the address
  const ooTake = () => { const m = location.hash.match(/^(#\/onoff\/[^~]*)~(.*)$/); if (!m) return; Object.assign(OO_SET, { low: !m[2].includes("l"), luck: m[2].includes("3"), pad: m[2].includes("p") }); history.replaceState(null, "", m[1]); };
  const OO_F = [["oEff", "O-Eff", "oe"], ["oPoss", "O-Poss", "op"], ["dEff", "D-Eff", "de"], ["dPoss", "D-Poss", "dp"]];
  const ooLoads = {};
  const ooScript = src => ooLoads[src] || (ooLoads[src] = new Promise((ok, no) => {
    const el = document.createElement("script"); el.async = false; el.src = src + VQ; el.onload = ok; el.onerror = () => { delete ooLoads[src]; el.remove(); no(new Error(src)); }; document.head.appendChild(el); }));
  // the files download together and run in this order
  const ooReady = new Set(), ooLoad = tm => Promise.all(["onoff_calc.js", "onoff/index.js", `onoff/${tm}.js`].map(ooScript)).then(() => { ooReady.add(tm); });
  // fetch a team before it's opened: its numbers, and with photos = true its headshots too
  const ooWarm = (tm, photos) => ooLoad(tm).then(() => { if (photos) ONOFF_CALC.roster(tm).forEach(p => want(hsm(p.id, 200))); }).catch(() => { /* it's tried again when the team is opened */ });
  // every team's numbers, about 9 KB each
  let ooAll = null;
  const ooWarmAll = () => ooAll || (thrifty() ? Promise.resolve() : ooAll = D.teams.reduce((q, t) => q.then(() => ooWarm(t.tm)), Promise.resolve()));
  const surname = n => { const w = n.split(" "); return w.length > 2 && /^(jr\.?|sr\.?|i{2,3}|iv|v)$/i.test(w[w.length - 1]) ? w.slice(-2).join(" ") : w.slice(1).join(" ") || n; };

  // #/onoff = pick a team, #/onoff/<team> = pick players, then #/onoff/<team>/<player>[/<player>] = the results for one player or two
  function renderOnOffTeams() {
    const T = D.teams.slice().sort((x, y) => (x.city + x.name).localeCompare(y.city + y.name));
    app.innerHTML = `<div class="pg pg-teams"><div class="side"><div class="oo-head"><h1>On/Off</h1><label class="field"><span class="sr-only">Find a team</span>${LENS}<input class="input" id="oofind" type="search" placeholder="Find a team" autocomplete="off"></label></div>
      <p class="oo-sub">How a team does with a player, or two teammates, on and off the floor. Pick a team.</p></div><div class="main">
      <div class="oo-teams">${T.map(t => `<a href="#/onoff/${t.tm}" data-n="${esc(fold(`${t.city} ${t.name} ${t.tm}`))}" style="--team:${t.color}"><span class="tlogo">${["500", "500-dark"].map((v, i) => `<img class="${i ? "dk" : "lt"}" src="${logo(t.tm, v)}" alt="" decoding="sync" width="52" height="52">`).join("")}</span><span class="t"><small>${esc(t.city)}</small><b>${esc(t.name)}</b></span>${ARW}</a>`).join("")}</div>
      <p class="stub" id="oonone" hidden>No teams match.</p></div></div>`;
    const inp = document.getElementById("oofind"), cells = [...app.querySelectorAll(".oo-teams a")];
    inp.oninput = () => { const t = fold(inp.value.trim()); glide(() => new Map(cells.map(c => [c.dataset.n, c])), () => cells.forEach(c => { c.hidden = !c.dataset.n.includes(t); })); document.getElementById("oonone").hidden = cells.some(c => !c.hidden); };
    inp.onkeydown = e => { if (e.key === "Enter") { const c = cells.find(x => !x.hidden); if (c) location.hash = c.getAttribute("href"); } };
    cells.forEach(c => ["pointerenter", "focus", "touchstart"].forEach(ev => c.addEventListener(ev, () => ooWarm(c.hash.split("/")[2], true), { once: true, passive: true })));
    ooWarmAll();
  }
  function renderOnOff(tm, ia, ib) {
    if (!teamOf[tm]) { if (tm) history.replaceState(null, "", "#/onoff"); renderOnOffTeams(); return; }
    const here = () => location.hash.startsWith(`#/onoff/${tm}`);
    const top = picked => `<div class="crumbs oo-crumbs"><a href="#/onoff">Back to all teams</a></div><div class="oo-head"><h1><img class="tl-logo lt" src="${logo(tm, "500")}" alt=""><img class="tl-logo dk" src="${logo(tm, "500-dark")}" alt="">${esc(teamName(tm))}</h1>${picked ? `<button type="button" class="btn ghost sm" id="oocopy">Copy link</button>` : ""}</div>${picked ? `<p class="oo-note" id="oonote" aria-live="polite">${esc(ooSay())}</p>` : `<p class="oo-sub">Pick one player to see the team with him on and off the floor, or two to see them together and apart.</p>`}`;
    // not fetched yet: show the team's heading straight away, the players follow
    if (!ooReady.has(tm)) app.innerHTML = `<div id="oo" class="pg pg-oo"><div class="side">${top(ia)}</div><div class="main oo-wait" aria-busy="true"></div></div>`;
    const cold = !ooReady.has(tm);
    return ooLoad(tm).then(() => {
      if (!here()) return;
      const all = ONOFF_CALC.roster(tm).map(p => ({ ...p, short: surname(p.name), min: ONOFF_CALC.states(tm, [p.id], { garbage: true }).states["1"].min })).filter(p => p.min > 0).sort((x, y) => y.min - x.min);
      const get = id => all.find(p => p.id === String(id));
      const sel = [...new Set([ia, ib])].map(get).filter(Boolean), [a, b] = sel;
      const url = `#/onoff/${tm}${sel.map(p => "/" + p.id).join("")}`;
      if (location.hash !== url) history.replaceState(null, "", url);
      if (b && a.short === b.short) { a.short = a.name; b.short = b.name; }
      const grid = `<div class="oo-pick">${sel.length ? `<p>${b ? "Click a player to swap or remove him" : "Add a second player"}</p>` : ""}<div class="oo-players">${all.map(p => `<button type="button" data-id="${p.id}" aria-pressed="${sel.includes(p)}"><span class="pic" data-i="${esc(p.name.split(" ").map(w => w[0]).slice(0, 2).join(""))}" style="--team:${teamOf[tm].color}">${photo(p.id, hsm(p.id, 200))}</span><span class="n">${esc(p.name)}</span></button>`).join("")}</div></div>`;
      // click a headshot: picks him, or drops him if he's already picked; with two picked, a third takes the second one's place
      // photos already on screen are kept, so they don't blink when the page redraws
      const pics = new Map([...app.querySelectorAll(".oo-players button")].map(x => [x.dataset.id, x.querySelector(".pic")]));
      const wire = () => app.querySelectorAll(".oo-players button").forEach(x => { if (pics.has(x.dataset.id)) x.querySelector(".pic").replaceWith(pics.get(x.dataset.id)); x.onclick = () => {
        const id = x.dataset.id, ids = sel.map(p => p.id), next = ids.includes(id) ? ids.filter(i => i !== id) : [...ids.slice(0, 1), id];
        location.hash = `#/onoff/${tm}${next.map(i => "/" + i).join("")}`; if (window.scrollY > 60) toTop = true; }; });
      if (!a) { app.innerHTML = `<div id="oo" class="pg pg-oo pick"><div class="side">${top(0)}</div><div class="main">${grid}</div></div>`; wire(); if (cold) settle(app.querySelectorAll(".main")); return; }
      const table = () => {
      const R = b ? ONOFF_CALC.pair(tm, a.id, b.id, ooOpts()) : ONOFF_CALC.states(tm, [a.id], ooOpts()), st = b ? R.states : { on: R.states["1"], off: R.states["0"] }, lg = R.league.rtg;
      const face = (p, on) => `<span class="oo-face${on ? "" : " off"}" data-id="${p.id}"><span class="pic"><span class="in" style="--team:${teamOf[tm].color}">${photo(p.id, hsm(p.id, 200))}</span>${on ? "" : `<i>OFF</i>`}</span><span class="n">${esc(p.short)}</span></span>`;
      const p1 = v => v == null ? "–" : v.toFixed(1) + "%";
      const cell = (v, c, mid, low, x = "") => `<td class="${x}"><b class="${c}">${v}</b><small class="${mid == null ? "" : cls(mid)}">${mid == null ? "" : sg(mid)}</small><small class="tp">${low}</small></td>`;
      const rows = (b ? [["both", 1, 1], ["onlyA", 1, 0], ["onlyB", 0, 1], ["neither", 0, 0]] : [["on", 1], ["off", 0]]).map(([k, x, y]) => {
        const s = st[k], none = s.net == null, small = Math.min(s.possO, s.possD) < OO_SMALL, tag = small ? (s.min ? "small sample" : "no minutes yet") : "";
        return `<tr class="${small ? "small" : ""}"><td class="l"><div class="oo-pair">${face(a, x)}${b ? face(b, y) : ""}</div></td>${cell(Math.round(s.min).toLocaleString(), "", null, none ? "" : "3P%:")
          + cell(none ? "–" : s.ortg.toFixed(1), "", none ? null : s.ortg - lg, none ? "" : p1(s.team.fg3))
          + cell(none ? "–" : s.drtg.toFixed(1), "", none ? null : lg - s.drtg, none ? "" : p1(s.opp.fg3)) + cell(sg(s.net), cls(s.net), null, tag, "net")
          + OO_F.map(([f, n]) => `<td class="f" data-l="${n}"><b class="${cls(s[f])}">${sg(s[f])}</b></td>`).join("")}</tr>`; }).join("");
      // bottom line: the first row minus the last. Defence is flipped so plus is good, so offence + defence = net, and so do the four factors
      const [hi, lo] = b ? [st.both, st.neither] : [st.on, st.off], gap = f => hi.net == null || lo.net == null ? null : f(hi) - f(lo);
      const thin = [hi, lo].some(s => Math.min(s.possO, s.possD) < OO_SMALL), dv = f => { const v = gap(f); return `<b class="${cls(v)}">${sg(v)}</b>`; };
      const diff = `<tr class="diff${thin ? " small" : ""}"><td class="l"><b>${b ? "Both − Neither" : "On − Off"}</b>${thin ? `<small class="tp">small sample</small>` : ""}</td><td></td>${[s => s.ortg, s => -s.drtg, s => s.net].map(f => `<td>${dv(f)}</td>`).join("")}${OO_F.map(([f, n]) => `<td class="f" data-l="${n}">${dv(s => s[f])}</td>`).join("")}</tr>`;
      const th = (l, k, c = "") => `<th class="${c}">${tl(l, OO_TIP[k])}</th>`;
      const G = R.games, played = b ? (G.allPlayed < G.together ? `both played ${G.allPlayed}` : "") : G.missed[0] ? `${esc(a.short)} played ${G.allPlayed}` : "";
      return [`<table class="oo"><thead><tr><th class="l"><span class="team-chip" style="--team:${teamOf[tm].color}"></span>Lineup</th>${th("Min", "min")}${th("Off", "off")}${th("Def", "def")}${th("Net", "net")}${OO_F.map(([, l, k]) => th(l, k, "f")).join("")}</tr></thead><tbody>${rows}${diff}</tbody></table>`, `<b>${G.together}</b> game${G.together === 1 ? "" : "s"}${played ? ` · ${played}` : ""}`];
      };
      const [tbl, games] = table();
      app.innerHTML = `<div id="oo" class="pg pg-oo"><div class="side">${top(1)}</div><div class="main"><div class="oo-bar"><p class="oo-games" id="oogames">${games}</p><div class="oo-sws" role="group" aria-label="Settings">${OO_SW.map(([k, l, t]) => `<button type="button" class="oo-sw" role="switch" data-k="${k}" aria-checked="${OO_SET[k]}" data-tip="${esc(t)}" aria-description="${esc(t)}"><i></i>${l}</button>`).join("")}</div></div><div class="oo-card2">${tbl}</div>${grid}</div></div>`;
      wire();
      app.querySelectorAll(".oo-sw").forEach(x => { x.onclick = () => {
        OO_SET[x.dataset.k] = !OO_SET[x.dataset.k]; x.setAttribute("aria-checked", OO_SET[x.dataset.k]);
        const card = app.querySelector(".oo-card2"), faces = [...card.querySelectorAll(".oo-face")], [h, g] = table();
        card.innerHTML = h; [...card.querySelectorAll(".oo-face")].forEach((f, i) => f.replaceWith(faces[i]));   // same photos, so they don't blink
        document.getElementById("oogames").innerHTML = g; document.getElementById("oonote").textContent = ooSay();
        card.querySelectorAll("td:not(.l) b, td:not(.l) small").forEach(c => move(c, [{ opacity: .25 }, { opacity: 1 }], 240));
      }; });
      document.getElementById("oocopy").onclick = e => { if (navigator.clipboard) navigator.clipboard.writeText(location.href + ooFlags()); const say = s => { e.target.textContent = s; move(e.target, [{ opacity: .3 }, { opacity: 1 }], 260); }; say("Link copied"); setTimeout(() => say("Copy link"), 1600); };
    }).catch(e => { console.error(e); if (here()) { const el = document.getElementById("oo"); if (el) el.innerHTML = `<div class="stub">The on/off numbers didn't load. Refresh the page to try again.</div>`; } });
  }

  // ---------------- about (short; linked from the footer)
  function renderAbout() {
    app.innerHTML = `<div class="pg pg-about"><div class="side"><h1>About NPV</h1></div><div class="main prose">
      <p class="lede">NPV (Net Possession Value) is how many points a player adds per 100 possessions compared with a league-average player.</p>
      <p>It's the sum of four factors: how many chances a team gets and how many points it makes from each one, on both ends of the floor. Plus is always good.</p>
      <ul>${PARTS.map(([k, l]) => `<li><b>${l}:</b> ${TIP[k].replace(/^[^:]+: /, "")}</li>`).join("")}</ul>
      <p><b>How it works.</b> Every play is matched to the ten players on the floor, and a regression separates each player's effect from his teammates' and opponents'. Each player starts from what his own stats suggest, and his on-court results count for more the more he plays. Each play from last season counts ${Math.round(M.prev_weight * 100)}% as much as one from this season.</p>
      <p><b>How far to trust it.</b> On past seasons it predicted later results better than team averages did (correlation 0.47 against 0.37). Early-season ratings are still noisy, so treat small gaps between players as a tie. The total is more reliable than the split between factors.</p>
      <p><b>Inside each factor.</b> On a player's page, each factor opens to show its pieces, such as rim finishing or steals. They're worked out the same way as the factor and add up to it.</p>
      <p><b>On/Off is different.</b> It shows a team's actual results with a player on and off the floor, not adjusted for who else was playing. Low-leverage minutes can be switched on or off there.</p>
      <p><b>Contract value</b> is the minimum salary plus a player's wins over replacement, at what the league pays per win.</p>
      <p>Garbage time is removed from NPV. Updated every night from ESPN's public play-by-play. The full method is <a href="https://github.com/ryanosborn001/nba-npv#how-it-works">on GitHub</a>.</p>
      <p class="by">Created by Ryan Osborn</p></div></div>`;
  }

  // ---------------- search palette (button, "/" or Cmd/Ctrl+K)
  const pal = document.getElementById("palette"), q = document.getElementById("q"), res = document.getElementById("results");
  let pAct = 0, pHits = [];
  let gone = null;   // players with past seasons who haven't played this season
  function retired() {
    if (!window.NPVPAST) return [];
    if (!gone) { pastOf(""); gone = []; past.forEach((xs, id) => { if (!byId[id]) { const z = xs[xs.length - 1]; gone.push({ id, name: NPVPAST.players[id][0], tm: z.tm, y: z.y, poss: xs.reduce((a, x) => a + x.poss, 0), span: `${xs[0].y - 1}–${String(z.y).slice(2)}` }); } }); }
    return gone;
  }
  function drawPalette() {
    const s = fold(q.value.trim());
    let html = "";
    if (!s) {
      pHits = pool500().sort((a, b) => b.npv - a.npv).slice(0, 6).map(p => ["#/player/" + p.id, p]);
      html = `<div class="hd">Top players</div>`;
    } else {
      const T = D.teams.filter(t => fold(t.city + " " + t.name + " " + t.tm).includes(s)).slice(0, 3).map(t => ["#/onoff/" + t.tm, t]);
      // names with a word that starts with what was typed come first, then the players with the most possessions since the first season tracked
      const found = named(s), first = plain(s).split(/\s+/)[0], starts = n => plain(n).split(" ").some(w => w.startsWith(first));
      const career = p => p.span ? p.poss : p.poss + (window.NPVPAST ? pastOf(p.id).reduce((a, x) => a + x.poss, 0) : 0);
      const P = D.players.concat(retired()).filter(p => found(p.name)).map(p => [p, (plain(p.name).includes(plain(s)) ? 2 : 0) + +starts(p.name), career(p)]).sort((a, b) => b[1] - a[1] || b[2] - a[2]).slice(0, 40).map(([p]) => ["#/player/" + p.id, p]);
      pHits = P.concat(T);
    }
    pAct = Math.min(pAct, Math.max(0, pHits.length - 1));
    html += pHits.map(([h, x], i) => x.tm && x.id
      ? `<a class="opt-row${i === pAct ? " active" : ""}" href="${h}">${av(x)}<span class="nm">${esc(x.name)}</span><span class="meta">${x.span ? `${esc(tmLong(x))} · ${x.span}` : `${esc(teamName(x.tm))} · NPV ${sg(x.npv)}`}</span></a>`
      : `<a class="opt-row${i === pAct ? " active" : ""}" href="${h}"><span class="av" style="display:grid;place-items:center"><span class="team-chip" style="--team:${x.color}"></span></span><span class="nm">${esc(x.city)} ${esc(x.name)}</span><span class="meta">On/Off</span></a>`).join("");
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

  // ---------------- router
  // from: the list a profile was opened from
  let lastPage = null, toTop = false, from = "players"; const spots = new Map();
  if ("scrollRestoration" in history) { history.scrollRestoration = "manual"; window.addEventListener("pagehide", () => { history.scrollRestoration = "auto"; }); }

  // the top bar slips away while reading down and comes back on the way up; the line under the open tab slides across
  const root = document.documentElement, bar = document.querySelector(".topbar"), nav = document.querySelector(".nav"), line = nav.appendChild(Object.assign(document.createElement("i"), { className: "nav-ink" }));
  let lastY = 0;
  const jump = y => { window.scrollTo(0, y); lastY = window.scrollY; root.classList.toggle("bar-up", false); };
  window.addEventListener("scroll", () => { const y = Math.max(0, window.scrollY), d = y - lastY; if (Math.abs(d) < 6) return; lastY = y; root.classList.toggle("bar-up", d > 0 && y > 140 && !bar.contains(document.activeElement)); }, { passive: true });
  bar.addEventListener("focusin", () => root.classList.remove("bar-up"));
  function ink() { const a = nav.querySelector('[aria-current="page"]'); line.style.opacity = a ? 1 : 0; if (a) line.style.transform = `translateX(${a.offsetLeft}px) scaleX(${a.offsetWidth / 100})`; }
  window.addEventListener("resize", ink); if (document.fonts) document.fonts.ready.then(ink);
  // the tabs and the logo always start at the top, even when that page is already open
  document.querySelectorAll(".brand, .nav a").forEach(a => a.addEventListener("click", () => { const same = new URL(a.href).hash === (location.hash || "#/") || (lastPage === "players" && !["onoff", "peak"].includes(a.dataset.route)); if (same) window.scrollTo({ top: 0, behavior: calm.matches ? "auto" : "smooth" }); else toTop = true; }));

  // moving between pages: the photo or logo that was clicked travels to its place on the next page, and the rest settles in around it
  const shown = sel => { const el = [...document.querySelectorAll(sel)].find(x => { const b = x.getBoundingClientRect(); return onScreen(b) && b.bottom > 40; }); return el || null; };
  const cut = h => { const [p, a, b, c] = h.replace(/^#\/?/, "").split("/"); return { p: ["player", "onoff", "peak"].includes(p) ? p : p === "about" ? p : "players", a, ids: [b, c].filter(Boolean) }; };
  // where a player's photo, or a team's logo, sits on a page
  const spot = (v, id, tm, landing) => tm ? (v.a ? shown(".tl-logo:is(.lt, .dk)") : shown(`.oo-teams a[href="#/onoff/${tm}"] .tlogo img`))
    : v.p === "players" || v.p === "peak" ? shown(`#pbody tr[data-id="${id}"] .av${landing ? "" : " img"}`) : v.p === "player" ? shown(".hero .shot")
    : v.ids.includes(id) ? shown(`.oo-face[data-id="${id}"] .in`) : shown(`.oo-players [data-id="${id}"] .pic`);
  let at = location.hash;
  function travel() {
    ooTake();
    const A = cut(at), B = cut(location.hash); at = location.hash;
    if (lastPage) spots.set(lastPage, window.scrollY); if (["players", "peak"].includes(lastPage)) L.need = inView();
    if (!document.startViewTransition || document.hidden) { const w = route(); settle([app.firstElementChild].filter(Boolean)); return w; }
    const same = A.p === "onoff" && B.p === "onoff" && A.a && A.a === B.a, tm = A.p === "onoff" && B.p === "onoff" && !same ? A.a || B.a : "";
    const id = same ? B.ids.find(i => !A.ids.includes(i)) || A.ids.find(i => !B.ids.includes(i)) : A.p === "player" ? A.a : B.p === "player" ? B.a : "";
    const kind = same ? "pick" : tm || (id && A.p !== B.p) ? "open" : "page", tag = (el, n) => { if (el) el.style.viewTransitionName = n; return el; };
    const from = calm.matches || !(id || tm) || (A.p === B.p && !same && !tm) ? null : tag(spot(A, id, tm), "carried"); let to = null;
    root.dataset.vt = kind; delete root.dataset.gone; root.dataset.way = B.p === "player" ? "in" : "out";
    const v = document.startViewTransition(async () => {
      const w = route(); if (w) await Promise.race([w, new Promise(ok => setTimeout(ok, 80))]);
      if (from) { from.style.viewTransitionName = ""; to = tag(spot(B, id, tm, 1), "carried"); if (!to) root.dataset.gone = ""; }   // nowhere to land: it leaves with the rest of the page
      if (B.p === "player" && kind !== "pick") { settle(app.querySelectorAll(".hero .who, .hero .tot"), 60, 60); settle(app.querySelectorAll(".main > .sec"), 60, 120); }
    });
    v.ready.catch(() => {}); v.finished.finally(() => { if (from) from.style.viewTransitionName = ""; if (to) to.style.viewTransitionName = ""; if (running === v) delete root.dataset.vt; }); running = v;
  }
  let running = null;
  // old addresses still work: a team page opens that team's On/Off, everything else that was removed opens Players
  function route() {
    let waitFor, [page, arg, arg2, arg3] = location.hash.replace(/^#\/?/, "").split("/");
    if (page === "team") { page = "onoff"; arg2 = arg3 = ""; history.replaceState(null, "", `#/onoff/${arg}`); }
    else if (!["player", "players", "peak", "onoff", "about"].includes(page)) { if (page) history.replaceState(null, "", "#/"); page = "players"; arg = ""; }
    if (page === "players" || page === "peak") { from = page; L = LISTS[page]; }
    const nav = page === "player" ? from : page;
    document.querySelectorAll("[data-route]").forEach(a => a.setAttribute("aria-current", a.dataset.route === nav ? "page" : "false"));
    const key = page === "player" ? "player/" + arg : page === "onoff" ? "onoff/" + (arg || "") : page;
    if (page === "player") waitFor = renderPlayer(arg);
    else if (page === "peak") waitFor = renderPeak();
    else if (page === "onoff") waitFor = renderOnOff(arg, arg2, arg3);
    else if (page === "about") renderAbout();
    else renderPlayers(arg);
    closePal(); hideTip();
    // back to a list from something opened from it: return to the same spot. Everywhere else starts at the top
    if (key !== lastPage) { const back = !toTop && lastPage && ((["players", "peak"].includes(key) && lastPage.startsWith("player/")) || (key === "onoff/" && lastPage.startsWith("onoff/"))); jump(back ? spots.get(key) || 0 : 0); }
    else if (toTop) jump(0);
    toTop = false; lastPage = key; ink();
    document.title = page === "players" ? "NPV: NBA player impact" : (page === "player" && byId[arg] ? byId[arg].name : page === "about" ? "About" : page === "onoff" ? "On/Off" : page === "peak" ? "Peak" : page === "player" && window.NPVPAST && NPVPAST.players[arg] ? NPVPAST.players[arg][0] : "Player") + " · NPV";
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
    if (!thrifty()) seasonsLoad().catch(() => {});
    ooWarmAll();
  }
  const soon = () => (window.requestIdleCallback || (f => setTimeout(f, 150)))(warm);
  if (document.readyState === "complete") soon(); else window.addEventListener("load", soon, { once: true });
})();
