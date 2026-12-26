# Which headshot each player gets for a season, added to site/seasons.js (run after build_past_seasons.R and build_positions.py):
#   photos  the NBA's number, for players ESPN has no headshot of          bare  players with no headshot anywhere: initials
#   dated   the NBA's number, then each team and the seasons (2015-16 on) it has him in that team's shirt, e.g. "2544 CLE16-18:223 LAL19-26:33233322"
#   after the colon: how far down the photo the top of his head is, one base-36 digit (%) a season. heads.js has the same for the usual photos
# Reads data/photos (local only): nba_ids.json, latest.json, dated.json, photos.json, tops.json (from build_heads.py).
import json
from collections import defaultdict
rd = lambda f: json.load(open("data/photos/" + f, encoding="utf-8")); T = open("site/seasons.js", encoding="utf-8").read(); a, b = T.index("{"), T.rindex("}") + 1; S = json.loads(T[a:b])
M, old = rd("nba_ids.json"), rd("photos.json"); BLANK = '"7475ba9619305909d7998dd9dba02481"'   # the NBA's grey outline
photos = {i: int(n) for i, n in old["nba"].items()}; bare = []
for i, n, e in rd("latest.json"):
    if n and n[0] == 200 and n[2] != BLANK: photos[i] = M[i]
    else: bare.append(i)
SWAP = rd("swap.json")   # ESPN's photo cuts off the top of his head; the NBA's doesn't
photos.update({i: M[i] for i in SWAP})
got = defaultdict(lambda: defaultdict(set)); n = 0
for k, v in rd("dated.json").items():
    y, tm, i = k.split("|")
    if v[0] == 200 and v[2] != BLANK: got[i][tm].add(int(y) - 2000); n += 1
H = {**rd("tops.json"), **SWAP, "4997530": [.005]}; D36 = "0123456789abcdefghijklmnopqrstuvwxyz"; dig = lambda k: D36[min(35, round(100 * H[k][0]))] if isinstance(H.get(k), list) else "3"
def runs(i, tm, ys):
    out = []
    for y in sorted(ys):
        if out and y == out[-1][1] + 1: out[-1][1] = y
        else: out.append([y, y])
    return ",".join((str(p) if p == q else f"{p}-{q}") + ":" + "".join(dig(f"{2000 + y}|{tm}|{i}") for y in range(p, q + 1)) for p, q in out)
S["photos"] = photos; S["bare"] = bare; S["dated"] = {i: f"{M[i]} " + " ".join(tm + runs(i, tm, ys) for tm, ys in t.items()) for i, t in got.items()}
open("site/seasons.js", "w", encoding="utf-8", newline="").write(T[:a] + json.dumps(S, ensure_ascii=False, separators=(",", ":")) + T[b:])
print(len(photos), "from the NBA;", len(bare), "without a headshot;", n, "season photos for", len(got), "players;", len(S["dated"].get("1966", "")) and S["dated"]["1966"])
usual = {i: dig(i) for i in sorted(H) if "|" not in i and isinstance(H[i], list)}
open("site/heads.js", "w", encoding="utf-8", newline="").write("window.NPVHEADS = " + json.dumps(usual, separators=(",", ":")) + ";\n"); print(len(usual), "usual photos measured")
