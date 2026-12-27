# COPY of scripts/build_early_seasons.py that takes the first season. From the site folder (NBA NPV-seasons):
#   python "scripts/build_early_seasons.py" --from 1955 [--src <early folder>] [--out <folder>] [--stats-only]
# --out: put early.js and stats/ there instead of into the site (for trying out). --stats-only: only the stats files of the seasons before 1969-70, no ratings needed.
# What differs from the original: the first season, the *_pre70.csv files are read too, and before 1969-70 a player with no position that season gets
# that of the team he played most for, or else his career one. From 1969-70 on the result is the same as the original's.
# ---- the original's own notes:
# Seasons before 2003-04, for Peak, player pages and the home page: writes site/early.js and data/preview/stats/<season>.js. From the project folder:
#   python scripts/build_early_seasons.py ["<early folder>"]       (default ../NBA NPV-backtest/data/early; run again whenever its files change)
# 1996-97 to 2002-03: real NPV from play-by-play (targets/). 1969-70 to 1995-96: estimates from box scores (est/). The rest of the folder: ids.csv (who is
# who), teams.csv (names and colours of the time), photos.csv, bref/ (box-score totals, for teams, games, positions and the season stats).
import argparse, csv, json, os, sys, glob, re
from collections import defaultdict, Counter
ap = argparse.ArgumentParser(); ap.add_argument("--from", dest="first", type=int, default=1955); ap.add_argument("--src", default="../NBA NPV-backtest/data/early"); ap.add_argument("--out"); ap.add_argument("--stats-only", action="store_true"); AR = ap.parse_args()
SRC, FIRST = AR.src, AR.first; STATS = AR.out + "/stats" if AR.out else "data/preview/stats"; EARLY = AR.out + "/early.js" if AR.out else "site/early.js"; os.makedirs(STATS, exist_ok=True)
rows = lambda f: list(csv.DictReader(open(os.path.join(SRC, f), encoding="utf-8-sig")))
both = lambda f: rows(f) + (rows("pre70/" + f.replace(".csv", "_pre70.csv")) if FIRST < 1970 else [])
num = lambda v: None if v in (None, "", "NA", "NaN", "nan") else float(v)
load = lambda f: (lambda t: json.loads(t[t.index("{"):t.rindex("}") + 1]))(open(f, encoding="utf-8").read())
r2 = lambda v: (lambda z: int(z) if z == int(z) else z)(round(float(v), 2)); r1 = lambda v: None if v is None else (lambda z: int(z) if z == int(z) else z)(round(v + 1e-9, 1))
OLD = load("site/seasons.js"); NOW = load("data/preview/data.js"); today = {t["tm"]: (t["tm"], f'{t["city"]} {t["name"]}', t["color"].lower()) for t in NOW["teams"]}
IDS = both("ids.csv"); site = {r["bref_id"]: r["site_id"] for r in IDS}; bref = {}; names = {}
for r in IDS: bref.setdefault(r["site_id"], r["bref_id"]); names[r["site_id"]] = r["name"]
SHORT = {"PHO": "PHX", "BRK": "BKN", "CHO": "CHA", "CHH": "CHA", "WSB": "WAS"}   # Basketball-Reference's codes -> the usual ones
team, spans = {}, defaultdict(list)   # (season, their code) -> ours; ours -> [first season, last season, short name, full name, colour, logo ("today" = the current one, "" = none that is certain: the team's letters are shown)]
for r in sorted(both("teams.csv"), key=lambda r: int(r["season"])):
    y, tm = int(r["season"]), r["tm"]; team[y, r["bref_abbr"]] = tm
    if not FIRST <= y <= 2003: continue
    if (tm, y) == ("POR", 2003) or tm == "MEM" and y < 2001: r["logo"] = ""   # not certain which one was worn
    x = (SHORT.get(r["bref_abbr"], r["bref_abbr"]), f'{r["city"]} {r["name"]}'.strip(), (r["color"] or today[tm][2]).lower(), r["logo"] if r["logo"] in ("", "today") else "logos/" + r["logo"])
    s = spans[tm]
    if s and s[-1][1] == y - 1 and tuple(s[-1][2:]) == x: s[-1][1] = y
    else: s.append([y, y, *x])
    if x[3] not in ("", "today") and not os.path.exists("data/preview/" + x[3]): print("no logo file:", x[3], y)
POS = {"PG": "G", "SG": "G", "G": "G", "SF": "F", "PF": "F", "F": "F", "C": "C"}
CAR = {r["player_id"]: POS.get(r["pos"].split("-")[0]) for r in rows("bref/Player_Career_Info.csv")}
def read(f):   # season -> player -> [the season's total, the team he played most for, position]
    D = defaultdict(lambda: defaultdict(list))
    for r in rows("bref/" + f):
        if FIRST <= int(r["season"]) <= 2003 and r["lg"] == "NBA": D[int(r["season"])][r["player_id"]].append(r)
    out = {}
    for y, ps in D.items():
        out[y] = {}
        for i, xs in ps.items():
            sum_ = [r for r in xs if r["team"] == "TOT" or re.fullmatch(r"\dTM", r["team"])]; one = [r for r in xs if r not in sum_]
            most = max(one, key=lambda r: (num(r["mp"]) or 0, num(r["g"]) or 0)); out[y][i] = (sum_ or one)[0], team.get((y, most["team"])), POS.get(((sum_ or one)[0]["pos"] or most["pos"]).split("-")[0]) or (POS.get(most["pos"].split("-")[0]) or CAR.get(i) if y < 1970 else None)
    return out
TOT, ADV = read("Player_Totals.csv"), read("Advanced.csv")
# ---- season stats: only the ones that were kept that year (k = the ones there are, no = per-game numbers there aren't)
LINE = [("min", "mp"), ("pts", "pts"), ("reb", "trb"), ("ast", "ast"), ("stl", "stl"), ("blk", "blk"), ("tov", "tov")]
pc = lambda a, b: None if a is None or not b else r1(100 * a / b)
def stats(y, R):   # R: site id -> (possessions, games, position)
    T = {i: {k: num(v) for k, v in TOT[y][bref[i]][0].items() if k not in ("lg", "player", "player_id", "team", "pos")} for i in R if bref.get(i) in TOT[y]}
    A = {i: {k: num(v) for k, v in ADV[y][bref[i]][0].items() if k.endswith("_percent")} for i in T if bref[i] in ADV[y]}; kept = lambda c: any(t.get(c) for t in T.values())
    adv = lambda k: lambda i: r1(A.get(i, {}).get(k))
    f = {"ts": lambda i: pc(T[i]["pts"], 2 * (T[i]["fga"] + .44 * T[i]["fta"])), "fg3": lambda i: pc(T[i]["x3p"], T[i]["x3pa"]), "ft": lambda i: pc(T[i]["ft"], T[i]["fta"]), "tpar": lambda i: pc(T[i]["x3pa"], T[i]["fga"]), "ftr": lambda i: pc(T[i]["fta"], T[i]["fga"]),
         "usg": adv("usg_percent"), "ast": adv("ast_percent"), "tov": adv("tov_percent"), "orb": adv("orb_percent"), "drb": adv("drb_percent"), "stl": adv("stl_percent"), "blk": adv("blk_percent")}
    if not kept("x3pa"): del f["fg3"], f["tpar"]
    V = {k: {i: g(i) for i in T} for k, g in f.items()}; V = {k: v for k, v in V.items() if sum(x is not None for x in v.values()) >= len(T) / 4 and any(v.values())}
    # percentile among players at his position with 500+ possessions and enough attempts, as in R/18_profile.R
    g = max(R[i][1] for i in T); need = {"ts": ("fga", 3 * g), "tpar": ("fga", 3 * g), "ftr": ("fga", 3 * g), "fg3": ("x3pa", g), "ft": ("fta", g / 2)}; PC = {k: {} for k in V}
    for k, v in V.items():
        for q in "GFC":
            w = [i for i in T if R[i][2] == q and R[i][0] >= 500 and v[i] is not None and (k not in need or (T[i][need[k][0]] or 0) >= need[k][1])]
            if len(w) < 10: continue
            xs = [-v[i] if k == "tov" else v[i] for i in w]
            for i, z in zip(w, xs): PC[k][i] = min(99, max(1, round(100 * (sum(x < z for x in xs) + sum(x == z for x in xs) / 2) / len(xs))))
    ks = list(V); no = [a for a, b in LINE if not kept(b)]
    p = {i: [[r1(None if t[b] is None else t[b] / t["g"]) for a, b in LINE], [V[k][i] for k in ks], [PC[k].get(i) for k in ks]] for i, t in T.items()}
    lg = 100 * sum(t["pts"] for t in T.values()) / (2 * sum(t["fga"] + .44 * t["fta"] for t in T.values()))
    open(f"{STATS}/{y}.js", "w", encoding="utf-8", newline="").write(f"(window.NPVSTATS = window.NPVSTATS || {{}})[{y}] = " + json.dumps({"ts": round(lg, 2), "k": ks, "no": no, "p": p}, separators=(",", ":")) + ";\n")
    return f"TS {lg:.1f}, {len(ks)} stats, not kept: {' '.join(no) or 'none'}"
if AR.stats_only:   # possessions: minutes x his team's pace / 48, as the estimates count them (the season's average pace for Baltimore 1954-55, which has none)
    PACE = {(int(r["season"]), r["abbreviation"]): num(r["pace"]) for r in rows("bref/Team_Summaries.csv") if r["lg"] == "NBA"}; PO = defaultdict(float)
    for r in rows("bref/Player_Totals.csv"):
        y = int(r["season"])
        if r["lg"] == "NBA" and FIRST <= y <= 1970 and not re.fullmatch(r"\dTM|TOT", r["team"]) and num(r["mp"]): PO[y, r["player_id"]] += num(r["mp"]) / 48 * (PACE[y, r["team"]] or PACE[y, "NA"])
    for y in range(FIRST, 1971 if FIRST == 1970 else 1970):
        ps = sorted((i for i in TOT[y] if PO[y, i] >= 1), key=lambda i: -PO[y, i]); print(y, len(ps), "players |", stats(y, {site[i]: (PO[y, i], int(num(TOT[y][i][0]["g"])), TOT[y][i][2]) for i in ps}))
    sys.exit()
# ---- ratings
S, seen, listed = {}, Counter(), defaultdict(Counter)
for f in sorted(glob.glob(SRC + "/est/est_*.csv") + glob.glob(SRC + "/targets/targets_*.csv"), key=lambda f: f[-8:]):
    y = int(f[-8:-4]); real = "targets" in os.path.basename(f)
    if not FIRST <= y <= 2003 or real != (y >= 1997): continue
    out, R, lost = [], {}, []
    for r in csv.DictReader(open(f, encoding="utf-8-sig")):
        i = r["id"] if real else site.get(r["bref_id"]); t = TOT[y].get(bref.get(i))
        if not i or not t or not t[1]: lost.append(r["name"]); continue
        if num(r["poss"]) is None or float(r["poss"]) < 1 or num(r["npv"]) is None or i in R: continue
        g = int(num(t[0]["g"])); R[i] = float(r["poss"]), g, t[2]; seen[i] += 1; listed[i][t[2]] += 1; names.setdefault(i, r["name"])
        out.append([i, t[1], g, round(float(r["poss"])), *(r2(r[k]) for k in ("o_eff", "o_poss", "d_eff", "d_poss", "npv")), t[2]])
    S[y] = out; print(y, "real    " if real else "estimate", len(out), "players |", stats(y, R), "| left out:", len(lost), ", ".join(lost[:6]))
P = {i: [names[i], listed[i].most_common(1)[0][0]] for i in seen if i not in OLD["players"]}   # the others have their name and position in seasons.js
for xs in S.values():
    for x in xs:
        if x[9] is None or x[9] == (P.get(x[0]) or OLD["players"][x[0]])[1]: x.pop()
# ---- photos: the NBA's number, and how far down the photo the top of his head is (as in heads.js); players with none get their initials
photos, heads = {}, {}
if os.path.exists(SRC + "/photos.csv"):
    for r in both("photos.csv"):
        if r["site_id"] in seen and r["site_id"] not in OLD["players"] and r["use"] == "yes" and r["nba_id"].isdigit(): photos[r["site_id"]] = int(r["nba_id"]); heads[r["site_id"]] = r["digit"]
bare = [i for i in P if i not in photos]
out = {"teams": spans, "players": P, "seasons": S, "photos": photos, "heads": heads, "bare": bare}
open(EARLY, "w", encoding="utf-8", newline="").write("window.NPVEARLY = " + json.dumps(out, ensure_ascii=False, separators=(",", ":")) + ";\n")
print(len(seen), "players,", len(P), "of them new,", sum(map(len, S.values())), "player-seasons,", len(photos), "photos,", round(os.path.getsize(EARLY) / 1024), "KB")
