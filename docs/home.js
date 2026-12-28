// home.js: the home page. The opening draws one line, every player falls onto it as a mark, a marker runs from worst to best, then the line sinks
// and the name and number grow into the page. Resting on a menu rearranges the marks into that page's picture; every mark opens a profile.
// The opening plays whenever someone arrives at the home page from elsewhere, not on a refresh or going back (index.html decides: data-in on <html>). Runs after data.js and before app.js, which calls NPVhome(...) to show it.
(() => {
  const D = window.NPV, root = document.documentElement; if (!D) return;
  const wait = ms => new Promise(r => setTimeout(r, ms)), calm = matchMedia("(prefers-reduced-motion: reduce)"), phone = matchMedia("(max-width: 760px)");
  const cl = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), out = (x, k = 4) => 1 - Math.pow(1 - cl(x), k), io3 = x => (x = cl(x)) < .5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2, soft = x => (x = cl(x), x * x * (3 - 2 * x)), mix = (a, b, k) => a + (b - a) * k;
  const fmt = (v, d = 1) => (Math.abs(v).toFixed(d) == 0 ? "" : v > 0 ? "+" : "\u2212") + Math.abs(v).toFixed(d), esc = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
  const big = v => fmt(v).replace(/^\D/, s => `<i class="sg">${s}</i>`);   // a big number, with room between the sign and the first digit
  let opened = () => {}; if (root.dataset.in) window.NPVopen = new Promise(r => { opened = r; });   // app.js holds its background downloads until the opening is done

  const P = D.players.filter(p => p.poss >= 250).sort((a, b) => a.npv - b.npv), N = P.length, LO = P[0].npv, HI = P[N - 1].npv, team = Object.fromEntries(D.teams.map(t => [t.tm, t]));
  const OO = window.NPVOO || {}, net = t => t.oe + t.op + t.de + t.dp, at = (v, x0, x1) => x0 + (v - LO) / (HI - LO) * (x1 - x0);
  const maxP = Math.max(...P.map(p => p.poss)), size = P.map(p => .3 + .7 * Math.sqrt(p.poss / maxP)), seed = P.map((_, i) => (i * 7919 % 997) / 997);
  const SCALE = [-8, -4, 0, 4, 8, 12, 16].filter(v => v >= LO && v <= HI), hasTeams = D.teams.every(t => t.oe != null);
  const SAY = { players: `All ${N} players this season, worst to best. Longer marks have played more.`, peak: "Loading every season since 1996–97.", teams: "Each team’s players, gathered. The higher the group, the better the net rating.", onoff: "The team’s net rating with each player on the floor, minus its net rating with him off it. Lowest to highest.", query: "Every dot is a player. Choose what goes up and across, or set limits on any stat." };
  // on/off: his team's net rating with him on, with him off, and the gap between them, the numbers the On/Off page shows when only he is picked (onoff/home.js, made by R/17_onoff.R)
  const oo = P.map(p => { const v = (OO[p.id] || {})[p.pt || p.tm]; return v ? { on: v[0] - v[1], off: v[2] - v[3], d: v[0] - v[1] - v[2] + v[3] } : null; }), ooTurn = P.map((_, i) => i).filter(i => oo[i]).sort((a, b) => oo[a].d - oo[b].d), M = ooTurn.length, ooSeat = P.map((_, i) => Math.floor(i / N * M)); ooTurn.forEach((i, k) => { ooSeat[i] = k; });
  const MENU = [["players", "Players"], ["peak", "Peak"], ["playoffs", "Playoffs"], ["teams", "Teams"], ["onoff", "On/Off"], ["query", "Query"]].filter(m => m[0] === "teams" ? hasTeams : m[0] !== "onoff" || M);
  const order = hasTeams ? [...D.teams].sort((a, b) => net(a) - net(b)) : [], slot = {}; order.forEach(t => { const s = P.filter(p => p.tm === t.tm); s.forEach(p => { slot[p.id] = [t, s.indexOf(p), s.length]; }); });
  const topNet = Math.max(...order.map(t => Math.abs(net(t))));
  // the Query picture: what can go up and across, and each player's number
  const BOX = { min: 1, pts: 1, reb: 1 }, AX = Object.entries({ npv: "NPV", off: "Offence", def: "Defence", usg: "Usage", ts: "True shooting", pts: "Points", reb: "Rebounds", ast: "AST%", tpar: "3PA rate", orb: "OREB%", drb: "DREB%", stl: "STL%", blk: "BLK%", tov: "TOV%", min: "Minutes" }), AXN = Object.fromEntries(AX), RATED = ["npv", "off", "def"];
  const stat = (p, k) => k in BOX ? (p.box ? p.box[k] : null) : k === "npv" ? p.npv : k === "off" ? p.oe + p.op : k === "def" ? p.de + p.dp : p.st && p.st[k] != null ? p.st[k] : null, pct = k => k in BOX || RATED.includes(k) ? "" : "%", said = (k, v) => v == null ? "\u2013" : RATED.includes(k) ? fmt(v) : `${(+v).toFixed(1)}${pct(k)}`;
  const long = Math.max(...P.map(p => p.g || 0)), often = P.map(p => (p.g || 0) >= long * .3 && (stat(p, "min") || 0) >= 12);
  const keep = { state: "players", cur: N - 1, ax: ["usg", "npv"] };   // where he left it, for when he comes back

  // app: the element to fill. api: pic(player, width) -> [address, style], none(player) -> initials, logo(team), team(player) -> its name that year, bests() -> each player's best finished season (null until load() is done)
  window.NPVhome = (app, api) => {
    app.innerHTML = `<div class="home wait"><canvas aria-hidden="true"></canvas><div class="h-who" aria-hidden="true"><span class="n"></span><span class="v"></span></div>
      <h1 class="h-sr">NPV: how many points every NBA player adds</h1><nav class="h-menus" aria-label="Pages">${MENU.map(([k, t]) => `<a href="#/${k}" data-k="${k}">${t}</a>`).join("")}<i></i></nav>
      <a class="h-hero"><span class="h-row"><span class="h-pic"></span><span class="h-num"><span></span></span></span><span class="h-name"><span></span></span><span class="h-meta"></span></a>
      <div class="h-codes"></div><div class="h-ax">${[["Up", 1], ["Across", 0]].map(([l, i]) => `<label data-a="${i}"><span class="h-sr">${l}</span><select>${AX.map(([k, n]) => `<option value="${k}"${keep.ax[i] === k ? " selected" : ""}>${n}</option>`).join("")}</select></label>`).join("")}</div><p class="h-note"><span></span> <a></a></p></div>`;
    const el = app.firstElementChild, $ = s => el.querySelector(s), cv = $("canvas"), x = cv.getContext("2d"), who = $(".h-who"), num = $(".h-num span"), nam = $(".h-name span"), pic = $(".h-pic"), meta = $(".h-meta"), hero = $(".h-hero"), codes = $(".h-codes"), menu = [...el.querySelectorAll(".h-menus a")], tick = $(".h-menus i"), cap = $(".h-note span"), open = $(".h-note a");
    const ac = new AbortController(), on = (t, e, f, o = {}) => t.addEventListener(e, f, { signal: ac.signal, ...o }), dead = () => ac.signal.aborted || !el.isConnected;
    let W, H, dpr, col, ph, pics, { state, cur } = keep, ready = false, group = null, hot = null, late = 0; if (!MENU.some(m => m[0] === state) || state === "playoffs" && !(api.post() && api.bests())) state = "players"; if (cur >= N && !api.bests()) cur = N - 1;

    const colours = () => { const g = getComputedStyle(root), v = k => g.getPropertyValue(k).trim(); col = { bg: v("--bg"), ink: v("--ink"), ink2: v("--ink-2"), line: v("--line"), blue: "#1490e0" }; };
    const fit = () => { W = el.clientWidth; H = el.clientHeight; ph = phone.matches; dpr = Math.min(devicePixelRatio || 1, 2); cv.width = W * dpr; cv.height = H * dpr; colours(); };

    // ---- the player (or team) on show
    const season = y => `${y - 1}–${String(y).slice(2)}`;
    // Peak shows the best players since 1996-97 (the seasons with real NPV, no estimates) instead of this season's: everyone who has had a +1.5 season. A player who is in both keeps his mark, and the marks left over fold away into the line.
    // If there are more of them than players this season, extra marks (numbers N and up) rise from the line, only here
    let A = null, turn = null, seat = null, C = 0, Q = N;   // mark -> all-time player; the marks on show from lowest to highest; mark -> place in that order; how many are on show; how many marks there are
    function allTime() { const b = api.bests(), n = b && b.filter(p => p.npv >= 1.5).length; if (!b || A && C === n) return !!A; PO = null; C = n; Q = Math.max(N, C); const T = [...b].sort((a, c) => c.npv - a.npv).slice(0, C).reverse(), own = new Map(P.map((p, i) => [p.id, i])), used = new Set(); turn = Array(C);
      T.forEach((p, k) => { const i = own.get(p.id); if (i != null) { turn[k] = i; used.add(i); } }); seat = Array.from({ length: Q }, (_, i) => Math.floor((i < N ? i / N : (i - N) / (Q - N)) * C));
      T.forEach((p, k) => { if (turn[k] == null) { let i = Math.round((k + .5) / C * N), d = 0; while (used.has(i) || i < 0 || i >= Q) { d = d > 0 ? -d : 1 - d; i = Math.round((k + .5) / C * N) + d; } turn[k] = i; used.add(i); } seat[turn[k]] = k; });
      A = seat.map(k => T[k]); SAY.peak = `All ${C} players with a season of +1.5 or better since ${api.since}, each in his best one.`; return true; }
    // he stays on show from picture to picture. On Peak, someone below the +1.5 players is a guest: his own best season, marked left of everyone
    // Playoffs: every career of 60+ playoff games is a dot. Someone who also plays this season keeps his own mark; the spare marks fold into the line
    let PO = null, G3 = null; function post() {
      const d = api.post(); if (!d || !A) return null; if (PO) return PO;
      let L = d.careers.filter(p => p.g >= 60).sort((a, b) => a.npv - b.npv);
      L = L.slice(-Q); const n = L.length, own = new Map(P.map((p, i) => [p.id, i])), used = new Set(), turn = Array(n), seat = Array.from({ length: Q }, (_, i) => Math.min(n - 1, Math.floor(i / Q * n)));
      L.map((p, k) => k).sort((a, b) => L[b].npv - L[a].npv).forEach(k => { const i = own.get(L[k].id); if (i != null && !used.has(i)) { turn[k] = i; used.add(i); } });
      // marks of players who aren't in the picture are used last, so whoever is on show keeps his
      const free = []; for (let i = 0; i < Q; i++) if (!used.has(i)) free.push(i); free.sort((a, b) => (a === cur) - (b === cur)); let j = 0; const spare = free.slice(0, n - used.size).sort((a, b) => a - b);
      L.forEach((p, k) => { if (turn[k] == null) turn[k] = spare[j++]; }); turn.forEach((i, k) => { seat[i] = k; });
      return PO = { L, turn, seat, n, live: new Set(turn) }; }
    // the mark for a player in the Playoffs picture: his own, any of his, or null
    const seatOf = id => { const o = P.findIndex(p => p.id === id); if (o >= 0 && PO.live.has(o) && PO.L[PO.seat[o]].id === id) return o; const k = PO.L.reduce((b, p, k) => p.id === id && (b < 0 || p.npv > PO.L[b].npv) ? k : b, -1); return k < 0 ? null : PO.turn[k]; };   // his best one
    let guest = keep.guest, mine = null; const visiting = () => state === "peak" && !!A && !!guest && cur < N && A[cur].id !== P[cur].id, bestOf = p => (mine || (mine = new Map((api.bests() || []).map(b => [b.id, b])))).get(p.id), rts = p => p.st && p.st.ts != null ? +(p.st.ts - api.lg).toFixed(1) : null;
    const lost = () => state === "peak" ? visiting() && !bestOf(P[cur]) : state === "onoff" ? !oo[cur] : state === "query" ? !!pics && !pics.query.t[cur].o : false;   // this picture has no mark for him
    const who1 = i => state === "playoffs" && PO ? PO.L[PO.seat[i]] : state === "peak" && A ? i === cur && visiting() ? bestOf(P[i]) || P[i] : A[i] : P[i], sorted = () => state === "playoffs" && PO ? [PO.seat, PO.turn, PO.n] : state === "peak" && A ? [seat, turn, C] : state === "onoff" && M ? [ooSeat, ooTurn, M] : null, place = i => { const s = sorted(); return s ? s[0][i] : i; }, markAt = k => { const s = sorted(); return s ? s[1][k] : k; }, count = () => { const s = sorted(); return s ? s[2] : N; };
    const worth = i => state === "playoffs" && PO ? who1(i).npv : state === "onoff" ? oo[i] && oo[i].d : state === "query" ? rts(P[i]) : state === "peak" && lost() ? null : who1(i).npv;   // the big number
    // photos are fetched ahead of the pointer, the players nearest him first: a light copy that is clear at this size for most of the picture, and the full one for those right beside him
    const MID = 260, sharp = window.NPVhome.sharp || (window.NPVhome.sharp = new Map()), have = u => { const m = sharp.get(u); return !!m && m.complete && m.naturalWidth > 0; }, grab = u => { let m = sharp.get(u); if (!m) { m = new Image(); m.src = u; sharp.set(u, m); } return m; };
    let line = [], busy = 0, ahead = 0; const pump = () => { while (busy < 12 && line.length && !dead()) { const u = line.shift(); if (sharp.has(u)) continue; busy++; const m = grab(u), next = () => { busy--; pump(); }; m.addEventListener("load", next, { once: true }); m.addEventListener("error", next, { once: true }); } };
    const near = i => { const k = place(i), us = [], add = (n, w) => { for (let d = 1; d <= n; d++) for (const q of [k - d, k + d]) { const p = who1(markAt(q)), u = p && api.pic(p, w)[0]; if (u && !sharp.has(u)) us.push(u); } }, slow = api.thrifty();
      add(slow ? 2 : ph ? 25 : state === "peak" ? C : 100, MID); line = us.splice(0); clearTimeout(ahead); if (root.dataset.in) return void (ahead = setTimeout(pump, 2600)); pump();
      if (!slow) ahead = setTimeout(() => { add(ph ? 1 : 3); line.unshift(...us.splice(0)); pump(); }, 350); };   // he has stopped here: the full photos beside him too
    function sub(p) {
      const t = team[p.tm], T = t ? `${t.city} ${t.name}` : p.tm, b = state === "peak" && p.y;
      if (state === "playoffs") { if (!PO) return "Loading the playoffs"; return `${p.g} playoff games, ${p.when}. No. ${1 + PO.L.filter(z => z.npv > p.npv).length} of ${PO.n}`; }
      const n = P.indexOf(p), q = state === "onoff" && oo[n]; if (state === "onoff" && !q) return `${T}. No On/Off number yet`; if (state === "peak" && !b && A) return `${T}. No finished season on Peak yet`;
      return q ? `Net rating ${fmt(q.on)} with him on, ${fmt(q.off)} with him off${ph ? "" : `. No. ${M - ooSeat[n]} of ${M}`}` : b ? `${api.team(p)}, ${season(p.y)}. No. ${visiting() ? 1 + api.bests().filter(z => z.npv > p.npv).length : C - seat[A.indexOf(p)]} since ${api.since}` : state === "query" && p.st ? `${AXN[keep.ax[0]]} ${said(keep.ax[0], stat(p, keep.ax[0]))}, ${AXN[keep.ax[1]]} ${said(keep.ax[1], stat(p, keep.ax[1]))}${lost() ? ". Too few minutes for the graph" : ""}` : state === "teams" && t ? `${T}, net rating ${fmt(net(t))}, No. ${order.length - order.indexOf(t)} of ${order.length}` : `${T}, ${p.pos}, No. ${N - P.indexOf(p)} of ${N}`;
    }
    const link = p => `#/player/${p.id}${p.y && !p.career ? "/" + p.y : ""}`;
    function show(i) {
      const p = who1(i), [u, s] = api.pic(p, 144); cur = keep.cur = i; keep.pid = p.id; num.innerHTML = (worth(i) == null ? "\u2013" : big(worth(i))) + (state === "query" ? "<small>rTS</small>" : ""); nam.textContent = p.name; meta.textContent = sub(p); hero.href = link(p);
      const [b] = api.pic(p), [m] = api.pic(p, MID), at0 = !u ? "" : have(b) ? b : have(m) ? m : u; clearTimeout(late);
      pic.dataset.id = p.id; pic.innerHTML = `<span class="h-face">${u ? `<img alt="" decoding="sync" src="${at0}" style="${s}">` : api.none(p)}</span>`; near(i); if (!u || at0 === b) return;
      const box = pic.firstChild, im = box.firstChild; im.onerror = () => { box.innerHTML = api.none(p); };
      // whichever clearer copy arrives first goes on top; the full one always wins
      let full = false; const put = v => () => { if (cur !== i || !box.isConnected || !im.isConnected || full) return; full = v === b; const n = new Image(); n.alt = ""; n.decoding = "sync"; n.style.cssText = s; n.src = v; box.append(n); }, get = v => have(v) ? put(v)() : grab(v).addEventListener("load", put(v), { once: true });
      if (at0 !== m) get(m); late = setTimeout(() => get(b), have(m) ? 120 : 60);
    }
    // a team's own colour, made lighter or darker only as far as it needs to be readable on the page
    const vivid = c => { const m = Math.max(...c); return m && m < 125 && m - Math.min(...c) > 25 ? c.map(v => Math.min(255, v * 125 / m)) : c; };   // a navy so dark it reads as black is brightened, keeping its hue
    const lum = c => c.map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((a, v, i) => a + v * [.2126, .7152, .0722][i], 0), teamInk = tm => { const dark = root.dataset.theme === "dark", h = team[tm].color, c = vivid([1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))), bg = dark ? .004 : .91, to = dark ? 255 : 0;
      for (let k = 0; ; k += .05) { const q = c.map(v => Math.round(mix(v, to, k))), l = lum(q); if (k >= 1 || (Math.max(l, bg) + .05) / (Math.min(l, bg) + .05) >= 4.6) return `rgb(${q})`; } };
    const paint = () => codes.querySelectorAll("a").forEach(a => { a.style.color = teamInk(a.dataset.t); });
    function showTeam(t) { clearTimeout(late); num.innerHTML = big(net(t)); nam.textContent = `${t.city} ${t.name}`; hero.href = `#/team/${t.tm}`; meta.textContent = `Net rating. Won ${t.w}, lost ${t.l}`; delete pic.dataset.id; pic.innerHTML = `<img class="h-logo" alt="" src="${api.logo(t.tm)}">`; }

    // ---- places. Every mark: x, y = where it crosses the line; r = its lean; u, d = length above and below; o = opacity; gu, gd = gap from the line; c = 1 for a dot
    const heroEnd = () => hero.offsetTop + hero.offsetHeight, homeHalf = () => ph ? 48 : Math.min(66, H * .09) * 1.06, homeY = () => Math.round(ph ? (heroEnd() + 22 + H - 96) / 2 - 6 : H * .745) + .5;
    const mark = f => P.map((p, i) => ({ x: 0, y: 0, r: 0, u: 0, d: 0, o: .5, gu: 0, gd: 0, w: 1, c: 0, ...f(p, i) })), host = i => Math.floor((i - N) / Math.max(1, Q - N) * N);   // host: the mark an extra one hides behind
    const more = (T, f) => { for (let i = N; i < Q; i++) T.push(f ? { ...T[0], ...f(null, i) } : { ...T[host(i)], u: 0, d: 0, o: 0 }); return T; };
    const level = () => { const x0 = ph ? 20 : 64, y = homeY(), h = homeHalf(); return mark((p, i) => ({ x: at(p.npv, x0, W - x0), y, u: h * size[i], d: h * size[i] })); };
    let G;
    const spread = (x0, x1, n, w = 1) => i => w < 1 ? x0 + i * (x1 - x0) / (n - 1) : Math.round((x0 + i * (x1 - x0) / (n - 1)) * dpr) / dpr + (w === 1 ? .5 : 0), thin = (x0, x1, n) => Math.min(1, (x1 - x0) / (n - 1));   // n marks from one side to the other, each on a whole pixel. On a phone they are narrower than a pixel and touch
    function skyline() {
      const x0 = ph ? 20 : 64, x1 = W - x0, y = Math.round(G.bot) + .5, all = allTime(), n = all ? C : N, w = all && !ph && (x1 - x0) / (n - 1) >= 5 ? 2 : thin(x0, x1, n), ex = spread(x0, x1, n, w), k = (G.bot - G.top) / (all ? A[turn[C - 1]].npv : HI - LO + .4);
      const g = visiting(); if (g && turn[seat[cur]] === cur) { const j = seat.findIndex((q, i) => q === seat[cur] && i !== cur); if (j >= 0) turn[seat[cur]] = j; }   // he has left the row, so a spare mark takes over there
      if (all && state === "peak" && !g && turn[seat[cur]] !== cur) turn[seat[cur]] = cur;   // the player on show keeps the blue mark
      const f = (p, i) => !all ? { x: ex(i), y, o: .5, u: (p.npv - LO + .4) * k } : g && i === cur ? { x: x0 - (ph ? 10 : 18), y, w, o: .5, u: lost() ? 0 : Math.max(5, who1(i).npv * k) } : { x: ex(seat[i]), y, w, o: turn[seat[i]] === i ? .5 : 0, u: turn[seat[i]] === i ? A[i].npv * k : 0 }; pics.peak = { y, t: more(mark(f), f) };
    }
    function build() {
      const fold = () => { for (const k in pics) if (k !== "peak" && k !== "playoffs") more(pics[k].t); };
      const x0 = ph ? 20 : 64, x1 = W - x0, top = ph ? heroEnd() + 22 : Math.max(H * .585, heroEnd() + 24, menu[0].parentNode.offsetTop + menu[0].parentNode.offsetHeight + 28), bot = H - (ph ? 96 : 104), wo = thin(x0, x1, Math.max(2, M)), ex = spread(x0, x1, Math.max(2, M), wo), o = ph ? .42 : .6;
      G = { top, bot, y2: null }; pics = { players: { t: level(), y: homeY() } };
      skyline();
      { const hi = M ? Math.max(1, oo[ooTurn[M - 1]].d) : 1, lo = M ? Math.min(-1, oo[ooTurn[0]].d) : -1, k = (bot - top) / (hi - lo), y = Math.round(top + hi * k) + .5; pics.onoff = { y, t: mark((p, i) => ({ x: ex(ooSeat[i]), y, w: wo, o: oo[i] ? o : 0, u: oo[i] ? Math.max(0, oo[i].d) * k : 0, d: oo[i] ? Math.max(0, -oo[i].d) * k : 0 })) }; }
      query(); playoffs();
      if (!hasTeams) return fold();
      const per = ph ? 15 : 30, step = (x1 - x0) / per, lh = (bot - top) / (ph ? 2 : 1), half = ph ? Math.min(26, lh * .22) : Math.min(50, lh * .2), code = ph ? 24 : 0, rise = Math.max(4, (lh - code) / 2 - half - 4), gp = ph ? 1.2 : Math.min(2.5, Math.floor(step / 17 * 2) / 2 || 1), spot = {};
      order.forEach((t, j) => { const ln = ph && j < 15 ? 1 : 0, y0 = Math.round(top + lh * ln + (lh - code) / 2) + .5; spot[t.tm] = { x: x0 + step * (j % per + .5), y0, y: y0 - net(t) / topNet * rise, cy: top + lh * (ln + 1) - (ph ? 24 : -2) }; });
      if (ph) G.y2 = spot[order[0].tm].y0;
      pics.teams = { y: spot[order[29].tm].y0, t: mark((p, i) => { const [t, j, n] = slot[p.id] || [order[0], 0, 1], q = spot[t.tm]; return { x: Math.round(q.x - (n - 1) * gp / 2) + .5 + j * gp, y: q.y, u: half * size[i], d: half * size[i], o: .62 }; }) };
      codes.innerHTML = [...order].reverse().map(t => `<a href="#/team/${t.tm}" data-t="${t.tm}" aria-label="${esc(t.city + " " + t.name)}" style="left:${spot[t.tm].x - step / 2}px;width:${step}px;top:${spot[t.tm].cy}px">${t.tm}</a>`).join(""); paint(); fold();
    }

    // Playoffs: how good he was across, games played up. Dots that would touch are nudged apart
    const DOT = () => ph ? 1.5 : 2;
    function apart(Z, l, r, t, b) { const gap = DOT() * 2 + 1, n = Z.length; Z.forEach(p => { p.x = p.ax; p.y = p.ay; });
      for (let a = 0; a < 80; a++) { Z.sort((p, q) => p.x - q.x); let hit = false; for (let i = 0; i < n; i++) for (let j = i + 1; j < n && Z[j].x - Z[i].x < gap; j++) { const p = Z[i], q = Z[j], dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy); if (d >= gap - .05) continue; hit = true; const m = (gap - d) / 2, ux = d ? dx / d : 1, uy = d ? dy / d : 0; p.x -= ux * m; q.x += ux * m; p.y -= uy * m; q.y += uy * m; }
        for (const p of Z) { if (a < 60) { p.x += (p.ax - p.x) * .05; p.y += (p.ay - p.y) * .05; } p.x = cl(p.x, l, r); p.y = cl(p.y, t, b); } if (!hit) break; } }
    function playoffs() {
      const x0 = ph ? 20 : 64, x1 = W - x0, bot = Math.round(G.bot) + .5, top = G.top, po = post(); G3 = null;
      if (!po) { const w = thin(x0, x1, N), ex = spread(x0, x1, N, w); pics.playoffs = { y: bot, t: more(mark((p, i) => ({ x: ex(i), y: bot, w, u: (p.npv - LO + .4) * (bot - top) / (HI - LO + .4) }))) }; SAY.playoffs = "Loading the playoffs."; return; }
      const { L, n } = po, put = Array(n), lab = [], lines = [], names = [], hi = Math.max(...L.map(p => p.npv)), lo = Math.min(...L.map(p => p.npv)), last = p => { const q = p.name.split(" "); return q.slice(1).join(" ") || p.name; };
      const l = x0 + (ph ? 26 : 44), g0 = 60, g1 = Math.max(...L.map(p => p.g)), h = DOT(), run = [60, 100, 150, 200, 250, 300].filter(q => q <= g1), pts = []; for (let q = Math.ceil(lo / 2) * 2; q <= hi; q += 2) pts.push(q);
      const part = q => (q - g0) / (g1 - g0), good = q => (q - lo) / (hi - lo), sx = q => l + 8 + q * (x1 - l - 16 - (ph ? 0 : 40)), sy = q => bot - 14 - q * (bot - top - 22), Z = L.map((p, k) => ({ k, ax: sx(good(p.npv)), ay: sy(part(p.g)) })); apart(Z, l + 3, x1 - 3, top + h, bot - h - 3);
      Z.forEach(p => { put[p.k] = { x: p.x, y: p.y, r: 0, u: h, d: h, o: .75, gu: 0, gd: 0, w: h * 2, c: 1 }; });
      const plus = q => q ? fmt(q, 0) : "0", up = (y, t) => { lines.push([l, Math.round(y) + .5, x1]); lab.push([l - 10, y + 4, t, "right"]); }, along = (p, t) => lab.push([p, bot + 20, t]);
      run.forEach(q => up(sy(part(q)), String(q))); pts.forEach(q => along(sx(good(q)), plus(q)));
      // names for the players who stand out, only where there is room
      x.font = FONT; const far = k => (L[k].g - 60) / 80 + Math.abs(L[k].npv - .5) / 1.8, side = n => [[8, 4], [-8 - n, 4], [-n / 2, -10], [-n / 2, 19]];
      for (const k of L.map((p, k) => k).sort((a, b) => far(b) - far(a)).slice(0, 70)) { if (names.length >= (ph ? 7 : 20)) break; const t = last(L[k]), m = x.measureText(t).width, z = put[k];
        for (const [dx, dy] of side(m)) { const a = z.x + dx, b = z.y + dy; if (a < l || a + m > W - 8 || b < top - 8 || b > bot - 4) continue; if (names.some(q => a < q.x + q.w + 8 && a + m + 8 > q.x && Math.abs(q.y - b) < 16) || put.some((q, j) => j !== k && q.x > a - 5 && q.x < a + m + 5 && q.y > b - 14 && q.y < b + 5)) continue; names.push({ i: po.turn[k], t, x: a, y: b, w: m, dx, dy }); break; } }
      SAY.playoffs = `${n} careers of 60+ playoff games since 1997: how good he was across, how many he played up.`;
      const T = Array.from({ length: Q }, (_, i) => ({ ...put[po.seat[i]], o: 0 })); po.turn.forEach((i, k) => { T[i] = put[k]; }); pics.playoffs = { y: bot, t: T }; G3 = { lab, lines, names };
    }
    function under(a) { const g = G3; if (!g) return; x.globalAlpha = a; x.textBaseline = "alphabetic"; x.fillStyle = col.line; for (const [l, y, r] of g.lines) x.fillRect(l, y - .5, r - l, 1); x.fillStyle = col.ink2; for (const [p, y, t, al] of g.lab) { x.textAlign = al || "center"; x.fillText(t, p, y); } x.globalAlpha = 1; }
    function over(a) { if (!G3) return; x.globalAlpha = a; x.textAlign = "left"; x.textBaseline = "alphabetic"; x.fillStyle = col.ink; for (const n of G3.names) x.fillText(n.t, S[n.i].x + n.dx, S[n.i].y + n.dy); x.globalAlpha = 1; }
    // arriving at Playoffs: stay with the player on show if he is in it
    function sit(id) { if (!post()) return; const i = seatOf(id), own = P.findIndex(p => p.id === id); keep.back = i == null && own >= 0 ? own : null; cur = i != null ? i : PO.turn[PO.L.reduce((a, p, k) => p.npv > PO.L[a].npv ? k : a, 0)]; }

    // Query: each player where his two numbers put him, on a true scale. Dots that would touch are nudged apart, so nobody sits on anybody
    let G2;
    function query() {
      const [kx, ky] = keep.ax, bot = G.bot - (ph ? 24 : 0), top = G.top + (ph ? 30 : 22), L = ph ? 52 : 112, R = W - (ph ? 20 : 64), X = P.map(p => stat(p, kx)), Y = P.map(p => stat(p, ky)), use = P.map((_, i) => i).filter(i => often[i] && X[i] != null && Y[i] != null), end = xs => { const a = Math.min(...xs), b = Math.max(...xs), m = (b - a) * .03 || 1; return [a - m, b + m]; }, [x0, x1] = end(use.map(i => X[i])), [y0, y1] = end(use.map(i => Y[i]));
      const h = DOT(), sx = v => L + 6 + (v - x0) / (x1 - x0) * (R - L - 12), sy = v => bot - 14 - (v - y0) / (y1 - y0) * (bot - top - 28), Z = use.map(i => ({ i, h, ax: sx(X[i]), ay: sy(Y[i]) })); apart(Z, L + 3, R - 3, top + h, bot - h - 3);
      const T = mark(() => ({ x: L, y: bot, o: 0 })), ticks = (a, b, n) => { const s = [1, 2, 5, 10, 20].find(s => (b - a) / s <= n) || 50, o = []; for (let v = Math.ceil(a / s) * s; v <= b; v += s) o.push(v); return o; }, word = (k, v) => (RATED.includes(k) && v ? fmt(v, 0) : v) + pct(k); Z.forEach(p => { T[p.i] = { ...T[p.i], x: p.x, y: p.y, u: h, d: h, w: h * 2, c: 1, o: .75 }; });
      pics.query = { y: bot + .5, t: T };
      // names for the players furthest from the crowd, only where there is room
      const med = xs => xs.slice().sort((a, b) => a - b)[xs.length >> 1], cx = med(Z.map(p => p.x)), cy = med(Z.map(p => p.y)), names = []; x.font = FONT;
      for (const p of Z.slice().sort((a, b) => Math.hypot((b.x - cx) / (R - L), (b.y - cy) / (bot - top)) - Math.hypot((a.x - cx) / (R - L), (a.y - cy) / (bot - top))).slice(0, 50)) { if (names.length >= (ph ? 6 : 16)) break; const n = P[p.i].name.split(" ").slice(1).join(" ") || P[p.i].name, w = x.measureText(n).width;
        for (const [dx, dy] of [[8, 4], [-8 - w, 4], [-w / 2, -10], [-w / 2, 19]]) { const l = p.x + dx, y = p.y + dy; if (l < L || l + w > R + (ph ? 14 : 40) || y < top - 2 || y > bot - 4) continue; if (names.some(q => l < q.x + q.w + 8 && l + w + 8 > q.x && Math.abs(q.y - y) < 16) || Z.some(q => q !== p && q.x > l - 4 && q.x < l + w + 4 && q.y + q.h > y - 13 && q.y - q.h < y + 4)) continue; names.push({ i: p.i, n, x: l, y, w, dx, dy }); break; } }
      G2 = { L, R, top, bot, xs: ticks(x0, x1, ph ? 4 : 7).map(v => [sx(v), word(kx, v)]), ys: ticks(y0, y1, 5).map(v => [Math.round(sy(v)) + .5, word(ky, v)]).filter(v => v[0] < bot - 8), names };
      const a = $(".h-ax"); a.children[0].style.cssText = `left:${ph ? 16 : 60}px;top:${top - (ph ? 36 : 38)}px`; a.children[1].style.cssText = `right:${ph ? 16 : 60}px;top:${bot + 24}px`;
    }
    function axes(a) { const g = G2; x.globalAlpha = a; x.textBaseline = "alphabetic"; x.textAlign = "right"; for (const [y, t] of g.ys) { x.fillStyle = col.line; x.fillRect(g.L, y - .5, g.R - g.L, 1); x.fillStyle = col.ink2; x.fillText(t, g.L - 10, y + 4); } x.textAlign = "center"; x.fillStyle = col.ink2; for (const [p, t] of g.xs) x.fillText(t, p, g.bot + 20); x.globalAlpha = 1; }
    function called(a) { x.globalAlpha = a; x.textAlign = "left"; x.textBaseline = "alphabetic"; x.fillStyle = col.ink; for (const n of G2.names) x.fillText(n.n, S[n.i].x + n.dx, S[n.i].y + n.dy); x.globalAlpha = 1; }

    // ---- drawing
    const FONT = '500 13px "Hanken Grotesk", "Helvetica Neue", Arial, sans-serif', clear = () => { x.setTransform(dpr, 0, 0, dpr, 0, 0); x.globalAlpha = 1; x.clearRect(0, 0, W, H); x.font = FONT; };
    const label = v => v ? fmt(v, 0) : "0";
    const scale = (a, b, y) => { x.textAlign = "center"; x.textBaseline = "alphabetic"; for (const v of SCALE) { const p = at(v, a, b); x.fillStyle = v ? col.ink2 : col.ink; x.fillRect(p - .5, y + 12, 1, v ? 6 : 12); x.fillText(label(v), p, y + 40); } };
    let vis = new Float32Array(N).fill(1); const tmOf = i => i < N ? P[i].tm : "";
    function marks(T, swell) {
      const c = T[cur], own = group && teamInk(group); x.fillStyle = col.ink; for (let i = 0; i < T.length; i++) { if (i === cur && !group) continue; if (own) x.fillStyle = tmOf(i) === group ? own : col.ink; const t = T[i], n = swell ? Math.exp(-((t.x - c.x) ** 2 + (t.y - c.y) ** 2) / 500) * swell : 0, a = cl(mix(t.o, 1, n) * vis[i]);
        x.globalAlpha = a; const g = 1 + n, w = t.w; if (t.c > .02) { dot(t.x, t.y - t.u, w, t.u + t.d, t.c); continue; } if (Math.abs(t.r) > .001) { x.save(); x.translate(t.x, t.y); x.rotate(t.r); if (t.u) x.fillRect(-w / 2, -t.gu - t.u * g, w, t.u * g); if (t.d) x.fillRect(-w / 2, t.gd, w, t.d * g); x.restore(); } else { if (t.u) x.fillRect(t.x - w / 2, t.y - t.gu - t.u * g, w, t.u * g); if (t.d) x.fillRect(t.x - w / 2, t.y + t.gd, w, t.d * g); } }
      x.globalAlpha = 1;
    }
    const dot = (l, y, w, h, c) => { x.beginPath(); x.roundRect(l - w / 2, y, w, h, Math.min(w, h) / 2 * cl(c)); x.fill(); };
    function marker(t, mu, md, w = 4) { if (t.c > .02) { x.fillStyle = col.blue; return dot(t.x, t.y - mu, mix(w, ph ? 8 : 10, cl(t.c)), mu + md, t.c); } x.save(); x.translate(t.x, t.y); x.rotate(t.r); x.fillStyle = col.blue; x.fillRect(-w / 2, -t.gu - mu, w, mu); if (md) x.fillRect(-w / 2, t.gd, w, md); x.restore(); }

    // ---- movement: every mark is a spring, so changing your mind mid-flight bends its path. A change runs out from the word as a wave
    const F = ["x", "y", "r", "u", "d", "o", "gu", "gd", "w", "c"], K = F.length, w0 = 34, WAVE = 60;
    let S, pos, vel, goal, next, due, by, bv = 0, last = 0, running = false, two = 0, ax = 1, qa = 0, pa = 0, mk;
    const markLen = () => { const t = pics[state].t[cur], h = homeHalf() + 12; return state === "players" ? [h, h] : state === "teams" ? [t.u + 12, t.d + 12] : (state === "query" || state === "playoffs") && t.c ? (ph ? [4, 4] : [5, 5]) : [t.u, t.d]; };
    // the seasons arrived after the marks were set up: the extra ones join, folded in the line
    function grow() { const n = S.length; if (n >= Q) return; const T = pics[state].t, a = pos, b = vel; pos = new Float64Array(Q * K); vel = new Float64Array(Q * K); pos.set(a); vel.set(b); vis = new Float32Array(Q).fill(1); due = new Float64Array(Q);
      for (let i = n; i < Q; i++) { const q = { ...S[host(i)], u: 0, d: 0, o: 0 }; S.push(q); F.forEach((f, k) => { pos[i * K + k] = q[f]; }); goal.push(q); next.push(T[i]); } }
    function snap() { const T = pics[state]; pos = new Float64Array(Q * K); vel = new Float64Array(Q * K); due = new Float64Array(Q); if (vis.length < Q) vis = new Float32Array(Q).fill(1); T.t.forEach((t, i) => F.forEach((f, k) => { pos[i * K + k] = t[f]; })); goal = T.t.slice(); next = goal.slice(); S = T.t.map(t => ({ ...t })); by = T.y; bv = 0; mk = markLen(); ax = state === "players" ? 1 : 0; qa = state === "query" ? 1 : 0; pa = state === "playoffs" ? 1 : 0; two = state === "teams" && ph ? 1 : 0; step(last = performance.now()); run(); }
    function step(now) {
      const dt = Math.min(.05, Math.max(.001, (now - last) / 1000)), e = Math.exp(-w0 * dt); last = now; let busy = false;
      for (let i = 0; i < S.length; i++) {
        if (goal[i] !== next[i]) { if (now >= due[i]) goal[i] = next[i]; else busy = true; }
        const T = goal[i], q = S[i]; for (let k = 0; k < K; k++) { const j = i * K + k, to = T[F[k]], d = pos[j] - to, c = vel[j] + w0 * d; if (Math.abs(d) < .004 && Math.abs(vel[j]) < .06) { pos[j] = to; vel[j] = 0; } else { pos[j] = to + (d + c * dt) * e; vel[j] = (vel[j] - w0 * c * dt) * e; busy = true; } q[F[k]] = pos[j]; }
        if (q.u < 0) q.u = 0; if (q.d < 0) q.d = 0;
        const v = !group || tmOf(i) === group ? 1 : .12; if (Math.abs(vis[i] - v) > .01) { vis[i] += (v - vis[i]) * (1 - Math.exp(-dt * 34)); busy = true; } else vis[i] = v;
      }
      const g = pics[state].y, d = by - g, c = bv + w0 * d; by = g + (d + c * dt) * e; bv = (bv - w0 * c * dt) * e; if (Math.abs(d) > .02) busy = true; else by = g;
      const ease = (v, to, s) => { if (Math.abs(v - to) < .01) return to; busy = true; return v + (to - v) * (1 - Math.exp(-dt * s)); }, pl = state === "players" ? 1 : 0, tw = state === "teams" && ph ? 1 : 0, m = markLen();
      const qq = state === "query" ? 1 : 0; ax = ease(ax, pl, pl ? 26 : 60); qa = ease(qa, qq, qq ? 14 : 70); const pp = state === "playoffs" ? 1 : 0; pa = ease(pa, pp, pp ? 14 : 70); two = ease(two, tw, tw ? 26 : 60); mk = [ease(mk[0], m[0], 34), ease(mk[1], m[1], 34)];
      clear(); x.fillStyle = col.ink; x.fillRect(0, by - .5, W, 1); if (two && G.y2) { x.globalAlpha = two; x.fillRect(0, G.y2 - .5, W, 1); } if (ax) { x.globalAlpha = ax; scale(ph ? 20 : 64, W - (ph ? 20 : 64), homeY() + homeHalf()); }
      if (qa) axes(qa); if (pa) under(pa); marks(S, state === "players" ? .3 : 0); if (qa) called(qa); if (pa) over(pa); if (!group && !lost()) marker(S[cur], mk[0], mk[1]); return busy;
    }
    function run() { if (running) return; running = true; const t = performance.now(); last = t - 8; step(t);   // the first step is drawn at once, in the frame he pointed
      requestAnimationFrame(function go(now) { if (!dead() && step(Math.max(now, last))) requestAnimationFrame(go); else running = false; }); }
    function dress() { menu.forEach(m => { if (m.dataset.k === state) { open.textContent = `Open ${m.textContent}`; tick.style.transform = `translate(${m.offsetLeft}px, ${m.offsetTop}px)`; } }); el.style.setProperty("--fold", pics[state].y + "px"); cap.textContent = SAY[state]; open.href = `#/${state}`; codes.classList.toggle("on", state === "teams"); $(".h-ax").classList.toggle("on", state === "query"); }
    function become(k, a) {
      if (k === state || !ready) return; pick(null); if (state === "playoffs" && PO) { const id = who1(cur).id, o = keep.back ?? P.findIndex(p => p.id === id); if (o >= 0) cur = o; else cur = keep.own ?? host(cur); keep.back = null; state = "players"; }
      keep.state = k; if (state === "peak" && A && !visiting() && A[cur].id !== (P[cur] || {}).id) cur = keep.own ?? (cur < N ? cur : host(cur)); else keep.own = cur; guest = keep.guest = true; state = k;   // a retired player isn't in the other pictures: back to the last one who is
      if (k === "playoffs") { sit(P[cur] ? P[cur].id : 0); playoffs(); } if (k === "peak") skyline(); const now = performance.now(), b = el.getBoundingClientRect(), r = a.getBoundingClientRect(), ox = r.left - b.left + r.width / 2, oy = r.top - b.top; let far = 1; const d = S.map((_, i) => { const q = Math.hypot(pos[i * K] - ox, (pos[i * K + 1] - oy) * .4); far = Math.max(far, q); return q; });
      next = pics[k].t.slice(); for (let i = 0; i < S.length; i++) due[i] = now + (d[i] / far * .82 + seed[i % N] * .18) * WAVE; dress(); show(cur); calm.matches ? snap() : run();
    }

    // ---- pointing: anywhere in the band picks the nearest player, and the last one stays on show
    const spotOf = e => { if (!ready || e.target.closest("a, button, label")) return null; const r = cv.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top; if (state === "players" ? Math.abs(py - homeY()) > homeHalf() + 46 : py < G.top - 12 || py > G.bot + 22) return null;
      if (state === "playoffs") { if (!PO) return null; const T = pics.playoffs.t; let b = -1, m = 1e9; for (const i of PO.turn) { const t = T[i], c = Math.hypot(t.x - px, Math.max(0, t.y - t.u - py, py - t.y - t.d) * 1); if (c < m) { m = c; b = i; } } return b; }
      const T = pics[state].t, d = i => state === "query" ? (T[i].o ? Math.hypot(T[i].x - px, Math.max(0, Math.abs(T[i].y - py) - T[i].u)) : 1e6) : Math.abs(T[i].x - px) + (state === "teams" ? Math.max(0, Math.abs(T[i].y - py) - T[i].u) * (ph ? 1 : .05) : 0); let b = 0; for (let i = 1, n = state === "peak" ? T.length : N; i < n; i++) if (d(i) < d(b)) b = i; return visiting() && b === cur ? null : markAt(place(b)); };
    let since = 0, kept = null;   // when this player came up, and the last one he stopped to look at: { i, t: when he moved off him }
    function point(i, back) { if (state === "playoffs" && !back) keep.back = null; const g = visiting(), now = performance.now(); if (i === cur && !g) return; if (!g && !back) { if (now - since > 280) { kept = { i: cur, t: now }; const [a, b] = path[0] || [0, 0]; trip = { x: a, y: b, x0: a, y0: b, len: 0 }; } } since = now; guest = keep.guest = false; show(i); if (g) { skyline(); next = pics.peak.t.slice(); due.fill(now); } mk = markLen(); codes.querySelector(".hot")?.classList.remove("hot"); if (state === "teams") codes.querySelector(`[data-t="${P[i].tm}"]`)?.classList.add("hot"); run(); }
    function pick(t) { if (t === group) return; group = t; t ? showTeam(team[t]) : show(cur); if (ready) run(); }
    const go = i => { location.hash = link(who1(i)); };
    // on the way from a player to the menu, the players passed over are left alone. aim: has the pointer been heading there for the last tenth of a second (or straight up, off a row of marks)?
    // left: he has gone. If he went in one straight run from the player he had stopped on, go back to that one
    let held = false, still = 0, ax0 = 0, path = [], trip = null; const flat = () => state !== "teams" && state !== "query" && state !== "playoffs";
    function aim(e) { const x = e.clientX, y = e.clientY, t = e.timeStamp; path.push([x, y, t]); while (path.length > 2 && t - path[1][2] > 110) path.shift(); if (trip) { const d = Math.hypot(x - trip.x, y - trip.y); if (d >= 8) { trip.len += d; trip.x = x; trip.y = y; } }
      if (t - path[0][2] > 300) { path = [[x, y, t]]; return false; } const vx = x - path[0][0], vy = y - path[0][1]; if (vy > -3) return held && vy <= 0 && Math.abs(vx) < 4; if (flat() && -vy > Math.abs(vx)) return true; if (-vy < .14 * Math.abs(vx)) return false;
      const r = menu[0].parentNode.getBoundingClientRect(), x0 = r.left - 30, x1 = r.right + 40, y0 = r.top - 20, y1 = r.bottom + 30; if (y <= y1) return x >= x0 && x <= x1 || (x > x1) === (vx < 0); const at1 = x + vx * (y1 - y) / vy, at0 = x + vx * (y0 - y) / vy; return Math.max(at0, at1) >= x0 && Math.min(at0, at1) <= x1; }
    function left(e, h) { const k = kept, q = trip; kept = trip = null; if (!k || !q || k.i === cur || !h && performance.now() - since > 280 || performance.now() - k.t > 1600) return; if (q.len + Math.hypot(e.clientX - q.x, e.clientY - q.y) < 1.12 * Math.hypot(e.clientX - q.x0, e.clientY - q.y0) + 6) point(k.i, true); }
    let was = null, before = null, soon = 0, px = 0, py = 0, pt = 0;
    // a word answers at once, unless the pointer is only racing over it on its way to the marks
    const rest = (e, speed) => { const a = e.target; clearTimeout(soon); if (a.dataset.k === state) return; if (speed < .6) become(a.dataset.k, a); else soon = setTimeout(() => become(a.dataset.k, a), 32); };
    on(el, "pointermove", e => { if (!ready) return; if (e.pointerType === "mouse") { const dt = e.timeStamp - pt, v = dt > 0 && dt < 120 ? Math.hypot(e.clientX - px, e.clientY - py) / dt : 0; px = e.clientX; py = e.clientY; pt = e.timeStamp; if (e.target.dataset.k) rest(e, v); else clearTimeout(soon); }
      const i = spotOf(e); el.style.cursor = i == null ? "" : "pointer"; clearTimeout(still); if (e.pointerType !== "mouse") { held = false; if (i != null) point(i); return; }
      const to = aim(e); if (i == null) { const h = held; held = false; return left(e, h); }
      const h = held; held = i !== cur && to; if (held && !h && performance.now() - since > 280) kept = null;   // he had stopped on this one
      if (!held) { ax0 = e.clientX; return point(i); }
      if (flat() ? Math.abs(e.clientX - ax0) > 14 : true) still = setTimeout(() => { held = false; if (!dead()) { ax0 = e.clientX; point(i); } }, 140); });
    on(el, "pointerleave", () => clearTimeout(soon));
    on(el, "pointerdown", () => { was = cur; before = state; });
    on(el, "click", e => { if (!ready) return skip(); const i = held ? cur : spotOf(e); if (i == null) return; if (e.pointerType === "touch" && i !== was) return point(i); go(i); });
    el.querySelectorAll(".h-ax label").forEach(l => on(l.firstElementChild.nextElementSibling, "change", e => { keep.ax[+l.dataset.a] = e.target.value; query(); more(pics.query.t); if (state !== "query") return; next = pics.query.t.slice(); due.fill(performance.now()); show(cur); qa = 0; calm.matches ? snap() : run(); }));
    menu.forEach(a => { on(a, "focus", () => { if (a.matches(":focus-visible")) become(a.dataset.k, a); }); on(a, "click", e => { if (e.pointerType === "touch" && before !== a.dataset.k) { e.preventDefault(); become(a.dataset.k, a); } }); });   // touch: the first tap shows the picture, the second opens the page
    on(codes, "pointerover", e => { const a = e.target.closest("a"); if (a && e.pointerType === "mouse") pick(a.dataset.t); }); on(codes, "pointerout", e => { if (e.pointerType === "mouse") pick(null); });
    on(codes, "focusin", e => { if (e.target.matches(":focus-visible")) pick(e.target.dataset.t); }); on(codes, "focusout", () => pick(null));
    on(document, "keydown", e => { if (dead()) return ac.abort(); if (!ready) { if (!["Shift", "Meta", "Control", "Alt"].includes(e.key)) skip(); return; } if (e.target.closest("input, textarea, select") || e.metaKey || e.ctrlKey || e.altKey) return; const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); point(markAt(cl(place(cur) + d, 0, count() - 1))); } else if (e.key === "Enter" && !e.target.closest("a, button")) go(cur); });
    on(window, "wheel", () => skip(), { passive: true }); on(window, "touchmove", () => skip(), { passive: true });
    let rz; on(window, "resize", () => { clearTimeout(rz); rz = setTimeout(() => { if (dead() || !ready || W === el.clientWidth && H === el.clientHeight) return; fit(); build(); dress(); snap(); }, 80); });
    const theme = new MutationObserver(() => { colours(); paint(); if (ready) run(); }); theme.observe(root, { attributes: true, attributeFilter: ["data-theme"] });

    // ---- the opening
    let skip = () => {};
    const ps = () => { if (dead() || !A || PO) return; if (!api.post()) return void api.loadPost().then(ps, () => {}); const id = state === "playoffs" && P[cur] && P[cur].id; if (state === "playoffs") sit(id); playoffs(); if (state === "playoffs") { next = pics.playoffs.t.slice(); dress(); show(cur); run(); } };
    const settle = () => { ready = true; el.classList.remove("wait"); who.remove(); snap(); if (!A) api.load().then(() => { if (dead() || !allTime()) return; build(); grow(); next = pics[state].t.slice(); if (state !== "peak") return run(); dress(); show(cur); run(); }, () => {}).then(() => api.loadPost()).then(ps, () => {}); else ps(); };
    const done = () => { skip = () => {}; delete root.dataset.in; opened(); };
    async function opening() {
      let quick = false; skip = () => { quick = true; }; root.dataset.in = "2";
      if (document.fonts) await Promise.race([document.fonts.load('500 40px "Hanken Grotesk"'), wait(400)]); if (dead()) return; fit();
      const T = { line: 480, ticks: 160, race: 880, stop: 2130, end: 2390 }, half = ph ? 46 : Math.min(66, H * .09), up = ph, v0 = up ? Math.round(W * .27) + .5 : Math.round(H * .5) + .5, A = up ? 118 : 64, B = up ? H - 112 : W - 64, L = up ? H : W, uOf = P.map(p => at(p.npv, A, B));
      let shown = -1, box; const [wn, wv] = who.children;
      const tell = (u, i) => { if (i !== shown) { shown = i; wn.textContent = P[i].name; wv.innerHTML = big(P[i].npv); box = [who.offsetWidth, who.offsetHeight]; } const k = (u - A) / (B - A); who.style.transform = up ? `translate(${v0 + half + 26}px, ${H - u - 14 - (1 - k) * (box[1] - 28)}px)` : `translate(${u - k * box[0]}px, ${Math.round(v0 - half - 44 - box[1])}px)`; };
      const draw = s => {
        clear(); const f = cl(s.race), at0 = Math.min(N - 1, out(f, 4.2) * soft(f * 6 + .02) * (N - 1)), i0 = Math.floor(at0), i1 = Math.min(N - 1, i0 + 1), m = soft((at0 - i0 - .25) / .75), mu = mix(uOf[i0], uOf[i1], m), racing = s.race >= 0;
        x.globalAlpha = cl(s.fall * 2 - .9); if (!up) scale(A, B, v0 + half); else { x.textAlign = "right"; x.textBaseline = "middle"; x.fillStyle = col.ink2; for (const v of SCALE) x.fillText(label(v), v0 - half - 16, H - at(v, A, B)); }
        if (up) x.transform(0, -1, 1, 0, 0, H); x.globalAlpha = 1; x.fillStyle = col.ink; x.fillRect(0, v0 - .5, L * out(s.line, 3), 1);
        for (let i = 0; i < N; i++) { const u = uOf[i], t = cl((s.fall - (u - A) / (B - A) * .5 - seed[i] * .14) / .36); if (!t) continue; const e = out(t, 3), near = racing && f < 1 ? Math.exp(-(((u - mu) / 20) ** 2)) : 0, h = half * size[i] * (1 + near * .34); x.globalAlpha = e * (racing && u <= mu + .5 ? .72 : .4); x.fillRect(u - .5, v0 - h - (1 - e) * 90, 1, h * 2); }
        x.globalAlpha = 1; if (racing) { const h = half + 12 + 8 * Math.sin(Math.PI * cl(s.hit)), w = 2 + 2 * out(s.hit); x.fillStyle = col.blue; x.fillRect(mu - w / 2, v0 - h, w, h * 2); tell(mu, m > .5 ? i1 : i0); }
      };
      await new Promise(r => { let t0 = 0; requestAnimationFrame(function go(now) { if (dead()) return r(); t0 = t0 || now; const t = quick ? 1e6 : now - t0 + 30, k = (a, b) => cl((t - a) / (b - a)); if (t > T.race) who.style.opacity = k(T.race, T.race + 120); draw({ line: k(0, T.line), fall: k(T.ticks, T.ticks + 1000), race: t > T.race ? k(T.race, T.stop) : -1, hit: k(T.stop, T.stop + 260) }); t < T.end ? requestAnimationFrame(go) : r(); }); });
      if (dead()) return; if (W !== el.clientWidth || H !== el.clientHeight) { fit(); build(); return void (settle(), done()); }   // the window changed size meanwhile

      // one move: the line opens a little, closes and sinks; the name and number grow into the page's own
      const ink = n => { const r = document.createRange(); r.selectNodeContents(n); return r.getBoundingClientRect(); }, n0 = ink(wn), n1 = ink(wv), E = "cubic-bezier(.6, 0, .12, 1)"; who.style.visibility = "hidden"; el.classList.remove("wait"); build(); dress(); root.dataset.in = "3";
      const anim = []; for (const [n, r] of [[nam, n0], [num, n1]]) { const q = ink(n), b = n.getBoundingClientRect(); n.style.transformOrigin = `${q.left - b.left}px ${q.top - b.top}px`; anim.push(n.animate([{ transform: `translate(${r.left - q.left}px, ${r.top - q.top}px) scale(${r.height / q.height})` }, { transform: "none" }], { duration: 900, delay: 230, easing: E, fill: "backwards" })); }
      const rise = (n, d, y = 14) => anim.push(n.animate([{ opacity: 0, transform: `translateY(${y}px)` }, { opacity: 1, transform: "none" }], { duration: 520, delay: d, easing: "cubic-bezier(.16, 1, .3, 1)", fill: "backwards" }));
      menu.forEach((a, i) => rise(a, 520 + i * 60, 26)); rise(meta, 900, 6); for (const [n, d] of [[pic, 760], [$(".h-note"), 1000], [tick, 900], [document.querySelector(".topbar"), 700]]) anim.push(n.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 520, delay: d, fill: "backwards" }));
      const from = mark((p, i) => up ? { x: v0, y: H - uOf[i], r: -Math.PI / 2, u: half * size[i], d: half * size[i], o: .72 } : { x: uOf[i], y: v0, u: half * size[i], d: half * size[i], o: .72 }), to = pics.players.t, b0 = up ? [v0, H, v0, 0] : [0, v0, W, v0], b1 = [0, homeY(), W, homeY()];
      await new Promise(r => { const t0 = performance.now(); (function go() {
        if (dead()) return r(); const t = quick ? 1e6 : performance.now() - t0, k = io3((t - 260) / 860), g = 17 * Math.sin(Math.PI * cl(t / 620)); if (t >= 1120) return r();
        const T = from.map((a, i) => { const q = {}; for (const f of F) q[f] = mix(a[f], to[i][f], k); q.gu = q.gd = g; return q; }), b = b0.map((v, i) => mix(v, b1[i], k)), dx = b[2] - b[0], dy = b[3] - b[1], l = Math.hypot(dx, dy) || 1;
        clear(); if (up) { x.globalAlpha = cl(1 - k * 4); x.textAlign = "right"; x.textBaseline = "middle"; x.fillStyle = col.ink2; for (const v of SCALE) x.fillText(label(v), v0 - half - 16, H - at(v, A, B)); x.globalAlpha = cl(k * 2.5 - 1.5); if (k > .6) scale(20, W - 20, homeY() + homeHalf()); } else scale(T[0].x, T[N - 1].x, T[0].y + g + mix(half, homeHalf(), k));
        x.globalAlpha = 1; x.strokeStyle = col.ink; x.lineWidth = 1; for (const s of g > .3 ? [-1, 1] : [0]) { x.beginPath(); x.moveTo(b[0] - dy / l * g * s, b[1] + dx / l * g * s); x.lineTo(b[2] - dy / l * g * s, b[3] + dx / l * g * s); x.stroke(); }
        const h = mix(half, homeHalf(), k) + 12; marks(T, 0); marker(T[cur], h, h); requestAnimationFrame(go); })(); });
      if (dead()) return; if (quick) anim.forEach(a => a.finish()); settle(); done();
    }
    fit();
    if (root.dataset.in && !calm.matches) { state = keep.state = "players"; show(N - 1); opening().catch(e => { console.error(e); if (!dead()) { fit(); build(); dress(); settle(); } done(); }); }
    else { if (state === "playoffs") { allTime(); sit(keep.back != null ? P[keep.back].id : keep.pid); } show(cur); build(); dress(); if (state === "peak" || state === "query") show(cur); settle(); done(); }
    // leaving: stop everything
    return () => { ac.abort(); theme.disconnect(); clearTimeout(soon); clearTimeout(still); clearTimeout(late); clearTimeout(ahead); clearTimeout(rz); done(); };
  };
})();
