/* NPV dashboard: leaderboard, player profiles, teams, about. Data: window.NPV (data.js). */
(function () {
  "use strict";
  const D = window.NPV, M = D.meta;
  const app = document.getElementById("app");
  D.players.forEach(p => { p.off = p.oe + p.op; p.def = p.de + p.dp; p.off_g = p.oe_g + p.op_g; p.def_g = p.de_g + p.dp_g; });
  const byId = Object.fromEntries(D.players.map(p => [p.id, p]));

  // Christmas season (1 Dec to 6 Jan): holly and a string of lights on the top bar
  (function festive() {
    const d = new Date(), m = d.getMonth(), day = d.getDate();
    if (!(m === 11 || (m === 0 && day <= 6))) return;
    document.body.classList.add("festive");
    const box = document.querySelector(".xmas-lights");
    const draw = () => {
      const n = Math.ceil(window.innerWidth / 24);
      box.innerHTML = Array.from({ length: n }, (_, i) =>
        `<i class="c${i % 4}" style="left:${i * 24 + 12}px;animation-delay:${((i * 0.37) % 2.6).toFixed(2)}s"></i>`).join("");
    };
    draw(); window.addEventListener("resize", draw);
  })();
  const teamOf = Object.fromEntries(D.teams.map(t => [t.tm, t]));
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const sg = (v, d = 1) => { if (v == null || isNaN(v)) return "–"; const r = +Number(v).toFixed(d); return (r > 0 ? "+" : r < 0 ? "−" : "") + Math.abs(r).toFixed(d); };
  const cls = v => v > 0.05 ? "pos" : v < -0.05 ? "neg" : "";
  const PARTS = [
    ["oe", "O-Eff", "How many more points his team scores per shot chance with him on court than without him, adjusted for teammates and opponents."],
    ["op", "O-Poss", "How many more chances his team gets with him on court: fewer turnovers, more offensive rebounds (on/off, adjusted)."],
    ["de", "D-Eff", "How many fewer points the opponent scores per shot chance with him on court, adjusted for teammates and opponents."],
    ["dp", "D-Poss", "How many fewer chances the opponent gets with him on court: forced turnovers, defensive rebounds (on/off, adjusted)."]
  ];

  // ---------------- state
  const L = { sort: "npv", dir: -1, mode: "rate", base: "avg", team: "ALL", minPoss: 500, yr: 0, shown: 50 };

  function val(p, k) {
    if (k === "npv") {
      if (L.base === "rep") return L.mode === "rate" ? p.rep : p.rep_g;
      return L.mode === "rate" ? p.npv : p.npv_g;
    }
    if (["oe", "op", "de", "dp", "off", "def"].includes(k)) return L.mode === "rate" ? p[k] : p[k + "_g"];
    return p[k];
  }

  function seg(name, opts, cur) {
    return `<div class="seg" role="group" aria-label="${name}">${opts.map(([v, l]) =>
      `<button data-seg="${name}" data-v="${v}" aria-pressed="${String(v) === String(cur)}">${l}</button>`).join("")}</div>`;
  }

  // ---------------- leaderboard
  function renderPlayers() {
    let rows = D.players.filter(p => p.poss >= L.minPoss && (L.team === "ALL" || p.tm === L.team) && (!L.yr || p.yr === L.yr));
    rows.sort((a, b) => {
      const x = val(a, L.sort), y = val(b, L.sort);
      if (typeof x === "string") return L.dir * x.localeCompare(y);
      return L.dir * ((x ?? -1e9) - (y ?? -1e9));
    });
    const unit = L.mode === "rate" ? "per 100 possessions" : "per game";
    const cols = [["rank", "#", false], ["name", "Player", true], ["tm", "Team", true], ["g", "G", true], ["ppg", "Poss/G", true],
      ["oe", "O-Eff", true], ["op", "O-Poss", true], ["de", "D-Eff", true], ["dp", "D-Poss", true], ["off", "Offence", true], ["def", "Defence", true],
      ["npv", L.base === "rep" ? "NPV vs repl." : "NPV", true]];
    const head = cols.map(([k, l, s]) => {
      const aria = L.sort === k ? ` aria-sort="${L.dir < 0 ? "descending" : "ascending"}"` : "";
      const r = ["name", "tm"].includes(k) ? "" : " r";
      return s ? `<th class="sortable${r}" data-sort="${k}"${aria}>${l}<span class="arrow">${L.sort === k ? (L.dir < 0 ? "▼" : "▲") : "▼"}</span></th>` : `<th class="${r}">${l}</th>`;
    }).join("");
    const body = rows.slice(0, L.shown).map((p, i) => `<tr>
      <td class="num muted">${i + 1}</td>
      <td><a class="plink" href="#/player/${p.id}">${esc(p.name)}</a></td>
      <td><a class="tmtag" href="#/team/${p.tm}">${p.tm}</a></td>
      <td class="r num">${p.g}</td><td class="r num">${p.ppg.toFixed(0)}</td>
      ${["oe", "op", "de", "dp"].map(k => `<td class="r num ${cls(val(p, k))}">${sg(val(p, k), L.mode === "rate" ? 1 : 2)}</td>`).join("")}
      ${["off", "def"].map(k => `<td class="r num side-col-cell ${cls(val(p, k))}">${sg(val(p, k), L.mode === "rate" ? 1 : 2)}</td>`).join("")}
      <td class="r num signed ${cls(val(p, "npv"))}">${sg(val(p, "npv"), L.mode === "rate" ? 1 : 2)}</td></tr>`).join("");
    const teams = [["ALL", "All teams"], ...D.teams.slice().sort((a, b) => a.tm.localeCompare(b.tm)).map(t => [t.tm, t.city + " " + t.name])];
    app.innerHTML = `${banners()}
      <h1>NBA player impact: NPV</h1>
      <p class="lede">Net Possession Value: how many points a player adds ${unit}, compared with a league-average player, built from every play of the 2026–27 season.</p>
      <div class="equation"><b>NPV</b><span class="op">=</span>
        <span><span class="swatch sw-oe"></span>O-Eff</span><span class="op">+</span><span><span class="swatch sw-op"></span>O-Poss</span>
        <span class="op">+</span><span><span class="swatch sw-de"></span>D-Eff</span><span class="op">+</span><span><span class="swatch sw-dp"></span>D-Poss</span>
        <span class="muted small">· <a href="#/about">what each factor means</a></span></div>
      <div class="controls">
        ${seg("mode", [["rate", "Per 100 poss."], ["game", "Per game"]], L.mode)}
        ${seg("base", [["avg", "vs average"], ["rep", "vs replacement"]], L.base)}
        <label class="sr-only" for="tmsel">Team</label>
        <select class="select" id="tmsel">${teams.map(([v, l]) => `<option value="${v}" ${v === L.team ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>
        <label class="sr-only" for="minposs">Minimum possessions</label>
        <select class="select" id="minposs">${[0, 250, 500, 1000].map(v => `<option value="${v}" ${v === L.minPoss ? "selected" : ""}>${v ? v + "+ possessions" : "All players"}</option>`).join("")}</select>
        <div class="yrs" role="group" aria-label="Rookies or sophomores only">${[[1, "Rookies"], [2, "Sophs"]].map(([v, l]) =>
          `<button data-yr="${v}" aria-pressed="${L.yr === v}" title="${v === 1 ? "First-year players only" : "Second-year players only"}">${l}</button>`).join("")}</div>
        <span class="spacer"></span><span class="muted small">${rows.length} players</span>
      </div>
      <div class="table-wrap"><table class="players-table"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>
      ${rows.length > L.shown ? `<button class="more" id="more">Show more</button>` : ""}`;
    app.querySelectorAll("th[data-sort]").forEach(th => th.onclick = () => {
      const k = th.dataset.sort; if (L.sort === k) L.dir *= -1; else { L.sort = k; L.dir = ["name", "tm"].includes(k) ? 1 : -1; } renderPlayers();
    });
    app.querySelectorAll("[data-seg]").forEach(b => b.onclick = () => { L[b.dataset.seg] = b.dataset.v; renderPlayers(); });
    document.getElementById("tmsel").onchange = e => { L.team = e.target.value; L.shown = 50; renderPlayers(); };
    document.getElementById("minposs").onchange = e => { L.minPoss = +e.target.value; L.shown = 50; renderPlayers(); };
    app.querySelectorAll("[data-yr]").forEach(b => b.onclick = () => { const v = +b.dataset.yr; L.yr = L.yr === v ? 0 : v; L.shown = 50; renderPlayers(); });
    const more = document.getElementById("more"); if (more) more.onclick = () => { L.shown += 50; renderPlayers(); };
  }

  // ---------------- shared: four-part bars
  function partBars(items, scale, digits) {
    const max = scale || Math.max(1, ...items.map(it => Math.max(Math.abs(it.v), ...(it.parts || []).map(x => Math.abs(x[1])))));
    const pct = v => 50 + 50 * v / max;
    return items.map(it => {
      const v = it.v, left = Math.min(pct(0), pct(v)), w = Math.abs(pct(v) - pct(0));
      return `<div class="war-row${it.total ? " total" : ""}"><div class="name">${it.label}</div>
        <div class="war-track"><span class="zero" style="left:50%"></span>
        <span class="wseg ${it.cls}${v < 0 ? " neg" : ""}" style="left:${left}%;width:${w}%"></span></div>
        <div class="val ${cls(v)}">${sg(v, digits)}</div></div>`;
    }).join("");
  }

  function rankOf(p, k) {
    const pool = D.players.filter(x => x.poss >= 500);
    if (p.poss < 500) return null;
    return 1 + pool.filter(x => x[k] > p[k]).length + "/" + pool.length;
  }

  // plain-words grade from where he ranks among players with 500+ possessions
  function grade(p, k) {
    if (p.poss < 500) return "Small sample";
    const pool = D.players.filter(x => x.poss >= 500), pct = pool.filter(x => x[k] < p[k]).length / pool.length;
    return pct >= 0.95 ? "Elite" : pct >= 0.8 ? "Very good" : pct >= 0.6 ? "Above average" : pct >= 0.4 ? "Average" : pct >= 0.2 ? "Below average" : "Poor";
  }
  // league rank (players with 500+ possessions) and its medal style: gold, silver, bronze
  function rankNum(p, k) {
    if (p.poss < 500) return null;
    return 1 + D.players.filter(x => x.poss >= 500 && x[k] > p[k]).length;
  }
  const medal = r => r === 1 ? "m-gold" : r === 2 ? "m-silver" : r === 3 ? "m-bronze" : "";
  const ordinal = r => r + (r % 100 >= 11 && r % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][r % 10] || "th");
  const rankTxt = r => !r ? "Under 500 poss." : r === 1 ? "1st in the league" : r <= 10 ? ordinal(r) + " in the league" : ordinal(r) + " of " + D.players.filter(x => x.poss >= 500).length;
  function factorBox(p, k, label) {
    const r = rankNum(p, k);
    return `<div class="fbox ${medal(r)}"><div class="fk">${label}</div><div class="fv ${cls(p[k])}">${sg(p[k])}</div><div class="fr">${rankTxt(r)}</div></div>`;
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
    if (!t || t.v.length < 2) return `<p class="trend-empty">The season trend appears once there are two or more days of results.</p>`;
    const W = 520, H = 140, pad = 26, n = t.v.length;
    const lo = Math.min(0, ...t.v) - 0.5, hi = Math.max(0, ...t.v) + 0.5;
    const x = i => pad + (W - 2 * pad) * i / (n - 1), y = v => H - pad - (H - 2 * pad) * (v - lo) / (hi - lo);
    const path = t.v.map((v, i) => (i ? "L" : "M") + x(i).toFixed(1) + " " + y(v).toFixed(1)).join(" ");
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="NPV over the season">
      <line x1="${pad}" x2="${W - pad}" y1="${y(0)}" y2="${y(0)}" stroke="var(--line-strong)"/>
      <path d="${path}" fill="none" stroke="var(--ink)" stroke-width="2"/>
      ${t.v.map((v, i) => `<circle cx="${x(i)}" cy="${y(v)}" r="4" fill="var(--ink)"><title>${t.d[i]}: ${sg(v)}</title></circle>`).join("")}
      <text x="${pad}" y="${H - 6}" font-size="11" fill="var(--ink-2)">${t.d[0]}</text>
      <text x="${W - pad}" y="${H - 6}" font-size="11" fill="var(--ink-2)" text-anchor="end">${t.d[n - 1]}</text></svg>`;
  }

  // ---------------- contract value
  const money = v => (v < 0 ? "−" : "") + "$" + (Math.abs(v) / 1e6).toFixed(1) + "M";
  function contractPanel(p) {
    const C = D.meta.contract;
    if (!C) return "";
    const yl = p.yl ? `${p.yl} season${p.yl > 1 ? "s" : ""} left including this one` : "";
    const fut = p.fut ? p.fut.split(";").map(x => { const [s, v, o] = x.split(":"); return `<span class="fy"><span class="muted">${s}</span> ${money(+v)}${o ? ` <span class="opt" title="${o === "P" ? "Player option" : "Team option"}">${o === "P" ? "player option" : "team option"}</span>` : ""}</span>`; }).join("") : "";
    if (p.sal == null) return `<div class="panel section contract"><h3>Contract</h3><p class="hint">This season's salary isn't listed yet. Projected value of his season: <b>${money(p.val)}</b> (${sg(p.war, 1)} wins over replacement).</p></div>`;
    return `<div class="panel section contract"><h3>Contract value, 2026–27</h3>
      <div class="ctiles">
        <div class="ctile"><div class="k">Salary this season</div><div class="v">${money(p.sal)}</div><div class="s">${yl || "&nbsp;"}</div></div>
        <div class="ctile"><div class="k">Value of his season</div><div class="v">${money(p.val)}</div><div class="s">${sg(p.war, 1)} wins over replacement, projected to 82 games</div></div>
        <div class="ctile"><div class="k">${p.sur >= 0 ? "Outperforming his salary by" : "Underperforming his salary by"}</div><div class="v ${p.sur >= 0 ? "pos" : "neg"}">${money(Math.abs(p.sur))}</div><div class="s">value minus salary</div></div>
      </div>
      ${fut ? `<div class="future"><span class="k">Rest of the contract</span>${fut}</div>` : `<div class="future"><span class="k">Rest of the contract</span><span class="muted">Ends after this season</span></div>`}
      <p class="hint">Value = minimum salary + wins over replacement × ${money(C.dollars_per_win)} a win. Wins = points over replacement a game × 82 ÷ ${C.points_per_win.toFixed(1)} points a win. No limits either way: value can top any contract, or fall below zero when he costs his team wins. Based on this season only.</p></div>`;
  }

  // ---------------- what is behind each factor
  // on-court effects: [stat key, side (0 = his team, 1 = opponent), label, higher is better?]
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
  const pool500 = () => D.players.filter(x => x.poss >= 500);
  function rankBy(p, get, hi) {
    if (p.poss < 500) return null;
    const v = get(p); if (v == null) return null;
    const pool = pool500().map(get).filter(x => x != null);
    return 1 + pool.filter(x => hi ? x > v : x < v).length;
  }
  function behindRow(label, v, r, hi, unit) {
    const good = v == null || hi == null ? "" : (hi ? v > 0.005 : v < -0.005) ? "pos" : (hi ? v < -0.005 : v > 0.005) ? "neg" : "";
    return `<tr><td>${label}</td><td class="r num ${good}">${v == null ? "–" : sg(v, unit)}</td><td class="r muted small">${r ? ordinal(r) : ""}</td></tr>`;
  }
  function behindPanel(p) {
    if (!p.oc && !p.own) return "";
    const box = key => {
      const b = BEHIND[key];
      const on = b.on.map(([k, side, l, hi]) => behindRow(l, p.oc && p.oc[k] ? p.oc[k][side] : null,
        hi == null ? null : rankBy(p, x => x.oc && x.oc[k] ? x.oc[k][side] : null, hi), hi, 2)).join("");
      const own = b.own.map(([k, l, hi]) => {
        const v = p.own ? p.own[k] : null;
        return `<tr><td>${l}</td><td class="r num">${v == null ? "–" : v.toFixed(2)}</td><td class="r muted small">${(() => { const r = rankBy(p, x => x.own ? x.own[k] : null, hi); return r ? ordinal(r) : ""; })()}</td></tr>`; }).join("");
      return `<div class="bbox"><div class="bhead"><span>${b.title}</span><span class="${cls(p[key])}">${sg(p[key])}</span></div>
        <table class="brk"><tbody><tr class="bsub"><td colspan="3">On court, adjusted for teammates and opponents</td></tr>${on}
        <tr class="bsub"><td colspan="3">His own numbers</td></tr>${own}</tbody></table></div>`;
    };
    return `<div class="panel section behind"><h3>What's behind each factor</h3>
      <p class="hint">On court: how much the stat moves with him on the floor, adjusted for teammates and opponents (percentage points, or per 100). Green helps his team. His own numbers are rates of the chances he had and feed each factor's starting estimate. Ranks among players with 500+ possessions.</p>
      <div class="bgrid">${["oe", "op", "de", "dp"].map(box).join("")}</div></div>`;
  }

  // ---------------- player profile
  function renderPlayer(id) {
    const p = byId[id];
    if (!p) { app.innerHTML = `<div class="stub">Player not found. <a href="#/players">Back to players</a></div>`; return; }
    const t = teamOf[p.tm] || {};
    const b = p.box || {}, k = p.brk || {};
    const g = x => (k[x] || 0);
    const brkRows = [
      ["Offence", "Offensive rebounds", g("O:off_rebound")], ["Offence", "Turnovers", g("O:turnover")],
      ["Offence", "Rebounds lost to the defence (team share)", g("O:rebound_lost")],
      ["Defence", "Defensive rebounds", g("D:def_rebound")], ["Defence", "Steals", g("D:steal")],
      ["Defence", "Blocks recovered by the defence", g("D:block_recovered")], ["Defence", "Charges drawn (team share)", g("D:charge_drawn")],
      ["Defence", "Other forced turnovers (team share)", g("D:forced_turnover")], ["Defence", "Offensive rebounds allowed (team share)", g("D:rebound_lost")]];
    app.innerHTML = `
      <div class="crumbs"><a href="#/players">← All players</a><a href="#/team/${p.tm}">${esc(t.city || "")} ${esc(t.name || p.tm)}</a></div>
      <div class="hero" style="--team:${t.color || "#999"}">
        <div class="sub">${esc(t.city || "")} ${esc(t.name || p.tm)} · ${p.g} games · ${p.ppg.toFixed(0)} possessions a game</div>
        <div class="idrow">
          <div class="headshot"><img src="https://a.espncdn.com/i/headshots/nba/players/full/${p.id}.png" alt="${esc(p.name)}" loading="lazy" onerror="this.parentNode.classList.add('none');this.remove()"></div>
          <div><h1 style="margin:2px 0 0">${esc(p.name)}</h1>
          <div class="rankline">${rankOf(p, "npv") ? "NPV rank " + rankOf(p, "npv") + " among players with 500+ possessions" : "Fewer than 500 possessions so far: treat with care"}${p.yr ? ` · <span class="yrtag">${p.yr === 1 ? "Rookie" : "Sophomore"}</span>` : ""}</div></div>
        </div>
        <div class="tiles">
          <div class="tile"><div class="k">NPV per 100 possessions</div><div class="v ${cls(p.npv)}">${sg(p.npv)}</div><div class="s">vs a league-average player</div></div>
          <div class="tile"><div class="k">NPV per game</div><div class="v ${cls(p.npv_g)}">${sg(p.npv_g, 2)}</div><div class="s">points a game vs average</div></div>
          <div class="tile"><div class="k">Over replacement, per game</div><div class="v ${cls(p.rep_g)}">${sg(p.rep_g, 2)}</div><div class="s">vs a replacement-level player</div></div>
          <div class="tile"><div class="k">Possessions</div><div class="v">${p.poss.toLocaleString()}</div><div class="s">on court, garbage time removed</div></div>
        </div>
        <div class="sides">${sideCard(p, "off")}${sideCard(p, "def")}</div>
        ${b.g ? `<div class="box-line"><span><b>${b.pts}</b> pts</span><span><b>${b.reb}</b> reb</span><span><b>${b.ast}</b> ast</span><span><b>${b.stl}</b> stl</span><span><b>${b.blk}</b> blk</span><span><b>${b.tov}</b> tov</span><span><b>${b.min}</b> min</span><span class="small">per game, ESPN box score</span></div>` : ""}
      </div>
      ${contractPanel(p)}
      <div class="two-col section">
        <div class="panel"><h3>The four factors, per 100 possessions</h3>
          <p class="hint">Points compared with a league-average player. Positive is good on both ends.</p>
          ${partBars(PARTS.map(([key, l]) => ({ label: l, v: p[key], cls: key })).concat([{ label: "<b>NPV</b>", v: p.npv, cls: "tot", total: true }]), null, 1)}
        </div>
        <div class="panel"><h3>The four factors, per game</h3>
          <p class="hint">The rate scaled by the ${p.ppg.toFixed(0)} possessions he plays a game: his real impact in his minutes.</p>
          ${partBars(PARTS.map(([key, l]) => ({ label: l, v: p[key + "_g"], cls: key })).concat([{ label: "<b>NPV</b>", v: p.npv_g, cls: "tot", total: true }]), null, 2)}
        </div>
      </div>
      ${behindPanel(p)}
      <div class="section"><div class="panel trend"><h3>Season trend</h3><p class="hint">NPV per 100 possessions, one point per daily update.</p>${trendSvg(p.trend)}</div></div>`;
  }

  // ---------------- teams
  function renderTeams() {
    const T = D.teams.slice().sort((a, b) => b.pred - a.pred);
    app.innerHTML = `${banners()}<h1>Teams</h1>
      <p class="lede">Each team's players' NPV added up: the average, over the team's possessions, of the five players on court. NPV rates individuals, so this is not meant to match a team's net rating.</p>
      <div class="table-wrap"><table><thead><tr><th>Team</th><th class="r">Players' NPV total</th><th class="r">Offence parts</th><th class="r">Defence parts</th></tr></thead><tbody>
      ${T.map(t => `<tr><td><a class="team-cell" href="#/team/${t.tm}" style="--team:${t.color}"><span class="team-chip"></span>${esc(t.city)} ${esc(t.name)}</a></td>
        <td class="r num signed ${cls(t.pred)}">${sg(t.pred)}</td>
        <td class="r num">${sg(t.off)}</td><td class="r num">${sg(t.def)}</td></tr>`).join("")}
      </tbody></table></div><p class="muted small">Per 100 possessions, garbage time removed.</p>`;
  }

  function renderTeam(tm) {
    const t = teamOf[tm];
    if (!t) { renderTeams(); return; }
    const P = D.players.filter(p => p.tm === tm).sort((a, b) => b.poss - a.poss);
    app.innerHTML = `<div class="crumbs"><a href="#/teams">← All teams</a></div>
      <div class="hero" style="--team:${t.color}"><div class="sub">${t.conf}ern Conference</div><h1 style="margin:2px 0 0">${esc(t.city)} ${esc(t.name)}</h1>
        <div class="tiles">
          <div class="tile"><div class="k">Players' NPV total</div><div class="v ${cls(t.pred)}">${sg(t.pred)}</div><div class="s">weighted by possessions</div></div>
          <div class="tile"><div class="k">Offence parts</div><div class="v ${cls(t.off)}">${sg(t.off)}</div><div class="s">O-Eff + O-Poss</div></div>
          <div class="tile"><div class="k">Defence parts</div><div class="v ${cls(t.def)}">${sg(t.def)}</div><div class="s">D-Eff + D-Poss</div></div>
        </div></div>
      <div class="section"><div class="table-wrap"><table><thead><tr><th>Player</th><th class="r">G</th><th class="r">Poss</th><th class="r">O-Eff</th><th class="r">O-Poss</th><th class="r">D-Eff</th><th class="r">D-Poss</th><th class="r">NPV</th><th class="r">NPV/game</th></tr></thead><tbody>
      ${P.map(p => `<tr><td><a class="plink" href="#/player/${p.id}">${esc(p.name)}</a></td><td class="r num">${p.g}</td><td class="r num">${p.poss}</td>
        ${["oe", "op", "de", "dp"].map(k => `<td class="r num ${cls(p[k])}">${sg(p[k])}</td>`).join("")}
        <td class="r num signed ${cls(p.npv)}">${sg(p.npv)}</td><td class="r num ${cls(p.npv_g)}">${sg(p.npv_g, 2)}</td></tr>`).join("")}
      </tbody></table></div><p class="muted small">Players listed by their current team; possessions include any played for other teams this season.</p></div>`;
  }

  // ---------------- about
  function renderAbout() {
    const V = Object.fromEntries(Object.entries(M.values).map(([k, v]) => [k, Number(v).toFixed(2)]));
    app.innerHTML = `<div class="prose"><h1>How NPV works</h1>
      <p class="lede">NPV (Net Possession Value) measures how many points a player adds compared with a league-average player, from every play of the ${M.season} season (${M.games} games, through ${M.through}).</p>
      <h2>The four factors</h2>
      <p>A team's points come from two things: how many scoring chances it gets, and how many points it scores from each one. NPV splits a player's impact the same way, on both ends of the floor:</p>
      <ul>${PARTS.map(([, l, d]) => `<li><b>${l}:</b> ${d}</li>`).join("")}</ul>
      <p>All four are in points per 100 possessions, compared with average (0). Any factor can be positive or negative. <b>Per game</b> multiplies the rate by the possessions he actually plays, so you see his real impact in his minutes.</p>
      <h2>Chances</h2>
      <p>A chance starts on any change of possession or an offensive rebound, and ends on a made shot, a defensive rebound, a turnover or the end of a quarter. What a chance is worth depends on how it starts: this season, after a steal ${V.after_steal} points, after an offensive rebound ${V.oreb}, after a defensive rebound ${V.dreb}, after a made basket ${V.after_make}, after a dead-ball turnover ${V.after_tov}.</p>
      <h2>How a player is judged</h2>
      <p>All four factors work the same way. For every chance, NPV records who was on court for both teams. A ridge regression then compares what happens with each player on the floor against what happens without him, separating his effect from his teammates' and opponents'. Players on bad teams can still prove their worth, good bench players on good teams aren't punished, and a player who shares most of his minutes with a star doesn't get the star's credit.</p>
      <p>Each player starts from a prior: what players of his position (guard, forward or centre) with his statistical profile are usually worth, learned from this season's on/off data. Each factor's prior uses only the stats that belong to that factor, measured as rates of the chances he had rather than totals: shooting and foul-drawing for O-Eff, offensive rebound % and turnovers for O-Poss, block % and shooting fouls for D-Eff, defensive rebound % and steals for D-Poss. That prior has to earn trust too. With few possessions a player is assumed to be replacement level; the box-score prior counts about half by 1,000 possessions and about 80% by 2,000. On top of that, the more he plays, the more his own on/off results count. How hard players are pulled toward their prior starts from cross-validation (the strength that best predicts games the model hasn't seen) and is then set twice as firm. Players who share the floor can't be fully told apart by lineups, and a light pull hands a good team's margin to everyone on it; a firmer pull leans on what each player does himself.</p>
      <p><b>This season comes first.</b> NPV is a this-season impact stat: a player who is playing badly this season shows it, whatever his track record. Last season's possessions are also in the regressions, but each counts ${M.prev_weight} of one this season (a time-decay weighting like the one public RAPM models use). Their value is that last season's lineups had different teammates, which helps separate players who share the floor now. For a regular, this season is about 70% of the data by December and close to 90% by April.</p>
      <p><b>Players who are always on court together.</b> When a player spends most of his minutes alongside one stronger teammate, the data can't tell them apart, and whatever the pair does well together would otherwise be split between them. So the weaker player of the pair is pulled harder toward his own starting point: up to three times as hard for a player who is never on court without that teammate. The pair's extra goes to the stronger player. The pull is toward his own box score, never toward zero, so he keeps the credit he shows on his own.</p>
      <p><b>Spread.</b> The firmer pull keeps the order of players honest but squeezes everyone toward their starting point, so real differences look smaller than they are. Each side of each model is refitted at the plain cross-validated strength, the one that best predicts games the model hasn't seen, and regulars' ratings are widened to that fit's spread with a single multiplier around the average. The order of players within a factor doesn't change, the ratings stay in points per 100 possessions, and nothing is fitted to team net ratings.</p>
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
      <h2>Other details</h2>
      <ul>
        <li><b>Garbage time</b> (a margin over 20 points with 5 minutes or less left in the 4th quarter or overtime) is removed.</li>
        <li><b>Replacement level</b> is the average of this season's players with fewer than 400 possessions: ${sg(M.replacement)} per 100. "Over replacement" compares a player with that level instead of with average.</li>
        <li>Updated every day from ESPN's public play-by-play. Last update: ${esc(M.updated)} (Melbourne time).</li>
      </ul></div>`;
  }

  function banners() {
    return (M.warnings || []).map(w => `<div class="banner"><span class="ic">!</span><span>${esc(w)}</span></div>`).join("");
  }

  // ---------------- search
  const q = document.getElementById("q"), res = document.getElementById("results");
  q.addEventListener("input", () => {
    const s = q.value.trim().toLowerCase();
    if (s.length < 2) { res.innerHTML = ""; res.style.display = "none"; return; }
    const norm = x => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const hitsT = D.teams.filter(t => norm(t.city + " " + t.name + " " + t.tm).includes(s)).slice(0, 4)
      .map(t => `<a role="option" href="#/team/${t.tm}">${esc(t.city)} ${esc(t.name)} <span class="muted small">Team</span></a>`);
    const hitsP = D.players.filter(p => norm(p.name).includes(s)).sort((a, b) => b.poss - a.poss).slice(0, 8)
      .map(p => `<a role="option" href="#/player/${p.id}">${esc(p.name)} <span class="muted small">${p.tm} · ${sg(p.npv)}</span></a>`);
    res.innerHTML = hitsT.concat(hitsP).join("") || `<div class="muted small" style="padding:8px 12px">No matches</div>`;
    res.style.display = "block";
  });
  res.addEventListener("click", () => { q.value = ""; res.innerHTML = ""; res.style.display = "none"; });
  document.addEventListener("click", e => { if (!e.target.closest(".search")) res.style.display = "none"; });

  // ---------------- router
  function route() {
    const h = location.hash.replace(/^#\/?/, "") || "players";
    const [page, arg] = h.split("/");
    const nav = page === "player" ? "players" : page === "team" ? "teams" : page;
    document.querySelectorAll("[data-route]").forEach(a => a.setAttribute("aria-current", a.dataset.route === nav ? "page" : "false"));
    if (page === "player") renderPlayer(arg);
    else if (page === "team") renderTeam(arg);
    else if (page === "teams") renderTeams();
    else if (page === "about") renderAbout();
    else renderPlayers();
    res.style.display = "none"; q.value = "";
    window.scrollTo(0, 0);
  }
  document.getElementById("foot-updated").textContent = `Updated ${M.updated} (Melbourne time), through games of ${M.through}.`;
  window.addEventListener("hashchange", route);
  route();
})();
