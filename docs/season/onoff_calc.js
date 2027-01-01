/* onoff_calc.js: adds up window.ONOFF (see R/17_onoff.R) for any two or three teammates.
   ONOFF_CALC.pair("BKN", idA, idB, {garbage:false, onlyBothPlayed:false, tech:true})
     -> {games, states:{both, onlyA, onlyB, neither, all}, league}
   garbage         true = count garbage time too (default false)
   onlyBothPlayed  true = only games in which every chosen player appeared (default false: a game one of them missed counts as "off")
   tech            false = leave technical free throws out (default true, so ratings match the scoreboard)
   luck            true = three-point luck taken out: each three counts for what its shooter usually makes (e3, in tenths of a make), at both ends
   pad             true = padded for sample size: PAD possessions of the team's overall result are mixed into every state at both ends
   Only games inside every chosen player's time with the team are ever counted.
   ONOFF_CALC.states(team, [ids], opts) is the general form; its keys are strings such as "110" (first two on, third off).

   Several seasons (past seasons: onoff_past/, see backtest/13_onoff_past.R and 14_onoff_players.R):
   ONOFF_CALC.range([{data, tm, y}, ...], [ids], opts)   data = ONOFFP[y] or ONOFF; any mix of seasons and teams, one player or two
   ONOFF_CALC.career(entries, league, opts)              one player from his small file: entries = any of ONOFFC[id], league = ONOFFL
     -> the same shape as states(), plus seasons: [years counted]. A season where a chosen player was not on that team is skipped.
     Every state also has lgO and lgD: the league rating its offence and defence are compared with (ortg - lgO = oEff + oPoss, lgD - drtg = dEff + dPoss).
   ONOFF_CALC.minutes(tm, data)       {id: minutes on court, garbage time included}
   ONOFF_CALC.entry(tm, id, data, y)  a career entry made from a team file (null if he was never on the team)
   ONOFF_CALC.leagueOf(data)          one season for league.s[y]

   How seasons are added up: counts are summed, so a season weighs as much as its possessions. The scoring level changed a lot from 2004 to 2026,
   so each season is compared with its own league average first, and those gaps are averaged by the possessions of that state in that season.
   That keeps the sums exact: rating minus the possession-weighted league rating = eff + vol. league (one number for the whole table) weighs
   the seasons by all of the team's possessions in the span. Padding: PAD possessions of the team's overall result over the whole span, once, not per season. */
(function (root) {
  "use strict";
  const KEYS = ["poss", "sc", "tov", "orb", "drb", "fga", "fgm", "a3", "m3", "ra", "rm", "fta", "ftm", "tech", "e3"];
  const cache = new WeakMap();
  const dec = s => Uint8Array.from(s, c => { const k = c.charCodeAt(0); return k - (k > 92 ? 36 : 35); });   // one character per count

  function unpack(D, tm) {
    const T = D.teams[tm]; if (!T) throw new Error("No on/off data for team " + tm);
    if (cache.has(T)) return cache.get(T);
    const n = T.t.length, col = {};
    D.stats.forEach((k, i) => { col[k] = dec(T.s[i]); });
    for (const h of ["O", "D"]) {
      const sc = new Int16Array(n), x = col["x" + h];
      for (let r = 0; r < n; r++) sc[r] = col["poss" + h][r] + col["orb" + h][r] - col["tov" + h][r] + (x[r] & 1 ? -(x[r] + 1) / 2 : x[r] / 2);
      col["sc" + h] = sc;
    }
    const game = new Int16Array(n); let g = 0;
    for (let r = 0; r < n; r++) game[r] = (g += T.g[r]);
    const five = dec(T.l), garb = dec(T.b);
    const U = { n, col, game, garb, lineup: T.u, secs: T.t, five, nl: five.length / 5, dates: T.d, players: T.p, ix: {} };
    T.p.forEach((p, i) => { U.ix[p[0]] = i; });
    cache.set(T, U); return U;
  }

  const zero = () => { const z = { secs: 0, O: {}, D: {} }; for (const k of KEYS) { z.O[k] = 0; z.D[k] = 0; } return z; };
  function add(z, U, r) { z.secs += U.secs[r]; for (const k of KEYS) { z.O[k] += U.col[k + "O"][r]; z.D[k] += U.col[k + "D"][r]; } }
  // PAD: how many possessions a split needs before it counts as much as the team's overall result. Measured across the league, Dec 2026:
  // on/off gaps vary only a little more than chance alone would make them (about 2,100-2,900 for offence, 5,300 for defence)
  const PAD = 3000;
  const noLuck = s => Object.assign({}, s, { fgm: s.fgm - s.m3 + s.e3 / 10, m3: s.e3 / 10 });
  const padded = (s, all) => { const f = all.poss > 0 ? PAD / all.poss : 0, z = {}; for (const k of KEYS) z[k] = s[k] + f * all[k]; return z; };
  const div = (a, b, m) => b > 0 ? (m || 1) * a / b : null;
  const points = (s, tech) => 2 * s.fgm + s.m3 + s.ftm + (tech ? s.tech : 0);

  function league(D, o) {
    const t = {}; for (const k of KEYS) t[k] = 0;
    D.lgk.forEach((k, i) => { if (k.endsWith("O") && k !== "secs") t[k.slice(0, -1)] += D.lg[0][i] + (o.garbage ? D.lg[1][i] : 0); });
    if (o.luck) Object.assign(t, noLuck(t));
    return Object.assign({ rtg: 100 * points(t, o.tech) / t.poss, ppsc: points(t, o.tech) / t.sc, scpp: t.sc / t.poss }, classic(t));
  }
  // team shooting, turnover, rebound and free-throw rates, in %
  function classic(s) {
    return { efg: div(s.fgm + 0.5 * s.m3, s.fga, 100), tov: div(s.tov, s.poss, 100), oreb: div(s.orb, s.orb + s.drb, 100),
      ftr: div(s.fta, s.fga, 100), ftm_fga: div(s.ftm, s.fga, 100), fg3: div(s.m3, s.a3, 100), rim: div(s.rm, s.ra, 100) };
  }
  // rating = 100 x points per scoring chance x scoring chances per possession. The gap to the league splits exactly in two,
  // each change valued at the average of the two teams' other term, so the order does not matter.
  function side(s, L, tech, sign) {
    const pts = points(s, tech), rtg = div(pts, s.poss, 100), ppsc = div(pts, s.sc), scpp = div(s.sc, s.poss);
    const ok = rtg !== null && ppsc !== null;
    return Object.assign({ pts, poss: s.poss, chances: s.sc, rtg, ppsc, scpp,
      eff: ok ? sign * 100 * (ppsc - L.ppsc) * (scpp + L.scpp) / 2 : null,
      vol: ok ? sign * 100 * (scpp - L.scpp) * (ppsc + L.ppsc) / 2 : null }, classic(s), { counts: s });
  }
  function finish(z, L, opt, all) {
    const tech = opt.tech, use = h => { let s = z[h]; if (opt.pad && all) s = padded(s, all[h]); return opt.luck ? noLuck(s) : s; };
    const o = side(use("O"), L, tech, 1), d = side(use("D"), L, tech, -1);
    const net = o.rtg === null || d.rtg === null ? null : o.rtg - d.rtg;
    return { min: z.secs / 60, possO: z.O.poss, possD: z.D.poss, ortg: o.rtg, drtg: d.rtg, net,
      oEff: o.eff, oPoss: o.vol, dEff: d.eff, dPoss: d.vol, team: o, opp: d };
  }

  function states(tm, ids, opts, data) {
    const D = data || root.ONOFF, o = Object.assign({ garbage: false, onlyBothPlayed: false, tech: true, luck: false, pad: false }, opts);
    const U = unpack(D, tm), k = ids.length;
    const pi = ids.map(id => { const i = U.ix[String(id)]; if (i === undefined) throw new Error("Player " + id + " has not played for " + tm); return i; });
    if (new Set(pi).size !== k) throw new Error("Choose different players");
    const mask = new Uint8Array(U.nl);
    for (let l = 0; l < U.nl; l++) for (let j = 0; j < 5; j++) { const q = pi.indexOf(U.five[5 * l + j]); if (q >= 0) mask[l] |= 1 << q; }
    const ng = U.dates.length, full = (1 << k) - 1, seen = new Uint8Array(ng), inWin = new Uint8Array(ng).fill(1);
    for (let r = 0; r < U.n; r++) seen[U.game[r]] |= mask[U.lineup[r]];            // who appeared in each game (garbage time included)
    pi.forEach(i => { const w = U.players[i][2]; for (let g = 0; g < ng; g++) { let ok = 0; for (let j = 0; j < w.length; j += 2) if (g >= w[j] && g <= w[j + 1]) ok = 1; inWin[g] &= ok; } });
    const Z = [], M = []; for (let m = 0; m <= full; m++) { Z.push(zero()); M.push(0); }
    for (let r = 0; r < U.n; r++) {
      const g = U.game[r];
      if (!inWin[g] || (!o.garbage && U.garb[r]) || (o.onlyBothPlayed && seen[g] !== full)) continue;
      const m = mask[U.lineup[r]]; add(Z[m], U, r); if (seen[g] !== full) M[m] += U.secs[r];
    }
    const L = league(D, o), out = {}, all = zero();
    for (const z of Z) { all.secs += z.secs; for (const c of KEYS) { all.O[c] += z.O[c]; all.D[c] += z.D[c]; } }
    for (let m = 0; m <= full; m++) {
      let key = ""; for (let q = 0; q < k; q++) key += (m >> q) & 1;
      out[key] = finish(Z[m], L, o, all); out[key].minMissed = M[m] / 60;          // minutes from games at least one of them missed
    }
    const games = { together: 0, allPlayed: 0, missed: ids.map(() => 0) };
    for (let g = 0; g < ng; g++) if (inWin[g]) { games.together++; if (seen[g] === full) games.allPlayed++; ids.forEach((_, q) => { if (!((seen[g] >> q) & 1)) games.missed[q]++; }); }
    return { states: out, all: finish(all, L, o), league: L, games };
  }
  function pair(tm, a, b, opts, data) {
    const R = states(tm, [a, b], opts, data), s = R.states;
    return { games: R.games, league: R.league, states: { both: s["11"], onlyA: s["10"], onlyB: s["01"], neither: s["00"], all: R.all } };
  }
  const roster = (tm, data) => unpack(data || root.ONOFF, tm).players.map(p => ({ id: p[0], name: p[1] }));

  // ---------- several seasons. A part = one season for one team: {y, L: its league, g: [games in the window, all chosen played], missed, Z: counts per state, M: seconds missed per state}
  const plus = (a, b) => { a.secs += b.secs; for (const c of KEYS) { a.O[c] += b.O[c]; a.D[c] += b.D[c]; } };
  const OPT = { garbage: false, onlyBothPlayed: false, tech: true, luck: false, pad: false };
  // one state (m; -1 = the whole team, never padded) at one end over the seasons: rating from the summed counts, gaps season by season
  function sideMany(P, m, h, tot, all, o, sign) {
    const f = o.pad && m >= 0 && all[h].poss > 0 ? PAD / all[h].poss : 0, use = (s, a) => { let z = s; if (f) { z = {}; for (const k of KEYS) z[k] = s[k] + f * a[k]; } return o.luck ? noLuck(z) : z; };
    const s = use(tot[h], all[h]), t = side(s, P[0].L, o.tech, sign), w = { rtg: 0, eff: 0, vol: 0, n: 0 };
    for (const p of P) {
      const c = use(m < 0 ? p.all[h] : p.Z[m][h], p.all[h]), n = c.poss; if (!(n > 0)) continue;
      const L = p.L, scpp = c.sc / n, ppsc = c.sc > 0 ? points(c, o.tech) / c.sc : L.ppsc;       // no scoring chance at all that season: says nothing about eff
      const eff = 100 * (ppsc - L.ppsc) * (scpp + L.scpp) / 2, vol = 100 * (scpp - L.scpp) * (ppsc + L.ppsc) / 2;
      w.n += n; w.rtg += n * L.rtg; w.eff += n * eff; w.vol += n * vol;
    }
    const ok = t.rtg !== null && t.ppsc !== null && w.n > 0;
    t.eff = ok ? sign * w.eff / w.n : null; t.vol = ok ? sign * w.vol / w.n : null; t.lg = w.n > 0 ? w.rtg / w.n : null;
    return t;
  }
  function combine(P, k, o) {
    const full = (1 << k) - 1, all = zero(), out = {}, league = {};
    for (const p of P) { p.all = zero(); p.Z.forEach(z => plus(p.all, z)); plus(all, p.all); }
    const Q = P.length ? P : [{ L: { rtg: null, ppsc: null, scpp: null }, all: zero(), Z: Array.from({ length: full + 1 }, zero) }];
    const fin = (m, z) => { const t = sideMany(Q, m, "O", z, all, o, 1), d = sideMany(Q, m, "D", z, all, o, -1);
      return { min: z.secs / 60, possO: z.O.poss, possD: z.D.poss, ortg: t.rtg, drtg: d.rtg, net: t.rtg === null || d.rtg === null ? null : t.rtg - d.rtg,
        oEff: t.eff, oPoss: t.vol, dEff: d.eff, dPoss: d.vol, lgO: t.lg, lgD: d.lg, team: t, opp: d }; };
    for (let m = 0; m <= full; m++) {
      const z = zero(); let miss = 0, key = ""; for (const p of P) { plus(z, p.Z[m]); miss += p.M[m]; }
      for (let q = 0; q < k; q++) key += (m >> q) & 1;
      out[key] = fin(m, z); out[key].minMissed = miss / 60;
    }
    const n = P.reduce((s, p) => s + p.all.O.poss + p.all.D.poss, 0);
    if (P.length) for (const c in P[0].L) league[c] = P.reduce((s, p) => s + (n > 0 ? (p.all.O.poss + p.all.D.poss) / n : 1 / P.length) * p.L[c], 0);
    const games = { together: 0, allPlayed: 0, missed: Array(k).fill(0) };
    for (const p of P) { games.together += p.g[0]; games.allPlayed += p.g[1]; p.missed.forEach((v, q) => { games.missed[q] += v; }); }
    return { states: out, all: fin(-1, all), league, games, seasons: [...new Set(P.map(p => p.y))].sort((a, b) => a - b) };
  }
  const yearOf = (D, y) => y || D.y || 1 + parseInt(D.season, 10);
  function range(list, ids, opts) {
    const o = Object.assign({}, OPT, opts), P = [], k = ids.length, raw = Object.assign({}, o, { luck: false, pad: false });
    if (new Set(ids.map(String)).size !== k) throw new Error("Choose different players");
    for (const { data, tm, y } of list) {
      const D = data || root.ONOFF; if (!D.teams[tm]) continue;
      const U = unpack(D, tm); if (ids.some(id => U.ix[String(id)] === undefined)) continue;
      const R = states(tm, ids, raw, D); if (!R.games.together) continue;                       // never on the team at the same time
      const S = []; for (let m = 0; m < 1 << k; m++) { let key = ""; for (let q = 0; q < k; q++) key += (m >> q) & 1; S.push(R.states[key]); }
      P.push({ y: yearOf(D, y), L: league(D, o), g: [R.games.together, R.games.allPlayed], missed: R.games.missed, M: S.map(s => Math.round(s.minMissed * 60)), Z: S.map(s => ({ secs: Math.round(s.min * 60), O: s.team.counts, D: s.opp.counts })) });
    }
    return combine(P, k, o);
  }
  const leagueOf = D => [D.lg[0], D.lg[1]];
  function career(entries, lg, opts) {
    const o = Object.assign({}, OPT, opts), K = lg.k, P = [];
    const put = (z, a) => { if (!a) return; K.forEach((n, i) => { if (n === "secs") z.secs += a[i]; else z[n.slice(-1)][n.slice(0, -1)] += a[i]; }); };
    for (const e of entries) {
      if (!lg.s[e.y]) throw new Error("No league totals for " + e.y);
      const on = zero(), off = zero(), miss = zero(), G = o.garbage ? [0, 1] : [0];
      for (const g of G) { put(on, e.c[g]); put(off, e.c[2 + g]); put(miss, e.c[4 + g]); }
      if (!o.onlyBothPlayed) plus(off, miss);
      P.push({ y: e.y, L: league({ lgk: K, lg: lg.s[e.y] }, o), g: e.g, missed: [e.g[0] - e.g[1]], Z: [off, on], M: [o.onlyBothPlayed ? 0 : miss.secs, 0] });
    }
    return combine(P, 1, o);
  }
  function entry(tm, id, data, y) {
    const D = data || root.ONOFF; if (!D.teams[tm] || unpack(D, tm).ix[String(id)] === undefined) return null;
    const get = (garbage, onlyBothPlayed) => states(tm, [id], { garbage, onlyBothPlayed }, D), v = [get(false, false), get(true, false), get(false, true), get(true, true)];
    if (!v[0].games.together) return null;
    const flat = s => D.lgk.map(n => n === "secs" ? Math.round(s.min * 60) : (n.endsWith("O") ? s.team : s.opp).counts[n.slice(0, -1)]), less = (a, b) => a.map((q, i) => q - b[i]);
    const on = [flat(v[0].states["1"]), flat(v[1].states["1"])], off = v.map(r => flat(r.states["0"]));
    return { y: yearOf(D, y), tm, g: [v[0].games.together, v[0].games.allPlayed],
      c: [on[0], less(on[1], on[0]), off[2], less(off[3], off[2]), less(off[0], off[2]), less(less(off[1], off[3]), less(off[0], off[2]))] };
  }
  function minutes(tm, data) {
    const U = unpack(data || root.ONOFF, tm), s = new Float64Array(U.nl), p = new Float64Array(U.players.length), out = {};
    for (let r = 0; r < U.n; r++) s[U.lineup[r]] += U.secs[r];
    for (let i = 0; i < U.five.length; i++) if (U.five[i] < p.length) p[U.five[i]] += s[Math.floor(i / 5)];   // 90 = nobody (a gap in an old lineup)
    U.players.forEach((q, i) => { out[q[0]] = p[i] / 60; });
    return out;
  }
  const API = { pair, states, roster, range, career, entry, leagueOf, minutes };
  if (typeof module !== "undefined" && module.exports) module.exports = API; else root.ONOFF_CALC = API;
})(typeof window !== "undefined" ? window : globalThis);
