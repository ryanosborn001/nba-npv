// intro.js: the opening, shown once a visit when the site is opened on the Players page. Every player is a tick on one line; a marker runs from
// worst to best, the line opens onto the page and No. 1 lands in his own row. A click, a key or a scroll goes straight in.
// index.html decides whether it plays (data-in on <html>). Runs after data.js and before app.js, and starts once the page behind it is drawn.
(() => {
  const root = document.documentElement; if (!root.dataset.in) return;
  const D = window.NPV, frame = () => new Promise(r => { const t = setTimeout(r, 80); requestAnimationFrame(() => { clearTimeout(t); r(); }); }), wait = ms => new Promise(r => setTimeout(r, ms));
  let opened; window.NPVopen = new Promise(r => { opened = r; });   // app.js holds its background downloads until this is done
  const IN = { fmt: (v, d = 1) => (Math.abs(v).toFixed(d) == 0 ? "" : v > 0 ? "+" : "\u2212") + Math.abs(v).toFixed(d), start };
  async function start(p) {
    const el = document.createElement("div"); el.id = "in"; document.body.insertBefore(el, document.body.firstChild); p.build(el);
    let skip, on = true; const skipped = new Promise(r => { skip = () => r("skip"); }), ev = new AbortController(), o = { signal: ev.signal, passive: true };
    el.addEventListener("click", e => { const a = e.target.closest("a"); if (a && !e.metaKey && !e.ctrlKey) { e.preventDefault(); if (a.hash !== (location.hash || "#/")) location.hash = a.hash; } if (on) skip(); });
    addEventListener("keydown", e => { if (!["Shift", "Meta", "Control", "Alt"].includes(e.key)) skip(); }, { signal: ev.signal }); addEventListener("wheel", skip, o); addEventListener("touchmove", skip, o); addEventListener("hashchange", skip, o); addEventListener("resize", () => p.resize(skip), o);
    // the page is drawn underneath from the start, so there is nothing left to paint when the line opens
    let r = "skip"; try {
      if (document.readyState === "loading") await new Promise(r => document.addEventListener("DOMContentLoaded", r, { once: true }));
      root.dataset.in = "2"; await Promise.race([document.fonts ? document.fonts.load('500 40px "Hanken Grotesk"') : 0, wait(400), skipped]); await frame(); await frame();
      r = await Promise.race([p.enter(), skipped, wait(9000).then(() => "skip")]);
    } catch (e) { console.error(e); }
    on = false; ev.abort(); el.inert = true; el.style.pointerEvents = "none";
    if (r === "skip") try { p.rest(); await Promise.race([p.leave(), wait(1200)]); } catch (e) { console.error(e); }
    p.stop(); el.remove(); delete root.dataset.in; opened();
  }

  const P = D.players.filter(p => p.poss >= 250).sort((a, b) => a.npv - b.npv), N = P.length, BEST = P[N - 1], LO = P[0].npv, HI = P[N - 1].npv;
  const cl = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), out = (x, k = 4) => 1 - Math.pow(1 - cl(x), k), io = x => (x = cl(x)) < .5 ? 8 * x ** 4 : 1 - Math.pow(-2 * x + 2, 4) / 2, io3 = x => (x = cl(x)) < .5 ? 4 * x ** 3 : 1 - Math.pow(-2 * x + 2, 3) / 2, soft = x => (x = cl(x), x * x * (3 - 2 * x));
  const maxP = Math.max(...P.map(p => p.poss)), size = P.map(p => .3 + .7 * Math.sqrt(p.poss / maxP)), seed = P.map((_, i) => (i * 7919 % 997) / 997);
  const T = { line: 480, ticks: 160, race: 880, stop: 2130, slit: 2230, open: 2500, end: 3420 };
  let el, cv, x, W, H, dpr, L, v0, a, b, half, small, col, run = 0, S, fly = [], undo = [], shown = -1, box;
  const $ = s => el.querySelector(s), at = v => a + (v - LO) / (HI - LO) * (b - a), fresh = () => ({ line: 0, fall: 0, race: -1, hit: 0, slit: 0, open: 0 }); S = fresh();

  // copies of the site's own elements, in the same place and the same letters, so nothing shifts when the page takes over
  const KEEP = ["font", "letterSpacing", "fontVariantNumeric", "color", "display", "alignItems", "gap", "padding", "borderRadius", "backgroundColor", "overflow", "objectFit", "objectPosition", "transform", "transformOrigin", "textAlign", "whiteSpace"];
  function copy(n) { const c = n.cloneNode(true), dress = (s, d) => { const g = getComputedStyle(s); d.removeAttribute("class"); d.removeAttribute("style"); d.removeAttribute("onerror"); d.removeAttribute("data-route"); KEEP.forEach(k => { d.style[k] = g[k]; }); if (s.tagName === "IMG") { d.style.width = g.width; d.style.height = g.height; } [...s.children].forEach((k, i) => dress(k, d.children[i])); }; dress(n, c); return c; }
  function header() { const h = $(".ln-top"), was = document.activeElement && h.contains(document.activeElement) ? [...h.children].indexOf(document.activeElement) : -1; h.textContent = ""; document.querySelectorAll(".topbar .brand, .topbar .nav a").forEach(n => { const r = n.getBoundingClientRect(), c = copy(n); Object.assign(c.style, { left: r.x + "px", top: r.y + "px", width: Math.ceil(r.width) + "px", height: r.height + "px" }); if (n.getAttribute("href") === "#/" && !n.matches(".brand")) c.setAttribute("href", "#/players"); h.append(c); }); if (was >= 0) h.children[was].focus(); }

  function sizeUp() {
    W = el.clientWidth || innerWidth; H = el.clientHeight || innerHeight; small = W <= 760; dpr = Math.min(devicePixelRatio || 1, 2); cv.width = W * dpr; cv.height = H * dpr;
    L = small ? H : W; v0 = small ? Math.round(W * .27) + .5 : Math.round(H * .5) + .5; half = small ? 46 : Math.min(66, H * .09); a = small ? 118 : 64; b = small ? H - 112 : W - 64;
    const g = getComputedStyle(el); col = { bg: g.getPropertyValue("--bg0").trim(), ink: g.getPropertyValue("--ink").trim(), ink2: g.getPropertyValue("--ink2").trim(), blue: g.getPropertyValue("--blue").trim() }; header(); box = null; shown = -1;
  }

  const raceTo = () => { const k = cl(S.race), i = Math.min(N - 1, out(k, 4.2) * soft(k * 6 + .02) * (N - 1)), f = Math.floor(i), n = Math.min(N - 1, f + 1), m = soft((i - f - .25) / .75); return [at(P[f].npv) + (at(P[n].npv) - at(P[f].npv)) * m, m > .5 ? n : f]; };
  function draw() {
    x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H); if (S.open >= 1) return; if (small) x.transform(0, -1, 1, 0, 0, H);   // on a phone the line stands upright: u runs up the screen, v across it
    const B = small ? W : H, [mu, who] = S.race >= 0 ? raceTo() : [a, 0], inner = small ? 12 : 24, far = Math.max(a, L - a) - 0;
    const gap = u => { const lo = mu - (mu - a * .6) * out(S.slit, 3) - 1, hi = mu + ((small ? H - 80 : L - a * .3) - mu) * out(S.slit, 3), s = soft((u - lo) / 46) * soft((hi - u) / 46) * inner * out(S.slit, 2), d = Math.abs(u - L * .52) / far, o = io3((S.open - d * d * .3) / .7); return [s + o * (v0 + half + 60), s + o * (B - v0 + half + 60)]; };
    const step = 5, U = []; for (let u = 0; u <= L + step; u += step) U.push([u, ...gap(u)]);
    x.fillStyle = col.bg;
    if (S.slit > 0) { for (const s of [1, 2]) { x.beginPath(); x.moveTo(0, s === 1 ? 0 : B); U.forEach(q => x.lineTo(q[0], s === 1 ? v0 - q[1] : v0 + q[2])); x.lineTo(L + step, s === 1 ? 0 : B); x.fill(); } } else x.fillRect(0, 0, L, B);
    // the line, or its two edges once it opens
    const end = small ? H - 78 : L, reach = end * out(S.line, 3); x.strokeStyle = col.ink; x.lineWidth = 1;
    for (const s of S.slit > 0 ? [1, 2] : [1]) { x.beginPath(); U.forEach((q, i) => { if (q[0] <= reach + step) x[i ? "lineTo" : "moveTo"](Math.min(q[0], reach), s === 1 ? v0 - q[1] : v0 + q[2]); }); x.stroke(); }
    // ticks
    x.fillStyle = col.ink; for (let i = 0; i < N; i++) { const u = at(P[i].npv), t = cl((S.fall - (u - a) / (b - a) * .5 - seed[i] * .14) / .36); if (!t) continue; const e = out(t, 3), near = Math.exp(-(((u - mu) / 20) ** 2)) * (S.race >= 0 && S.race < 1 ? 1 : 0), h = half * size[i] * (1 + near * .34), g = S.slit > 0 ? gap(u) : [0, 0], y = -(1 - e) * 90;
      x.globalAlpha = e * (S.race >= 0 && u <= mu + .5 ? .72 : .4); x.fillRect(u - .5, v0 - g[0] - h + y, 1, h); x.fillRect(u - .5, v0 + g[1] + y, 1, h); }
    // axis
    const ax = cl(S.fall * 2 - .9); x.textAlign = small ? "right" : "center"; x.textBaseline = small ? "middle" : "alphabetic"; x.font = `500 13px "Hanken Grotesk", "Helvetica Neue", Arial, sans-serif`;
    for (const v of [-8, -4, 0, 4, 8, 12, 16]) { if (v < LO || v > HI) continue; const u = at(v), g = gap(u); x.globalAlpha = ax; x.fillStyle = col.ink; const y = v0 + g[1] + half + 12; if (!small) x.fillRect(u - .5, y, 1, v ? 6 : 12); else x.fillRect(u - .5, v0 - g[0] - half - 12, 1, v ? 5 : 10); x.fillStyle = v ? col.ink2 : col.ink; x.save(); const s = v ? IN.fmt(v, 0) : "0"; if (small) { x.setTransform(dpr, 0, 0, dpr, 0, 0); x.fillText(s, v0 - g[0] - half - 16, H - u); } else x.fillText(s, u, y + 28); x.restore(); }
    // marker
    if (S.race >= 0) { const g = gap(mu), h = half + 12 + 8 * Math.sin(Math.PI * cl(S.hit)), w = 2 + 2 * out(S.hit); x.globalAlpha = 1; x.fillStyle = col.blue; x.fillRect(mu - w / 2, v0 - g[0] - h, w, h); x.fillRect(mu - w / 2, v0 + g[1], w, h); }
    x.globalAlpha = 1; if (S.race >= 0) tell(mu, who);
  }
  function tell(mu, i) {
    const w = $(".ln-who"); if (i !== shown) { shown = i; const p = P[i], [f, ...r] = p.name.split(" "); w.querySelector(".n").innerHTML = "<span></span> <span></span>"; const s = w.querySelectorAll(".n span"); s[0].textContent = f; s[1].textContent = r.join(" "); w.querySelector(".v").textContent = IN.fmt(p.npv); box = null; }
    if (!box) box = [w.offsetWidth, w.offsetHeight]; const k = (mu - a) / (b - a);
    w.style.transform = small ? `translate(${v0 + half + 26}px, ${(H - mu - 14) - (1 - k) * (box[1] - 28)}px)` : `translate(${mu - k * box[0]}px, ${Math.round(v0 - half - 44 - box[1])}px)`;
  }

  // No. 1's row in the live table, measured where it already lies
  function target() {
    const row = document.querySelector(`#pbody tr[data-id="${BEST.id}"]`); if (!row) return null; const n = row.querySelector(".plink"), v = row.querySelector(".c-npv"), p = row.querySelector(".av"); if (!n || !v) return null;
    const R = document.createRange(); R.selectNodeContents(v); const rv = R.getBoundingClientRect(), rn = n.getBoundingClientRect(); if (rn.width < 5 || rn.top > innerHeight - 20 || rn.left < 0 || rv.right > innerWidth) return null; return { n, v, p, rn, rv, rp: p && p.getBoundingClientRect() };
  }
  function launch(ms) {
    const g = target(), who = $(".ln-who"), note = $(".ln-note"), gone = n => n.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: "forwards" }); gone(note); if (!g) { gone(who); return; }
    const from = s => { const n = who.querySelector(s), R = document.createRange(); R.selectNodeContents(n); return s === ".p" ? n.getBoundingClientRect() : R.getBoundingClientRect(); };
    const send = (node, r, f, k, wait, late) => { Object.assign(node.style, { left: r.x + "px", top: r.y + "px" }); node.className = "ln-fly"; el.append(node); fly.push(node); const end = node.style.color, dx = f.x - r.x, dy = f.y - r.y;
      node.animate([{ transform: `translate(${dx}px, ${dy}px) scale(${k})`, color: getComputedStyle(who).color }, { transform: "translate(0px, 0px) scale(1)", color: end }], { duration: ms - wait, delay: wait, easing: late || "cubic-bezier(.72,0,.12,1)", fill: "both" }); };
    const fs = n => parseFloat(getComputedStyle(n).fontSize), name = copy(g.n), num = document.createElement("span"), cs = getComputedStyle(g.v); name.removeAttribute("href"); name.tabIndex = -1; name.style.width = Math.ceil(g.rn.width) + (small ? 0 : 2) + "px"; name.style.whiteSpace = small ? "normal" : "nowrap"; name.style.display = "block";
    num.textContent = g.v.textContent; ["font", "fontSize", "fontWeight", "fontFamily", "letterSpacing", "fontVariantNumeric", "color"].forEach(k => { num.style[k] = cs[k]; }); num.style.lineHeight = g.rv.height + "px";
    // the first line box of the real link, so tall line heights don't shift the copy
    const R = document.createRange(); R.selectNodeContents(g.n); const rects = R.getClientRects(), lh = parseFloat(getComputedStyle(g.n).lineHeight), h1 = rects[0].height; const rn = { x: rects[0].x, y: rects[0].y - (lh - h1) / 2 };
    const kn = fs(who.querySelector(".n")) / fs(g.n), kv = fs(who.querySelector(".v")) / fs(g.v), fn = from(".n span"), fv = from(".v");
    send(name, rn, { x: fn.x, y: fn.y - (lh - h1) / 2 * kn }, kn, 60); send(num, g.rv, { x: fv.x, y: fv.y + (fv.height - g.rv.height * kv) / 2 }, kv, 0);
    if (g.p && face) { const f = from(".p"), av = copy(g.p); av.style.display = "block"; av.style.width = g.rp.width + "px"; av.style.height = g.rp.height + "px"; send(av, g.rp, f, f.width / g.rp.width, 120); }
    who.style.visibility = "hidden"; g.n.style.opacity = 0; g.v.style.color = "transparent"; if (g.p && face) g.p.style.opacity = 0; undo = [() => { g.n.style.opacity = ""; g.v.style.color = ""; if (g.p) g.p.style.opacity = ""; }];
  }
  let face = false;
  function photo() { const row = document.querySelector(`#pbody tr[data-id="${BEST.id}"] .av`), p = $(".ln-who .p"); if (!row) return; const i = row.querySelector("img"); if (!i || !i.complete || !i.naturalWidth) return; const c = copy(row), k = p.clientWidth || (small ? 84 : 92), r = parseFloat(getComputedStyle(row).width); face = true; p.style.display = "block"; Object.assign(c.style, { display: "block", width: r + "px", height: r + "px", transform: `scale(${(small ? 84 : 92) / r})`, transformOrigin: "0 0" }); p.replaceChildren(c); box = null; p.animate([{ clipPath: small ? "inset(0 0 100% 0)" : "inset(0 0 0 100%)" }, { clipPath: "inset(0)" }], { duration: 300, easing: "cubic-bezier(.16,1,.3,1)" }); }
  const clear = () => { undo.forEach(f => f()); undo = []; fly.forEach(n => n.remove()); fly = []; };

  IN.start({
    build(box) {
      el = box; el.innerHTML = `<canvas aria-hidden="true"></canvas><div class="ln-who" aria-hidden="true"><span class="p"></span><span class="n"></span><span class="v"></span></div><p class="ln-note"><span class="w">net possession value</span>${N} players by NPV<br>Longer mark, more possessions</p><div class="ln-top"></div>`;
      cv = $("canvas"); x = cv.getContext("2d"); if (document.fonts) document.fonts.ready.then(() => { if (el.isConnected && W && !S.open) header(); });
    },
    enter() {
      const me = ++run; clear(); S = fresh(); face = false; sizeUp(); $(".ln-who").style.visibility = ""; el.classList.add("on"); draw(); $(".ln-note").animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, delay: 500, fill: "backwards" }); let t0 = 0, st = 0;
      return new Promise(done => { const tick = now => {
        if (me !== run) return; t0 = t0 || now; const t = now - t0 + 30, k = (s, e) => cl((t - s) / (e - s));
        S.line = k(0, T.line); S.fall = k(T.ticks, T.ticks + 1000); if (t > T.race) { S.race = k(T.race, T.stop); $(".ln-who").style.opacity = k(T.race, T.race + 120); }
        if (st < 1 && t > T.stop) { st = 1; photo(); } S.hit = k(T.stop, T.stop + 260);
        if (st < 2 && t > T.slit) { st = 2; header(); } S.slit = k(T.slit, T.open + 60);
        if (st < 3 && t > T.open - 40) { st = 3; launch(T.end - t - 20); } S.open = k(T.open, T.end - 60);
        draw(); if (t < T.end) requestAnimationFrame(tick); else { clear(); done(); } }; requestAnimationFrame(tick); });
    },
    // skipped: the line stands complete with the marker on No. 1, and leave() opens it.
    rest() { run++; if (!W) sizeUp(); clear(); if (S.open > 0) { S.open = 1; $(".ln-who").style.visibility = "hidden"; $(".ln-note").style.visibility = "hidden"; $(".ln-top").style.visibility = "hidden"; } else Object.assign(S, { line: 1, fall: 1, race: Math.max(S.race, 0), slit: 0 }); el.classList.add("on"); draw(); },
    leave() {
      if (S.open >= 1) return; const me = ++run, t0 = performance.now(); [".ln-who", ".ln-note", ".ln-top"].forEach(s => $(s).animate([{ opacity: getComputedStyle($(s)).opacity }, { opacity: 0 }], { duration: 160, fill: "forwards" }));
      return new Promise(done => { (function tick(now) { if (me !== run) return done(); const k = cl((now - t0) / 560); S.slit = cl(k * 3); S.open = cl(k * 1.15 - .12); if (k === 1) S.open = 1; draw(); if (k < 1) requestAnimationFrame(tick); else done(); })(t0); });
    },
    stop() { run++; clear(); el.getAnimations({ subtree: true }).forEach(q => q.cancel()); },
    resize(skip) { if (S.open > 0) return skip(); if (W) { sizeUp(); draw(); } }
  });
})();
