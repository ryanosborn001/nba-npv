# 3yr NPV for the Peak page: writes site/three.js from the three-season ratings (backtest/15_three_year.R).
# Run by hand once a season is over, after build_past_seasons.R:  python scripts/build_three.py "<folder with three_YYYY.csv>"
import csv, glob, json, os, re, sys
from collections import Counter
t = open("site/seasons.js", encoding="utf8").read(); S = json.loads(t[t.index("{"):t.rindex("}") + 1])["seasons"]
out, r2 = {}, lambda v: round(float(v), 2)
for f in sorted(glob.glob(os.path.join(sys.argv[1], "three_*.csv"))):
    y = int(re.search(r"(\d{4})\.csv$", f)[1]); tm, g = {}, Counter()
    for s in range(y - 2, y + 1):
        for i, team, games, poss, *_ in S[str(s)]: tm.setdefault(i, Counter())[team] += poss; g[i] += games   # his team: where he played most over the three seasons
    rows = [[r["id"], tm[r["id"]].most_common(1)[0][0], g[r["id"]], round(float(r["poss"])), *[r2(r[k]) for k in ("o_eff", "o_poss", "d_eff", "d_poss", "npv")]] for r in csv.DictReader(open(f, encoding="utf8")) if float(r["poss"]) >= 1500]
    out[y] = rows; print(y, len(rows), "players")
open("site/three.js", "w", encoding="utf8", newline="\n").write("window.NPV3 = " + json.dumps(out, separators=(",", ":")) + ";\n")
