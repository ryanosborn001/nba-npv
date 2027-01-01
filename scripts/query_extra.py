# Assists per turnover for past seasons, put into stats/<season>.js after the seven per-game numbers (the Query page reads them). Run after build_early_seasons.py or 16_profile_past.R has written a season.
#   python scripts/query_extra.py [stats folder ...]      (default data/preview/stats docs/season/stats)
# From ../NBA NPV-backtest: data/extra/<season>.csv (backtest/18_query_extra.R, 1996-97 on) and data/early/bref (box-score totals before that).
import csv, json, sys
S = "../NBA NPV-backtest/data/"; OUT = sys.argv[1:] or ["data/preview/stats", "docs/season/stats"]
rows = lambda f: list(csv.DictReader(open(f, encoding="utf-8-sig"))); num = lambda v: None if v in (None, "", "NA") else float(v)
def load(f): t = open(f, encoding="utf-8").read(); i = t.index('{"'); return t[:i], json.loads(t[i:t.rindex("}") + 1])
who = [r for f in ("ids.csv", "pre70/ids_pre70.csv") for r in rows(S + "early/" + f)]; site = {r["bref_id"]: r["site_id"] for r in who}; nba = {r["nba_id"]: r["site_id"] for r in who if r["nba_id"] not in ("", "NA")}
old = {}   # the season's total comes first where he played for several teams
for r in rows(S + "early/bref/Player_Totals.csv"):
    y = int(r["season"])
    if y < 1997 and r["lg"] == "NBA": old.setdefault((y, site.get(r["player_id"])), r)
r2 = lambda v: (lambda z: int(z) if z == int(z) else z)(round(v, 2))
for y in range(1974, 2027):
    ex = {(nba.get(r["id"]) if y <= 2003 else r["id"]): r for r in rows(f"{S}extra/{y}.csv")} if y >= 1997 else {}   # to 2002-03 the plays carry the NBA's own numbers
    for d in OUT:
        head, J = load(f"{d}/{y}.js")
        for i, q in J["p"].items():
            t = ex.get(i) if y >= 1997 else old.get((y, i)); a, o = (num(t["ast"]), num(t["tov"])) if t else (None, None)
            q[0] = q[0][:7] + ([] if a is None or not o else [r2(a / o)])
        open(f"{d}/{y}.js", "w", encoding="utf-8", newline="").write(head + json.dumps(J, ensure_ascii=False, separators=(",", ":")) + ";\n")
    print(y, len(J["p"]), sum(len(q[0]) > 7 for q in J["p"].values()))
