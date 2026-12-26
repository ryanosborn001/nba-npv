# Each player's listed position for each season (Basketball-Reference's "Pos": PG/SG = G, SF/PF = F, C = C), matched to our
# players by name, season and team. Reads data/positions/season_info.csv (local only), writes data/positions/by_season.csv
# and puts the positions in site/seasons.js: the usual one with his name, and a season's own on its row where it differs.
import csv, json, re, unicodedata
from collections import Counter, defaultdict
key = lambda s: re.sub(r"[^a-z]", "", re.sub(r"\b(jr|sr|ii|iii|iv)\b\.?", "", unicodedata.normalize("NFKD", s).replace("ß", "ss").replace("ı", "i").encode("ascii", "ignore").decode().lower()))
TM = {"NJN": "BKN", "BRK": "BKN", "CHO": "CHA", "CHH": "CHA", "NOH": "NOP", "NOK": "NOP", "SEA": "OKC", "PHO": "PHX"}
NAMES = {}   # our spelling -> theirs, for the ones that don't match by themselves
try: NAMES = {key(a): key(b) for a, b in csv.reader(open("scripts/position_names.csv", encoding="utf-8"))}
except FileNotFoundError: pass
G = {"PG": "G", "SG": "G", "SF": "F", "PF": "F", "C": "C"}
by = defaultdict(lambda: defaultdict(dict))   # name -> season -> their id -> (position, teams)
for r in csv.DictReader(open("data/positions/season_info.csv", encoding="utf-8-sig")):
    y = int(r["season"]); p = G.get(r["pos"].split("-")[0])
    if y < 2004 or not p: continue
    e = by[key(r["player"])][y].setdefault(r["player_id"], [p, set()]); e[1].add(TM.get(r["team"], r["team"]))
def find(name, y, tm):
    k = key(name); c = by.get(NAMES.get(k, k), {}).get(y, {})
    if len(c) > 1: c = {i: v for i, v in c.items() if tm in v[1]}
    return next(iter(c.values()))[0] if len(c) == 1 else None
T = open("site/seasons.js", encoding="utf-8").read(); a, b = T.index("{"), T.rindex("}") + 1; S = json.loads(T[a:b]); P = S["players"]
got, miss, rows = defaultdict(dict), Counter(), []
for y, xs in S["seasons"].items():
    for x in xs:
        p = find(P[x[0]][0], int(y), x[1])
        if p: got[x[0]][y] = p; rows.append((x[0], y, p))
        else: miss[(x[0], P[x[0]][0])] += x[3]
moved = 0
for i, d in got.items():
    P[i][1] = Counter(d.values()).most_common(1)[0][0]
for y, xs in S["seasons"].items():
    for x in xs:
        del x[9:]; p = got.get(x[0], {}).get(y)
        if p and p != P[x[0]][1]: x.append(p); moved += 1
open("site/seasons.js", "w", encoding="utf-8", newline="").write(T[:a] + json.dumps(S, ensure_ascii=False, separators=(",", ":")) + T[b:])
# this season's, for the daily update (R/19_positions.R); someone not listed yet keeps last season's
D = open("data/preview/data.js", encoding="utf-8").read(); D = json.loads(D[D.index("{"):D.rindex("}") + 1]); NOW = 2027; now = []
for p in D["players"]:
    q = find(p["name"], NOW, p["tm"]) or got.get(p["id"], {}).get(str(NOW - 1))
    if q: now.append((p["id"], p["name"], q))
csv.writer(open("positions_now.csv", "w", newline="", encoding="utf-8"), lineterminator="\n").writerows([("id", "name", "pos")] + sorted(now, key=lambda r: r[1]))
print(len(now), "of", len(D["players"]), "players this season")
csv.writer(open("data/positions/by_season.csv", "w", newline="", encoding="utf-8")).writerows([("id", "season", "pos")] + rows)
print(len(rows), "player-seasons matched;", moved, "differ from his usual position;", len(miss), "players unmatched:", miss.most_common(60))
