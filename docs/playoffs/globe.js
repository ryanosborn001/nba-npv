// The dots. One dot per playoff run of 250+ possessions; they are the ball on the home page and re-form into a chart for every section.
window.GLOBE = (() => {
  const cv = document.getElementById("cv"), cx = cv.getContext("2d"), still = matchMedia("(prefers-reduced-motion:reduce)").matches, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  let P = [], n = 0, W = 0, H = 0, D = 1, box = { x: 0, y: 0, w: 1, h: 1 }, mode = { k: "ball" }, t0 = 0, ry = 0, rx = -.32, hot = -1, drag = null, raf = 0, A = null, on = {}, ink = "#000", dim = "#777", MS = 620;
  const G = Math.PI * (3 - Math.sqrt(5)), rnd = i => { const s = Math.sin(i * 127.1) * 43758.5; return s - Math.floor(s); };
  let X, Y, O, S, x0, y0, o0, s0, x1, y1, o1, s1, bx, by, bz;
  function data(dots) { P = dots; n = P.length; [X, Y, O, S, x0, y0, o0, s0, x1, y1, o1, s1, bx, by, bz] = Array.from({ length: 15 }, () => new Float32Array(n)); S.fill(1); }
  const shown = i => !P[i].est || mode.est;
  // the ball: oldest playoffs at the top, newest at the bottom; good runs stand off the surface
  // turning it by hand: scrolling over the ball takes you round it, moving the mouse looks to that side. Both glide (gy, gx = turn still to make)
  let gy = 0, gx = 0, mp = null, seen = 0, last = 0, paged = 0;
  function over(e) { if (mode.k !== "ball" || mode.off) return null; const r = cv.getBoundingClientRect(), R = Math.min(box.w, box.h) / 2 / 1.12, u = (e.clientX - r.left - box.x - box.w / 2) / R, v = (e.clientY - r.top - box.y - box.h / 2) / R; return Math.hypot(u, v) < 1.15 ? [u, v] : null; }
  function glide(now) { const k = still ? 1 : 1 - Math.exp(-Math.min(50, now - last || 16) / 85), x = clamp(rx + gx * k, -1.2, 1.2); last = now; ry += gy * k; gy *= 1 - k; rx = x; gx *= 1 - k; const go = Math.abs(gy) + Math.abs(gx) > .002; if (!go) gy = gx = 0; return go; }
  function ball() { let m = 0; for (let i = 0; i < n; i++) if (shown(i)) m++; let j = 0, top = -1;
    for (let i = 0; i < n; i++) { if (!shown(i)) continue; const y = 1 - 2 * (j + .5) / m, r = Math.sqrt(1 - y * y), a = j * G, h = 1 + Math.max(0, P[i].npv - 3.5) * .055; bx[i] = Math.cos(a) * r * h; by[i] = y * h; bz[i] = Math.sin(a) * r * h; j++; if (top < 0 || P[i].npv > P[top].npv) top = i; }
    ry = Math.atan2(bz[top], bx[top]) - .55; }
  // a chart: every dot gets a place, a strength and a size
  const sx = (v, a, b) => box.x + box.w * (v - a) / (b - a), sy = (v, a, b) => box.y + box.h - box.h * (v - a) / (b - a), size = v => .95 + Math.max(0, v) * .19;
  function place() { A = null; const k = mode.k; if (k === "ball") return; const lit = mode.lit || null;
    if (k === "years") { const ys = []; for (let i = 0; i < n; i++) if (shown(i) && !ys.includes(P[i].y)) ys.push(P[i].y); ys.sort((a, b) => a - b); const a = ys[0], b = ys[ys.length - 1] + 1, lo = -7, hi = 13.4;
      for (let i = 0; i < n; i++) { const p = P[i]; x1[i] = sx(p.y + .5 + (rnd(i) - .5) * .5, a, b); y1[i] = sy(p.npv, lo, hi); s1[i] = size(p.npv); o1[i] = !shown(i) ? 0 : mode.id ? (p.id === mode.id ? 1 : .16) : mode.y ? (p.y === mode.y && (!lit || lit(p)) ? 1 : .15) : .25 + clamp(p.npv / 9, 0, .75); if (mode.id && p.id === mode.id) { x1[i] = sx(p.y + .5, a, b); s1[i] = 5; } }
      A = { x: ys.filter((y, i) => box.w / ys.length > 34 || y % (box.w / ys.length < 8 ? 10 : 5) === 0).map(y => [sx(y + .5, a, b), box.w / ys.length > 34 ? "’" + String(y).slice(2) : y, y === mode.y]), y: [[sy(0, lo, hi), "0"], [sy(10, lo, hi), "+10"], [sy(5, lo, hi), "+5"]], years: ys, a, b }; return; }
    // charts with one dot per player (careers), or per run
    const V = mode.at, list = [], seen = new Map(); for (let i = 0; i < n; i++) { const p = P[i], q = shown(i) ? V(p) : null; o1[i] = 0; if (!q) { x1[i] = X[i]; y1[i] = Y[i]; s1[i] = .8; continue; } const u = q[3]; if (seen.has(u)) { list.push([i, q, seen.get(u)]); continue; } seen.set(u, i); list.push([i, q, i]); }
    const R = mode.range || [0, 1, 0, 1];
    if (k === "swarm") { const main = list.filter(q => q[0] === q[2]).sort((a, b) => b[1][2] - a[1][2]), bin = (v, s) => Math.round(sx(clamp(v, R[0], R[1]), R[0], R[1]) / s), fits = r => { const c = {}; let m = 0; main.forEach(([, q]) => { const b = bin(q[0], r * 2.15); m = Math.max(m, c[b] = (c[b] || 0) + 1); }); return m * r * 2.15 < box.h - 40; };
      let r = 7, most = 0; while (r > 2 && !fits(r)) r -= .25; const step = r * 2.15, bins = new Map();
      main.forEach(([i, q]) => { const b = bin(q[0], step), c = bins.get(b) || 0; bins.set(b, c + 1); most = Math.max(most, c + 1); x1[i] = b * step; y1[i] = c; });
      const up = Math.min(step, (box.h - 26) / Math.max(1, most)); main.forEach(([i, q]) => { y1[i] = box.y + box.h - 22 - (y1[i] + .5) * up; s1[i] = Math.min(r, Math.max(1.3, up * .47 + .6)); o1[i] = lit ? (lit(P[i]) ? 1 : .15) : .78; });
      const T = mode.ticks || []; A = { x: T.map(v => [sx(v, R[0], R[1]), (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v)]), y: [], base: box.y + box.h - 22, name: mode.xn }; }
    else { list.forEach(([i, q]) => { x1[i] = sx(clamp(q[0], R[0], R[1]), R[0], R[1]); y1[i] = sy(clamp(q[1], R[2], R[3]), R[2], R[3]); s1[i] = size(q[2]) + .5; o1[i] = lit ? (lit(P[i]) ? 1 : .15) : .4 + clamp(q[2] / 9, 0, .6); });
      A = { x: (mode.ticks || []).map(v => [sx(v, R[0], R[1]), mode.plain ? Math.floor(v) : (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v)]), y: (mode.yticks || []).map(v => [sy(v, R[2], R[3]), (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v)]), name: mode.xn, yname: mode.yn, diag: mode.diag ? (([a, b]) => [sx(a, R[0], R[1]), sy(a, R[2], R[3]), sx(b, R[0], R[1]), sy(b, R[2], R[3])])([Math.max(R[0], R[2]), Math.min(R[1], R[3])]) : null }; }
    list.forEach(([i, q, u]) => { if (i !== u) { x1[i] = x1[u]; y1[i] = y1[u]; s1[i] = s1[u]; o1[i] = 0; } }); }
  function spin() { const cyy = Math.cos(ry), syy = Math.sin(ry), cxx = Math.cos(rx), sxx = Math.sin(rx), R = Math.min(box.w, box.h) / 2 / 1.12, CX = box.x + box.w / 2, CY = box.y + box.h / 2, lit = mode.lit;
    for (let i = 0; i < n; i++) { if (!shown(i)) { o1[i] = 0; x1[i] = X[i]; y1[i] = Y[i]; continue; } const a = bx[i], c = bz[i], u = a * cyy + c * syy, z0 = c * cyy - a * syy, v = by[i] * cxx - z0 * sxx, z = by[i] * sxx + z0 * cxx, k = 1 / (1 - z * .16);
      x1[i] = CX + u * R * k; y1[i] = CY - v * R * k; o1[i] = clamp(.56 + z * .42, .07, 1); s1[i] = (.75 + Math.max(0, P[i].npv) * .19 * (.55 + .45 * z)) * clamp(R / 260, .72, 1); if (lit && !lit(P[i])) o1[i] *= .22; if (mode.off) o1[i] = 0; } return [CX, CY, R]; }
  const ease = t => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
  function draw(now) { raf = 0; const m = t0 ? clamp((now - t0) / MS, 0, 1) : 1, e = ease(m); if (m === 1) t0 = 0; const isBall = mode.k === "ball"; let c = null, moved = false;
    if (isBall) { if (gy || gx) { moved = true; if (glide(now) && now - seen < 70) moved = false; else seen = now; } else { last = 0; if (!drag && hot < 0 && !still) ry += .0016; } c = spin(); }
    cx.setTransform(D, 0, 0, D, 0, 0); cx.clearRect(0, 0, W, H); cx.fillStyle = ink;
    if (A) axes(e); for (let i = 0; i < n; i++) { X[i] = x0[i] + (x1[i] - x0[i]) * e; Y[i] = y0[i] + (y1[i] - y0[i]) * e; O[i] = o0[i] + (o1[i] - o0[i]) * e; S[i] = s0[i] + (s1[i] - s0[i]) * e; if (O[i] < .02) continue; cx.globalAlpha = O[i]; const s = S[i]; if (s < 1.15) cx.fillRect(X[i] - s, Y[i] - s, s * 2, s * 2); else { cx.beginPath(); cx.arc(X[i], Y[i], s, 0, 7); cx.fill(); } }
    if (c && !mode.off) { cx.globalAlpha = .16 * e; cx.strokeStyle = ink; cx.lineWidth = 1; cx.beginPath(); cx.arc(c[0], c[1], c[2] * 1.012, 0, 7); cx.stroke(); }
    if (mode.id) { const q = []; for (let i = 0; i < n; i++) if (P[i].id === mode.id && O[i] > .3) q.push(i); q.sort((a, b) => P[a].y - P[b].y); cx.strokeStyle = cx.fillStyle = mode.color; cx.lineWidth = 1.5; cx.globalAlpha = .55 * e; cx.beginPath(); q.forEach((i, j) => j ? cx.lineTo(X[i], Y[i]) : cx.moveTo(X[i], Y[i])); cx.stroke(); cx.globalAlpha = 1; q.forEach(i => { cx.beginPath(); cx.arc(X[i], Y[i], P[i].y === mode.y ? 8 : 5, 0, 7); cx.fill(); }); }
    const f = mode.off ? -1 : hot >= 0 ? hot : focus(); if (f >= 0 && !(mode.id && hot < 0)) { cx.globalAlpha = O[f] > .25 || hot >= 0 ? 1 : .3; cx.fillStyle = "#1490e0"; cx.beginPath(); cx.arc(X[f], Y[f], Math.max(4.5, S[f] + 2), 0, 7); cx.fill(); } cx.globalAlpha = 1;
    if (moved && mp && !drag && !t0) near(mp);
    if (m < 1 || drag || (isBall && (gy || gx)) || (isBall && !mode.off && !still && hot < 0 && !document.hidden && scrollY < box.y + box.h)) kick(); }
  function axes(e) { cx.font = '12px "Hanken Grotesk",sans-serif'; cx.textBaseline = "alphabetic"; cx.lineWidth = 1; cx.strokeStyle = ink; const b = box.y + box.h;
    (A.y || []).forEach(([y, s]) => { cx.globalAlpha = .1 * e; cx.beginPath(); cx.moveTo(box.x, y); cx.lineTo(box.x + box.w, y); cx.stroke(); cx.globalAlpha = e; cx.fillStyle = dim; cx.textAlign = "right"; cx.fillText(s, box.x - 8, y + 4); });
    if (A.base) { cx.globalAlpha = .2 * e; cx.beginPath(); cx.moveTo(box.x, A.base); cx.lineTo(box.x + box.w, A.base); cx.stroke(); }
    if (A.diag) { cx.globalAlpha = .3 * e; cx.beginPath(); cx.moveTo(A.diag[0], A.diag[1]); cx.lineTo(A.diag[2], A.diag[3]); cx.stroke(); }
    cx.textAlign = "center"; cx.globalAlpha = e; (A.x || []).forEach(([x, s, hi]) => { cx.fillStyle = hi ? ink : dim; cx.fillText(s, x, b + (A.base ? -4 : 18)); });
    cx.fillStyle = dim; if (A.name) { cx.textAlign = "right"; cx.fillText(A.name, box.x + box.w, b + (A.base ? 16 : 36)); } if (A.yname) { cx.textAlign = "left"; cx.fillText(A.yname, box.x, box.y - 8); } cx.fillStyle = ink; cx.globalAlpha = 1; }
  let fid = null; function focus() { if (fid !== mode) { fid = mode; mode.f = mode.focus ? P.findIndex((p, i) => shown(i) && mode.focus(p) && (mode.k === "ball" || o1[i] > 0)) : -1; } return mode.f; }
  function kick() { if (!raf) raf = requestAnimationFrame(draw); }
  function keep() { x0.set(X); y0.set(Y); o0.set(O); s0.set(S); }
  function fit() { D = Math.min(2, devicePixelRatio || 1); W = document.documentElement.clientWidth; H = Math.max(innerHeight, box.y + box.h + 50); cv.style.width = W + "px"; cv.style.height = H + "px"; if (cv.width !== Math.round(W * D) || cv.height !== Math.round(H * D)) { cv.width = Math.round(W * D); cv.height = Math.round(H * D); } }
  function set(m, b, quick) { const was = mode; keep(); mode = m; box = b; hot = -1; fid = null; gy = gx = 0; if (m.k === "ball" && (was.k !== "ball" || !!was.est !== !!m.est || !bx[n - 1])) ball(); fit(); place(); t0 = still || quick ? 0 : performance.now(); if (!t0) { if (m.k === "ball") spin(); x0.set(x1); y0.set(y1); o0.set(o1); s0.set(s1); } if (cv.style.pointerEvents !== "auto") cv.style.pointerEvents = "auto"; kick(); }
  function burst() { for (let i = 0; i < n; i++) { const a = rnd(i) * 6.3, r = innerHeight * (.5 + rnd(i + 9)); X[i] = innerWidth / 2 + Math.cos(a) * r; Y[i] = innerHeight / 2 + Math.sin(a) * r; O[i] = 0; S[i] = .6; } }
  function near(e, touch) { const r = cv.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top; let b = -1, d = (touch ? 30 : 18) ** 2; for (let i = 0; i < n; i++) { if (O[i] < (mode.k === "ball" ? .42 : .1)) continue; const z = (X[i] - px) ** 2 + (Y[i] - py) ** 2 - S[i] * 14; if (z < d) { d = z; b = i; } } point(b); return b; }
  function point(i, quiet) { if (i === hot) return; hot = i; cv.style.cursor = i >= 0 ? "pointer" : mode.k === "ball" ? "grab" : ""; if (!quiet && on.hover) on.hover(i < 0 ? null : P[i]); kick(); }
  cv.onpointerdown = e => { if (e.button) return; drag = { x: e.clientX, y: e.clientY, ry, rx, far: false, was: hot, touch: e.pointerType !== "mouse" }; gy = gx = 0; mp = null; cv.setPointerCapture(e.pointerId); };
  cv.onpointermove = e => { if (drag) { const a = e.clientX - drag.x, b = e.clientY - drag.y; if (Math.hypot(a, b) > 5) drag.far = true; if (drag.far && mode.k === "ball") { ry = drag.ry + a * .006; if (!drag.touch) rx = clamp(drag.rx - b * .004, -1.2, 1.2); point(-1); kick(); } } else if (e.pointerType === "mouse") { const q = over(e), w = mp && over(mp); if (q && w) { gy -= (q[0] - w[0]) * .9; gx -= (q[1] - w[1]) * .75; kick(); } mp = { clientX: e.clientX, clientY: e.clientY }; if (!t0) near(e); } };
  cv.addEventListener("wheel", e => { if (e.ctrlKey) return; if (!over(e) || performance.now() - paged < 200) { paged = performance.now(); return; } e.preventDefault(); const d = (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * (e.deltaMode ? 33 : 1); gy = clamp(gy + clamp(d, -200, 200) * .0035, -3, 3); mp = { clientX: e.clientX, clientY: e.clientY }; kick(); }, { passive: false });
  cv.onpointerup = e => { const d = drag; drag = null; if (d && !d.far) { const i = near(e, d.touch); if (i >= 0 && on.pick && (!d.touch || i === d.was)) on.pick(P[i], mode); else if (mode.k === "years" && A && !mode.id && i < 0 && on.year) { const r = cv.getBoundingClientRect(), y = Math.floor(A.a + (e.clientX - r.left - box.x) / box.w * (A.b - A.a)); if (A.years.includes(y)) on.year(y); } } kick(); };
  cv.onpointercancel = () => { drag = null; kick(); }; cv.onpointerleave = e => { if (!drag && e.pointerType === "mouse") { mp = null; point(-1); } };
  addEventListener("scroll", kick, { passive: true }); document.addEventListener("visibilitychange", kick);
  return { data, set, burst, on, ink(a, b) { ink = a; dim = b; kick(); }, light(f) { let k = -1; if (f) for (let i = 0; i < n; i++) if (O[i] > .05 && f(P[i])) { k = i; break; } point(k, true); }, get mode() { return mode; }, get turn() { return [ry, rx]; }, get list() { return P; } };
})();
