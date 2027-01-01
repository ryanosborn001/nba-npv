// One mark per rookie, each a line with a dot on its end. They are the fan on the home page and re-form into a chart for every page.
window.MARKS = (() => {
  const cv = document.getElementById("cv"), cx = cv.getContext("2d"), calm = matchMedia("(prefers-reduced-motion: reduce)").matches, MS = 620, F = 6, BLUE = "#1490e0", on = {};
  let R = [], n = 0, A, B, C, D = 1, W = 0, H = 0, t0 = 0, raf = 0, hot = -1, mode = null, ink = "#000", dim = "#777";   // A from, B to, C now: x0 y0 x1 y1 size strength
  const ease = t => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2, css = k => getComputedStyle(document.documentElement).getPropertyValue(k).trim();
  function data(L) { R = L; n = L.length; A = new Float32Array(n * F); B = new Float32Array(n * F); C = new Float32Array(n * F); }
  // m: at(r) gives [x0, y0, x1, y1, size, strength] on the page, or null; axes(cx) draws behind; top is the rookie picked out when nothing is pointed at
  function set(m, quick) {
    const first = !mode; mode = m; hot = -1; cv.style.cursor = ""; D = Math.min(2, devicePixelRatio || 1); W = document.documentElement.clientWidth; H = Math.max(innerHeight, m.h || 0); cv.style.width = W + "px"; cv.style.height = H + "px";
    if (cv.width !== Math.round(W * D) || cv.height !== Math.round(H * D)) { cv.width = Math.round(W * D); cv.height = Math.round(H * D); }
    ink = css("--ink"); dim = css("--ink-3"); A.set(C);
    for (let i = 0; i < n; i++) { const p = m.at ? m.at(R[i]) : null, k = i * F; if (p) { B.set(p, k); if (C[k + 5] < .02) { A.set(first && m.from ? [...m.from, ...m.from, .6, 0] : [p[0], p[1], p[2], p[3], p[4], 0], k); } } else { B.set(C.subarray(k, k + F), k); B[k + 5] = 0; } }
    t0 = quick || calm ? 0 : performance.now(); kick();
  }
  function kick() { if (!raf) raf = requestAnimationFrame(draw); }
  function draw(now) {
    raf = 0; const m = t0 ? Math.min(1, Math.max(0, (now - t0) / MS)) : 1, e = ease(m); if (m === 1) t0 = 0;
    for (let i = 0; i < n * F; i++) C[i] = A[i] + (B[i] - A[i]) * e;
    cx.setTransform(D, 0, 0, D, 0, 0); cx.clearRect(0, 0, W, H); if (!mode) return; if (mode.axes) { cx.globalAlpha = e; cx.font = '12.5px "Hanken Grotesk", sans-serif'; cx.lineWidth = 1; mode.axes(cx, ink, dim, e); }
    const one = (k, a, s) => { cx.globalAlpha = a; if (Math.abs(C[k] - C[k + 2]) + Math.abs(C[k + 1] - C[k + 3]) > 1) { cx.globalAlpha = a * .55; cx.beginPath(); cx.moveTo(C[k], C[k + 1]); cx.lineTo(C[k + 2], C[k + 3]); cx.stroke(); cx.globalAlpha = a; } cx.beginPath(); cx.arc(C[k + 2], C[k + 3], s, 0, 7); cx.fill(); };
    cx.fillStyle = cx.strokeStyle = ink; cx.lineWidth = 1; for (let i = 0; i < n; i++) { const k = i * F; if (C[k + 5] > .02) one(k, C[k + 5], C[k + 4]); }
    const f = hot >= 0 ? hot : mode.top ? R.indexOf(mode.top) : -1; if (f >= 0 && C[f * F + 5] > .02) { cx.fillStyle = cx.strokeStyle = BLUE; cx.lineWidth = 2.5; const k = f * F; cx.globalAlpha = .9; cx.beginPath(); cx.moveTo(C[k], C[k + 1]); cx.lineTo(C[k + 2], C[k + 3]); cx.stroke(); cx.globalAlpha = 1; cx.beginPath(); cx.arc(C[k + 2], C[k + 3], Math.max(5.5, C[k + 4] + 2), 0, 7); cx.fill(); }
    cx.globalAlpha = 1; if (m < 1) kick();
  }
  function find(e) { if (!mode || !mode.at || e.target.closest("a, button, input, select, table, .topbar, .palette")) return -1; const x = e.pageX, y = e.pageY; let b = -1, d = 1e9;
    for (let i = 0; i < n; i++) { const k = i * F; if (C[k + 5] < .12) continue; let q = Math.hypot(C[k + 2] - x, C[k + 3] - y) - C[k + 4]; if (q > 16) { const ux = C[k + 2] - C[k], uy = C[k + 3] - C[k + 1], l = ux * ux + uy * uy; if (l < 4) continue; const t = Math.max(0, Math.min(1, ((x - C[k]) * ux + (y - C[k + 1]) * uy) / l)); q = Math.hypot(C[k] + t * ux - x, C[k + 1] + t * uy - y) * 2 + 8; if (q > 22) continue; } if (q < d) { d = q; b = i; } } return b; }
  addEventListener("pointermove", e => { if (t0) return; const i = find(e); if (i === hot) return; hot = i; document.documentElement.style.cursor = i >= 0 ? "pointer" : ""; on.hover?.(i < 0 ? null : R[i]); kick(); });
  addEventListener("click", e => { const i = find(e); if (i >= 0) { document.documentElement.style.cursor = ""; on.pick?.(R[i]); } });
  return { data, set, on };
})();
