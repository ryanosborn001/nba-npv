# Birth dates and heights for the Query page: site/bio.js. Run after new players appear or early.js is rebuilt:
#   python "scripts/build_bio.py" --only-new                    writes pre70/bio_pre70.json (the new players only, id -> [birth-year base, height in inches])
#   python "scripts/build_bio.py" [--out site/bio.js]           writes the whole bio.js; run it after early.js has been rebuilt (it reads site/early.js)
import argparse, csv, json, os
here = os.path.dirname(os.path.abspath(__file__)); E = os.path.join(here, "..", "..", "NBA NPV-backtest", "data", "early"); ap = argparse.ArgumentParser(); ap.add_argument("--only-new", action="store_true"); ap.add_argument("--out", default="site/bio.js"); A = ap.parse_args()
rows = lambda f: list(csv.DictReader(open(os.path.join(E, f), encoding="utf-8")))
car = {r["player_id"]: r for r in rows("bref/Player_Career_Info.csv")}
js = lambda f: (lambda s: json.loads(s[s.index("{"):].rstrip(";\n ")))(open(f, encoding="utf-8").read())
new = rows("pre70/ids_pre70.csv")
want = {r["site_id"] for r in new} if A.only_new else set(js("site/seasons.js")["players"]) | set(js("site/early.js")["players"]) | {p["id"] for p in js("docs/season/data.js")["players"]}
out = {}
for r in new if A.only_new else rows("ids.csv") + new:
    c = car.get(r["bref_id"])
    if r["site_id"] not in want or not c or not c["birth_date"] or c["birth_date"] == "NA": continue
    y, m, d = map(int, c["birth_date"][:10].split("-")); age0 = y + (0 if (m, d) < (2, 1) else 1)      # age on 1 February of season y2 = y2 - age0
    out[r["site_id"]] = [age0, int(float(c["ht_in_in"])) if c["ht_in_in"] not in ("", "NA") else 0]
f = os.path.join(here, "bio_pre70.json") if A.only_new else A.out
open(f, "w", encoding="utf-8", newline="\n").write(json.dumps(out, separators=(",", ":")) if A.only_new else "window.NPVBIO = " + json.dumps(out, separators=(",", ":")) + ";\n")
print(len(out), "of", len(want), "| no birth date:", sorted(want - set(out))[:10], "| no height:", [k for k, v in out.items() if not v[1]][:10])
