/* NPV dashboard: home, players, player profiles, compare, contracts, teams, about. Data: window.NPV (data.js). */
(function () {
  "use strict";
  const D = window.NPV, M = D.meta;
  const app = document.getElementById("app");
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
  const MODEL_FROM = "2026-12-21";   // NPV V2 went live: earlier daily values used the V1 model, so trends start here
  D.players.forEach(p => { if (p.trend) { const k = p.trend.d.map((d, i) => d >= MODEL_FROM ? i : -1).filter(i => i >= 0); p.trend = { d: k.map(i => p.trend.d[i]), v: k.map(i => p.trend.v[i]) }; } });

  // ---------------- small building blocks
  const CHEV = `<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 3.5 5 6.5 8 3.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const CHECK = `<svg class="ck" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 6.2 5 8.6 9.5 3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const LENS = `<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="5.2" stroke="currentColor" stroke-width="1.5" fill="none"/><path d="M11 11l3.6 3.6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`;
  const RO = cl => `<svg class="${cl}" viewBox="0 0 249 161" aria-hidden="true"><use href="#ro"/></svg>`;
  const info = t => `<span class="i" tabindex="0" role="note" aria-label="${esc(t)}" data-tip="${esc(t)}">i</span>`;
  const hs = id => `https://a.espncdn.com/i/headshots/nba/players/full/${id}.png`;
  const av = (p, lg) => `<span class="av${lg ? " lg" : ""}"><img src="${hs(p.id)}" alt="" loading="lazy" onerror="this.remove()"></span>`;

  const TIP = {
    npv: "Net Possession Value: points he adds per 100 possessions compared with a league-average player. The sum of the four factors.",
    rep: "The same, compared with a replacement-level player (the average of this season's players with fewer than 400 possessions) instead of an average one.",
    oe: "O-Eff: points per scoring opportunity. How many more points his team scores per shot chance with him on court, adjusted for teammates and opponents.",
    op: "O-Poss: scoring opportunities per possession. How many more chances his team gets with him on court (fewer turnovers, more offensive rebounds), in points.",
    de: "D-Eff: opponent points per scoring opportunity. How many fewer points the opponent scores per shot chance with him on court.",
    dp: "D-Poss: opponent scoring opportunities per possession. How many fewer chances the opponent gets with him on court (forced turnovers, defensive rebounds), in points.",
    off: "Offence: O-Eff + O-Poss.",
    def: "Defence: D-Eff + D-Poss.",
    g: "Games played.",
    ppg: "Possessions he's on court for a game, garbage time removed.",
    poss: "Possessions he's been on court for this season, garbage time removed.",
    pergame: "The per-100 rate scaled by the possessions he plays a game: his real impact in his minutes.",
    sal: "His salary this season.",
    val: "What his season is worth: the minimum salary plus his wins over replacement (projected to 82 games) at what the league pays per win. No upper or lower limit.",
    sur: "Value of his season minus his salary. Positive: outperforming his contract.",
    war: "Wins over replacement, projected to 82 games from his NPV and minutes."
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

  // shared tooltip for the i icons
  const tipbox = document.getElementById("tipbox");
  function showTip(el) {
    tipbox.textContent = el.dataset.tip; tipbox.classList.add("on");
    const r = el.getBoundingClientRect(), w = tipbox.offsetWidth, h = tipbox.offsetHeight;
    let y = r.top - h - 8; if (y < 64) y = r.bottom + 8;
    tipbox.style.left = Math.max(10, Math.min(window.innerWidth - w - 10, r.left + r.width / 2 - w / 2)) + "px"; tipbox.style.top = y + "px";
  }
  const hideTip = () => tipbox.classList.remove("on");
  document.addEventListener("mouseover", e => { const el = e.target.closest("[data-tip]"); if (el) showTip(el); else hideTip(); });
  document.addEventListener("focusin", e => { const el = e.target.closest("[data-tip]"); if (el) showTip(el); else hideTip(); });
  window.addEventListener("scroll", hideTip, { passive: true });
  document.addEventListener("click", e => { if (e.target.closest(".i")) { e.stopPropagation(); e.preventDefault(); } }, true);

  // theme, top bar, menu
  document.getElementById("theme").onclick = () => {
    const t = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = t; try { localStorage.setItem("npv-theme", t); } catch (e) { /* private browsing */ }
  };
  const topbar = document.querySelector(".topbar");
  window.addEventListener("scroll", () => topbar.classList.toggle("scrolled", window.scrollY > 4), { passive: true });
  const menu = document.getElementById("menu"), menuBtn = document.getElementById("open-menu");
  const setMenu = open => { menu.classList.toggle("open", open); menu.setAttribute("aria-hidden", String(!open)); menuBtn.setAttribute("aria-expanded", String(open)); document.body.style.overflow = open ? "hidden" : ""; };
  menuBtn.onclick = () => setMenu(!menu.classList.contains("open"));
  menu.addEventListener("click", e => { if (e.target.closest("a")) setMenu(false); });

  // the corner RO steps aside when the footer (with its own RO) is on screen
  const roCorner = document.querySelector(".ro-corner");
  if (window.IntersectionObserver) new IntersectionObserver(es => roCorner.classList.toggle("away", es[0].isIntersecting)).observe(document.querySelector("footer"));

  // Christmas season (1 Dec to 6 Jan): a fine string of lights under the top bar
  (function festive() {
    const d = new Date(), m = d.getMonth(), day = d.getDate();
    if (!(m === 11 || (m === 0 && day <= 6))) return;
    document.body.classList.add("festive");
    const box = document.querySelector(".xmas-lights");
    const draw = () => {
      const n = Math.ceil(window.innerWidth / 36);
      box.innerHTML = Array.from({ length: n }, (_, i) =>
        `<i class="c${i % 4}" style="left:${i * 36 + 18}px;animation-delay:${((i * 0.41) % 3.2).toFixed(2)}s"></i>`).join("");
    };
    draw(); window.addEventListener("resize", draw);
  })();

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
  const possOpts = [[0, "All players"], [250, "250+ possessions"], [500, "500+ possessions"], [1000, "1,000+ possessions"]];

  // ---------------- win projections (shared)
  const WN = D.wins || null;
  const projOf = WN ? Object.fromEntries(WN.teams.map(t => [t.tm, t])) : {};
  const arr = x => x == null ? [] : [].concat(x);
  const pct = x => x == null ? "–" : x <= 0 ? "–" : x < 0.005 ? "<1%" : x > 0.995 && x < 1 ? ">99%" : Math.round(100 * x) + "%";
  const rec = (w, l) => `${Math.round(w)}–${Math.round(l)}`;
  const TIPW = {
    proj: "Projected final record: today's record plus the average result of 10,000 simulations of the rest of the season.",
    range: "80% of simulated seasons finished inside this range. The dot is the projection.",
    top6: "Chance of finishing top 6 in the conference: straight into the playoffs.",
    playin: "Chance of finishing 7th to 10th: the play-in tournament.",
    miss: "Chance of finishing 11th or lower.",
    playoffs: "Chance of reaching the playoffs, including through the play-in.",
    margin: "Average points margin per game so far.",
    rating: "Team strength used for the rest of the season, in points per game vs an average team: a blend of the players' NPV (weighted by expected playing time, injuries included) and the team's schedule-adjusted results so far.",
    wins: "Wins added over a replacement-level player: (rating − replacement) × possessions ÷ 100 ÷ points per win, for offence and defence.",
    plays: "Share of the game he's expected to be on court when available."
  };
  const rangeBar = t => { const x = v => (100 * v / 82).toFixed(1);
    return `<span class="rbar"><span class="rseg" style="left:${x(t.lo)}%;width:${(100 * (t.hi - t.lo) / 82).toFixed(1)}%"></span><span class="rdot" style="left:${x(t.proj_w)}%"></span></span><span class="rtxt">${t.lo}–${t.hi}</span>`; };
  function seedModal(tm) {
    const t = projOf[tm], s = arr(WN.seeds[tm]), max = Math.max(...s, 0.01);
    const box = document.createElement("div"); box.className = "modal open";
    box.innerHTML = `<div class="modal-box" role="dialog" aria-label="Seed chances"><div class="modal-head"><h3>${esc(teamName(tm))}: where they finish</h3><button type="button" class="iconbtn" aria-label="Close">✕</button></div>
      <p class="hint">Chance of each final conference seed across ${WN.sims.toLocaleString()} simulated seasons.</p>
      <div class="seeds">${s.map((v, i) => `<div class="seedrow${i === 5 || i === 9 ? " cut" : ""}"><span class="sn">${ordinal(i + 1)}</span><span class="sb"><span style="width:${(100 * v / max).toFixed(1)}%"></span></span><span class="sv">${pct(v)}</span></div>`).join("")}</div>
      <p class="hint" style="margin-top:12px">Best record in the league: ${pct(t.p_best)}</p></div>`;
    document.body.appendChild(box);
    const close = () => box.remove();
    box.addEventListener("click", e => { if (e.target === box || e.target.closest(".modal-head button")) close(); });
    document.addEventListener("keydown", function k(e) { if (e.key === "Escape") { close(); document.removeEventListener("keydown", k); } });
  }

  // ---------------- home
  function lrows(list, value, sub) {
    return list.map((p, i) => `<a class="lrow" href="#/player/${p.id}"><span class="rk">${i + 1}</span>${av(p)}
      <span class="nm">${esc(p.name)}<small>${sub ? sub(p) : esc(teamName(p.tm))}</small></span><span class="v">${value(p)}</span></a>`).join("");
  }
  const dcard = (title, right, body, extra) => `<div class="dcard ${extra || ""}"><div class="dcard-head"><h3>${title}</h3>${right}</div>${body}</div>`;
  const dlink = (href, text) => `<a href="${href}">${text} →</a>`;
  function renderHome() {
    const P = pool500(), top = k => P.slice().sort((a, b) => b[k] - a[k]);
    const sgv = k => p => `<span class="${cls(p[k])}">${sg(p[k])}</span>`;
    const mv = P.filter(p => p.trend && p.trend.v.length >= 2).map(p => { const n = p.trend.v.length; return { p, d: p.trend.v[n - 1] - p.trend.v[n - 2], since: p.trend.d[n - 2] }; });
    const moves = mv.length >= 20 && mv.some(x => Math.abs(x.d) >= 0.05) ? mv.sort((a, b) => b.d - a.d) : [];
    const mvRows = list => lrows(list.map(x => x.p), p => { const x = list.find(y => y.p === p); return `<span class="${cls(x.d)}">${sg(x.d)}</span>`; }, p => `${esc(p.tm)} · now ${sg(p.npv)}`);
    const withSal = P.filter(p => p.sal != null);
    app.innerHTML = `${banners()}
      <section class="hero-home">
        <h1>NBA player impact</h1>
        <p class="lede">Points each player adds per 100 possessions, adjusted for teammates and opponents. Updated daily.</p>
        <div class="actions"><a class="btn" href="#/players">Explore players</a><a class="btn ghost" href="#/compare">Compare two players</a></div>
      </section>
      <div class="stats-strip">
        <div><b>${M.games.toLocaleString()}</b>games</div>
        <div><b>${D.players.length}</b>players rated</div>
        <div><b>${N500}</b>with 500+ possessions</div>
        <div><b>${fmtDate(M.through)}</b>results through</div>
      </div>
      <div class="navcards">
        <a class="navcard" href="#/players"><h3>Players</h3><p>Every player's NPV and its four factors. Sort, filter by team or position, find rookies.</p><span class="arr">Open <span>→</span></span></a>
        <a class="navcard" href="#/compare"><h3>Compare</h3><p>Two players side by side, factor by factor, with who's ahead and by how much.</p><span class="arr">Open <span>→</span></span></a>
        <a class="navcard" href="#/contracts"><h3>Contracts</h3><p>What each player's season is worth against what he's paid this season.</p><span class="arr">Open <span>→</span></span></a>
        <a class="navcard" href="#/teams"><h3>Teams</h3><p>Each roster's combined impact on offence and defence.</p><span class="arr">Open <span>→</span></span></a>
      </div>
      <div class="section-head"><h2>Leaders</h2><span class="count">500+ possessions · per 100</span></div>
      <div class="dash">
        ${dcard("Top 10 by NPV", dlink("#/players", "All players"), lrows(top("npv").slice(0, 10), sgv("npv")), "tall")}
        ${dcard("Best offence", dlink("#/players/off", "Full list"), lrows(top("off").slice(0, 5), sgv("off")))}
        ${dcard("Best defence", dlink("#/players/def", "Full list"), lrows(top("def").slice(0, 5), sgv("def")))}
        ${withSal.length ? dcard("Best value contracts", dlink("#/contracts", "Contracts"), lrows(withSal.slice().sort((a, b) => b.sur - a.sur).slice(0, 5), p => `<span class="pos">+${money(p.sur)}</span>`, p => `${esc(p.tm)} · paid ${money(p.sal)}`)) : ""}
        ${withSal.length ? dcard("Most overpaid", dlink("#/contracts", "Contracts"), lrows(withSal.slice().sort((a, b) => a.sur - b.sur).slice(0, 5), p => `<span class="neg">${money(p.sur)}</span>`, p => `${esc(p.tm)} · paid ${money(p.sal)}`)) : ""}
      </div>
      ${WN ? `<div class="section-head"><h2>Projected standings</h2><span class="count">${WN.sims.toLocaleString()} simulated seasons</span></div>
      <div class="dash two" style="margin-top:0">${["East", "West"].map(c => dcard(c, dlink("#/standings", "Full standings"),
        WN.teams.filter(t => t.conf === c).sort((a, b) => a.conf_rank - b.conf_rank).slice(0, 5).map((t, i) =>
          `<a class="lrow" href="#/team/${t.tm}"><span class="rk">${i + 1}</span><span class="team-chip" style="--team:${teamOf[t.tm] ? teamOf[t.tm].color : "#999"}"></span><span class="nm">${esc(teamName(t.tm))}<small>now ${t.w}–${t.l} · playoffs ${pct(t.p_playoffs)}</small></span><span class="v">${rec(t.proj_w, t.proj_l)}</span></a>`).join(""))).join("")}</div>` : ""}
      ${moves.length ? `<div class="dash two">
        ${dcard("Biggest risers", `<span>since ${fmtDate(moves[0].since)}</span>`, mvRows(moves.slice(0, 5)))}
        ${dcard("Biggest fallers", `<span>since ${fmtDate(moves[0].since)}</span>`, mvRows(moves.slice(-5).reverse()))}</div>` : ""}`;
  }

  // ---------------- players
  const L = { sort: "npv", dir: -1, mode: "rate", base: "avg", team: "ALL", yr: 0, pos: [], find: "", shown: 50 };
  const MIN_POSS = 250;   // the table only lists players with this many possessions
  const POS = [["G", "Guards"], ["F", "Forwards"], ["C", "Centres"]];
  function val(p, k) {
    if (k === "npv") { if (L.base === "rep") return L.mode === "rate" ? p.rep : p.rep_g; return L.mode === "rate" ? p.npv : p.npv_g; }
    if (["oe", "op", "de", "dp", "off", "def"].includes(k)) return L.mode === "rate" ? p[k] : p[k + "_g"];
    return p[k];
  }
  function renderPlayers(preset) {
    if (preset === "off" || preset === "def") { L.sort = preset; L.dir = -1; L.yr = 0; }
    if (preset === "rookies") { L.yr = 1; L.sort = "npv"; L.dir = -1; }
    if (preset) { L.pos = []; history.replaceState(null, "", "#/players"); }
    app.innerHTML = `${banners()}
      <div class="page-head"><h1>Players</h1><span class="count" id="pcount"></span></div>
      <p class="lede">Points each player adds per 100 possessions compared with a league-average player, split into the four factors. Click any column to sort.</p>
      <div class="toolbar ptools">
        <label class="field"><span class="sr-only">Filter players by name</span>${LENS}<input class="input" id="pfind" type="search" placeholder="Find a player" autocomplete="off" value="${esc(L.find)}"></label>
        <div class="seg" role="group" aria-label="Positions (pick one or more)"><button type="button" data-pos="">All</button>${POS.map(([k, l]) => `<button type="button" data-pos="${k}">${l}</button>`).join("")}</div>
        <div class="dds">${dd("team", "", teamOpts("All teams"), L.team)}
        ${dd("yr", "", [[0, "Any experience"], [1, "Rookies"], [2, "Sophomores"]], L.yr)}
        ${dd("view", "", [["rate", "Per 100 possessions"], ["game", "Per game"]], L.mode, "right")}</div>
      </div>
      <div class="table-wrap"><table class="players-table"><thead id="phead"></thead><tbody id="pbody"></tbody></table></div>
      <div id="pmore"></div>`;
    DDH.view = v => { L.mode = v; L.base = "avg"; renderPlayers(); };
    DDH.team = v => { L.team = v; L.shown = 50; renderPlayers(); };
    DDH.yr = v => { L.yr = +v; L.shown = 50; renderPlayers(); };
    // any mix of positions; none picked (or all three) is "All"
    const posBtns = [...app.querySelectorAll("[data-pos]")], paintPos = () => posBtns.forEach(b => b.setAttribute("aria-pressed", b.dataset.pos ? L.pos.includes(b.dataset.pos) : !L.pos.length));
    posBtns.forEach(b => b.onclick = () => { const k = b.dataset.pos;
      L.pos = !k ? [] : L.pos.includes(k) ? L.pos.filter(x => x !== k) : [...L.pos, k]; if (L.pos.length === POS.length) L.pos = [];
      L.shown = 50; paintPos(); fillPlayers(); });
    paintPos();
    document.getElementById("pfind").oninput = e => { L.find = e.target.value; L.shown = 50; fillPlayers(); };
    fillPlayers();
  }
  function fillPlayers() {
    const list = D.players.filter(p => p.poss >= MIN_POSS && (L.team === "ALL" || p.tm === L.team) && (!L.yr || p.yr === L.yr) && (!L.pos.length || L.pos.includes(p.pos)));
    const by = (k, dir) => (a, b) => { const x = val(a, k), y = val(b, k);
      if (typeof x === "string") return dir * x.localeCompare(y); return dir * ((x ?? -1e9) - (y ?? -1e9)); };
    // ranks are set before the name search, so searching never renumbers anyone; sorting by name or team keeps the NPV rank
    const alpha = ["name", "tm"].includes(L.sort), rankOf = new Map(list.slice().sort(alpha ? by("npv", -1) : by(L.sort, L.dir)).map((p, i) => [p.id, i + 1]));
    const rows = list.filter(p => !L.find || fold(p.name).includes(fold(L.find))).sort(by(L.sort, L.dir));
    const dg = L.mode === "rate" ? 1 : 2, gm = L.mode === "game" ? " Per game: " + TIP.pergame : "";
    const cols = [["rank", "#"], ["name", "Player"], ["tm", "Team"], ["g", "G", TIP.g], ["ppg", "Poss/G", TIP.ppg],
      ["oe", "O-Eff", TIP.oe + gm], ["op", "O-Poss", TIP.op + gm], ["de", "D-Eff", TIP.de + gm], ["dp", "D-Poss", TIP.dp + gm],
      ["off", "Offence", TIP.off], ["def", "Defence", TIP.def], ["npv", L.base === "rep" ? "NPV vs repl." : "NPV", (L.base === "rep" ? TIP.rep : TIP.npv) + gm]];
    document.getElementById("phead").innerHTML = `<tr>${cols.map(([k, l, t]) => {
      if (k === "rank") return `<th class="r" style="width:40px">#</th>`;
      const r = ["name", "tm"].includes(k) ? "" : " r", sc = ["off", "def"].includes(k) ? " side-col-cell" : "";
      const aria = L.sort === k ? ` aria-sort="${L.dir < 0 ? "descending" : "ascending"}"` : "";
      return `<th class="sortable${r}${sc}" data-sort="${k}"${aria}><span class="thl">${l}${t ? info(t) : ""}<span class="arrow">${L.dir < 0 ? "▼" : "▲"}</span></span></th>`;
    }).join("")}</tr>`;
    document.getElementById("pbody").innerHTML = rows.slice(0, L.shown).map(p => `<tr>
      <td class="r num faint">${rankOf.get(p.id)}</td>
      <td><span class="pcell">${av(p)}<a class="plink" href="#/player/${p.id}">${esc(p.name)}</a></span></td>
      <td><a class="tmtag" href="#/team/${p.tm}">${p.tm}</a></td>
      <td class="r num">${p.g}</td><td class="r num">${p.ppg.toFixed(0)}</td>
      ${["oe", "op", "de", "dp"].map(k => `<td class="r num ${cls(val(p, k))}">${sg(val(p, k), dg)}</td>`).join("")}
      ${["off", "def"].map(k => `<td class="r num side-col-cell ${cls(val(p, k))}">${sg(val(p, k), dg)}</td>`).join("")}
      <td class="r num signed ${cls(val(p, "npv"))}">${sg(val(p, "npv"), dg)}</td></tr>`).join("") ||
      `<tr><td colspan="${cols.length}" class="muted" style="padding:28px;text-align:center">No players match. The list shows players with ${MIN_POSS}+ possessions; use the search at the top of the page to find anyone else.</td></tr>`;
    document.getElementById("pcount").textContent = `${rows.length} player${rows.length === 1 ? "" : "s"} · ${MIN_POSS}+ possessions`;
    document.getElementById("pmore").innerHTML = rows.length > L.shown ? `<button type="button" class="btn ghost more" id="more">Show ${Math.min(50, rows.length - L.shown)} more</button>` : "";
    const more = document.getElementById("more"); if (more) more.onclick = () => { L.shown += 50; fillPlayers(); };
    app.querySelectorAll("th[data-sort]").forEach(th => th.onclick = () => {
      const k = th.dataset.sort; if (L.sort === k) L.dir *= -1; else { L.sort = k; L.dir = ["name", "tm"].includes(k) ? 1 : -1; } fillPlayers();
    });
  }

  // ---------------- player profile
  function partBars(items, digits) {
    const max = Math.max(1, ...items.map(it => Math.abs(it.v)));
    const pct = v => 50 + 48 * v / max;
    return items.map(it => {
      const v = it.v, left = Math.min(pct(0), pct(v)), w = Math.abs(pct(v) - pct(0));
      return `<div class="war-row${it.total ? " total" : ""}"><div class="name">${it.label}</div>
        <div class="war-track"><span class="zero" style="left:50%"></span><span class="wseg${v < 0 ? " neg" : ""}" style="left:${left}%;width:${w}%;transform-origin:${v < 0 ? "right" : "left"}"></span></div>
        <div class="val ${cls(v)}">${sg(v, digits)}</div></div>`;
    }).join("");
  }
  function factorBox(p, k, label) {
    const r = rankNum(p, k);
    return `<div class="fbox ${medal(r)}"><div class="fk">${label}${info(TIP[k])}</div><div class="fv ${cls(p[k])}">${sg(p[k])}</div><div class="fr">${rankTxt(r)}</div></div>`;
  }
  function sideCard(p, side) {
    const o = side === "off", k = o ? "off" : "def", r = rankNum(p, k);
    const f = o ? [["oe", "O-Eff"], ["op", "O-Poss"]] : [["de", "D-Eff"], ["dp", "D-Poss"]];
    return `<div class="side-col"><div class="side-card ${medal(r)}"><div class="side-head"><span class="side-name">${o ? "Offence" : "Defence"}</span><span class="side-grade">${grade(p, k)}</span></div>
      <div class="side-v ${cls(p[k])}">${sg(p[k])}<span class="side-unit"> per 100 poss.</span></div>
      <div class="side-s"><b>${rankTxt(r)}</b> · ${sg(p[k + "_g"], 2)} a game</div>
      </div><div class="fboxes">${f.map(([kk, l]) => factorBox(p, kk, l)).join("")}</div></div>`;
  }
  function trendSvg(t) {
    if (!t || t.v.length < 2) return `<p class="trend-empty">The season trend appears once there are two or more daily updates of the current model (since 21 Dec).</p>`;
    const W = 860, H = 220, pl = 40, pr = 20, pt = 16, pb = 30, n = t.v.length;
    const lo = Math.floor(Math.min(0, ...t.v) - 1), hi = Math.ceil(Math.max(0, ...t.v) + 1);
    const x = i => pl + (W - pl - pr) * i / (n - 1), y = v => pt + (H - pt - pb) * (hi - v) / (hi - lo);
    const path = t.v.map((v, i) => (i ? "L" : "M") + x(i).toFixed(1) + " " + y(v).toFixed(1)).join(" ");
    const area = path + ` L${x(n - 1).toFixed(1)} ${y(lo)} L${x(0).toFixed(1)} ${y(lo)} Z`;
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="NPV over the season">
      <defs><linearGradient id="tg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="currentColor" stop-opacity=".12"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>
      ${[lo, 0, hi].map(v => `<line x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${pl - 8}" y="${y(v) + 4}" font-size="11" fill="var(--ink-3)" text-anchor="end">${sg(v, 0)}</text>`).join("")}
      <path d="${area}" fill="url(#tg)"/><path d="${path}" fill="none" stroke="var(--ink)" stroke-width="2" stroke-linejoin="round"/>
      ${t.v.map((v, i) => `<circle cx="${x(i)}" cy="${y(v)}" r="4" fill="var(--surface)" stroke="var(--ink)" stroke-width="2"><title>${t.d[i]}: ${sg(v)}</title></circle>`).join("")}
      <text x="${pl}" y="${H - 8}" font-size="11" fill="var(--ink-3)">${fmtDate(t.d[0])}</text>
      <text x="${W - pr}" y="${H - 8}" font-size="11" fill="var(--ink-3)" text-anchor="end">${fmtDate(t.d[n - 1])}</text></svg>`;
  }
  function contractPanel(p) {
    if (!M.contract) return `<p class="muted">Contract data isn't available yet.</p>`;
    const yl = p.yl ? `${p.yl} season${p.yl > 1 ? "s" : ""} left including this one` : "";
    const fut = p.fut ? p.fut.split(";").map(x => { const [s, v, o] = x.split(":"); return `<span class="fy"><span class="muted">${s}</span> ${money(+v)}${o ? ` <span class="opt">${o === "P" ? "player option" : "team option"}</span>` : ""}</span>`; }).join("") : "";
    if (p.sal == null) return `<div class="panel"><h3>Contract</h3><p class="hint">This season's salary isn't listed yet. Projected value of his season: <b>${money(p.val)}</b> (${sg(p.war, 1)} wins over replacement).</p></div>`;
    const sr = rankBy(p, x => x.sal == null ? null : x.sur);
    return `<div class="panel"><h3>Contract value, ${M.season}</h3><p class="hint">This season's pay against this season's play.${sr ? ` His surplus ranks ${ordinal(sr)} among players with 500+ possessions.` : ""} <a href="#/contracts">See every contract →</a></p>
      <div class="ctiles">
        <div class="ctile"><div class="k">Salary this season${info(TIP.sal)}</div><div class="v">${money(p.sal)}</div><div class="s">${yl || "&nbsp;"}</div></div>
        <div class="ctile"><div class="k">Value of his season${info(TIP.val)}</div><div class="v">${money(p.val)}</div><div class="s">${sg(p.war, 1)} wins over replacement, projected to 82 games</div></div>
        <div class="ctile"><div class="k">${p.sur >= 0 ? "Outperforming his salary by" : "Underperforming his salary by"}${info(TIP.sur)}</div><div class="v ${p.sur >= 0 ? "pos" : "neg"}">${money(Math.abs(p.sur))}</div><div class="s">value minus salary</div></div>
      </div>
      <div class="future"><span class="k">Rest of the contract</span>${fut || `<span class="muted">Ends after this season</span>`}</div></div>`;
  }

  // what is behind each factor. on: [stat, side (0 = his team, 1 = opponent), label, higher is better?]
  const BEHIND = {
    oe: { title: "O-Eff", on: [["xq", 0, "Shot quality (exp. points per 100 shots)", 1], ["fg2", 0, "2P%", 1], ["rimpct", 0, "Rim FG%", 1],
                               ["rimrate", 0, "Rim attempt rate", 1], ["threerate", 0, "3-point attempt rate (style, not good or bad)", null], ["ftr", 0, "Free-throw trips per 100 chances", 1]],
          own: [["profile", "Quality of his shots (pts per 100 poss.)", 1], ["fg2_x", "2P makes above his zones' expectation", 1], ["fg3_x", "3P makes above his zones' expectation", 1],
                ["ft_x", "Free throws above league %", 1], ["ftr", "Free-throw trips drawn per 100 poss.", 1], ["ast_pts", "Points from his assists per 100 poss.", 1]] },
    op: { title: "O-Poss", on: [["tov", 0, "Turnover rate", 0], ["live", 0, "Stolen (live-ball) turnover rate", 0], ["oreb", 0, "Offensive rebound %", 1]],
          own: [["oreb_pct", "His offensive rebound %", 1], ["ball_sec", "Ball security for his usage", 1], ["live_tov", "His stolen turnovers per 100 poss.", 0], ["off_foul", "His offensive fouls per 100 poss.", 0]] },
    de: { title: "D-Eff", on: [["xq", 1, "Opp. shot quality (exp. points per 100 shots)", 0], ["fg2", 1, "Opp. 2P%", 0], ["rimpct", 1, "Opp. rim FG%", 0],
                               ["rimrate", 1, "Opp. rim attempt rate", 0], ["ftr", 1, "Opp. free-throw trips per 100 chances", 0]],
          own: [["blk_pct", "His block % (per opp. 2-point try)", 1], ["sfoul", "Shooting fouls he commits per 100 poss.", 0]] },
    dp: { title: "D-Poss", on: [["tov", 1, "Opp. turnover rate", 1], ["live", 1, "Opp. stolen turnover rate", 1], ["oreb", 1, "Opp. offensive rebound %", 0]],
          own: [["dreb_pct", "His defensive rebound %", 1], ["stl", "His steals per 100 poss.", 1]] } };
  const ocGet = (k, side) => x => x.oc && x.oc[k] ? x.oc[k][side] : null;
  const ownGet = k => x => x.own ? x.own[k] : null;
  function behindPanel(p) {
    if (!p.oc && !p.own) return `<p class="muted">Not available for this player yet.</p>`;
    const row = (l, v, r, hi, signed) => {
      const good = v == null || hi == null ? "" : (hi ? v > 0.005 : v < -0.005) ? "pos" : (hi ? v < -0.005 : v > 0.005) ? "neg" : "";
      return `<tr><td>${l}</td><td class="r num ${signed ? good : ""}">${v == null ? "–" : signed ? sg(v, 2) : v.toFixed(2)}</td><td class="r faint small" style="width:46px">${r ? ordinal(r) : ""}</td></tr>`;
    };
    const box = key => {
      const b = BEHIND[key];
      const on = b.on.map(([k, side, l, hi]) => row(l, ocGet(k, side)(p), hi == null ? null : rankBy(p, ocGet(k, side), hi), hi, true)).join("");
      const own = b.own.map(([k, l, hi]) => row(l, ownGet(k)(p), rankBy(p, ownGet(k), hi), hi, false)).join("");
      return `<div class="bbox"><div class="bhead"><span>${b.title}</span><span class="${cls(p[key])}">${sg(p[key])}</span></div>
        <table class="brk"><tbody><tr class="bsub"><td colspan="3">On court, adjusted for teammates and opponents</td></tr>${on}
        <tr class="bsub"><td colspan="3">His own numbers</td></tr>${own}</tbody></table></div>`;
    };
    return `<p class="hint" style="max-width:820px">On court: how much each stat moves with him on the floor, adjusted for teammates and opponents (percentage points, or per 100). Green helps his team. His own numbers are rates of the chances he had and feed each factor's starting estimate. Ranks among players with 500+ possessions.</p>
      <div class="bgrid">${["oe", "op", "de", "dp"].map(box).join("")}</div>`;
  }

  const PTABS = [["overview", "Overview"], ["factors", "Factors"], ["behind", "Behind the numbers"], ["contract", "Contract"], ["trend", "Trend"]];
  function playerPane(p, tab) {
    const b = p.box || {};
    if (tab === "factors") return `<div class="two-col">
        <div class="panel"><h3>The four factors, per 100 possessions</h3><p class="hint">Points compared with a league-average player. Positive is good on both ends.</p>
          ${partBars(PARTS.map(([k, l]) => ({ label: l, v: p[k] })).concat([{ label: "<b>NPV</b>", v: p.npv, total: true }]), 1)}</div>
        <div class="panel"><h3>The four factors, per game</h3><p class="hint">The rate scaled by the ${p.ppg.toFixed(0)} possessions he plays a game: his real impact in his minutes.</p>
          ${partBars(PARTS.map(([k, l]) => ({ label: l, v: p[k + "_g"] })).concat([{ label: "<b>NPV</b>", v: p.npv_g, total: true }]), 2)}</div></div>`;
    if (tab === "behind") return behindPanel(p);
    if (tab === "contract") return contractPanel(p);
    if (tab === "trend") return `<div class="panel trend"><h3>Season trend</h3><p class="hint">NPV per 100 possessions, one point per daily update.</p>${trendSvg(p.trend)}</div>`;
    return `<div class="sides">${sideCard(p, "off")}${sideCard(p, "def")}</div>
      ${b.g ? `<div class="box-line"><span><b>${b.pts}</b>pts</span><span><b>${b.reb}</b>reb</span><span><b>${b.ast}</b>ast</span><span><b>${b.stl}</b>stl</span><span><b>${b.blk}</b>blk</span><span><b>${b.tov}</b>tov</span><span><b>${b.min}</b>min</span><span class="k">per game</span></div>` : ""}`;
  }
  let shownPlayer = null;
  function renderPlayer(id, tab) {
    const p = byId[id];
    if (!p) { app.innerHTML = `<div class="stub">Player not found. <a href="#/players">Back to players</a></div>`; return; }
    tab = PTABS.some(t => t[0] === tab) ? tab : "overview";
    const pane = document.getElementById("ppane");
    if (shownPlayer === id && pane) {
      pane.outerHTML = `<div class="tabpane" id="ppane">${playerPane(p, tab)}</div>`;
      app.querySelectorAll(".tabs a").forEach(a => a.setAttribute("aria-current", a.dataset.tab === tab ? "page" : "false"));
      return;
    }
    shownPlayer = id;
    const other = pool500().sort((a, b) => b.npv - a.npv).find(x => x.id !== id);
    const r = rankNum(p, "npv");
    app.innerHTML = `
      <div class="crumbs"><a href="#/players">← All players</a></div>
      <div class="phead">
        <div class="headshot"><img src="${hs(p.id)}" alt="${esc(p.name)}" onerror="this.parentNode.classList.add('none');this.remove()"></div>
        <div><div class="sub"><a href="#/team/${p.tm}">${esc(teamName(p.tm))}</a> · ${p.g} games · ${p.ppg.toFixed(0)} possessions a game</div>
          <h1>${esc(p.name)}</h1>
          <div class="rankline">${r ? `NPV rank ${r} of ${N500} among players with 500+ possessions` : "Fewer than 500 possessions so far: treat with care"}</div></div>
        <div class="acts"><a class="btn ghost sm" href="#/onoff/${p.tm}/${p.id}">On/Off</a>${other ? `<a class="btn ghost sm" href="#/compare/${p.id}/${other.id}">Compare</a>` : ""}</div>
      </div>
      <div class="tiles">
        <div class="tile ${medal(r)}"><div class="k">NPV per 100 possessions${info(TIP.npv)}</div><div class="v ${cls(p.npv)}">${sg(p.npv)}</div><div class="s">${rankTxt(r)}</div></div>
        <div class="tile"><div class="k">NPV per game${info(TIP.pergame)}</div><div class="v ${cls(p.npv_g)}">${sg(p.npv_g, 2)}</div><div class="s">points a game vs average</div></div>
        <div class="tile"><div class="k">Over replacement, per game${info(TIP.rep)}</div><div class="v ${cls(p.rep_g)}">${sg(p.rep_g, 2)}</div><div class="s">vs a replacement-level player</div></div>
        <div class="tile"><div class="k">Possessions${info(TIP.poss)}</div><div class="v">${p.poss.toLocaleString()}</div><div class="s">on court, garbage time removed</div></div>
      </div>
      <nav class="tabs" aria-label="Profile sections">${PTABS.map(([k, l]) => `<a href="#/player/${p.id}/${k}" data-tab="${k}" aria-current="${k === tab ? "page" : "false"}">${l}</a>`).join("")}</nav>
      <div class="tabpane" id="ppane">${playerPane(p, tab)}</div>`;
  }

  // ---------------- compare
  const CMP = { mode: "rate", group: "impact" };
  function cmpRows(group) {
    const g = CMP.mode === "game", dg = g ? 2 : 1, rt = k => x => g ? x[k + "_g"] : x[k];
    const R = (label, get, fmt, hi, tip, rankable = true, gap) => ({ label, get, fmt, hi, tip, rankable, gap: gap || fmt });
    const num = d => v => sg(v, d), plain = d => v => v == null ? "–" : (+v).toFixed(d), cash = v => v == null ? "–" : money(v);
    if (group === "impact") return [
      R("NPV", rt("npv"), num(dg), 1, TIP.npv), R("Over replacement", rt("rep"), num(dg), 1, TIP.rep),
      R("Offence", rt("off"), num(dg), 1, TIP.off), R("Defence", rt("def"), num(dg), 1, TIP.def),
      R("O-Eff", rt("oe"), num(dg), 1, TIP.oe), R("O-Poss", rt("op"), num(dg), 1, TIP.op),
      R("D-Eff", rt("de"), num(dg), 1, TIP.de), R("D-Poss", rt("dp"), num(dg), 1, TIP.dp),
      { sep: "Playing time" },
      R("Games", x => x.g, plain(0), null, TIP.g, false), R("Possessions", x => x.poss, v => v.toLocaleString(), null, TIP.poss, false),
      R("Possessions a game", x => x.ppg, plain(0), null, TIP.ppg, false)];
    if (group === "off" || group === "def") {
      const out = [];
      (group === "off" ? ["oe", "op"] : ["de", "dp"]).forEach(k => {
        const b = BEHIND[k];
        out.push({ sep: b.title }, R(b.title, rt(k), num(dg), 1, TIP[k]));
        b.on.forEach(([s, side, l, hi]) => out.push(R(l, ocGet(s, side), num(2), hi, "On court: how much this moves with him on the floor, adjusted for teammates and opponents.")));
        b.own.forEach(([s, l, hi]) => out.push(R(l, ownGet(s), plain(2), hi, "His own rate.")));
      });
      return out;
    }
    if (group === "contract") return [
      R("Salary this season", x => x.sal, cash, null, TIP.sal, false),
      R("Value of his season", x => x.val, cash, 1, TIP.val, true, cash),
      R("Surplus", x => x.sal == null ? null : x.sur, v => v == null ? "–" : (v >= 0 ? "+" : "") + money(v), 1, TIP.sur, true, cash),
      R("Wins over replacement", x => x.war, num(1), 1, TIP.war),
      R("Seasons left", x => x.yl, v => v == null ? "–" : v, null, "Including this one.", false)];
    const bx = k => x => x.box ? x.box[k] : null;
    return [R("Points", bx("pts"), plain(1), 1), R("Rebounds", bx("reb"), plain(1), 1), R("Assists", bx("ast"), plain(1), 1),
      R("Steals", bx("stl"), plain(1), 1), R("Blocks", bx("blk"), plain(1), 1), R("Turnovers", bx("tov"), plain(1), 0), R("Minutes", bx("min"), plain(1), null, null, false)];
  }
  function verdict(a, b) {
    const g = CMP.mode === "game", k = x => g ? x + "_g" : x, unit = g ? "a game" : "per 100 possessions", d = g ? 2 : 1;
    const [hi, lo] = a[k("npv")] >= b[k("npv")] ? [a, b] : [b, a];
    const tag = p => `<b class="${p === a ? "ka" : "kb"}">${esc(p.name)}</b>`;
    const gap = Math.abs(a[k("npv")] - b[k("npv")]);
    const wins = PARTS.filter(([f]) => hi[k(f)] > lo[k(f)]);
    const losses = PARTS.filter(([f]) => hi[k(f)] < lo[k(f)]);
    const big = PARTS.map(([f, l]) => [l, hi[k(f)] - lo[k(f)]]).sort((x, y) => y[1] - x[1])[0];
    let s = gap < 0.05 ? `${tag(a)} and ${tag(b)} are level on NPV ${unit}. ` :
      `${tag(hi)} has the higher NPV: ${sg(hi[k("npv")], d)} to ${sg(lo[k("npv")], d)} ${unit}, a gap of ${gap.toFixed(d)}. `;
    if (wins.length === 4) s += `He's ahead in all four factors, most of all ${big[0]} (by ${big[1].toFixed(d)}).`;
    else if (wins.length) s += `He leads in ${wins.length} of the four factors; the biggest gap is ${big[0]} (${big[1].toFixed(d)}). `;
    if (losses.length && wins.length < 4) s += `${tag(lo)} is better at ${losses.map(([f, l]) => `${l} (${sg(lo[k(f)], d)} to ${sg(hi[k(f)], d)})`).join(" and ")}.`;
    if (a.sal != null && b.sal != null) {
      const cv = p => `${tag(p)} is ${p.sur >= 0 ? "outperforming" : "underperforming"} his salary by ${money(Math.abs(p.sur))}`;
      s += `<br><span class="muted">On contract value, ${cv(a)}; ${cv(b)}.</span>`;
    }
    return s;
  }
  function renderCompare(ia, ib) {
    const top = pool500().sort((x, y) => y.npv - x.npv);
    const a = byId[ia] || top[0], b = byId[ib] && ib !== a.id ? byId[ib] : top.find(x => x.id !== a.id);
    if (location.hash !== `#/compare/${a.id}/${b.id}`) history.replaceState(null, "", `#/compare/${a.id}/${b.id}`);
    const card = (p, side) => `<div class="cmp-card cmp-${side}"><span class="key"></span>
      <div class="ph"><img src="${hs(p.id)}" alt="${esc(p.name)}" onerror="this.remove()"></div>
      <a class="nm" href="#/player/${p.id}">${esc(p.name)}</a><div class="tm">${esc(teamName(p.tm))} · ${p.poss.toLocaleString()} poss.</div>
      <div class="picker" data-side="${side}"><label class="field" style="width:100%"><span class="sr-only">Change player</span>${LENS}<input class="input" type="search" placeholder="Change player" autocomplete="off"></label><div class="picker-list"></div></div></div>`;
    const rows = cmpRows(CMP.group).map(r => {
      if (r.sep) return `<div class="cgroup">${r.sep}</div>`;
      const va = r.get(a), vb = r.get(b), ok = va != null && vb != null && !isNaN(va) && !isNaN(vb);
      const differ = ok && Math.abs(va - vb) > 1e-9;
      const aw = differ && r.hi != null && (r.hi ? va > vb : va < vb), bw = differ && r.hi != null && !aw;
      const dtxt = "+" + String(r.gap(Math.abs(va - vb))).replace(/^[+−]/, "");
      const rk = p => r.rankable && r.hi != null ? rankBy(p, r.get, r.hi) : null;
      const ra = rk(a), rb = rk(b);
      return `<div class="crow"><div class="diffcell l">${aw ? `<span class="pill a">${dtxt}</span>` : ""}</div>
        <div class="val ${aw ? "win" : bw ? "lose" : ""}">${r.fmt(va)}${ra ? `<small>${ordinal(ra)}</small>` : ""}</div>
        <div class="lab"><span>${r.label}${r.tip ? info(r.tip) : ""}</span></div>
        <div class="val ${bw ? "win" : aw ? "lose" : ""}">${r.fmt(vb)}${rb ? `<small>${ordinal(rb)}</small>` : ""}</div>
        <div class="diffcell r">${bw ? `<span class="pill b">${dtxt}</span>` : ""}</div></div>`;
    }).join("");
    app.innerHTML = `<h1>Compare</h1>
      <p class="lede">Two players side by side. The coloured pill marks who's ahead on each measure and by how much; the small numbers are league ranks among players with 500+ possessions.</p>
      <div class="cmp-pick">${card(a, "a")}<div class="vs"><button type="button" class="swap" id="swap" title="Swap sides" aria-label="Swap sides"><svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M3 6h11l-3-3M15 12H4l3 3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button></div>${card(b, "b")}</div>
      <div class="verdict">${verdict(a, b)}</div>
      <div class="cmp-tools">
        ${seg("cgroup", [["impact", "Impact"], ["off", "Offence detail"], ["def", "Defence detail"], ["contract", "Contract"], ["box", "Box score"]], CMP.group)}
        ${CMP.group === "impact" || CMP.group === "off" || CMP.group === "def" ? seg("cmode", [["rate", "Per 100"], ["game", "Per game"]], CMP.mode) : ""}
        <button type="button" class="btn ghost sm" id="copylink">Copy link</button>
      </div>
      <div class="cmp-table">${rows}</div>`;
    app.querySelectorAll("[data-seg='cgroup']").forEach(x => x.onclick = () => { CMP.group = x.dataset.v; renderCompare(a.id, b.id); });
    app.querySelectorAll("[data-seg='cmode']").forEach(x => x.onclick = () => { CMP.mode = x.dataset.v; renderCompare(a.id, b.id); });
    document.getElementById("swap").onclick = () => { location.hash = `#/compare/${b.id}/${a.id}`; };
    document.getElementById("copylink").onclick = e => { if (navigator.clipboard) navigator.clipboard.writeText(location.href); e.target.textContent = "Link copied"; setTimeout(() => { e.target.textContent = "Copy link"; }, 1600); };
    app.querySelectorAll(".picker").forEach(pk => {
      const inp = pk.querySelector("input"), list = pk.querySelector(".picker-list"), side = pk.dataset.side;
      let act = 0, hits = [];
      const draw = () => {
        const t = fold(inp.value.trim());
        hits = (t ? D.players.filter(p => fold(p.name).includes(t)) : D.players.slice()).sort((x, y) => y.poss - x.poss).slice(0, 8);
        list.innerHTML = hits.map((p, i) => `<button type="button" class="opt-row${i === act ? " active" : ""}" data-id="${p.id}">${av(p)}<span class="nm">${esc(p.name)}</span><span class="meta">${p.tm} · ${sg(p.npv)}</span></button>`).join("") || `<div class="hd">No players match</div>`;
        list.classList.add("open");
      };
      const pick = id => { const na = side === "a" ? id : a.id, nb = side === "b" ? id : b.id; if (na !== nb) location.hash = `#/compare/${na}/${nb}`; };
      inp.onfocus = () => { act = 0; draw(); };
      inp.oninput = () => { act = 0; draw(); };
      inp.onkeydown = e => {
        if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); act = Math.max(0, Math.min(hits.length - 1, act + (e.key === "ArrowDown" ? 1 : -1))); draw(); }
        else if (e.key === "Enter" && hits[act]) pick(hits[act].id);
        else if (e.key === "Escape") { list.classList.remove("open"); inp.blur(); }
      };
      list.onmousedown = e => { const btn = e.target.closest("[data-id]"); if (btn) { e.preventDefault(); pick(btn.dataset.id); } };
      inp.onblur = () => setTimeout(() => list.classList.remove("open"), 120);
    });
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
    const el = document.createElement("script"); el.src = src + VQ; el.onload = ok; el.onerror = () => { delete ooLoads[src]; el.remove(); no(new Error(src)); }; document.head.appendChild(el); }));
  const ooLoad = tm => Promise.all([ooScript("onoff_calc.js"), ooScript("onoff/index.js")]).then(() => ooScript(`onoff/${tm}.js`));
  const surname = n => { const w = n.split(" "); return w.length > 2 && /^(jr\.?|sr\.?|i{2,3}|iv|v)$/i.test(w[w.length - 1]) ? w.slice(-2).join(" ") : w.slice(1).join(" ") || n; };

  function ooSummary(tm, a, b, st) {
    const T = esc((teamOf[tm] || {}).name || tm), A = `<b>${esc(a.short)}</b>`, B = `<b>${esc(b.short)}</b>`;
    const where = { both: `both on the floor`, onlyA: `${A} on and ${B} off`, onlyB: `${B} on and ${A} off`, neither: `both off` };
    const L = Object.keys(where).map(k => ({ k, s: st[k] })).filter(x => x.s.net != null && Math.min(x.s.possO, x.s.possD) >= OO_SMALL);
    if (L.length < 2) return `There aren't enough possessions yet to say much about ${A} and ${B} together.`;
    L.sort((x, y) => y.s.net - x.s.net);
    const hi = L[0], lo = L[L.length - 1];
    const t = `${L.length < 4 ? "Leaving out small samples, the" : "The"} ${T} are best with ${where[hi.k]} (${sg(hi.s.net)} per 100 possessions) and worst with ${where[lo.k]} (${sg(lo.s.net)}).`;
    return t;
  }

  function ooSolo(tm, a, st) {
    const T = esc((teamOf[tm] || {}).name || tm), A = `<b>${esc(a.short)}</b>`, on = st.on, off = st.off;
    if ([on, off].some(s => s.net == null || Math.min(s.possO, s.possD) < OO_SMALL)) return `There aren't enough possessions yet to compare the ${T} with ${A} on and off.`;
    const d = on.net - off.net;
    return `${Math.abs(d) < 0.05 ? `The ${T} do the same with ${A} on or off` : `The ${T} are ${Math.abs(d).toFixed(1)} points per 100 possessions ${d > 0 ? "better" : "worse"} with ${A} on the floor`} (${sg(on.net)} on, ${sg(off.net)} off).`;
  }
  // #/onoff = pick a team, #/onoff/<team> = pick players, then #/onoff/<team>/<player>[/<player>] = the results for one player or two
  function renderOnOffTeams() {
    const T = D.teams.slice().sort((x, y) => (x.city + x.name).localeCompare(y.city + y.name));
    app.innerHTML = `<div class="oo-head"><h1>On/Off</h1><label class="field"><span class="sr-only">Find a team</span>${LENS}<input class="input" id="oofind" type="search" placeholder="Find a team" autocomplete="off"></label></div>
      <p class="oo-sub">How a team does with a player, or two teammates, on and off the floor. Pick a team.</p>
      <div class="oo-teams">${T.map(t => `<a href="#/onoff/${t.tm}" data-n="${esc(fold(`${t.city} ${t.name} ${t.tm}`))}"><span class="disc" style="--team:${t.color}">${t.tm}</span><span class="t"><small>${esc(t.city)}</small><b>${esc(t.name)}</b></span></a>`).join("")}</div>
      <p class="stub" id="oonone" hidden>No teams match.</p>`;
    const inp = document.getElementById("oofind"), cells = [...app.querySelectorAll(".oo-teams a")];
    inp.oninput = () => { const t = fold(inp.value.trim()); cells.forEach(c => { c.hidden = !c.dataset.n.includes(t); }); document.getElementById("oonone").hidden = cells.some(c => !c.hidden); };
    inp.onkeydown = e => { if (e.key === "Enter") { const c = cells.find(x => !x.hidden); if (c) location.hash = c.getAttribute("href"); } };
  }
  function renderOnOff(tm, ia, ib) {
    if (!teamOf[tm]) { if (tm) history.replaceState(null, "", "#/onoff"); renderOnOffTeams(); return; }
    const here = () => location.hash.startsWith(`#/onoff/${tm}`);
    if (!document.getElementById("oo")) app.innerHTML = `<div id="oo"><div class="stub">Loading…</div></div>`;
    ooLoad(tm).then(() => {
      if (!here()) return;
      const all = ONOFF_CALC.roster(tm).map(p => ({ ...p, short: surname(p.name), min: ONOFF_CALC.states(tm, [p.id]).states["1"].min })).filter(p => p.min > 0).sort((x, y) => y.min - x.min);
      const get = id => all.find(p => p.id === String(id));
      const sel = [...new Set([ia, ib])].map(get).filter(Boolean), [a, b] = sel;
      const url = `#/onoff/${tm}${sel.map(p => "/" + p.id).join("")}`;
      if (location.hash !== url) history.replaceState(null, "", url);
      if (b && a.short === b.short) { a.short = a.name; b.short = b.name; }
      const grid = `<div class="oo-pick">${sel.length ? `<p>${b ? "Click a player to swap or remove him" : "Add a second player"}</p>` : ""}<div class="oo-players">${all.map(p => `<button type="button" data-id="${p.id}" aria-pressed="${sel.includes(p)}"><span class="pic" data-i="${esc(p.name.split(" ").map(w => w[0]).slice(0, 2).join(""))}" style="--team:${teamOf[tm].color}"><img src="${hs(p.id)}" alt="" onerror="this.remove()"></span><span class="n">${esc(p.name)}</span></button>`).join("")}</div></div>`;
      const top = `<div class="crumbs oo-crumbs"><a href="#/onoff">← All teams</a></div><div class="oo-head"><h1>${esc(teamName(tm))}</h1>${sel.length ? `<button type="button" class="btn ghost sm" id="oocopy">Copy link</button>` : ""}</div>`;
      // click a headshot: picks him, or drops him if he's already picked; with two picked, a third takes the second one's place
      const wire = () => app.querySelectorAll(".oo-players button").forEach(x => x.onclick = () => {
        const id = x.dataset.id, ids = sel.map(p => p.id), next = ids.includes(id) ? ids.filter(i => i !== id) : [...ids.slice(0, 1), id];
        location.hash = `#/onoff/${tm}${next.map(i => "/" + i).join("")}`; if (window.scrollY > 60) window.scrollTo({ top: 0, behavior: "smooth" }); });
      if (!a) { app.innerHTML = `<div id="oo">${top}<p class="oo-sub">Pick one player to see the team with him on and off the floor, or two to see them together and apart.</p>${grid}</div>`; wire(); return; }
      const R = b ? ONOFF_CALC.pair(tm, a.id, b.id) : ONOFF_CALC.states(tm, [a.id]), st = b ? R.states : { on: R.states["1"], off: R.states["0"] }, lg = R.league.rtg;
      const face = (p, on) => `<span class="oo-face${on ? "" : " off"}"><span class="pic"><span class="in" style="--team:${teamOf[tm].color}"><img src="${hs(p.id)}" alt="" onerror="this.remove()"></span>${on ? "" : `<i>OFF</i>`}</span><span class="n">${esc(p.short)}</span></span>`;
      const p1 = v => v == null ? "–" : v.toFixed(1) + "%";
      const cell = (v, c, mid, low, x = "") => `<td class="${x}"><b class="${c}">${v}</b><small class="${mid == null ? "" : cls(mid)}">${mid == null ? "" : sg(mid)}</small><small class="tp">${low}</small></td>`;
      const rows = (b ? [["both", 1, 1], ["onlyA", 1, 0], ["onlyB", 0, 1], ["neither", 0, 0]] : [["on", 1], ["off", 0]]).map(([k, x, y]) => {
        const s = st[k], none = s.net == null, small = Math.min(s.possO, s.possD) < OO_SMALL, tag = small ? (s.min ? "small sample" : "no minutes yet") : "";
        return `<tr class="${small ? "small" : ""}"><td class="l"><div class="oo-pair">${face(a, x)}${b ? face(b, y) : ""}</div></td>${cell(Math.round(s.min).toLocaleString(), "", null, none ? "" : "3P%:")
          + cell(none ? "–" : s.ortg.toFixed(1), "", none ? null : s.ortg - lg, none ? "" : p1(s.team.fg3))
          + cell(none ? "–" : s.drtg.toFixed(1), "", none ? null : lg - s.drtg, none ? "" : p1(s.opp.fg3)) + cell(sg(s.net), cls(s.net), null, tag, "net")
          + OO_F.map(([f, n]) => `<td class="f" data-l="${n}"><b class="${cls(s[f])}">${sg(s[f])}</b></td>`).join("")}</tr>`; }).join("");
      const th = (l, k, c = "") => `<th class="${c}">${l}${info(OO_TIP[k])}</th>`;
      app.innerHTML = `<div id="oo">${top}
        <div class="oo-card2"><table class="oo"><thead><tr><th class="l"><span class="team-chip" style="--team:${teamOf[tm].color}"></span>Lineup</th>${th("Min", "min")}${th("Off", "off")}${th("Def", "def")}${th("Net", "net")}${OO_F.map(([, l, k]) => th(l, k, "f")).join("")}</tr></thead><tbody>${rows}</tbody></table>
        <div class="oo-foot"><p>${b ? ooSummary(tm, a, b, st) : ooSolo(tm, a, st)}</p><p class="dim">NPV · ${esc(M.season.replace("-", "–"))} · Garbage time removed, not adjusted for other players · Coloured numbers are against the league average (net: against opponents); plus is good</p></div></div>
        ${grid}</div>`;
      wire();
      document.getElementById("oocopy").onclick = e => { if (navigator.clipboard) navigator.clipboard.writeText(location.href); e.target.textContent = "Link copied"; setTimeout(() => { e.target.textContent = "Copy link"; }, 1600); };
    }).catch(e => { console.error(e); if (here()) { const el = document.getElementById("oo"); if (el) el.innerHTML = `<div class="stub">The on/off numbers didn't load. Refresh the page to try again.</div>`; } });
  }

  // ---------------- contracts: value of each player's season against his salary
  const CS = { y: "val", team: "ALL", minPoss: 500, focus: null, view: null };
  function renderContracts() {
    const C = M.contract;
    if (!C) { app.innerHTML = `<div class="stub">Contract data isn't available yet.</div>`; return; }
    app.innerHTML = `
      <h1>Contracts</h1>
      <p class="lede">What each player's season is worth against what he's paid this season. Above the line he's outperforming his salary; below it he's underperforming.</p>
      <div class="toolbar">
        ${seg("cy", [["val", "Value of his season"], ["npv", "NPV per 100"]], CS.y)}
        ${dd("ctm", "", teamOpts("All teams"), CS.team)}
        ${dd("cmin", "", possOpts, CS.minPoss)}
        <div class="cfind-wrap"><label class="field"><span class="sr-only">Find a player on the chart</span>${LENS}<input class="input" id="cfind" type="search" placeholder="Find a player on the chart" autocomplete="off" style="width:240px"></label>
          <div class="cfind-list" id="cfind-list"></div></div>
      </div>
      <div class="chart-card">
        <div class="zoombtns"><button id="zin" title="Zoom in" aria-label="Zoom in">+</button><button id="zout" title="Zoom out" aria-label="Zoom out">−</button><button id="zreset" title="Show everyone">Reset</button></div>
        <svg id="cchart" role="img" aria-label="Players' season value against salary"></svg>
        <div class="ctip" id="ctip"></div>
        <div class="chart-help"><span class="chart-key"><svg width="22" height="8"><line x1="0" y1="4" x2="22" y2="4" stroke="var(--ink-3)" stroke-width="1.5"/></svg>${CS.y === "val" ? "Break-even: value equals salary" : "League average (0)"}</span>
          <span class="chart-key"><svg width="22" height="8"><line x1="0" y1="4" x2="22" y2="4" stroke="#c4a24e" stroke-width="2" stroke-dasharray="6 5"/></svg>Typical player at that salary (median)</span>
          <span>Scroll or pinch to zoom · drag to move · more names appear as you zoom in · click a dot for his profile</span></div>
      </div>
      <div class="two-col section" id="clists"></div>
      <p class="hint section">Value of his season = the minimum salary plus what his wins over replacement (projected to 82 games from his NPV and minutes) are worth at what the league pays per win (${money(C.dollars_per_win)}). No limits either way. Salaries are this season's.</p>`;
    app.querySelectorAll("[data-seg='cy']").forEach(b => b.onclick = () => { CS.y = b.dataset.v; CS.view = null; renderContracts(); });
    DDH.ctm = v => { CS.team = v; CS.view = null; renderContracts(); };
    DDH.cmin = v => { CS.minPoss = +v; CS.view = null; renderContracts(); };
    contractChart();
  }

  function contractChart() {
    const svg = document.getElementById("cchart"), tip = document.getElementById("ctip");
    const all = D.players.filter(p => p.sal != null && p.val != null);
    const pts = all.filter(p => p.poss >= CS.minPoss && (CS.team === "ALL" || p.tm === CS.team));
    const Y = p => CS.y === "val" ? p.val / 1e6 : p.npv, X = p => p.sal / 1e6;
    const yUnit = CS.y === "val" ? "Value of his season ($M)" : "NPV per 100 possessions";

    // lists below the chart
    const row = p => `<tr data-find="${p.id}"><td><span class="pcell">${av(p)}<a class="plink" href="#/player/${p.id}">${esc(p.name)}</a></span></td><td class="muted">${p.tm}</td>
      <td class="r num">${money(p.sal)}</td><td class="r num">${money(p.val)}</td><td class="r num ${p.sur >= 0 ? "pos" : "neg"}">${p.sur >= 0 ? "+" : ""}${money(p.sur)}</td></tr>`;
    const head = `<thead><tr><th>Player</th><th>Team</th><th class="r">Salary</th><th class="r">Value</th><th class="r">Surplus</th></tr></thead>`;
    const by = pts.slice().sort((a, b) => b.sur - a.sur);
    document.getElementById("clists").innerHTML = `
      <div class="panel"><h3>Best contracts</h3><p class="hint">Most value above salary. Click a row to find him on the chart.</p><div class="table-wrap flat"><table class="ctable">${head}<tbody>${by.slice(0, 15).map(row).join("")}</tbody></table></div></div>
      <div class="panel"><h3>Worst contracts</h3><p class="hint">Furthest below salary. Click a row to find him on the chart.</p><div class="table-wrap flat"><table class="ctable">${head}<tbody>${by.slice(-15).reverse().map(row).join("")}</tbody></table></div></div>`;
    document.querySelectorAll("[data-find]").forEach(tr => tr.onclick = e => { if (e.target.closest("a")) return; focusOn(tr.dataset.find); window.scrollTo({ top: 0, behavior: "smooth" }); });

    // full extent and the starting view
    const xs = pts.map(X), ys = pts.map(Y);
    const pad = (lo, hi, f) => { const d = (hi - lo) || 1; return [lo - d * f, hi + d * f]; };
    const [fx0, fx1] = pad(Math.min(0, ...xs), Math.max(...xs, 1), 0.04), [fy0, fy1] = pad(Math.min(...ys, 0), Math.max(...ys, 1), 0.06);
    const full = { x0: Math.max(fx0, -1), x1: fx1, y0: fy0, y1: fy1 };
    let V = CS.view || { ...full };

    // reference lines: break-even (value = salary) and the typical player at each salary (running median)
    const sorted = pts.slice().sort((a, b) => X(a) - X(b));
    const med = [];
    for (let i = 0; i < sorted.length; i += Math.max(1, Math.floor(sorted.length / 40))) {
      const w = sorted.filter(p => Math.abs(X(p) - X(sorted[i])) <= Math.max(2, X(sorted[i]) * 0.25)).map(Y).sort((a, b) => a - b);
      if (w.length >= 8) med.push([X(sorted[i]), w[Math.floor(w.length / 2)]]);
    }

    const ticks = (lo, hi, n) => { const st = Math.pow(10, Math.floor(Math.log10((hi - lo) / n))), e = (hi - lo) / n / st;
      const step = st * (e >= 5 ? 10 : e >= 2 ? 5 : e >= 1 ? 2 : 1); const out = []; for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) out.push(+v.toFixed(6)); return out; };
    let W = 0, H = 0; const m = { l: 62, r: 18, t: 16, b: 46 };
    const sx = v => m.l + (v - V.x0) / (V.x1 - V.x0) * (W - m.l - m.r);
    const sy = v => H - m.b - (v - V.y0) / (V.y1 - V.y0) * (H - m.t - m.b);
    const ix = px => V.x0 + (px - m.l) / (W - m.l - m.r) * (V.x1 - V.x0);
    const iy = py => V.y0 + (H - m.b - py) / (H - m.t - m.b) * (V.y1 - V.y0);
    const fmtY = v => CS.y === "val" ? "$" + v + "M" : (v > 0 ? "+" : "") + v;

    function draw() {
      const r = svg.getBoundingClientRect(); W = r.width; H = r.height;
      svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
      const xt = ticks(V.x0, V.x1, Math.max(4, W / 110)), yt = ticks(V.y0, V.y1, Math.max(4, H / 70));
      let g = `<defs><clipPath id="cclip"><rect x="${m.l}" y="${m.t}" width="${W - m.l - m.r}" height="${H - m.t - m.b}"/></clipPath></defs>`;
      g += xt.map(v => `<line class="grid" x1="${sx(v)}" x2="${sx(v)}" y1="${m.t}" y2="${H - m.b}"/><text class="tick" x="${sx(v)}" y="${H - m.b + 16}" text-anchor="middle">$${v}M</text>`).join("");
      g += yt.map(v => `<line class="grid" x1="${m.l}" x2="${W - m.r}" y1="${sy(v)}" y2="${sy(v)}"/><text class="tick" x="${m.l - 8}" y="${sy(v) + 4}" text-anchor="end">${fmtY(v)}</text>`).join("");
      g += `<text class="axis" x="${(m.l + W - m.r) / 2}" y="${H - 8}" text-anchor="middle">Salary this season ($M)</text>`;
      g += `<text class="axis" transform="translate(14 ${(m.t + H - m.b) / 2}) rotate(-90)" text-anchor="middle">${yUnit}</text>`;
      g += `<g clip-path="url(#cclip)">`;
      if (CS.y === "val") {
        // shade above and below break-even
        const a = Math.min(V.x0, V.y0) - 1, b = Math.max(V.x1, V.y1) + 1;
        g += `<path class="zone-up" d="M${sx(a)},${sy(a)} L${sx(b)},${sy(b)} L${sx(a)},${sy(b)} Z"/>`;
        g += `<path class="zone-down" d="M${sx(a)},${sy(a)} L${sx(b)},${sy(b)} L${sx(b)},${sy(a)} Z"/>`;
        g += `<line class="even" x1="${sx(a)}" y1="${sy(a)}" x2="${sx(b)}" y2="${sy(b)}"/>`;
      } else g += `<line class="even" x1="${m.l}" x2="${W - m.r}" y1="${sy(0)}" y2="${sy(0)}"/>`;
      if (med.length > 1) g += `<path class="medline" d="${med.map(([x, y], i) => (i ? "L" : "M") + sx(x).toFixed(1) + "," + sy(y).toFixed(1)).join(" ")}"/>`;
      // points
      const vis = pts.filter(p => { const x = sx(X(p)), y = sy(Y(p)); return x >= m.l - 5 && x <= W - m.r + 5 && y >= m.t - 5 && y <= H - m.b + 5; });
      const zoom = (full.x1 - full.x0) / (V.x1 - V.x0);
      const rad = Math.min(7, 3.6 + Math.log2(zoom) * 0.8);
      g += vis.map(p => { const s = p.sur, k = Math.min(1, Math.abs(s) / 40e6);
        const c = CS.y === "val" ? (s >= 0 ? `rgba(70,190,110,${0.45 + 0.55 * k})` : `rgba(230,85,80,${0.45 + 0.55 * k})`) : (s >= 0 ? "rgba(70,190,110,.85)" : "rgba(230,85,80,.85)");
        return `<circle class="dot${p.id === CS.focus ? " focus" : ""}" data-id="${p.id}" cx="${sx(X(p)).toFixed(1)}" cy="${sy(Y(p)).toFixed(1)}" r="${p.id === CS.focus ? rad + 3 : rad}" fill="${c}"/>`; }).join("");
      // labels: most notable first, skip any that would overlap one already placed
      const order = vis.slice().sort((a, b) => (b.id === CS.focus) - (a.id === CS.focus) || Math.abs(b.sur) - Math.abs(a.sur) || b.sal - a.sal);
      const placed = [], cw = 6.4;
      const hit = (b) => placed.some(q => b.x < q.x + q.w && b.x + b.w > q.x && b.y < q.y + q.h && b.y + b.h > q.y);
      let labels = "";
      for (const p of order) {
        const x = sx(X(p)), y = sy(Y(p)), w = p.name.length * cw + 4, h = 13;
        const tries = [[x + rad + 3, y - h / 2, "start"], [x - rad - 3 - w, y - h / 2, "end"], [x - w / 2, y - rad - h - 1, "middle"], [x - w / 2, y + rad + 1, "middle"]];
        for (const [bx, by, anchor] of tries) {
          const box = { x: bx, y: by, w, h };
          if (bx < m.l || bx + w > W - m.r || by < m.t || by + h > H - m.b || hit(box)) continue;
          placed.push(box);
          const tx = anchor === "start" ? bx : anchor === "end" ? bx + w : bx + w / 2;
          labels += `<text class="dlabel${p.id === CS.focus ? " focus" : ""}" x="${tx}" y="${by + 10}" text-anchor="${anchor}">${esc(p.name)}</text>`;
          break;
        }
        if (placed.length > 160) break;
      }
      g += labels + `</g>`;
      svg.innerHTML = g;
      CS.view = V;
    }

    // tooltip and click
    const near = (ev) => { const r = svg.getBoundingClientRect(), px = ev.clientX - r.left, py = ev.clientY - r.top;
      let best = null, bd = 14 * 14; for (const p of pts) { const dx = sx(X(p)) - px, dy = sy(Y(p)) - py, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = p; } } return best; };
    const showTip = (p, ev) => {
      if (!p) { tip.style.display = "none"; return; }
      tip.innerHTML = `<b>${esc(p.name)}</b> <span class="muted">${p.tm}</span><br>Salary ${money(p.sal)} · Value ${money(p.val)}<br><span class="${p.sur >= 0 ? "pos" : "neg"}">${p.sur >= 0 ? "Outperforming by " : "Underperforming by "}${money(Math.abs(p.sur))}</span><br>NPV ${sg(p.npv)} per 100 · ${p.poss.toLocaleString()} poss.`;
      const r = svg.getBoundingClientRect(); tip.style.display = "block";
      tip.style.left = Math.min(r.width - 230, ev.clientX - r.left + 14) + "px"; tip.style.top = (ev.clientY - r.top + 14) + "px";
    };

    // zoom and pan (mouse wheel, drag, pinch, buttons)
    const zoomAt = (f, px, py) => {
      const cx = ix(px), cy = iy(py);
      let nx0 = cx - (cx - V.x0) * f, nx1 = cx + (V.x1 - cx) * f, ny0 = cy - (cy - V.y0) * f, ny1 = cy + (V.y1 - cy) * f;
      if (nx1 - nx0 > full.x1 - full.x0) { nx0 = full.x0; nx1 = full.x1; ny0 = full.y0; ny1 = full.y1; }
      if ((nx1 - nx0) < 0.6) return;
      V = { x0: nx0, x1: nx1, y0: ny0, y1: ny1 }; draw();
    };
    svg.addEventListener("wheel", ev => { ev.preventDefault(); const r = svg.getBoundingClientRect(); zoomAt(Math.exp(ev.deltaY * 0.0015), ev.clientX - r.left, ev.clientY - r.top); }, { passive: false });
    const ptrs = new Map(); let drag = null, moved = false;
    svg.addEventListener("pointerdown", ev => { svg.setPointerCapture(ev.pointerId); ptrs.set(ev.pointerId, ev); moved = false;
      drag = { x: ev.clientX, y: ev.clientY, V: { ...V }, d: ptrs.size === 2 ? dist() : 0 }; });
    const dist = () => { const [a, b] = [...ptrs.values()]; return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); };
    svg.addEventListener("pointermove", ev => {
      if (!drag) { showTip(near(ev), ev); return; }
      ptrs.set(ev.pointerId, ev);
      if (ptrs.size === 2) { const d = dist(); if (drag.d) { const r = svg.getBoundingClientRect(), [a, b] = [...ptrs.values()];
        zoomAt(drag.d / d, (a.clientX + b.clientX) / 2 - r.left, (a.clientY + b.clientY) / 2 - r.top); } drag.d = d; moved = true; return; }
      const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y; if (Math.abs(dx) + Math.abs(dy) > 3) moved = true;
      const kx = (drag.V.x1 - drag.V.x0) / (W - m.l - m.r), ky = (drag.V.y1 - drag.V.y0) / (H - m.t - m.b);
      V = { x0: drag.V.x0 - dx * kx, x1: drag.V.x1 - dx * kx, y0: drag.V.y0 + dy * ky, y1: drag.V.y1 + dy * ky };
      tip.style.display = "none"; draw();
    });
    const up = ev => { ptrs.delete(ev.pointerId); if (!ptrs.size) { if (!moved) { const p = near(ev); if (p) location.hash = "#/player/" + p.id; } drag = null; } else drag = { x: [...ptrs.values()][0].clientX, y: [...ptrs.values()][0].clientY, V: { ...V }, d: 0 }; };
    svg.addEventListener("pointerup", up); svg.addEventListener("pointercancel", up);
    svg.addEventListener("pointerleave", () => { if (!drag) tip.style.display = "none"; });
    svg.addEventListener("dblclick", ev => { const r = svg.getBoundingClientRect(); zoomAt(0.5, ev.clientX - r.left, ev.clientY - r.top); });
    document.getElementById("zin").onclick = () => zoomAt(0.6, (m.l + W - m.r) / 2, (m.t + H - m.b) / 2);
    document.getElementById("zout").onclick = () => zoomAt(1 / 0.6, (m.l + W - m.r) / 2, (m.t + H - m.b) / 2);
    document.getElementById("zreset").onclick = () => { CS.focus = null; V = { ...full }; draw(); };

    // find a player: zoom to him and highlight
    function focusOn(id) {
      const p = pts.find(x => x.id === id) || all.find(x => x.id === id);
      if (!p) return;
      if (!pts.includes(p)) { CS.minPoss = 0; CS.team = "ALL"; CS.view = null; CS.focus = id; renderContracts(); focusOn(id); return; }
      CS.focus = id;
      const wx = (full.x1 - full.x0) / 5, wy = (full.y1 - full.y0) / 5;
      V = { x0: X(p) - wx / 2, x1: X(p) + wx / 2, y0: Y(p) - wy / 2, y1: Y(p) + wy / 2 }; draw();
    }
    const fi = document.getElementById("cfind"), fl = document.getElementById("cfind-list");
    fi.oninput = () => {
      const t = fold(fi.value.trim());
      if (t.length < 2) { fl.style.display = "none"; return; }
      const hits = all.filter(p => fold(p.name).includes(t)).slice(0, 8);
      fl.innerHTML = hits.map(p => `<button type="button" class="opt-row" data-id="${p.id}">${av(p)}<span class="nm">${esc(p.name)}</span><span class="meta">${p.tm}</span></button>`).join("") || `<div class="hd">No player with a listed salary</div>`;
      fl.style.display = "block";
      fl.querySelectorAll("button").forEach(b => b.onclick = () => { fl.style.display = "none"; fi.value = ""; focusOn(b.dataset.id); });
    };
    fi.onkeydown = e => { if (e.key === "Enter") { const b = fl.querySelector("button"); if (b) b.click(); } if (e.key === "Escape") { fl.style.display = "none"; fi.value = ""; } };
    window.onresize = () => { if (document.getElementById("cchart")) draw(); };
    draw();
  }


  // ---------------- standings (projected)
  const ST = { conf: "East" };
  function renderStandings() {
    if (!WN) { app.innerHTML = `<h1>Standings</h1><div class="stub">Projections aren't available today. They come back with the next daily update.</div>`; return; }
    const T = WN.teams.filter(t => t.conf === ST.conf).sort((a, b) => a.conf_rank - b.conf_rank);
    const th = (l, tip, r = true) => `<th class="${r ? "r" : ""}"><span class="thl">${l}${tip ? info(tip) : ""}</span></th>`;
    app.innerHTML = `${banners()}<h1>Standings</h1>
      <p class="lede">Projected final records, from ${WN.sims.toLocaleString()} simulations of the rest of the season.</p>
      <div class="toolbar">${seg("sconf", [["East", "East"], ["West", "West"]], ST.conf)}<span class="spacer"></span><span class="count">${WN.games_left} games left · click a team for its breakdown</span></div>
      <div class="table-wrap"><table class="stand"><thead><tr><th class="r" style="width:40px">#</th><th>Team</th>${th("Record")}${th("Projected", TIPW.proj)}<th><span class="thl">80% range${info(TIPW.range)}</span></th>${th("Top 6", TIPW.top6)}${th("Play-in", TIPW.playin)}${th("Miss", TIPW.miss)}${th("Playoffs", TIPW.playoffs)}${th("Margin", TIPW.margin)}${th("Rating", TIPW.rating)}<th></th></tr></thead><tbody>
      ${T.map((t, i) => `<tr class="${i === 5 || i === 9 ? "cut" : ""}"><td class="r num faint">${i + 1}</td>
        <td><a class="team-cell" href="#/team/${t.tm}" style="--team:${teamOf[t.tm] ? teamOf[t.tm].color : "#999"}"><span class="team-chip"></span>${esc(teamName(t.tm))}</a></td>
        <td class="r num">${t.w}–${t.l}</td><td class="r num signed">${rec(t.proj_w, t.proj_l)}</td><td class="rcell">${rangeBar(t)}</td>
        <td class="r num">${pct(t.p_top6)}</td><td class="r num">${pct(t.p_playin)}</td><td class="r num faint">${pct(t.p_out)}</td><td class="r num signed">${pct(t.p_playoffs)}</td>
        <td class="r num ${cls(t.net_pg)}">${sg(t.net_pg)}</td><td class="r num ${cls(t.net)}">${sg(t.net)}</td>
        <td class="r"><button type="button" class="iconbtn sm" data-seeds="${t.tm}" aria-label="Seed chances for ${esc(teamName(t.tm))}" data-tip="Chance of each seed"><svg width="15" height="15" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><rect x="1" y="9" width="3" height="6" rx="1"/><rect x="6.5" y="4" width="3" height="11" rx="1"/><rect x="12" y="1" width="3" height="14" rx="1"/></svg></button></td></tr>`).join("")}
      </tbody></table></div>
      <p class="hint section">Lines mark the top 6 (playoffs) and 7th–10th (play-in). Player strength comes from NPV; see <a href="#/about">About</a> for how the projections work.</p>`;
    app.querySelectorAll("[data-seg='sconf']").forEach(b => b.onclick = () => { ST.conf = b.dataset.v; renderStandings(); });
    app.querySelectorAll("[data-seeds]").forEach(b => b.onclick = () => seedModal(b.dataset.seeds));
  }

  // ---------------- teams
  function renderTeams() {
    const T = D.teams.slice().sort((a, b) => b.pred - a.pred);
    app.innerHTML = `${banners()}<h1>Teams</h1>
      <p class="lede">Each team's players' NPV added up, and where the team is projected to finish.</p>
      <div class="table-wrap"><table><thead><tr><th style="width:40px" class="r">#</th><th>Team</th><th class="r"><span class="thl">Players' NPV total${info("The possession-weighted sum of the NPV of everyone who has played for the team, per 100 possessions. NPV rates individuals, so this isn't meant to match the team's net rating.")}</span></th><th class="r">Offence</th><th class="r">Defence</th>${WN ? `<th class="r">Record</th><th class="r"><span class="thl">Projected${info(TIPW.proj)}</span></th><th class="r"><span class="thl">Playoffs${info(TIPW.playoffs)}</span></th>` : ""}<th>Best player</th></tr></thead><tbody>
      ${T.map((t, i) => { const best = D.players.filter(p => p.tm === t.tm && p.poss >= 500).sort((a, b) => b.npv - a.npv)[0], j = projOf[t.tm];
        return `<tr><td class="r num faint">${i + 1}</td><td><a class="team-cell" href="#/team/${t.tm}" style="--team:${t.color}"><span class="team-chip"></span>${esc(t.city)} ${esc(t.name)}</a></td>
        <td class="r num signed ${cls(t.pred)}">${sg(t.pred)}</td>
        <td class="r num ${cls(t.off)}">${sg(t.off)}</td><td class="r num ${cls(t.def)}">${sg(t.def)}</td>
        ${WN ? (j ? `<td class="r num">${j.w}–${j.l}</td><td class="r num signed">${rec(j.proj_w, j.proj_l)}</td><td class="r num">${pct(j.p_playoffs)}</td>` : `<td></td><td></td><td></td>`) : ""}
        <td>${best ? `<span class="pcell">${av(best)}<a class="plink" href="#/player/${best.id}">${esc(best.name)}</a><span class="faint small">${sg(best.npv)}</span></span>` : ""}</td></tr>`; }).join("")}
      </tbody></table></div><p class="hint section">NPV per 100 possessions, garbage time removed. <a href="#/standings">Full projected standings →</a></p>`;
  }

  const TM = { tab: "projection", frame: "full", sort: { projection: ["w", -1], npv: ["poss", -1] } };
  const TSORT = { projection: { player: p => p.player, share: p => p.share, off: p => p.off, def: p => p.def, wo: p => p.wo, wd: p => p.wd, w: p => p.w },
    npv: { name: p => p.name, g: p => p.g, poss: p => p.poss, oe: p => p.oe, op: p => p.op, de: p => p.de, dp: p => p.dp, npv: p => p.npv, npv_g: p => p.npv_g } };
  function tsort(tab, rows) { const [k, d] = TM.sort[tab], f = TSORT[tab][k];
    return rows.sort((a, b) => { const x = f(a), y = f(b); return (typeof x === "string" ? x.localeCompare(y) : (x ?? -1e9) - (y ?? -1e9)) * d; }); }
  function tth(tab, k, label, tip, left) { const [ck, d] = TM.sort[tab], on = ck === k;
    return `<th class="sortable${left ? "" : " r"}" data-tsort="${tab}:${k}"${on ? ` aria-sort="${d < 0 ? "descending" : "ascending"}"` : ""}><span class="thl">${label}${tip ? info(tip) : ""}<span class="arrow">${on && d > 0 ? "▲" : "▼"}</span></span></th>`; }
  function winsTrend(tm) {
    const t = WN.trend[tm]; if (!t) return "";
    const d = arr(t.d), y = arr(t.y), lo = arr(t.lo), hi = arr(t.hi);
    if (d.length < 2) return `<p class="trend-empty">The projection trend appears after the next daily update.</p>`;
    const W = 860, H = 200, pl = 40, pr = 20, pt = 14, pb = 28, n = d.length;
    const mn = Math.floor(Math.min(...lo) - 2), mx = Math.ceil(Math.max(...hi) + 2);
    const x = i => pl + (W - pl - pr) * i / (n - 1), yy = v => pt + (H - pt - pb) * (mx - v) / (mx - mn);
    const band = lo.map((v, i) => `${x(i)},${yy(hi[i])}`).join(" ") + " " + lo.map((v, i) => `${x(i)},${yy(v)}`).reverse().join(" ");
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Projected wins over time">
      ${[mn, Math.round((mn + mx) / 2), mx].map(v => `<line x1="${pl}" x2="${W - pr}" y1="${yy(v)}" y2="${yy(v)}" stroke="var(--line)"/><text x="${pl - 8}" y="${yy(v) + 4}" font-size="11" fill="var(--ink-3)" text-anchor="end">${v}</text>`).join("")}
      <polygon points="${band}" fill="currentColor" opacity=".08"/>
      <path d="${y.map((v, i) => (i ? "L" : "M") + x(i) + " " + yy(v)).join(" ")}" fill="none" stroke="var(--ink)" stroke-width="2"/>
      ${y.map((v, i) => `<circle cx="${x(i)}" cy="${yy(v)}" r="3.5" fill="var(--surface)" stroke="var(--ink)" stroke-width="2"><title>${d[i]}: ${v} wins (${lo[i]}–${hi[i]})</title></circle>`).join("")}
      <text x="${pl}" y="${H - 6}" font-size="11" fill="var(--ink-3)">${fmtDate(d[0])}</text><text x="${W - pr}" y="${H - 6}" font-size="11" fill="var(--ink-3)" text-anchor="end">${fmtDate(d[n - 1])}</text></svg>`;
  }
  function teamProjection(tm) {
    const j = projOf[tm]; if (!j) return `<p class="muted">Projections aren't available today.</p>`;
    const fr = TM.frame, eq = WN.equation[tm][fr].rep, ft = { todate: "so far", rest: "rest of season", full: "full season" }[fr];
    const P = arr(WN.players[tm]).map(p => ({ ...p, wo: p["wo_" + fr + "_rep"], wd: p["wd_" + fr + "_rep"] })).map(p => ({ ...p, w: p.wo + p.wd }))
      .filter(p => p.share > 0 || Math.abs(p.w) >= 0.05); tsort("projection", P);
    const st = p => p.status === "Available" ? "" : `<span class="stag ${p.status === "Out" ? "out" : ""}" title="${esc(p.injury || "")}">${p.status === "Out" ? "Out" + (p.back ? (p.back === "Season" ? " for season" : " until " + p.back) : "") : "Day-to-day"}</span>`;
    return `<div class="tiles">
        <div class="tile"><div class="k">Projected record${info(TIPW.proj)}</div><div class="v">${rec(j.proj_w, j.proj_l)}</div><div class="s">now ${j.w}–${j.l} · 80% range ${j.lo}–${j.hi} wins</div></div>
        <div class="tile"><div class="k">Projected seed</div><div class="v">${ordinal(j.conf_rank)}</div><div class="s">in the ${j.conf} · <a href="#" data-seeds="${tm}">every seed's chance</a></div></div>
        <div class="tile"><div class="k">Playoffs${info(TIPW.playoffs)}</div><div class="v">${pct(j.p_playoffs)}</div><div class="s">top 6 ${pct(j.p_top6)} · play-in ${pct(j.p_playin)}</div></div>
        <div class="tile"><div class="k">Rating${info(TIPW.rating)}</div><div class="v ${cls(j.net)}">${sg(j.net)}</div><div class="s">players' NPV ${sg(j.npv_net)} · results ${sg(j.res_net)}</div></div>
      </div>
      <div class="toolbar" style="margin-top:28px"><h2 style="margin:0">Where the wins come from</h2><span class="spacer"></span>${seg("frame", [["todate", "So far"], ["rest", "Rest of season"], ["full", "Full season"]], fr)}</div>
      <div class="eqn"><div><b>${eq.base.toFixed(1)}</b><span>replacement-level team</span></div><i>+</i><div><b class="${cls(eq.players)}">${sg(eq.players)}</b><span>players' NPV</span></div><i>+</i><div><b class="${cls(eq.other)}">${sg(eq.other)}</b><span>team & other${info("What the team's results show beyond its players' NPV (fit, coaching, depth, luck), plus players no longer on the roster.")}</span></div><i>=</i><div class="tot"><b>${eq.target.toFixed(1)}</b><span>${fr === "todate" ? "wins so far" : fr === "rest" ? "projected wins from here" : "projected wins"}</span></div></div>
      <div class="table-wrap" style="margin-top:16px"><table><thead><tr>${tth("projection", "player", "Player", "", 1)}${tth("projection", "share", "Plays", TIPW.plays)}${tth("projection", "off", "Offence", TIP.off)}${tth("projection", "def", "Defence", TIP.def)}${tth("projection", "wo", "Off. wins")}${tth("projection", "wd", "Def. wins")}${tth("projection", "w", "Wins added", TIPW.wins)}</tr></thead><tbody>
      ${P.map(p => `<tr><td><span class="pcell">${av({ id: p.id })}${byId[p.id] ? `<a class="plink" href="#/player/${p.id}">${esc(p.player)}</a>` : `<span>${esc(p.player)}</span>`}${st(p)}${p.rated ? "" : `<span class="yrtag" title="No NPV yet: replacement level">no NPV yet</span>`}</span></td>
        <td class="r num">${Math.round(100 * p.share)}%</td><td class="r num ${cls(p.off)}">${sg(p.off)}</td><td class="r num ${cls(p.def)}">${sg(p.def)}</td>
        <td class="r num ${cls(p.wo)}">${sg(p.wo)}</td><td class="r num ${cls(p.wd)}">${sg(p.wd)}</td><td class="r num signed ${cls(p.w)}">${sg(p.w)}</td></tr>`).join("")}
      </tbody></table></div>
      <p class="hint section">Wins over a replacement-level player, ${ft}, at ${WN.params.ppw} points per win. Offence and Defence are each player's NPV halves, per 100 possessions.</p>
      <div class="panel trend section"><h3>Projected wins over time</h3><p class="hint">One point per daily update; the band is the 80% range.</p>${winsTrend(tm)}</div>`;
  }
  function teamNpv(tm) {
    const P = tsort("npv", D.players.filter(p => p.tm === tm));
    return `<div class="table-wrap"><table><thead><tr>${tth("npv", "name", "Player", "", 1)}${tth("npv", "g", "G")}${tth("npv", "poss", "Poss")}${tth("npv", "oe", "O-Eff", TIP.oe)}${tth("npv", "op", "O-Poss", TIP.op)}${tth("npv", "de", "D-Eff", TIP.de)}${tth("npv", "dp", "D-Poss", TIP.dp)}${tth("npv", "npv", "NPV", TIP.npv)}${tth("npv", "npv_g", "NPV/game")}</tr></thead><tbody>
      ${P.map(p => `<tr><td><span class="pcell">${av(p)}<a class="plink" href="#/player/${p.id}">${esc(p.name)}</a></span></td><td class="r num">${p.g}</td><td class="r num">${p.poss.toLocaleString()}</td>
        ${["oe", "op", "de", "dp"].map(k => `<td class="r num ${cls(p[k])}">${sg(p[k])}</td>`).join("")}
        <td class="r num signed ${cls(p.npv)}">${sg(p.npv)}</td><td class="r num ${cls(p.npv_g)}">${sg(p.npv_g, 2)}</td></tr>`).join("")}
      </tbody></table></div><p class="hint section">Players listed by their current team; possessions include any played for other teams this season.</p>`;
  }
  function renderTeam(tm, tab) {
    const t = teamOf[tm];
    if (!t) { renderTeams(); return; }
    TM.tab = tab === "npv" || !WN ? "npv" : "projection";
    const rk = k => 1 + D.teams.filter(x => x[k] > t[k]).length;
    const draw = () => {
      document.getElementById("tpane").innerHTML = TM.tab === "npv" ? teamNpv(tm) : teamProjection(tm);
      app.querySelectorAll("[data-seg='frame']").forEach(b => b.onclick = () => { TM.frame = b.dataset.v; draw(); });
      app.querySelectorAll("[data-seeds]").forEach(b => b.onclick = e => { e.preventDefault(); seedModal(tm); });
      app.querySelectorAll("th[data-tsort]").forEach(th => th.onclick = e => { if (e.target.closest(".i")) return;
        const [tab, k] = th.dataset.tsort.split(":"), cur = TM.sort[tab];
        TM.sort[tab] = cur[0] === k ? [k, -cur[1]] : [k, ["player", "name"].includes(k) ? 1 : -1]; draw(); });
    };
    app.innerHTML = `<div class="crumbs"><a href="#/teams">← All teams</a>${WN ? `<a href="#/standings">Standings</a>` : ""}</div>
      <div class="sub muted">${t.conf}ern Conference</div><h1 style="display:flex;align-items:center;gap:14px"><span class="team-chip" style="--team:${t.color};width:16px;height:16px;border-radius:5px"></span>${esc(t.city)} ${esc(t.name)}</h1>
      <div class="tiles" style="grid-template-columns:repeat(3,1fr)">
        <div class="tile"><div class="k">Players' NPV total</div><div class="v ${cls(t.pred)}">${sg(t.pred)}</div><div class="s">${ordinal(rk("pred"))} of 30 · weighted by possessions</div></div>
        <div class="tile"><div class="k">Offence</div><div class="v ${cls(t.off)}">${sg(t.off)}</div><div class="s">${ordinal(rk("off"))} of 30 · O-Eff + O-Poss</div></div>
        <div class="tile"><div class="k">Defence</div><div class="v ${cls(t.def)}">${sg(t.def)}</div><div class="s">${ordinal(rk("def"))} of 30 · D-Eff + D-Poss</div></div>
      </div>
      ${WN ? `<nav class="tabs" aria-label="Team sections"><a href="#/team/${tm}" aria-current="${TM.tab === "projection" ? "page" : "false"}">Projection</a><a href="#/team/${tm}/npv" aria-current="${TM.tab === "npv" ? "page" : "false"}">Players' NPV</a></nav>` : `<div style="height:28px"></div>`}
      <div class="tabpane" id="tpane"></div>`;
    draw();
  }

  // ---------------- about
  function renderAbout() {
    const V = Object.fromEntries(Object.entries(M.values).map(([k, v]) => [k, Number(v).toFixed(2)]));
    app.innerHTML = `<div class="prose"><h1>How NPV works</h1>
      <p class="lede">NPV (Net Possession Value) measures how many points a player adds compared with a league-average player, from every play of the ${M.season} season (${M.games} games, through ${M.through}).</p>
      <h2>The four factors</h2>
      <p>A team's points come from two things: how many scoring chances it gets, and how many points it scores from each one. NPV splits a player's impact the same way, on both ends of the floor:</p>
      <ul>${PARTS.map(([k, l]) => `<li><b>${l}:</b> ${TIP[k].replace(/^[^:]+: /, "")}</li>`).join("")}</ul>
      <p>All four are in points per 100 possessions, compared with average (0). Any factor can be positive or negative. <b>Per game</b> multiplies the rate by the possessions he actually plays, so you see his real impact in his minutes.</p>
      <h2>Chances</h2>
      <p>A chance starts on any change of possession or an offensive rebound, and ends on a made shot, a defensive rebound, a turnover or the end of a quarter. What a chance is worth depends on how it starts: this season, after a steal ${V.after_steal} points, after an offensive rebound ${V.oreb}, after a defensive rebound ${V.dreb}, after a made basket ${V.after_make}, after a dead-ball turnover ${V.after_tov}.</p>
      <h2>How a player is judged</h2>
      <p>All four factors work the same way. For every chance, NPV records who was on court for both teams. A ridge regression then compares what happens with each player on the floor against what happens without him, separating his effect from his teammates' and opponents'. Players on bad teams can still prove their worth, good bench players on good teams aren't punished, and a player who shares most of his minutes with a star doesn't get the star's credit.</p>
      <p>Each player starts from a prior: what players of his position (guard, forward or centre) with his statistical profile are usually worth, learned from this season's on/off data. Each factor's prior uses only the stats that belong to that factor, measured as rates of the chances he had rather than totals: shooting and foul-drawing for O-Eff, offensive rebound % and turnovers for O-Poss, block % and shooting fouls for D-Eff, defensive rebound % and steals for D-Poss. That prior has to earn trust too. With few possessions a player is assumed to be replacement level; the box-score prior counts about half by 1,000 possessions and about 80% by 2,000. On top of that, the more he plays, the more his own on/off results count. The box score only sets the starting point, and it counts for 70% of what a straight fit would give it, because in testing on past seasons that predicted later games better. How hard players are pulled toward their prior is set by cross-validation: the strength that best predicts games the model hasn't seen.</p>
      <p><b>This season and last.</b> Every possession this season counts in full, and each one from last season counts ${M.prev_weight} of that (a time-decay weighting like the one public RAPM models use). Last season's lineups had different teammates, which helps separate players who share the floor now. For a regular, this season is a bit under half of the data in late December and about two thirds by April, so early in the year a hot or cold start moves his rating only part of the way.</p>
      <p><b>Tested on past seasons.</b> These weightings were chosen on the 2018–19 to 2020–21 seasons and then checked on 2021–22 to 2025–26, which they had never seen. Rating players partway through a season and predicting the margins of the remaining games, the correlation with what happened was 0.48 (0.45 with the previous weightings); predicting the next season, 0.43 (0.40). Single games are very random, so these are useful but far from certain. The total is more reliable than the split: in the same tests D-Eff came out somewhat too large and D-Poss too small.</p>
      <p><b>Players who are always on court together.</b> When a player spends most of his minutes alongside one stronger teammate, the data can't tell them apart, and whatever the pair does well together would otherwise be split between them. So the weaker player of the pair is pulled harder toward his own starting point: up to three times as hard for a player who is never on court without that teammate. The pair's extra goes to the stronger player. The pull is toward his own box score, never toward zero, so he keeps the credit he shows on his own.</p>
      <h2>O-Eff and D-Eff</h2>
      <p>Points per chance that ends in a shot or free throws, compared with what an average team scores from a chance that started the same way (so a lineup isn't credited for a fast break a steal handed it).</p>
      <p>For the offence prior, every shot is placed in a zone from its distance and court position (restricted area, rest of the paint, short and long midrange, corner and above-the-break threes). <b>Shot quality</b> is what his mix of zones is worth at league-average accuracy. His <b>2-point and 3-point makes above</b> what those zones expect, his <b>free-throw accuracy</b> and how often he <b>gets to the line</b> each count as far as his attempts make them believable (threes need the most attempts). Points created by his assists also count here.</p>
      <p><b>What's behind each factor</b> on a player's page shows his adjusted on-court effect on the team stats inside each factor (his team's 2P%, rim attempts, turnovers; the opponents' rim FG%, shot quality, rebounding), each from its own lineup regression. They explain the factors and aren't added into NPV. Three-point percentage isn't listed: this season's lineup data can't yet separate any player's effect on it from luck, on either end.</p>
      <h2>O-Poss and D-Poss</h2>
      <p>These are two regressions added together, one for turnovers (lost, forced, stolen, charges) and one for rebounds, each with its own strength, so a player's ball security and his rebounding are judged separately.</p>
      <p>Chances won or lost through how each chance ends, valued in points:</p>
      <ul>
        <li><b>Turnovers</b> cost the chance that was lost plus the extra the opponent gets from it, so live-ball turnovers (which lead to fast breaks) cost more.</li>
        <li><b>Rebounds</b> are worth a ${M.swing}-point swing, counted only for the part that was unexpected: most defensive rebounds would have been the team's anyway.</li>
        <li><b>Ball security</b> is judged against usage. Turnovers naturally rise with the share of plays a player runs, so a high-usage creator is compared with what's normal at his usage, not with a spot-up shooter. A star who runs a third of his team's plays with few turnovers comes out positive.</li>
        <li>A player's own turnovers, steals, rebounds and recovered blocks shape his prior, but he's judged on what his lineups actually do. A ball-handler whose team turns it over no more with him than without him isn't penalised for the turnovers he absorbs, and a rebounder only gets credit for boards his team wouldn't otherwise have got.</li>
      </ul>
      <p>Opponents' free-throw shooting is treated as luck (defenders can't affect it), and half of opponents' three-point shooting is too. A player's own shooting counts as it happened in the on/off results; only the prior discounts hot or cold shooting in small samples. Home court is worth ${sg(M.home)} points per 100 possessions and is removed.</p>
      ${WN ? `<h2>How the projections work</h2>
      <p>The Standings and team pages project each team's final record. Every game left on the schedule gets an expected margin for the home team:</p>
      <p class="formula">margin = ${WN.params.a} × players' NPV difference + ${WN.params.b} × results difference + home court (${sg(WN.params.hca)}) + rest (back-to-back ${sg(WN.params.b2b)})</p>
      <ul>
        <li><b>Players' NPV</b>: each player's offence (O-Eff + O-Poss) and defence (D-Eff + D-Poss), weighted by how much he's expected to play that night. Injuries come from ESPN's injury report. Players without an NPV count at replacement level.</li>
        <li><b>Results</b>: each team's points scored and allowed so far, adjusted for the opponents it has played.</li>
        <li><b>Win chance</b>: the margin turned into a probability, with a game-to-game spread of ${WN.params.sigma} points.</li>
        <li>The rest of the season is played out ${WN.sims.toLocaleString()} times, starting from today's records, with NBA tiebreakers and the play-in. Each simulated season also lets every team's true strength differ a little from the estimate, so the ranges stay honest.</li>
        <li><b>Wins added</b>: (rating − replacement level) × possessions ÷ 100 ÷ ${WN.params.ppw} points per win, for offence and defence. A team's wins add up exactly: a replacement-level team + its players + "team & other" (what results show beyond the players' NPV, plus players who have left).</li>
      </ul>
      <p class="note"><b>Tested on past seasons.</b> On the 2018–19 to 2025–26 seasons, using only what was known at the time (not who would be injured or traded later), projections of the rest of the season missed by 4.6 wins per team on average with about 52 games left, and 2.8 wins with about 30 left. That is slightly better than using team results alone (4.7 and 2.9). Refitting the weights to NPV didn't clearly help, so they stay as they were.</p>` : ""}
      <h2>Other details</h2>
      <ul>
        <li><b>Garbage time</b> (a margin over 20 points with 5 minutes or less left in the 4th quarter or overtime) is removed.</li>
        <li><b>Replacement level</b> is the average of this season's players with fewer than 400 possessions: ${sg(M.replacement)} per 100. "Over replacement" compares a player with that level instead of with average.</li>
        <li>Updated every day from ESPN's public play-by-play. Last update: ${esc(M.updated)} (Melbourne time).</li>
      </ul></div>`;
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
      const T = D.teams.filter(t => fold(t.city + " " + t.name + " " + t.tm).includes(s)).slice(0, 3).map(t => ["#/team/" + t.tm, t]);
      const P = D.players.filter(p => fold(p.name).includes(s)).sort((a, b) => b.poss - a.poss).slice(0, 8).map(p => ["#/player/" + p.id, p]);
      pHits = P.concat(T);
    }
    pAct = Math.min(pAct, Math.max(0, pHits.length - 1));
    html += pHits.map(([h, x], i) => x.tm && x.id
      ? `<a class="opt-row${i === pAct ? " active" : ""}" href="${h}">${av(x)}<span class="nm">${esc(x.name)}</span><span class="meta">${esc(teamName(x.tm))} · NPV ${sg(x.npv)}</span></a>`
      : `<a class="opt-row${i === pAct ? " active" : ""}" href="${h}"><span class="av" style="display:grid;place-items:center"><span class="team-chip" style="--team:${x.color}"></span></span><span class="nm">${esc(x.city)} ${esc(x.name)}</span><span class="meta">Team</span></a>`).join("");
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
    else if (e.key === "Escape") { closePal(); setMenu(false); }
  });

  // ---------------- router
  let lastPage = null;
  function route() {
    const h = location.hash.replace(/^#\/?/, "");
    const [page, arg, arg2, arg3] = h.split("/");
    const nav = !page ? "home" : page === "player" ? "players" : page === "team" ? "teams" : page;
    document.querySelectorAll("[data-route]").forEach(a => a.setAttribute("aria-current", a.dataset.route === nav ? "page" : "false"));
    const key = page === "player" ? "player/" + arg : page === "team" ? "team/" + arg : page === "compare" ? "compare" : page === "onoff" ? "onoff/" + (arg || "") : page || "home";
    if (page !== "player") shownPlayer = null;
    if (page === "player") renderPlayer(arg, arg2);
    else if (page === "players") renderPlayers(arg);
    else if (page === "compare") renderCompare(arg, arg2);
    else if (page === "onoff") renderOnOff(arg, arg2, arg3);
    else if (page === "team") renderTeam(arg, arg2);
    else if (page === "standings") renderStandings();
    else if (page === "teams") renderTeams();
    else if (page === "about") renderAbout();
    else if (page === "contracts") renderContracts();
    else renderHome();
    closePal(); setMenu(false); hideTip();
    if (key !== lastPage) { window.scrollTo(0, 0); app.classList.remove("enter"); void app.offsetWidth; app.classList.add("enter"); }
    lastPage = key;
    document.title = { home: "NPV: Net Possession Value 2026–27" }[key] || (page === "player" && byId[arg] ? byId[arg].name + " · NPV" : (nav === "onoff" ? "On/Off" : nav.charAt(0).toUpperCase() + nav.slice(1)) + " · NPV");
  }
  document.getElementById("foot-updated").textContent = `Updated ${M.updated} (Melbourne time), through games of ${M.through}.`;
  window.addEventListener("hashchange", route);
  route();
})();
