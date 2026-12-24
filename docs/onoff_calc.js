/* onoff_calc.js: adds up window.ONOFF (see R/17_onoff.R) for any two or three teammates.
   ONOFF_CALC.pair("BKN", idA, idB, {garbage:false, onlyBothPlayed:false, tech:true})
     -> {games, states:{both, onlyA, onlyB, neither, all}, league}
   garbage         true = count garbage time too (default false)
   onlyBothPlayed  true = only games in which every chosen player appeared (default false: a game one of them missed counts as "off")
   tech            false = leave technical free throws out (default true, so ratings match the scoreboard)
   luck            true = three-point luck taken out: each three counts for what its shooter usually makes (e3, in tenths of a make), at both ends
   pad             true = padded for sample size: PAD possessions of the team's overall result are mixed into every state at both ends
   Only games inside every chosen player's time with the team are ever counted.
   ONOFF_CALC.states(team, [ids], opts) is the general form; its keys are strings such as "110" (first two on, third off). */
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
  const API = { pair, states, roster };
  if (typeof module !== "undefined" && module.exports) module.exports = API; else root.ONOFF_CALC = API;
})(typeof window !== "undefined" ? window : globalThis);
