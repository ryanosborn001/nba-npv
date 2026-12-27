# 3yr NPV for the Peak page: writes site/three.js. Run by hand once a season is over, after build_past_seasons.R:
#   python scripts/build_three.py ["<folder with three_YYYY.csv>"]
# Spans ending 1998-99 or later: real, every play of the three seasons in one regression (backtest/15_three_year.R).
# Earlier spans: estimates. His seasons (estimates, or real ones from 1996-97) averaged by possessions, times a scale for each part, as one season's rating is
# pulled further towards average than three seasons' are. The scales were learnt on 2003-04 to 2010-11 and tested on 1996-97 to 2002-03 (backtest/23_three_estimates.R).
import csv, glob, json, os, re, sys
from collections import Counter
SRC = sys.argv[1] if len(sys.argv) > 1 else "../NBA NPV-backtest/data/cache/three"
load = lambda f: (lambda t: json.loads(t[t.index("{"):t.rindex("}") + 1])["seasons"])(open(f, encoding="utf8").read())
S = {**load("site/early.js"), **load("site/seasons.js")}; FIRST, REAL = min(map(int, S)), 1999
# (stats as kept from, real seasons in the span) -> scale of O-Eff, O-Poss, D-Eff, D-Poss
SCALE = json.load(open("scripts/three_scale.json"))
def scale(y): return SCALE["1998" if y == 1998 else "1997" if y == 1997 else "1980" if y >= 1980 else "1978" if y >= 1978 else "1974" if y >= 1974 else "1971" if y >= 1971 else "1970"]
TESTED = 9   # nobody in the test averaged more than about 9 a season, so above that the boost stops growing
def boost(v, k):
    p, w = sum(v), [a * b for a, b in zip(v, k)]
    if p <= TESTED: return w
    f = (p + (sum(w) / p - 1) * TESTED) / sum(w); return [x * f for x in w]
r2 = lambda v: (lambda z: int(z) if z == int(z) else z)(round(float(v), 2))
real = {int(re.search(r"(\d{4})\.csv$", f)[1]): f for f in glob.glob(os.path.join(SRC, "three_*.csv"))}; out = {}
assert sorted(real) == list(range(REAL, max(real) + 1)), "a span is missing"
for y in range(FIRST + 2, max(real) + 1):
    tm, g, po, sm = {}, Counter(), Counter(), {}
    for s in range(y - 2, y + 1):
        for i, team, games, poss, *v in S[str(s)]:
            tm.setdefault(i, Counter())[team] += poss; g[i] += games; po[i] += poss   # his team: where he played most over the three seasons
            a = sm.setdefault(i, [0] * 4); a[:] = [x + poss * z for x, z in zip(a, v[:4])]
    top = lambda i: tm[i].most_common(1)[0][0]
    if y >= REAL: rows = [[r["id"], top(r["id"]), g[r["id"]], round(float(r["poss"])), *[r2(r[k]) for k in ("o_eff", "o_poss", "d_eff", "d_poss", "npv")]] for r in csv.DictReader(open(real[y], encoding="utf8")) if float(r["poss"]) >= 1500 and r["id"] in tm]
    else:
        k = scale(y); rows = []
        for i in po:
            if po[i] >= 1500: v = boost([a / po[i] for a in sm[i]], k); rows.append([i, top(i), g[i], round(po[i]), *map(r2, v), r2(sum(v))])
    rows.sort(key=lambda r: -r[8]); out[y] = rows; print(y, "real" if y >= REAL else "estimate", len(rows), "|", rows[0][0], rows[0][8])
open("site/three.js", "w", encoding="utf8", newline="\n").write("window.NPV3 = " + json.dumps(out, separators=(",", ":")) + ";\n"); print(os.path.getsize("site/three.js") // 1024, "KB")
