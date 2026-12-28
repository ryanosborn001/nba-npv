# site/playoffs.js: playoff NPV for every run of 250+ possessions and every career of 30+ games, 1996-97 onwards.
# From playoff games alone: 0 is the average player in those playoffs. Reads the ratings made in the backtest folder (24_ to 35_playoffs_*.R): python scripts/build_playoffs.py
#   A player's years and career come from one model (40_ and 42_playoffs_joint*.R): each year leans on his whole playoff career, and the career is the average of his years
#   runs[year]: id, team, games, possessions, the four parts, NPV, expected, finish (1 and 2 = went out in that round, 3 = conference finals, 4 = Finals, 5 = champions)
#   career: id, main team, his last year there, runs, first and last year, games, possessions, the four parts, NPV, expected
#   old: the same two for 1973-74 to 1995-96, estimated from playoff box scores (backtest/37_, 39_ and 43_playoffs_old*.R). Its careers are whole careers of everyone who played in one of those
#   playoffs, and take the place of his row in career when estimates are shown; his years from 1997 on count as real in them
# expected = what his regular season form usually turns into over that many playoff possessions. A playoff number from few games is held close to 0 and
#   a full season's isn't, so taking one from the other would make every star a faller. Here his regular season NPV, against the average player in those playoffs, is multiplied by
#   c x n / (n + k), with c and k fitted over everyone with 20+ games.
import csv, json, re, collections
B = '../NBA NPV-backtest/data/playoffs/'; rd = lambda f: list(csv.DictReader(open(B + f, encoding='utf-8')))
load = lambda f: json.loads(re.sub(r'^[^{]*?=\s*', '', open(f, encoding='utf-8').read().strip()).rstrip(';'))
P, E = load('site/seasons.js'), load('site/early.js'); known = set(P['players']) | set(E['players'])
K = ['o_eff', 'o_poss', 'd_eff', 'd_poss', 'npv']; f = lambda x: round(float(x), 2) + 0.0
R, C = rd('runs.csv'), rd('career.csv'); SR = {(x['id'], x['season']): x for x in rd('solo_runs.csv')}; SC = {x['id']: x for x in rd('solo_career.csv')}
tot = collections.defaultdict(lambda: [0, 0]); own = collections.defaultdict(lambda: [0, 0]); last = collections.defaultdict(collections.Counter)
for x in R: x['poss'] = float(x['poss']); t = tot[x['season']]; t[0] += x['poss'] * float(x['start']); t[1] += x['poss']
for x in R:
    x['reg'] = float(x['start']) - tot[x['season']][0] / tot[x['season']][1]; o = own[x['id']]; o[0] += x['poss'] * x['reg']; o[1] += x['poss']; last[x['id']][x['tm']] += x['poss']
for x in C: x['poss'] = float(x['poss']); x['reg'] = own[x['id']][0] / own[x['id']][1]
runs = [x for x in R if x['poss'] >= 250]; car = [x for x in C if int(x['g']) >= 20 and x['poss'] >= 250]; assert {x['id'] for x in runs + car} <= known
def expected(D, npv):
    best = None
    for k in range(0, 8001, 100):
        z = [(x['poss'], x['reg'] * x['poss'] / (x['poss'] + k), npv(x)) for x in D]; c = sum(p * a * y for p, a, y in z) / sum(p * a * a for p, a, y in z); e = sum(p * (y - c * a) ** 2 for p, a, y in z)
        if best is None or e < best[0]: best = e, k, c
    _, k, c = best; print(f'expected = {c:.2f} x n / (n + {k})'); return lambda x: f(c * x['reg'] * x['poss'] / (x['poss'] + k))
er, ec = expected(runs, lambda x: float(SR[x['id'], x['season']]['npv'])), expected(car, lambda x: float(SC[x['id']]['npv']))
out = collections.defaultdict(list); cs = []
for x in runs: s = SR[x['id'], x['season']]; out[x['season']].append([x['id'], x['tm'], int(x['g']), round(x['poss']), *[f(s[k]) for k in K], er(x), 5 if x['champ'] == 'TRUE' else int(x['round'])])
for x in car:
    s = SC[x['id']]; tm = last[x['id']].most_common(1)[0][0]; y = max(int(r['season']) for r in R if r['id'] == x['id'] and r['tm'] == tm)
    if int(x['g']) >= 30: cs.append([x['id'], tm, y, int(x['runs']), int(x['from']), int(x['to']), int(x['g']), round(x['poss']), *[f(s[k]) for k in K], ec(x)])
for y in out: out[y].sort(key=lambda r: -r[8])
cs.sort(key=lambda r: -r[12])
# ---- before 1996-97
EA = load('site/early.js')['seasons']; O, OC = rd('old_runs.csv'), rd('old_career.csv'); npv = {(r[0], y): r[8] for y in EA for r in EA[y]}; tot2 = collections.defaultdict(lambda: [0, 0]); lost = 0
for x in O:
    x['poss'] = float(x['n']); x['st'] = npv.get((x['id'], x['season'])); lost += x['st'] is None; t = tot2[x['season']]
    if x['st'] is not None: t[0] += x['poss'] * x['st']; t[1] += x['poss']
yrs = collections.defaultdict(list)
for x in R: yrs[x['id']].append((x['poss'], x['reg'], x['tm'], int(x['season'])))
for x in O: x['reg'] = 0 if x['st'] is None else x['st'] - tot2[x['season']][0] / tot2[x['season']][1]; yrs[x['id']].append((x['poss'], x['reg'], x['tm'], int(x['season'])))
oruns = collections.defaultdict(list); ocs = []
for x in O:
    if x['poss'] >= 250: oruns[x['season']].append([x['id'], x['tm'], int(x['g']), round(x['poss']), *[f(x[k]) for k in K], er(x), int(x['fin'])])
for x in OC:
    if int(x['g']) < 30 or float(x['n']) < 250: continue
    ys = yrs[x['id']]; c = collections.Counter(); [c.update({t: p}) for p, _, t, _ in ys]; tm = c.most_common(1)[0][0]; x['poss'] = float(x['n']); x['reg'] = sum(p * q for p, q, _, _ in ys) / sum(p for p, *_ in ys)
    ocs.append([x['id'], tm, max(y for *_, t, y in ys if t == tm), int(x['runs']), int(x['from']), int(x['to']), int(x['g']), round(x['poss']), *[f(x[k]) for k in K], ec(x)])
for y in oruns: oruns[y].sort(key=lambda r: -r[8])
ocs.sort(key=lambda r: -r[12]); assert {r[0] for v in oruns.values() for r in v} | {r[0] for r in ocs} <= known
print(sum(map(len, oruns.values())), 'estimated runs', len(ocs), 'careers with estimates | no regular season rating:', lost)
open('site/playoffs.js', 'w', encoding='utf-8', newline='\n').write('window.NPVPO=' + json.dumps({'runs': out, 'career': cs, 'old': {'runs': oruns, 'career': ocs}}, separators=(',', ':'), ensure_ascii=False) + ';\n')
print(len(runs), 'runs', len(cs), 'careers')
