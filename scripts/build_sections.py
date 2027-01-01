# The parts of the homepage and the Season / Playoffs / Rookies switch that only change when past numbers change:
#   sections/home/past.js    every playoff run and rookie drawn on the homepage
#   sections/shared/past.js  who has a page in each section
# Run from the project folder after seasons.js, early.js, the playoffs or the rookies are rebuilt:  python scripts/build_sections.py
# R/24_sections.R adds this season's players every night.
import json, re
FRINGE = -2.08   # a player's level when he never earned a rating (the same number as in sections/rookies/app.js)
def obj(f):
    s = open(f, encoding="utf-8").read(); return json.JSONDecoder().raw_decode(s[re.search(r"=\s*(?=\{)", s).end():])[0]
def put(f, name, d): open(f, "w", encoding="utf-8", newline="\n").write(f"window.{name}=" + json.dumps(d, separators=(",", ":"), ensure_ascii=False) + ";\n"); print(f, {k: len(v) for k, v in d.items()})
po, rk = obj("docs/playoffs/d/po.js"), obj("sections/rookies/data.js")["rookies"]; nm = po["players"]
put("sections/home/past.js", "MARKSOF", {
    "playoffs": [[r[0], nm[r[0]], round(r[8], 1), r[1], int(y)] for y in sorted(po["runs"], key=int) if int(y) >= po["real"] for r in po["runs"][y] if r[8] is not None and r[9] is not None],
    "rookies": [[r["id"], r["n"], round(FRINGE if r["st"] == "fringe" else r["pk"], 1), r["t"], r["y"]] for r in rk if r["pk"] is not None or r["st"] == "fringe"]})
put("sections/shared/past.js", "NPVIDS", {"season": sorted(set(obj("site/seasons.js")["players"]) | set(obj("site/early.js")["players"])), "playoffs": sorted(nm), "rookies": sorted(r["id"] for r in rk)})
