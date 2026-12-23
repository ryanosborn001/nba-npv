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
  const ordinal = r => r + (r % 100 >= 11 && r % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][r % 10] || "th");
  const teamName = tm => { const t = teamOf[tm]; return t ? t.city + " " + t.name : tm; };
  const fmtDate = s => { const d = new Date(s + "T12:00:00"); return isNaN(d) ? s : d.toLocaleDateString("en-AU", { day: "numeric", month: "short" }); };
  const pool500 = () => D.players.filter(x => x.poss >= 500);
  const N500 = pool500().length;

  // ---------------- small building blocks
  const CHEV = `<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 3.5 5 6.5 8 3.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const CHECK = `<svg class="ck" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 6.2 5 8.6 9.5 3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const LENS = `<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="5.2" stroke="currentColor" stroke-width="1.5" fill="none"/><path d="M11 11l3.6 3.6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`;
  const RO = cl => `<svg class="${cl}" viewBox="0 0 249 161" aria-hidden="true"><use href="#ro"/></svg>`;
  // a label with an explanation: dotted underline, shown on hover, focus or tap
  const tl = (l, t) => t ? `<span class="tl" tabindex="0" data-tip="${esc(t)}" aria-description="${esc(t)}">${l}</span>` : l;
  const logo = (tm, v) => `https://a.espncdn.com/combiner/i?img=/i/teamlogos/nba/${v}/${({ GSW: "gs", NOP: "no", NYK: "ny", SAS: "sa", UTA: "utah", WAS: "wsh" })[tm] || tm.toLowerCase()}.png&h=120&w=120`;
  const hs = id => `https://a.espncdn.com/i/headshots/nba/players/full/${id}.png`;
  const hsm = (id, w) => `https://a.espncdn.com/combiner/i?img=/i/headshots/nba/players/full/${id}.png&w=${w}&h=${Math.round(w * .727)}`;   // small copies load far faster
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
  const av = (p, lg) => `<span class="av${lg ? " lg" : ""}"><img src="${small(p.id)}" alt="" decoding="sync" onerror="this.remove()"></span>`;
  // a bigger photo: until it has arrived the small one stands in, so the space is never blank
  const photo = (id, u, alt = "") => `${ready(u) ? "" : `<img class="lo" src="${small(id)}" alt="" decoding="sync" onerror="this.remove()">`}<img src="${u}" alt="${esc(alt)}" decoding="sync" onload="const b=this.previousElementSibling;if(b)b.remove()" onerror="this.remove()">`;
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
  document.getElementById("theme").onclick = () => {
    const t = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = t; try { localStorage.setItem("npv-theme", t); } catch (e) { /* private browsing */ }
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
  function banners() { return (M.warnings || []).map(w => `<div class="banner"><span class="ic">!</span><span>${esc(w)}</span></div>`).join(""); }
  function seg(name, opts, cur) {
    return `<div class="seg" role="group" aria-label="${name}">${opts.map(([v, l]) =>
      `<button type="button" data-seg="${name}" data-v="${v}" aria-pressed="${String(v) === String(cur)}">${l}</button>`).join("")}</div>`;
  }
  const teamOpts = all => [["ALL", all], ...D.teams.slice().sort((a, b) => (a.city + a.name).localeCompare(b.city + b.name)).map(t => [t.tm, t.city + " " + t.name])];

  // ---------------- players
  const L = { sort: "npv", dir: -1, mode: "rate", team: "ALL", yr: [], pos: [], find: "", shown: 50 };
  const MIN_POSS = 250;   // the table only lists players with this many possessions
  // per game = the per-100 rate x the possessions he plays a game / 100
  const PG = ["oe", "op", "de", "dp", "off", "def", "npv"];
  const lv = (p, k) => L.mode === "game" && PG.includes(k) ? p[k] * p.ppg / 100 : p[k];
  const lede = () => `Net points added per ${L.mode === "game" ? "game" : "100 possessions"} vs. league average, by four-factor component.`;
  // rookies = a rook, sophomores = the knight that stands next to it; either or both can be on
  const YRS = [[1, "Rookies", `<path d="M5 3h3.2v2.3h2.2V3h3.2v2.3h2.2V3H19v5.2l-2.2 1.9v5.6l1.6 2.1H5.6l1.6-2.1v-5.6L5 8.2z"/><path d="M4 19.2h16V22H4z"/>`],
    [2, "Sophomores", `<path fill-rule="evenodd" d="M8.7 1.8 11.3 3.4C16.4 3.9 19.3 7.7 19.3 12.9c0 1.900-.3 3.500-.8 4.900H7.300c.1-3.500 4.500-4.600 4.700-7.700-1.200 1.100-2.700 1.400-4 1.700L6.300 13.900 3.900 12.500C3.900 10.300 5.500 8.500 6.500 6.600 7 5.600 7.500 4.900 8.400 4.300zM10.200 6.300a1 1 0 1 0 0 2 1 1 0 0 0 0-2z"/><path d="M4 19.2h16V22H4z"/>`]];
  const POS = [["G", "Guards"], ["F", "Forwards"], ["C", "Centres"]];
  function renderPlayers(preset) {
    if (preset === "off" || preset === "def") { L.sort = preset; L.dir = -1; L.yr = []; }
    if (preset === "rookies") { L.yr = [1]; L.sort = "npv"; L.dir = -1; }
    if (preset) { L.pos = []; history.replaceState(null, "", "#/players"); }
    app.innerHTML = `<div class="pg pg-players"><div class="side"><div class="page-head"><h1>Players</h1><span class="count" id="pcount"></span></div>
      <p class="lede">${lede()}</p>
      <div class="toolbar ptools">
        <label class="field"><span class="sr-only">Filter players by name</span>${LENS}<input class="input" id="pfind" type="search" placeholder="Find a player" autocomplete="off" value="${esc(L.find)}"></label>
        <div class="seg" role="group" aria-label="Positions (pick one or more)"><button type="button" data-pos="">All</button>${POS.map(([k, l]) => `<button type="button" data-pos="${k}">${l}</button>`).join("")}</div>
        <div class="yrs" role="group" aria-label="Experience (pick either or both)">${YRS.map(([k, l, i]) => `<button type="button" class="yr" data-yr="${k}" aria-label="${l}" title="${l}"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${i}</svg></button>`).join("")}</div>
        <div class="dds">${dd("team", "", teamOpts("All teams"), L.team)}
        ${dd("view", "", [["rate", "Per 100 possessions"], ["game", "Per game"]], L.mode, "right")}</div>
      </div>
      </div><div class="main">${banners()}<div class="table-wrap"><table class="players-table"><thead id="phead"></thead><tbody id="pbody"></tbody></table></div>
      <div id="pmore"></div></div></div>`;
    DDH.team = v => { L.team = v; L.shown = 50; renderPlayers(); app.querySelectorAll(".pcell img").forEach(x => want(x.src)); };
    DDH.view = v => { L.mode = v; renderPlayers(); };
    // any mix of positions; none picked (or all three) is "All"
    const posBtns = [...app.querySelectorAll("[data-pos]")], paintPos = () => posBtns.forEach(b => b.setAttribute("aria-pressed", b.dataset.pos ? L.pos.includes(b.dataset.pos) : !L.pos.length));
    posBtns.forEach(b => b.onclick = () => { const k = b.dataset.pos;
      L.pos = !k ? [] : L.pos.includes(k) ? L.pos.filter(x => x !== k) : [...L.pos, k]; if (L.pos.length === POS.length) L.pos = [];
      L.shown = 50; paintPos(); fillPlayers(); });
    paintPos();
    const yrBtns = [...app.querySelectorAll("[data-yr]")], paintYr = () => yrBtns.forEach(b => b.setAttribute("aria-pressed", L.yr.includes(+b.dataset.yr)));
    yrBtns.forEach(b => b.onclick = () => { const k = +b.dataset.yr; L.yr = L.yr.includes(k) ? L.yr.filter(x => x !== k) : [...L.yr, k]; L.shown = 50; paintYr(); fillPlayers(); });
    paintYr();
    document.getElementById("pfind").oninput = e => { L.find = e.target.value; L.shown = 50; fillPlayers(); };
    fillPlayers();
  }
  function fillPlayers() {
    const list = D.players.filter(p => p.poss >= MIN_POSS && (L.team === "ALL" || p.tm === L.team) && (!L.yr.length || L.yr.includes(p.yr)) && (!L.pos.length || L.pos.includes(p.pos)));
    const by = (k, dir) => (a, b) => { const x = lv(a, k), y = lv(b, k);
      if (typeof x === "string") return dir * x.localeCompare(y); return dir * ((x ?? -1e9) - (y ?? -1e9)); };
    // ranks are set before the name search, so searching never renumbers anyone; sorting by name or team keeps the NPV rank
    const alpha = ["name", "tm"].includes(L.sort), rankOf = new Map(list.slice().sort(alpha ? by("npv", -1) : by(L.sort, L.dir)).map((p, i) => [p.id, i + 1]));
    const rows = list.filter(p => !L.find || fold(p.name).includes(fold(L.find))).sort(by(L.sort, L.dir));
    const dg = L.mode === "game" ? 2 : 1;
    // on a phone the NPV columns come first, so nobody has to scroll sideways to see them
    const F4 = [["oe", "O-Eff", TIP.oe], ["op", "O-Poss", TIP.op], ["de", "D-Eff", TIP.de], ["dp", "D-Poss", TIP.dp]], TOT = [["off", "Offence", TIP.off], ["def", "Defence", TIP.def]],
      ID = [["rank", "#"], ["name", "Player"]], PL = [["tm", "Team"], ["g", "G", TIP.g], ["ppg", "Poss/G", TIP.ppg]], N = [["npv", "NPV", TIP.npv]];
    const cols = phone.matches ? [...ID, ...N, ...TOT, ...F4, ...PL] : [...ID, ...PL, ...F4, ...TOT, ...N];
    document.getElementById("phead").innerHTML = `<tr>${cols.map(([k, l, t]) => {
      if (k === "rank") return `<th class="r c-rank">#</th>`;
      const r = ["name", "tm"].includes(k) ? "" : " r", sc = ["off", "def"].includes(k) ? " side-col-cell" : "";
      const aria = L.sort === k ? ` aria-sort="${L.dir < 0 ? "descending" : "ascending"}"` : "";
      const tip = L.mode === "game" && PG.includes(k) ? t + " Shown per game: the per-100 rate scaled by the possessions he plays a game." : t;
      return `<th class="sortable${r}${sc} c-${k}" data-sort="${k}"${aria}><span class="thl">${tl(l, t && tip)}<span class="arrow${L.dir < 0 ? "" : " up"}"></span></span></th>`;
    }).join("")}</tr>`;
    const CELL = {
      rank: p => `<td class="r num faint c-rank">${rankOf.get(p.id)}</td>`,
      name: p => `<td class="c-name"><span class="pcell">${av(p)}<span class="nmw"><a class="plink" href="#/player/${p.id}">${esc(p.name)}</a><small>${esc(teamName(p.tm))}</small></span></span></td>`,
      tm: p => `<td class="c-tm"><a class="tmtag" href="#/onoff/${p.tm}">${p.tm}</a></td>`,
      g: p => `<td class="r num">${p.g}</td>`, ppg: p => `<td class="r num">${p.ppg.toFixed(0)}</td>`,
      npv: p => `<td class="r num signed c-npv ${cls(lv(p, "npv"))}">${sg(lv(p, "npv"), dg)}</td>` };
    ["oe", "op", "de", "dp"].forEach(k => { CELL[k] = p => `<td class="r num ${cls(lv(p, k))}">${sg(lv(p, k), dg)}</td>`; });
    ["off", "def"].forEach(k => { CELL[k] = p => `<td class="r num side-col-cell ${cls(lv(p, k))}">${sg(lv(p, k), dg)}</td>`; });
    document.getElementById("pbody").innerHTML = rows.slice(0, L.shown).map(p => `<tr data-id="${p.id}">${cols.map(([k]) => CELL[k](p)).join("")}</tr>`).join("") ||
      `<tr><td colspan="${cols.length}" class="muted" style="padding:28px;text-align:center">No players match. The list shows players with ${MIN_POSS}+ possessions; use the search at the top of the page to find anyone else.</td></tr>`;
    const who = L.yr.length === 1 ? (L.yr[0] === 1 ? ["rookie", "rookies"] : ["sophomore", "sophomores"]) : L.yr.length ? ["rookie or sophomore", "rookies and sophomores"] : ["player", "players"];
    document.getElementById("pcount").textContent = `${rows.length} ${who[+(rows.length !== 1)]} · ${MIN_POSS}+ possessions`;
    document.getElementById("pmore").innerHTML = rows.length > L.shown ? `<button type="button" class="btn ghost more" id="more">Show ${Math.min(50, rows.length - L.shown)} more</button>` : "";
    document.getElementById("pbody").onclick = e => { const tr = e.target.closest("tr[data-id]"); if (tr && !e.target.closest("a") && !String(getSelection())) location.hash = "#/player/" + tr.dataset.id; };
    // pointing at a player fetches his profile photo
    document.getElementById("pbody").onpointerover = e => { const tr = e.target.closest("tr[data-id]"); if (tr) want(hs(tr.dataset.id)); };
    const more = document.getElementById("more"); if (more) more.onclick = () => { L.shown += 50; fillPlayers(); };
    app.querySelectorAll("th[data-sort]").forEach(th => th.onclick = () => {
      const k = th.dataset.sort; if (L.sort === k) L.dir *= -1; else { L.sort = k; L.dir = ["name", "tm"].includes(k) ? 1 : -1; } fillPlayers();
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
  const POSN = { G: "guards", F: "forwards", C: "centres" };
  // the banner behind a player's photo, in his team's colour (black would disappear on the dark theme)
  const teamInk = tm => { const c = teamOf[tm].color; return `--team:${c === "#000000" ? "#2a3142" : c}`; };
  function renderPlayer(id) {
    const p = byId[id];
    if (!p) { app.innerHTML = `<div class="stub">Player not found. <a href="#/players">Back to players</a></div>`; return; }
    const b = p.box || {}, r = rankNum(p, "npv"), n = (v, l, t = "", c = "") => `<span><b class="${c}">${v}</b>${tl(l, t)}</span>`;
    const sec = (h, body, note = "", c = "") => `<section class="sec ${c}"><div class="sec-h"><h2>${h}</h2>${note ? `<p>${note}</p>` : ""}</div><div class="sec-b">${body}</div></section>`;
    const half = (k, l, f) => { const rk = rankNum(p, k); return `<div class="half"><div class="h-top ${medal(rk)}"><h3>${l}</h3><div class="big ${cls(p[k])}">${sg(p[k])}</div><div class="rk">${rankTxt(rk)}<span>${grade(p, k)}</span></div></div>
      <div class="h-f">${f.map(([kk, ll]) => { const q = rankNum(p, kk); return `<div class="${medal(q)}"><div class="k">${tl(ll, TIP[kk])}</div><div class="mid ${cls(p[kk])}">${sg(p[kk])}</div><div class="rk">${rankTxt(q)}</div></div>`; }).join("")}</div></div>`; };
    const pc = p.pc, val = k => p.st[k] == null ? "–" : k === "sm" ? sg(p.st[k]) : p.st[k].toFixed(p.st[k] === 100 && k !== "sq" ? 0 : 1) + (k === "sq" ? "" : "%");
    const row = ([k, l, t, style]) => { const q = pc && pc[k], tone = q == null || style ? "" : q >= 75 ? " pos" : q <= 25 ? " neg" : "";
      return `<div><dt>${tl(l, t)}</dt><dd>${val(k)}</dd>${pc ? `<dd class="pc${tone}">${q == null ? "–" : q}</dd>` : ""}</div>`; };
    app.innerHTML = `<div class="pg pg-player" style="${teamInk(p.tm)}"><div class="side">
        <div class="crumbs"><a href="#/players">Back to all players</a></div>
        <div class="hero"><div class="shot">${photo(p.id, hs(p.id), p.name)}</div>
          <div class="who"><h1>${esc(p.name)}</h1><p class="sub"><a href="#/onoff/${p.tm}">${esc(teamName(p.tm))}</a><span>${p.g} games</span><span>${p.poss.toLocaleString()} possessions</span></p>
            ${r ? "" : `<p class="warn">Fewer than 500 possessions so far: treat with care</p>`}
            <a class="btn" href="#/onoff/${p.tm}/${p.id}">See his On/Off</a></div>
          <div class="tot"><div class="k">${tl("NPV per 100 possessions", TIP.npv)}</div><div class="big">${sg(p.npv)}</div><div class="rk">${rankTxt(r)}</div></div></div>
      </div><div class="main">
      ${sec("Impact", `<div class="halves">${half("off", "Offence", [["oe", "O-Eff"], ["op", "O-Poss"]])}${half("def", "Defence", [["de", "D-Eff"], ["dp", "D-Poss"]])}</div>`, "Points added per 100 possessions compared with a league-average player.")}
      ${b.g ? sec("Per game", `<div class="line">${n(b.min, "min")}${n(b.pts, "pts")}${n(b.reb, "reb")}${n(b.ast, "ast")}${n(b.stl, "stl")}${n(b.blk, "blk")}${n(b.tov, "tov")}${p.st && p.st.ts != null ? n(p.st.ts.toFixed(1) + "%", "true shooting", TIP.ts + (pc && pc.ts != null ? ` Percentile among ${POSN[p.pos]}: ${pc.ts}.` : "")) : ""}</div>`) : ""}
      ${p.st ? sec("Season stats", `<div class="stcards">${STATS.map(([h, rows]) => `<div class="stcard"><h3>${h}${pc ? `<span>percentile</span>` : ""}</h3><dl>${rows.map(row).join("")}</dl></div>`).join("")}</div>`, "", "wide") : ""}
      ${p.sal != null && p.val != null ? sec("Contract", `<div class="line">${n(money(p.sal), "salary", TIP.sal)}${n(money(p.val), "value of his season", TIP.val)}${n((p.sur > 0 ? "+" : "") + money(p.sur), "difference", TIP.sur, p.sur >= 0 ? "pos" : "neg")}</div>`, esc(M.season.replace("-", "–")) + " season.") : ""}
      </div></div>`;
  }

  // ---------------- on/off: a team's results with two teammates on or off the floor (onoff_calc.js adds up onoff/<team>.js)
  const VQ = ((document.currentScript && document.currentScript.src.match(/\?.*$/)) || [""])[0];
  const OO_SMALL = 200;   // possessions: below this a row is greyed and marked
  const OO_TIP = {
    min: "Minutes of game time in this combination, garbage time removed. Games a player missed count as off.",
    off: "Points the team scores per 100 possessions. Underneath: compared with the league average, then the team's 3-point percentage.",
    def: "Points the team allows per 100 possessions. Underneath: how many fewer it allows than the league average (plus is good), then the opponents' 3-point percentage.",
    net: "Points scored minus points allowed, per 100 possessions. The four factors add up to it.",
    oe: "O-Eff: how many more points the team scores per scoring opportunity than an average team, per 100 possessions.",
    op: "O-Poss: how many more scoring opportunities the team gets than an average team (fewer turnovers, more offensive rebounds), in points per 100 possessions.",
    de: "D-Eff: how many fewer points opponents score per scoring opportunity than against an average team, per 100 possessions.",
    dp: "D-Poss: how many fewer scoring opportunities opponents get than against an average team (forced turnovers, defensive rebounds), in points per 100 possessions."
  };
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
    inp.oninput = () => { const t = fold(inp.value.trim()); cells.forEach(c => { c.hidden = !c.dataset.n.includes(t); }); document.getElementById("oonone").hidden = cells.some(c => !c.hidden); };
    inp.onkeydown = e => { if (e.key === "Enter") { const c = cells.find(x => !x.hidden); if (c) location.hash = c.getAttribute("href"); } };
    cells.forEach(c => ["pointerenter", "focus", "touchstart"].forEach(ev => c.addEventListener(ev, () => ooWarm(c.hash.split("/")[2], true), { once: true, passive: true })));
    ooWarmAll();
  }
  function renderOnOff(tm, ia, ib) {
    if (!teamOf[tm]) { if (tm) history.replaceState(null, "", "#/onoff"); renderOnOffTeams(); return; }
    const here = () => location.hash.startsWith(`#/onoff/${tm}`);
    const top = picked => `<div class="crumbs oo-crumbs"><a href="#/onoff">Back to all teams</a></div><div class="oo-head"><h1><img class="tl-logo lt" src="${logo(tm, "500")}" alt=""><img class="tl-logo dk" src="${logo(tm, "500-dark")}" alt="">${esc(teamName(tm))}</h1>${picked ? `<button type="button" class="btn ghost sm" id="oocopy">Copy link</button>` : ""}</div>${picked ? `<p class="oo-note">${esc(M.season.replace("-", "–"))} · garbage time removed · plus is good</p>` : `<p class="oo-sub">Pick one player to see the team with him on and off the floor, or two to see them together and apart.</p>`}`;
    // not fetched yet: show the team's heading straight away, the players follow
    if (!ooReady.has(tm)) app.innerHTML = `<div id="oo" class="pg pg-oo"><div class="side">${top(ia)}</div><div class="main oo-wait" aria-busy="true"></div></div>`;
    ooLoad(tm).then(() => {
      if (!here()) return;
      const all = ONOFF_CALC.roster(tm).map(p => ({ ...p, short: surname(p.name), min: ONOFF_CALC.states(tm, [p.id]).states["1"].min })).filter(p => p.min > 0).sort((x, y) => y.min - x.min);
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
        location.hash = `#/onoff/${tm}${next.map(i => "/" + i).join("")}`; if (window.scrollY > 60) window.scrollTo({ top: 0, behavior: "smooth" }); }; });
      if (!a) { app.innerHTML = `<div id="oo" class="pg pg-oo pick"><div class="side">${top(0)}</div><div class="main">${grid}</div></div>`; wire(); return; }
      const R = b ? ONOFF_CALC.pair(tm, a.id, b.id) : ONOFF_CALC.states(tm, [a.id]), st = b ? R.states : { on: R.states["1"], off: R.states["0"] }, lg = R.league.rtg;
      const face = (p, on) => `<span class="oo-face${on ? "" : " off"}"><span class="pic"><span class="in" style="--team:${teamOf[tm].color}">${photo(p.id, hsm(p.id, 200))}</span>${on ? "" : `<i>OFF</i>`}</span><span class="n">${esc(p.short)}</span></span>`;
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
      app.innerHTML = `<div id="oo" class="pg pg-oo"><div class="side">${top(1)}</div><div class="main"><div class="oo-card2"><table class="oo"><thead><tr><th class="l"><span class="team-chip" style="--team:${teamOf[tm].color}"></span>Lineup</th>${th("Min", "min")}${th("Off", "off")}${th("Def", "def")}${th("Net", "net")}${OO_F.map(([, l, k]) => th(l, k, "f")).join("")}</tr></thead><tbody>${rows}${diff}</tbody></table></div>${grid}</div></div>`;
      wire();
      document.getElementById("oocopy").onclick = e => { if (navigator.clipboard) navigator.clipboard.writeText(location.href); e.target.textContent = "Link copied"; setTimeout(() => { e.target.textContent = "Copy link"; }, 1600); };
    }).catch(e => { console.error(e); if (here()) { const el = document.getElementById("oo"); if (el) el.innerHTML = `<div class="stub">The on/off numbers didn't load. Refresh the page to try again.</div>`; } });
  }

  // ---------------- about (short; linked from the footer)
  function renderAbout() {
    app.innerHTML = `<div class="pg pg-about"><div class="side"><h1>About NPV</h1></div><div class="main prose">
      <p class="lede">NPV (Net Possession Value) is how many points a player adds per 100 possessions compared with a league-average player.</p>
      <p>It's the sum of four factors: how many chances a team gets and how many points it makes from each one, on both ends of the floor. Plus is always good.</p>
      <ul>${PARTS.map(([k, l]) => `<li><b>${l}:</b> ${TIP[k].replace(/^[^:]+: /, "")}</li>`).join("")}</ul>
      <p><b>How it works.</b> Every play is matched to the ten players on the floor, and a regression separates each player's effect from his teammates' and opponents'. Each player starts from what his own stats suggest, and his on-court results count for more the more he plays. Each play from last season counts ${Math.round(M.prev_weight * 100)}% as much as one from this season.</p>
      <p><b>How far to trust it.</b> On past seasons it predicted later results better than team averages did (correlation 0.48 against 0.37). Early-season ratings are still noisy, so treat small gaps between players as a tie. The total is more reliable than the split between factors.</p>
      <p><b>On/Off is different.</b> It shows a team's actual results with a player on and off the floor, not adjusted for who else was playing.</p>
      <p><b>Contract value</b> is the minimum salary plus a player's wins over replacement, at what the league pays per win.</p>
      <p>Garbage time is removed. Updated every night from ESPN's public play-by-play. The full method is <a href="https://github.com/ryanosborn001/nba-npv#how-it-works">on GitHub</a>.</p></div></div>`;
  }

  // ---------------- search palette (button, "/" or Cmd/Ctrl+K)
  const pal = document.getElementById("palette"), q = document.getElementById("q"), res = document.getElementById("results");
  let pAct = 0, pHits = [];
  function drawPalette() {
    const s = fold(q.value.trim());
    let html = "";
    if (!s) {
      pHits = pool500().sort((a, b) => b.npv - a.npv).slice(0, 6).map(p => ["#/player/" + p.id, p]);
      html = `<div class="hd">Top players</div>`;
    } else {
      const T = D.teams.filter(t => fold(t.city + " " + t.name + " " + t.tm).includes(s)).slice(0, 3).map(t => ["#/onoff/" + t.tm, t]);
      const P = D.players.filter(p => fold(p.name).includes(s)).sort((a, b) => b.poss - a.poss).slice(0, 8).map(p => ["#/player/" + p.id, p]);
      pHits = P.concat(T);
    }
    pAct = Math.min(pAct, Math.max(0, pHits.length - 1));
    html += pHits.map(([h, x], i) => x.tm && x.id
      ? `<a class="opt-row${i === pAct ? " active" : ""}" href="${h}">${av(x)}<span class="nm">${esc(x.name)}</span><span class="meta">${esc(teamName(x.tm))} · NPV ${sg(x.npv)}</span></a>`
      : `<a class="opt-row${i === pAct ? " active" : ""}" href="${h}"><span class="av" style="display:grid;place-items:center"><span class="team-chip" style="--team:${x.color}"></span></span><span class="nm">${esc(x.city)} ${esc(x.name)}</span><span class="meta">On/Off</span></a>`).join("");
    res.innerHTML = pHits.length ? html : `<div class="hd">No players or teams match</div>`;
  }
  const openPal = () => { pal.classList.add("open"); pal.setAttribute("aria-hidden", "false"); q.value = ""; pAct = 0; drawPalette(); q.focus(); };
  const closePal = () => { pal.classList.remove("open"); pal.setAttribute("aria-hidden", "true"); };
  document.getElementById("open-search").onclick = openPal;
  q.addEventListener("input", () => { pAct = 0; drawPalette(); });
  q.addEventListener("keydown", e => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); pAct = Math.max(0, Math.min(pHits.length - 1, pAct + (e.key === "ArrowDown" ? 1 : -1))); drawPalette(); }
    else if (e.key === "Enter" && pHits[pAct]) { location.hash = pHits[pAct][0]; closePal(); }
  });
  pal.addEventListener("click", e => { if (e.target === pal || e.target.closest("a")) closePal(); });
  document.addEventListener("keydown", e => {
    const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
    if ((e.key === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !typing)) { e.preventDefault(); openPal(); }
    else if (e.key === "Escape") { closePal(); }
  });

  // ---------------- router
  let lastPage = null;
  // old addresses still work: a team page opens that team's On/Off, everything else that was removed opens Players
  function route() {
    let [page, arg, arg2, arg3] = location.hash.replace(/^#\/?/, "").split("/");
    if (page === "team") { page = "onoff"; arg2 = arg3 = ""; history.replaceState(null, "", `#/onoff/${arg}`); }
    else if (!["player", "players", "onoff", "about"].includes(page)) { if (page) history.replaceState(null, "", "#/"); page = "players"; arg = ""; }
    const nav = page === "player" ? "players" : page;
    document.querySelectorAll("[data-route]").forEach(a => a.setAttribute("aria-current", a.dataset.route === nav ? "page" : "false"));
    const key = page === "player" ? "player/" + arg : page === "onoff" ? "onoff/" + (arg || "") : page;
    if (page === "player") renderPlayer(arg);
    else if (page === "onoff") renderOnOff(arg, arg2, arg3);
    else if (page === "about") renderAbout();
    else renderPlayers(arg);
    closePal(); hideTip();
    if (key !== lastPage) { window.scrollTo(0, 0); }
    lastPage = key;
    document.title = page === "players" ? "NPV: NBA player impact" : (page === "player" && byId[arg] ? byId[arg].name : page === "about" ? "About" : page === "onoff" ? "On/Off" : "Player") + " · NPV";
  }
  document.getElementById("foot-updated").textContent = `Updated ${M.updated} (Melbourne time), through games of ${M.through}.`;
  window.addEventListener("hashchange", route);
  route();

  // once the first page is up, get everything else ready in the background: the list's photos, team logos, then On/Off
  function warm() {
    const dark = document.documentElement.dataset.theme === "dark", ids = D.players.filter(p => p.poss >= MIN_POSS).sort((a, b) => b.npv - a.npv).map(p => p.id);
    later(ids.slice(0, 50).map(small));
    later(D.teams.map(t => logo(t.tm, dark ? "500-dark" : "500")));
    later(ids.slice(50).map(small));
    ooWarmAll();
  }
  const soon = () => (window.requestIdleCallback || (f => setTimeout(f, 150)))(warm);
  if (document.readyState === "complete") soon(); else window.addEventListener("load", soon, { once: true });
})();
