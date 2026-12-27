# Birth dates and heights for the Query page: site/bio.js. Run after new players appear: python scripts/build_bio.py
# From github.com/sumitrodatta/bball-reference-datasets (Player_Career_Info.csv); ids matched by the backtest folder's ids.csv.
import csv, json, os
here = os.path.dirname(os.path.abspath(__file__)); E = os.path.join(here, "..", "..", "NBA NPV-backtest", "data", "early")
rows = lambda f: csv.DictReader(open(os.path.join(E, f), encoding="utf-8"))
car = {r["player_id"]: r for r in rows("bref/Player_Career_Info.csv")}
js = lambda f: (lambda s: json.loads(s[s.index("{"):].rstrip(";\n ")))(open(os.path.join(here, "..", f), encoding="utf-8").read())
want = set(js("docs/seasons.js")["players"]) | set(js("docs/early.js")["players"]) | {p["id"] for p in js("docs/data.js")["players"]}
out = {}
for r in rows("ids.csv"):
    c = car.get(r["bref_id"])
    if r["site_id"] not in want or not c or not c["birth_date"]: continue
    y, m, d = map(int, c["birth_date"].split("-")); age0 = y + (0 if (m, d) < (2, 1) else 1)      # age on 1 February of season y2 = y2 - age0
    out[r["site_id"]] = [age0, int(float(c["ht_in_in"])) if c["ht_in_in"] not in ("", "NA") else 0]
open(os.path.join(here, "..", "site", "bio.js"), "w", encoding="utf-8", newline="\n").write("window.NPVBIO = " + json.dumps(out, separators=(",", ":")) + ";\n")
print(len(out), "of", len(want), "| LeBron", out.get("1966"))
