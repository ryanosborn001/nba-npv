"use strict";
(() => {
  const D = window.ROOK, R = D.rookies, $ = s => document.querySelector(s), app = $("#app"), DONE = 2020, YEARS = [...new Set(R.map(r => r.y))].sort((a, b) => b - a);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])), by = Object.fromEntries(R.map(r => [r.id, r]));
  const sg = (v, d = 1) => v == null ? "–" : (Math.abs(v) < .5 / 10 ** d ? "" : v > 0 ? "+" : "−") + Math.abs(v).toFixed(d), yr = y => `${y - 1}–${String(y).slice(2)}`, cl = v => v == null ? "" : v > .049 ? "pos" : v < -.049 ? "neg" : "";
  const team = t => D.teams[t] || [t, "#45526f"], ini = n => n.split(" ").map(x => x[0]).slice(0, 2).join(""), face = r => `${ini(r.n)}${r.ph ? `<img src="${r.ph}" style="--y:${r.l}%" alt="" loading="lazy" onerror="this.remove()">` : ""}`;
  const pick = r => r.pick == null ? "Undrafted" : "#" + r.pick, inch = h => `${Math.floor(h / 12)}′${h % 12}″`;
  const now = r => r.y === 2027, pkv = r => r.st === "fringe" ? -99 : r.pk;
  // a place from 0 (best) to 1 in a list, for the path and for who took off or dudded; only rookies whose peak is known count
  const place = (L, f) => { const s = L.filter(r => f(r) != null).sort((a, b) => f(b) - f(a)), m = new Map(); let k = 0; s.forEach((r, i) => { if (!i || f(r) !== f(s[i - 1])) k = i; m.set(r.id, k + 1); }); m.n = s.length; return m; };
  const old = R.filter(r => r.y <= DONE), KEY = ["q", "pk", "pe", "st", "s"], TOP = ["acc", "past", "top", "signs", "nothing", "every"], NPVS = Object.fromEntries(TOP.map(k => [k, D[k]]));
  R.forEach(r => { r.N = Object.fromEntries(KEY.map(k => [k, r[k]])); });
  // what is being predicted: 3-year NPV (N) or 3-year RAPM (R). Everything on the pages reads from the side that is on
  let mode = "N", M = "NPV", FR = -2.08, P0, P3; try { if (localStorage.getItem("npv-rookies") === "R") mode = "R"; } catch { }
  const side = m => { mode = m; M = m === "R" ? "RAPM" : "NPV"; FR = m === "R" ? -1.6 : -2.08; Object.assign(D, m === "R" ? D.R : NPVS); R.forEach(r => Object.assign(r, r[m])); P0 = place(old, r => r.q[0]); P3 = place(old, pkv);
  old.forEach(r => { const a = (P0.get(r.id) - 1) / (P0.n - 1), c = (P3.get(r.id) - 1) / (P3.n - 1); r.kind = a <= 1 / 3 && c >= .5 ? "dud" : a >= .5 && c <= .25 ? "rise" : ""; }); };
  side(mode); const swi = () => `<div class="seg" role="group" aria-label="Predict">${[["N", "NPV"], ["R", "RAPM"]].map(([k, n]) => `<button type="button" data-m="${k}" aria-pressed="${k === mode}">${n}</button>`).join("")}</div>`;
  const S3 = R.filter(r => r.pk != null), K = window.CAREER, kr = Object.fromEntries(K.rows.map(x => [x[0], x])), root = document.documentElement;
  let redo = () => {}, draw = () => {};
  MARKS.data(R);
  const mem = { y: 0, k: "", p: "", q: "", s: "q", d: -1, n: 60 }, fac = { s: 1, d: -1, all: false, k: "stk_pf" };

  function path(r, ranks) {
    const f = m => m.has(r.id) ? (m.get(r.id) - 1) / Math.max(1, m.n - 1) : null, v = ranks.map(f), p = v.map((x, i) => x == null ? null : [6 + i * 100, 5 + x * 30]).filter(Boolean); if (p.length < 2) return "";
    const g = v[1] == null ? 0 : v[0] - v[1];
    return `<svg class="path ${g > .2 ? "up" : g < -.2 ? "down" : ""}" width="112" height="40" aria-hidden="true"><line class="mid" x1="0" x2="112" y1="20" y2="20"/><polyline points="${p.map(q => q.join()).join(" ")}"/>${p.map(q => `<circle cx="${q[0]}" cy="${q[1]}" r="4.5"/>`).join("")}</svg>`;
  }
  // ---- pictures: where every mark goes on each page
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), rnd = s => { let h = 7; for (const c of s) h = h * 31 + c.charCodeAt(0) | 0; h = Math.sin(h % 99991 * 12.9898) * 43758.5453; return h - Math.floor(h); }, size = v => 1.3 + Math.max(0, v) * .34, glow = v => clamp(.3 + v / 9, .2, 1);
  const best = (L, f) => L.reduce((a, r) => f(r) != null && (!a || f(r) > f(a)) ? r : a, null);
  // the fan: one slice per class, oldest on the left, each line as long as the rating
  function fan(years, val) {
    const w = root.clientWidth, h = innerHeight, rad = Math.min(w * .4, h * .66), X = w * .5, Y = h - 54, r0 = rad * .2, by = {}; R.forEach(r => { if (years.includes(r.y) && val(r) != null) (by[r.y] = by[r.y] || []).push(r); });
    const top = Math.max(...R.filter(r => by[r.y] && val(r) != null).map(val)), spot = new Map(), step = Math.PI / years.length;
    years.forEach((y, i) => { const L = (by[y] || []).slice().sort((a, b) => rnd(a.id) - rnd(b.id)); L.forEach((r, j) => { const a = Math.PI - step * (i + .09 + .82 * (j + .5) / L.length), v = val(r), d = r0 + (rad - r0) * Math.max(.025, (v - FR) / (top - FR)); spot.set(r.id, [X + Math.cos(a) * r0, Y - Math.sin(a) * r0, X + Math.cos(a) * d, Y - Math.sin(a) * d, size(v), glow(v)]); }); });
    return { at: r => spot.get(r.id), from: [X, Y], top: best([...spot.keys()].map(id => by2[id]), val), axes: (c, ink, dim) => { c.fillStyle = dim; c.textAlign = "center"; c.textBaseline = "middle"; years.forEach((y, i) => { if (years.length > 12 && (y - 1997) % 5) return; const a = Math.PI - step * (i + .5), q = r0 - (years.length > 12 ? 20 : 24); c.fillText(years.length > 12 ? y : "’" + String(y).slice(2), X + Math.cos(a) * q, Y - Math.sin(a) * q); }); c.textBaseline = "alphabetic"; } };
  }
  // a chart with one dot per rookie
  function plot(box, o) {
    const [xa, xb, ya, yb] = o.range, x = v => box.x + box.w * (clamp(v, xa, xb) - xa) / (xb - xa), y = v => box.y + box.h * (yb - clamp(v, ya, yb)) / (yb - ya), f = o.fmt || (v => v === 0 ? "0" : sg(v, 0));
    return { h: box.y + box.h + 60, top: o.top, at: r => { const q = o.at(r); if (!q) return null; const X = x(q[0]), Y = y(q[1]), v = q[2]; return [X, Y, X, Y, size(v) + .5, o.lit ? (o.lit(r) ? 1 : .1) : glow(v)]; },
      axes: (c, ink, dim) => { const a = c.globalAlpha; c.strokeStyle = ink; c.fillStyle = dim; o.yt.forEach(v => { c.globalAlpha = a * (v === 0 && o.zero ? .3 : .1); c.beginPath(); c.moveTo(box.x, y(v)); c.lineTo(box.x + box.w, y(v)); c.stroke(); c.globalAlpha = a; c.textAlign = "right"; c.fillText(v === 0 ? "0" : sg(v, 0), box.x - 10, y(v) + 4); });
        if (o.zero) { c.globalAlpha = a * .3; c.beginPath(); c.moveTo(x(0), box.y); c.lineTo(x(0), box.y + box.h); c.stroke(); c.globalAlpha = a; } if (o.diag) { c.globalAlpha = a * .3; c.beginPath(); c.moveTo(x(o.diag[0]), y(o.diag[0])); c.lineTo(x(o.diag[1]), y(o.diag[1])); c.stroke(); c.globalAlpha = a; }
        c.textAlign = "center"; o.xt.forEach(v => c.fillText(f(v), x(v), box.y + box.h + 20)); c.textAlign = "right"; c.fillText(o.xn, box.x + box.w, box.y + box.h + 42); c.textAlign = "left"; c.fillText(o.yn, box.x, box.y - 12); } };
  }
  const by2 = by, NOW = YEARS.filter(y => y > DONE).sort((a, b) => a - b), ALL = YEARS.slice().sort((a, b) => a - b), val = r => r.st === "fringe" ? FR : r.pk ?? null, stat = (r, k) => r.x[D.show.indexOf(k)][0];
  const PIC = {
    list: (b, lit) => plot(b, { at: r => r.pk == null ? null : [r.q[0], r.pk, r.pk], ...(mode === "R" ? { range: [-3, 6, -3, 8], xt: [-2, 0, 2, 4], yt: [-2, 0, 2, 4, 6, 8], diag: [-3, 6] } : { range: [-3, 10, -5, 13], xt: [-2, 0, 2, 4, 6, 8], yt: [-4, 0, 4, 8, 12], diag: [-3, 10] }), xn: "Predicted", yn: "Peak " + M, lit, top: best(lit ? S3.filter(lit) : S3, r => r.pk) }),
    next: b => plot(b, { at: r => r.y > DONE ? [r.y + (rnd(r.id) - .5) * .56, r.q[0], r.q[0]] : null, range: [DONE + .5, 2027.5, -3, mode === "R" ? 6 : 10], xt: NOW, yt: mode === "R" ? [-2, 0, 2, 4] : [0, 4, 8], fmt: yr, xn: "", yn: "Predicted peak " + M, top: best(R.filter(r => r.y > DONE), r => r.q[0]) }),
    factors: (b, k) => { const L = S3.filter(r => stat(r, k) != null), v = L.map(r => stat(r, k)).sort((x, z) => x - z), lo = v[Math.floor(v.length * .005)], hi = v[Math.ceil(v.length * .995) - 1], raw = (hi - lo) / 5, m = 10 ** Math.floor(Math.log10(raw)), st = [1, 2, 5, 10].map(x => x * m).find(x => x >= raw), xt = []; for (let x = Math.ceil(lo / st) * st; x <= hi + 1e-9; x += st) xt.push(x);
      return plot(b, { at: r => r.pk == null || stat(r, k) == null ? null : [stat(r, k), r.pk, r.pk], range: mode === "R" ? [lo, hi, -3, 8] : [lo, hi, -5, 13], xt, yt: mode === "R" ? [-2, 0, 2, 4, 6, 8] : [-4, 0, 4, 8, 12], fmt: x => x.toFixed(st < .1 ? 2 : st < 1 ? 1 : 0), xn: D.names[k][0], yn: "Peak " + M, top: best(L, r => r.pk) }); },
    careers: b => plot(b, { at: r => { const x = kr[r.id]; return x && x[1] >= 5 ? [x[4] - x[3], x[6] - x[5], (x[4] - x[3] + x[6] - x[5]) * 1.1] : null; }, range: [-5, 7, -4, 4.5], xt: [-4, -2, 0, 2, 4, 6], yt: [-4, -2, 0, 2, 4], zero: 1, xn: "Offensive change", yn: "Defensive change", top: best(R.filter(r => kr[r.id]?.[1] >= 5), r => kr[r.id][4] - kr[r.id][3] + kr[r.id][6] - kr[r.id][5]) })
  };
  const boxOf = () => { if (!$("#stage")) return null; const b = $("#stage").getBoundingClientRect(); return { x: b.left + 40, y: b.top + scrollY + 26, w: b.width - 44, h: b.height - 86 }; };
  // the big number for the mark pointed at, or the best one
  const WHO = { list: r => [val(r), `${yr(r.y)} ${r.t} · Predicted ${sg(r.q[0])}`], next: r => [r.q[0], `${yr(r.y)} ${r.t} · ${pick(r)}`], factors: (r, k) => [val(r), `${D.names[k][0]} ${stat(r, k)}${D.names[k][2]}`], careers: r => { const x = kr[r.id], o = x[4] - x[3], d = x[6] - x[5]; return [o + d, `Offence ${sg(o)} · Defence ${sg(d)}`]; } };
  const tell = (k, r, x) => { const w = $(".who2"); if (!w || !r) return; const [v, s] = WHO[k](r, x); w.innerHTML = `<b>${sg(v)}</b><strong>${esc(r.n)}</strong><span>${s}</span>`; };
  const show = (k, m, x) => { if (!m) { MARKS.on.hover = MARKS.on.pick = () => {}; return MARKS.set({}, true); } MARKS.on.hover = r => tell(k, r || m.top, x); MARKS.on.pick = r => { location.hash = "#/player/" + r.id; }; MARKS.set(m, show.quick); tell(k, m.top, x); };
  const LENS = `<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="5.2" stroke="currentColor" stroke-width="1.5" fill="none"/><path d="M11 11l3.6 3.6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`, PICT = `<div class="skc"><div class="who2"></div><div id="stage"></div></div>`;
  const head = (h, lede = "", tools = "", count = "") => `<div class="pg pg-players"><div class="side"><div class="page-head"><h1>${h}</h1><span class="count" id="c">${count}</span></div><p class="lede">${lede}</p>${tools}</div></div>`;

  // ---- home
  const MENU = [["list", "Rookies"], ["next", "Predictions"], ["factors", "Factors"], ["careers", "Careers"]], NOTE = { list: () => `Peak 3-year ${M} by rookie class`, next: () => `Predicted peak 3-year ${M}`, factors: () => `Peak 3-year ${M} by stat`, careers: () => "Change in NPV from rookie season" }; let hk = "list";
  function home() {
    app.innerHTML = `<h1 class="sr-only">NPV Rookies</h1><nav class="rh-m" aria-label="Pages">${MENU.map(([k, n]) => `<a href="#/${k}" data-k="${k}">${n}</a>`).join("")}</nav><div class="who2"></div><p class="rh-n"></p>`;
    const go = k => { hk = k; document.querySelectorAll(".rh-m a").forEach(a => a.classList.toggle("on", a.dataset.k === k)); $(".rh-n").textContent = NOTE[k](); const w = root.clientWidth, h = innerHeight, top = Math.max($(".rh-m").getBoundingClientRect().bottom, 290) + 40, b = { x: 104, y: top, w: w - 168, h: h - top - 104 };
      show(k, k === "list" ? fan(ALL.filter(y => S3.some(r => r.y === y)), val) : k === "next" ? fan(NOW, r => r.q[0]) : k === "factors" ? PIC.factors(b, "stk_pf") : PIC.careers(b), "stk_pf"); };
    document.querySelectorAll(".rh-m a").forEach(a => { a.onpointerenter = () => a.dataset.k !== hk && go(a.dataset.k); a.onfocus = () => a.matches(":focus-visible") && a.dataset.k !== hk && go(a.dataset.k); }); redo = () => go(hk); redo();
  }
  const COLS = () => [["rank", "", ""], ["n", "Player", ""], ["pick", "Pick", "r", "Not used by the model"], ["q", "Predicted", "r", `Predicted peak 3-year ${M}`], ["pk", "Peak " + M, "r", `Best 3-year ${M} after his rookie season. Fringe = replacement level or out of the NBA`], ["dif", "Difference", "r", "Peak minus predicted"], ["path", "Rank path", "r c-path", "Predicted rank to peak rank"]];
  const dif = r => r.pk == null ? null : r.pk - r.q[0];
  const key = { n: r => r.n, pick: r => r.pick ?? 99, q: r => r.q[0], pk: pkv, dif };

  function list() {
    app.innerHTML = `${head("Rookies", `Predicted and actual peak 3-year ${M} for every rookie class since 1996–97.`, `<div class="toolbar ptools">${swi()}<label class="field">${LENS}<input class="input" id="q" type="search" placeholder="Find a player" aria-label="Find a player" autocomplete="off"></label>
      <div class="seg" id="k">${[["", "All"], ["dud", "Dudded"], ["rise", "Took off"]].map(([k, n]) => `<button data-k="${k}"${k ? ` data-tip="${k === "dud" ? "Predicted top third, peaked bottom half" : "Predicted bottom half, peaked top quarter"}"` : ""}>${n}</button>`).join("")}</div>
      <span class="dds"><select class="sel right" id="y" aria-label="Class"><option value="0">All classes</option>${YEARS.map(y => `<option value="${y}">${yr(y)}</option>`).join("")}</select>
      <select class="sel right" id="p" aria-label="Pick"><option value="">Any pick</option><option value="1-5">Picks 1–5</option><option value="6-14">Picks 6–14</option><option value="15-30">Picks 15–30</option><option value="31-98">Picks 31 and later</option><option value="99-99">Undrafted</option></select></span></div>`)}
      <div class="table-wrap"><table class="players-table rk-t"><thead><tr>${COLS().map(([k, n, c, t]) => `<th class="${c} ${key[k] ? "sortable" : ""}" data-s="${k}"><span class="thl"><span${t ? ` class="tl" data-tip="${t}"` : ""}>${n}</span>${key[k] ? `<span class="arrow"></span>` : ""}</span></th>`).join("")}</tr></thead><tbody id="b"></tbody></table></div><button class="btn ghost more" id="more">Show more</button>`;
    $("#y").value = mem.y; $("#p").value = mem.p; $("#q").value = mem.q;
    $("#y").onchange = e => { mem.y = +e.target.value; if (mem.y > DONE) mem.k = ""; mem.n = 60; rows(); }; $("#p").onchange = e => { mem.p = e.target.value; mem.n = 60; rows(); }; $("#q").oninput = e => { mem.q = e.target.value; mem.n = 60; rows(); };
    $("#k").onclick = e => { const b = e.target.closest("button"); if (b) { mem.k = b.dataset.k; if (mem.k && mem.y > DONE) { mem.y = 0; $("#y").value = 0; } mem.n = 60; rows(); } };
    app.querySelector("thead").onclick = e => { const k = e.target.closest("th")?.dataset.s; if (!key[k]) return; const first = k === "n" || k === "pick" ? 1 : -1; mem.d = mem.s === k ? -mem.d : first; mem.s = k; rows(); };
    $("#more").onclick = () => { mem.n += 120; rows(); }; $("#b").onclick = e => { const t = e.target.closest("tr"); if (t && !e.target.closest("a")) location.hash = "#/player/" + t.dataset.id; };
    rows(); redo = () => draw(); redo();
  }
  function rows() {
    const pool = R.filter(r => !mem.y || r.y === mem.y), rN = place(pool, r => r.q[0]), rP = place(mem.y ? pool : pool.filter(r => r.y <= DONE), pkv), ranks = mem.y ? [rN, rP] : [P0, P3];
    const fold = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(), q = fold(mem.q.trim()), [a, b] = mem.p ? mem.p.split("-").map(Number) : [0, 999], f = key[mem.s];
    const L = pool.filter(r => (!mem.k || r.kind === mem.k) && (r.pick ?? 99) >= a && (r.pick ?? 99) <= b && (!q || fold(r.n).includes(q))).sort((x, z) => { const u = f(x), v = f(z); return u == null ? (v == null ? 0 : 1) : v == null ? -1 : (typeof u === "string" ? u.localeCompare(v) : u - v) * mem.d || z.q[0] - x.q[0]; });
    const nx = (v, m, id) => `<span class="${cl(v)}">${sg(v)}</span><small>${m.has(id) ? "#" + m.get(id) : ""}</small>`;
    $("#b").innerHTML = L.slice(0, mem.n).map(r => `<tr data-id="${r.id}"><td class="num faint c-rank">${rN.get(r.id)}</td><td><span class="pcell"><span class="av">${face(r)}</span><span class="nmw"><a class="plink" href="#/player/${r.id}">${esc(r.n)}</a><small>${yr(r.y)} · ${r.t}${now(r) ? " · so far" : ""}</small></span></span></td>
      <td class="r num muted">${pick(r)}</td><td class="r num v main">${nx(r.q[0], rN, r.id)}</td>
      <td class="r num v">${r.st === "fringe" ? `<em>Fringe</em><small></small>` : r.pk == null ? `<em>Too early</em><small></small>` : nx(r.pk, rP, r.id)}</td><td class="r num v ${cl(dif(r))}">${r.pk == null ? "" : sg(dif(r))}</td><td class="c-path">${path(r, ranks)}</td></tr>`).join("") || `<tr><td colspan="7" class="stub">Nobody matches.</td></tr>`;
    const on = new Set(L.map(r => r.id)), m = () => show("list", boxOf() && PIC.list(boxOf(), L.length && L.length < R.length ? r => on.has(r.id) : null)); draw = m; if (rows.ready) { show.quick = true; m(); show.quick = false; }
    $("#c").textContent = `${L.length.toLocaleString()} rookies`; $("#more").hidden = L.length <= mem.n; $("#more").style.display = L.length <= mem.n ? "none" : "";
    document.querySelectorAll("#k button").forEach(b => b.setAttribute("aria-pressed", b.dataset.k === mem.k)); document.querySelectorAll("th[data-s]").forEach(t => { const on = t.dataset.s === mem.s; on ? t.setAttribute("aria-sort", mem.d > 0 ? "ascending" : "descending") : t.removeAttribute("aria-sort"); t.querySelector(".arrow")?.classList.toggle("up", on && mem.d > 0); });
  }

  // bars either side of zero
  const bars = (L, d = 2) => { const lo = Math.min(0, ...L.map(x => x.v)), hi = Math.max(0, ...L.map(x => x.v)), w = hi - lo || 1, z = -lo / w * 100; return `<div class="bars" style="--z:${z}%">${L.map(x => `<div class="bar"><span class="nm">${x.n}${x.s ? `<small>${x.s}</small>` : ""}</span><span class="tr"><i class="${x.v < 0 ? "n" : ""}" style="--o:${x.v < 0 ? "100%" : "0"};left:${x.v < 0 ? z + x.v / w * 100 : z}%;width:${Math.abs(x.v) / w * 100}%"></i></span><span class="vl ${cl(x.v)}">${sg(x.v, d)}</span></div>`).join("")}</div>`; };
  const lab = k => k === "blkd" ? "Low blocked shot rate" : D.names[k][0];      // in the models every factor is a plus
  const ten = L => `<ol class="ten">${L.map(([k, v], i) => `<li><b>${i + 1}</b><span class="nm">${lab(k)}</span><span class="tr"><i style="width:${v / L[0][1] * 100}%"></i></span><span class="vl">${Math.round(v * 100)}%</span></li>`).join("")}</ol>`;
  const signs = s => { const L = D.signs.filter(x => x[1] * s > 0), m = Math.abs(D.signs[0][1]); return `<ol class="ten">${L.map(([k, v], i) => `<li><b>${i + 1}</b><span class="nm">${D.names[k][0]}</span><span class="tr"><i class="${s < 0 ? "n" : ""}" style="width:${Math.abs(v) / m * 100}%"></i></span><span class="vl">${sg(v, 2)}</span></li>`).join("")}</ol>`; };
  function factors() {
    const n = k => D.names[k], A = D.acc, pc = v => Math.round(v * 100) + "%", acc = [["Predicted against actual", A.pure.r, 1]];
    // best at the top, worst at the very bottom (or the other way round)
    const S = D.every.slice().sort((a, b) => a[fac.s] == null ? 1 : b[fac.s] == null ? -1 : (a[fac.s] - b[fac.s]) * fac.d), r2 = v => v == null ? "–" : `<span class="${cl(v)}">${sg(v, 2)}</span>`;
    const th = (c, t) => `<th class="r sortable" data-c="${c}" ${fac.s === c ? `aria-sort="${fac.d < 0 ? "descending" : "ascending"}"` : ""}><span class="thl">${t}<span class="arrow${fac.d > 0 ? " up" : ""}"></span></span></th>`;
    app.innerHTML = `${head("Factors", `How rookie-season stats relate to peak 3-year ${M}.`, `<div class="toolbar ptools">${swi()}<select class="sel" id="fk" aria-label="Stat">${D.show.filter(k => k !== "best").map(k => `<option value="${k}">${D.names[k][0]}</option>`).join("")}</select></div>`, `${S3.length.toLocaleString()} rookies`)}${PICT}
      <section class="sec wide f1"><div class="sec-h"><h2>Correlation with peak 3-year ${M}</h2></div><div class="duo trio"><div><h3>Positive</h3>${signs(1)}</div><div><h3>Negative</h3>${signs(-1)}</div><div><h3>No effect</h3><ol class="ten no">${D.nothing.map(([k, v], i) => `<li><b>${i + 1}</b><span class="nm">${D.names[k][0]}</span><span class="vl">${sg(v, 2)}</span></li>`).join("")}</ol></div></div></section>
      <section class="sec wide"><div class="sec-h"><h2>Model weights</h2><p>Share of R²</p></div><div>${ten(D.top)}</div></section>
      <section class="sec"><div class="sec-h"><h2>Accuracy</h2><p>Out-of-sample r</p></div><div><div class="fit">${acc.map(([a, v, on]) => `<div class="${on ? "on" : ""}"><span>${a}</span><span class="tr"><i style="width:${v * 78}%"></i>${v.toFixed(2)}</span></div>`).join("")}</div>
        <table class="vs"><tbody>${[[`Top 20% of predictions reaching +2 ${M}`, pc(A.pure.top)], [`Bottom 80% reaching +2 ${M}`, pc(A.pure.rest)], ["MAE", A.pure.miss.toFixed(2)], ["MAE, average as prediction", A.guess.miss.toFixed(2)]].map(x => `<tr><td>${x[0]}</td><td class="r num">${x[1]}</td></tr>`).join("")}</tbody></table></div></section>
      <section class="sec wide"><div class="sec-h"><h2>All stats</h2><p>Partial r controls for the stats in the model</p></div>
        <div class="table-wrap"><table class="st-t"><thead><tr><th>Stat</th>${th(1, "r")}${th(2, "Partial r")}<th class="r">Significant</th></tr></thead><tbody>${S.slice(0, fac.all ? 999 : 20).map(s => `<tr><td class="stat-n">${n(s[0])[0]}</td><td class="r num">${r2(s[1])}</td><td class="r num">${r2(s[2])}</td><td class="r">${s[3] == null ? "–" : s[3] ? `<span class="ok">Yes</span>` : `<span class="no">No</span>`}</td></tr>`).join("")}</tbody></table></div><button class="btn ghost more" id="all">${fac.all ? "Show fewer" : `Show all ${S.length}`}</button></section>`;
    $("#fk").value = fac.k; $("#fk").onchange = e => { fac.k = e.target.value; redo(); }; redo = () => show("factors", PIC.factors(boxOf(), fac.k), fac.k);
    const keep = f => { const y = scrollY; f(); factors(); scrollTo(0, y); };
    $("#all").onclick = () => keep(() => fac.all = !fac.all);
    app.querySelectorAll("th[data-c]").forEach(t => t.onclick = () => keep(() => { const c = +t.dataset.c; fac.d = fac.s === c ? -fac.d : -1; fac.s = c; }));
  }

  // every class whose peak isn't settled yet, best predicted first
  const open = new Set();
  function next() {
    const N = R.filter(r => r.y > DONE).sort((a, b) => b.q[0] - a.q[0]), top = Math.max(...N.map(r => r.q[0]));
    const card = (k, h, L, all) => { const some = L.some(r => r.pk != null), full = open.has(k); return `<div class="nx"><div class="nx-h"><h2>${h}</h2><span>Predicted</span>${some ? `<span class="tl" data-tip="His best three seasons in a row so far, after his rookie year">So far</span>` : ""}</div><ol class="${some ? "two" : ""}">${L.slice(0, full ? 999 : 10).map((r, i) => `<li><b>${i + 1}</b><span class="av">${face(r)}</span><span class="nm"><a class="plink" href="#/player/${r.id}">${esc(r.n)}</a><small>${all ? yr(r.y) + " · " : ""}${r.t} · ${pick(r)}${r.y === 2027 && !all ? ` · ${r.m.toLocaleString()} min` : ""}</small></span><span class="tr"><i class="${r.q[0] < 0 ? "n" : ""}" style="width:${Math.min(1, Math.abs(r.q[0]) / top) * 100}%"></i></span><span class="vl ${cl(r.q[0])}">${sg(r.q[0])}</span>${some ? `<span class="sf">${r.st === "fringe" || r.pk != null && r.pk <= FR ? "Fringe" : r.pk == null ? "–" : sg(r.pk)}</span>` : ""}</li>`).join("")}</ol>${L.length > 10 ? `<button class="btn ghost more" data-o="${k}">${full ? "Show fewer" : `Show all ${L.length}`}</button>` : ""}</div>`; };
    app.innerHTML = `${head("Predictions", `Predicted peak 3-year ${M} for classes still to reach their peak.`, `<div class="toolbar ptools">${swi()}</div>`, `${N.length} rookies`)}
      <div class="nxs">${card("all", "All classes", N.map(r => ({ ...r, pk: null, st: "" })), 1)}${YEARS.filter(y => y > DONE).map(y => card(y, yr(y) + (y === 2027 ? " so far" : ""), N.filter(r => r.y === y))).join("")}</div>`;
    app.querySelectorAll("[data-o]").forEach(b => b.onclick = () => { const k = b.dataset.o === "all" ? "all" : +b.dataset.o, y = scrollY; open.has(k) ? open.delete(k) : open.add(k); next(); scrollTo(0, y); }); redo = () => show("next", null);
  }

  // how far offensive and defensive NPV move from the rookie season
  const cm = { s: "od", d: -1, m: 5, q: "", n: 20 };
  const line = (o, d, lo, hi, step, f) => { const W = 560, H = 270, L = 44, B = 28, Y = K.years, x = i => L + 10 + i * (W - L - 20) / (Y.length - 1), y = v => 10 + (hi - v) / (hi - lo) * (H - B - 10), g = []; for (let v = lo; v <= hi + 1e-9; v += step) g.push(v);
    const one = (j, c) => `<g class="${c}"><polyline points="${Y.map((r, i) => `${x(i)},${y(r[j])}`).join(" ")}"/>${Y.map((r, i) => `<circle cx="${x(i)}" cy="${y(r[j])}" r="4"/>`).join("")}</g>`, w = (W - L - 20) / (Y.length - 1);
    return `<svg class="ln" viewBox="0 0 ${W} ${H}" role="img" aria-label="Seasons 2 to 15. Offence ${Y.map(r => f(r[o])).join(", ")}. Defence ${Y.map(r => f(r[d])).join(", ")}.">${g.map(v => `<line x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 10}" y="${y(v) + 4}" text-anchor="end">${f(v)}</text>`).join("")}${Y.map((r, i) => `<text x="${x(i)}" y="${H - 4}" text-anchor="middle">${r[0]}</text>`).join("")}${one(o, "of")}${one(d, "df")}${Y.map((r, i) => `<rect x="${x(i) - w / 2}" y="0" width="${w}" height="${H}" data-tip="Season ${r[0]} (${r[1]} players) · Offence ${f(r[o])} · Defence ${f(r[d])}"/>`).join("")}</svg>`; };
  const CC = [["n", "Player", "", r => by[r[0]].n], ["g", "Seasons", "r", r => r[1]], ["o1", "Rookie O-NPV", "r", r => r[3]], ["o2", "Career", "r", r => r[4]], ["od", "Change", "r", r => r[4] - r[3]], ["d1", "Rookie D-NPV", "r", r => r[5]], ["d2", "Career", "r", r => r[6]], ["dd", "Change", "r", r => r[6] - r[5]]];
  function career() {
    const w = K.whole, f2 = v => v.toFixed(2), row = (n, a, b) => `<tr><td>${n}</td><td class="r num">${a}</td><td class="r num">${b}</td></tr>`, cols = `<thead><tr><th></th><th class="r">Offence</th><th class="r">Defence</th></tr></thead>`;
    app.innerHTML = `${head("Careers", "How offensive and defensive NPV change after the rookie season.", "", `${K.rows.filter(r => r[1] >= 5).length} players · 5+ seasons`)}${PICT}
      <section class="sec wide f1"><div class="sec-h"><h2>By season</h2><p class="lg"><span><i class="of"></i>Offensive NPV</span><span><i class="df"></i>Defensive NPV</span></p></div><div class="duo"><div><h3>r with rookie season</h3>${line(2, 3, 0, 1, .25, f2)}</div><div><h3>Average change</h3>${line(4, 5, 0, 1.5, .5, v => sg(v, 1) === "0.0" ? "0" : sg(v, 1))}</div></div></section>
      <section class="sec"><div class="sec-h"><h2>Career average after rookie season</h2></div><div><table class="vs">${cols}<tbody>${row("r with rookie season", f2(w[0][0]), f2(w[1][0]))}${row("Average change", sg(w[0][1], 2), sg(w[1][1], 2))}${row("Average absolute change", f2(w[0][2]), f2(w[1][2]))}${row("Changed by 2+", w[0][3] + "%", w[1][3] + "%")}${row("Best minus worst season", f2(w[0][4]), f2(w[1][4]))}</tbody></table></div></section>
      <section class="sec"><div class="sec-h"><h2>RAPM</h2><p>r with seasons 1–3</p></div><div><table class="vs">${cols}<tbody>${K.rapm.map(x => row(`Seasons ${x[0]} (${x[1]} players)`, f2(x[2]), f2(x[3]))).join("")}</tbody></table></div></section>
      <section class="sec wide"><div class="sec-h"><h2>Players</h2></div><div><div class="toolbar cr-t"><select class="sel" id="cm" aria-label="Seasons">${[2, 5, 8, 10].map(k => `<option value="${k}">${k}+ seasons</option>`).join("")}</select><input class="input" id="cq" type="search" placeholder="Find a player" aria-label="Find a player" autocomplete="off"><span class="count" id="cc"></span></div>
        <div class="table-wrap"><table class="st-t cr"><thead><tr>${CC.map(([k, n, c]) => `<th class="${c} sortable" data-c="${k}"><span class="thl">${n}<span class="arrow"></span></span></th>`).join("")}</tr></thead><tbody id="cb"></tbody></table></div><button class="btn ghost more" id="cn">Show more</button></div></section>`;
    $("#cm").value = cm.m; $("#cq").value = cm.q; $("#cm").onchange = e => { cm.m = +e.target.value; cm.n = 20; crows(); }; $("#cq").oninput = e => { cm.q = e.target.value; cm.n = 20; crows(); }; $("#cn").onclick = () => { cm.n += 60; crows(); };
    app.querySelectorAll("th[data-c]").forEach(h => h.onclick = () => { const k = h.dataset.c; cm.d = cm.s === k ? -cm.d : k === "n" ? 1 : -1; cm.s = k; crows(); }); crows(); redo = () => show("careers", PIC.careers(boxOf()));
  }
  const fold = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  function crows() {
    const f = CC.find(c => c[0] === cm.s)[3], q = fold(cm.q.trim()), L = K.rows.filter(r => r[1] >= cm.m && (!q || fold(by[r[0]].n).includes(q))).sort((a, b) => { const u = f(a), v = f(b); return (typeof u === "string" ? u.localeCompare(v) : u - v) * cm.d; }), c = v => `<td class="r num ${cl(v)}">${sg(v)}</td>`;
    $("#cb").innerHTML = L.slice(0, cm.n).map(r => `<tr><td><a class="plink" href="#/player/${r[0]}">${esc(by[r[0]].n)}</a><small>${yr(by[r[0]].y)}${r[2] ? " · active" : ""}</small></td><td class="r num muted">${r[1]}</td>${c(r[3])}${c(r[4])}${c(r[4] - r[3]).replace("num", "num ch")}${c(r[5])}${c(r[6])}${c(r[6] - r[5]).replace("num", "num ch")}</tr>`).join("") || `<tr><td colspan="8" class="stub">Nobody matches.</td></tr>`;
    $("#cc").textContent = `${L.length} players`; $("#cn").style.display = L.length <= cm.n ? "none" : "";
    app.querySelectorAll("th[data-c]").forEach(h => { const on = h.dataset.c === cm.s; on ? h.setAttribute("aria-sort", cm.d > 0 ? "ascending" : "descending") : h.removeAttribute("aria-sort"); h.querySelector(".arrow").classList.toggle("up", on && cm.d > 0); });
  }

  const GROUPS = [["Scoring", ["ts", "sm", "ft", "fg3", "rim_pct", "usg", "fta100", "unast"]], ["Passing and rebounds", ["ast", "ast_tov", "a_3", "tov", "orb", "drb"]], ["Defence and role", ["stl", "blk", "stk_pf", "pf", "on_off", "best", "ddbl", "starts", "mpg"]]], LESS = new Set(["tov", "pf"]);
  function player(id) {
    const r = by[id]; if (!r) return location.hash = "#/list"; redo = () => MARKS.set({}, true); const [tn, col] = team(r.t), all = place(R, x => x.q[0]), ap = place(old, pkv);
    const big = (k, v, s) => `<div><span class="k">${k}</span><b>${v}</b><small>${s}</small></div>`, peak = r.st === "fringe" ? ["Fringe", "or out of the NBA"] : r.pk == null ? ["–", "too early"] : [sg(r.pk), r.pe ? `${yr(r.pe - 2).slice(0, 4)}–${String(r.pe).slice(2)}${r.st === "sofar" ? " · so far" : ` · #${ap.get(id)}`}` : ""];
    const H = r.s, hi = Math.max(1, ...H.map(x => x[1])), lo = Math.min(0, ...H.map(x => x[1])), w = hi - lo, y = v => (hi - v) / w * 190 + 16, pk = e => r.st !== "fringe" && e === r.pe;
    const hist = H.map(([e, v]) => { const top = Math.min(y(v), y(0)), h = Math.abs(y(v) - y(0)); return `<div class="${pk(e) ? "pk" : ""}" data-tip="${e - 3}–${String(e).slice(2)}"><i style="top:${top}px;height:${Math.max(2, h)}px"></i><b style="top:${v < 0 ? y(v) + 1 : y(v) - 19}px">${sg(v)}</b><span>${String(e - 3).slice(2)}–${String(e).slice(2)}</span></div>`; }).join("");
    const why = (L, q) => `<div class="half"><p class="sum b"><span>Average rookie</span><span>${sg(q[1])}</span></p>${bars(L.map((g, i) => ({ n: lab(g[0]), v: q[2][i] })), 1)}<p class="sum"><span>Predicted</span><span class="${cl(q[0])}">${sg(q[0])}</span></p></div>`;
    app.innerHTML = `<div class="pg pg-player"><div class="side"><div class="crumbs"><a href="#/list">Back to all rookies</a></div><div class="hero" style="--team:${col}"><div class="who"><h1>${esc(r.n)}</h1><p class="sub">${[yr(r.y) + (now(r) ? " so far" : ""), tn, r.pick == null ? "Undrafted" : "Pick " + r.pick, `Age ${r.age}`, inch(r.ht), `${r.g} games`].map(x => `<span>${x}</span>`).join("").replace("<span>", "<span class='f'>")}</p></div>
      <div class="nums">${big("Predicted", sg(r.q[0]), `#${all.get(id)} of ${all.n}`)}${big("Peak " + M, ...peak)}</div>${r.ph ? `<div class="shot"><img src="${r.ph.replace("&w=260&h=189", "&w=1000&h=727").replace("260x190", "1040x760")}" alt="" onerror="this.parentNode.remove()"></div>` : ""}</div></div></div>
      <section class="sec first"><div class="sec-h"><h2>Prediction</h2><div class="toolbar">${swi()}</div></div><div>${why(D.top, r.q)}</div></section>
      ${H.length ? `<section class="sec"><div class="sec-h"><h2>3-year ${M}</h2></div><div><div class="hist">${hist}</div>${r.pe && r.st !== "fringe" ? `<div class="key"><span><i style="background:var(--pos)"></i>${r.y <= DONE ? "Peak" : "Peak so far"}</span></div>` : ""}</div></section>` : ""}
      <section class="sec wide"><div class="sec-h"><h2>Rookie stats</h2><p>Percentile among rookies</p></div><div class="stcards">${GROUPS.map(([g, ks]) => `<div class="stcard"><h3>${g}</h3><dl>${ks.map(k => { const [v, p] = r.x[D.show.indexOf(k)], [n, t, u] = D.names[k], c = LESS.has(k) ? 99 - p : p; return `<div><dt><span class="tl" data-tip="${t}">${n}</span></dt><dd>${v == null ? "–" : (k === "on_off" || k === "sm" ? sg(v) : v) + u}</dd><dd class="pc ${c >= 75 ? "pos" : c <= 25 ? "neg" : ""}">${c}</dd></div>`; }).join("")}</dl></div>`).join("")}</div></section>`;
  }

  let was = "", spot = 0, last = 0; const PAGE = { list, next, factors, careers: career, player, home }, NAME = { list: "Rookies", next: "Predictions", factors: "Factors", careers: "Careers" };
  function go() {
    const h = location.hash.replace(/^#\/?/, "").split("/"), v = h[0] ? (PAGE[h[0]] ? h[0] : "list") : "home"; if (was === "list") spot = last;
    root.classList.toggle("rh", v === "home"); rows.ready = false; redo = () => {}; PAGE[v](h[1]); scrollTo(0, v === "list" && was === "player" ? spot : 0); rows.ready = v === "list"; if (v !== "home" && v !== "list") redo();
    document.querySelectorAll(".nav a").forEach(a => a.dataset.r === (v === "player" ? "list" : v) ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
    document.title = (v === "player" && by[h[1]] ? by[h[1]].n + " · " : NAME[v] && v !== "list" ? NAME[v] + " · " : "") + (v === "home" || v === "list" ? "Rookies · NPV" : "NPV"); if (was && was !== v && !matchMedia("(prefers-reduced-motion: reduce)").matches) app.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: "ease-out" }); was = v; tip.classList.remove("on"); root.style.cursor = "";
  }
  app.addEventListener("click", e => { const b = e.target.closest("[data-m]"); if (!b || b.dataset.m === mode) return; side(b.dataset.m); try { localStorage.setItem("npv-rookies", mode); } catch { }
    const h = location.hash.replace(/^#\/?/, "").split("/"), v = PAGE[h[0]] ? h[0] : "list", y = scrollY; rows.ready = false; redo = () => {}; PAGE[v](h[1]); rows.ready = v === "list"; if (v !== "list") redo(); scrollTo(0, y); $(`[data-m="${mode}"]`)?.focus({ preventScroll: true }); });
  addEventListener("scroll", () => { if (was === "list" && /^#\/list/.test(location.hash)) last = scrollY; }, { passive: true });
  let rz; const again = () => { show.quick = true; redo(); show.quick = false; }; addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(again, 60); });
  // find a rookie
  const pal = $("#palette"), pq = $("#pq"); let hit = 0;
  const find = () => { const q = fold(pq.value.trim()), L = q ? R.filter(r => fold(r.n).includes(q)).sort((a, b) => fold(b.n).startsWith(q) - fold(a.n).startsWith(q) || (val(b) ?? b.q[0]) - (val(a) ?? a.q[0])).slice(0, 8) : []; hit = clamp(hit, 0, Math.max(0, L.length - 1)); $("#pr").innerHTML = L.map((r, i) => `<a class="opt-row${i === hit ? " active" : ""}" href="#/player/${r.id}"><span class="nm">${esc(r.n)}</span><span class="meta">${yr(r.y)} · ${r.t}</span></a>`).join("") || (q ? `<p class="hd">Nobody matches.</p>` : ""); };
  const pop = o => { pal.classList.toggle("open", o); pal.setAttribute("aria-hidden", !o); if (o) { pq.value = ""; hit = 0; find(); setTimeout(() => pq.focus(), 30); } else pq.blur(); };
  $("#open-search").onclick = () => pop(true); pal.onclick = e => { if (e.target === pal || e.target.closest("a")) pop(false); }; pq.oninput = () => { hit = 0; find(); };
  addEventListener("keydown", e => { const o = pal.classList.contains("open"); if (e.key === "/" && !o && !/INPUT|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); pop(true); } else if (o && e.key === "Escape") pop(false); else if (o && /Arrow(Up|Down)/.test(e.key)) { e.preventDefault(); hit += e.key === "ArrowDown" ? 1 : -1; find(); } else if (o && e.key === "Enter") { const a = $("#pr .active"); if (a) { location.hash = a.getAttribute("href"); pop(false); } } });
  const tip = $("#tipbox"); document.addEventListener("mouseover", e => { const t = e.target.closest("[data-tip]"); if (!t) return tip.classList.remove("on"); tip.textContent = t.dataset.tip; const b = t.getBoundingClientRect(); tip.classList.add("on"); tip.style.left = Math.max(8, Math.min(innerWidth - tip.offsetWidth - 8, b.left)) + "px"; tip.style.top = (b.bottom + tip.offsetHeight + 12 > innerHeight ? b.top - tip.offsetHeight - 8 : b.bottom + 8) + "px"; });
  $("#theme").onclick = () => { const d = document.documentElement.dataset, t = d.theme = d.theme === "dark" ? "light" : "dark"; try { localStorage.setItem("npv-theme", t); } catch { } again(); };
  history.scrollRestoration = "manual"; addEventListener("hashchange", go); go();
})();
