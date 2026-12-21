"""Turn Basketball-Reference's contracts download (an HTML table saved as .xls) into inputs/contracts.csv.
Usage: python3 -I scripts/contracts_from_bref.py ~/Downloads/sportsref_download.xls
A player listed twice (paid by two teams, e.g. a waived deal) keeps both rows; R/13_contract.R uses his current team's."""
import re, html, csv, sys, os
src = sys.argv[1]
t = open(src, encoding="utf-8").read()
seas = ["2026-27", "2027-28", "2028-29", "2029-30", "2030-31", "2031-32"]
num = lambda s: int(re.sub(r"[^\d]", "", s)) if re.search(r"\d", s) else None
rec = []
for r in re.findall(r"<tr[^>]*>(.*?)</tr>", t, re.S):
    c = {}
    for pre, stat, post, val in re.findall(r'<t[dh]([^>]*)data-stat="(\w+)"([^>]*)>(.*?)</t[dh]>', r, re.S):
        a = pre + post
        c[stat] = (html.unescape(re.sub("<[^>]+>", "", val)).strip(), "T" if "salary-tm" in a else "P" if "salary-pl" in a else "")
    nm = c.get("player", ("", ""))[0]
    if nm in ("", "Player"): continue
    y = [num(c.get(f"y{i}", ("", ""))[0]) for i in range(1, 7)]
    o = [c.get(f"y{i}", ("", ""))[1] for i in range(1, 7)]
    row = dict(name=nm, team=c["team_id"][0], salary=y[0] or 0, years_left=sum(1 for v in y if v),
               guaranteed=num(c.get("remain_gtd", ("", ""))[0]) or "",
               future=";".join(f"{s}:{v}" + (f":{oo}" if oo else "") for s, v, oo in zip(seas[1:], y[1:], o[1:]) if v))
    rec.append(row)
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "inputs", "contracts.csv")
with open(out, "w", newline="") as f:
    w = csv.DictWriter(f, fieldnames=list(rec[0].keys())); w.writeheader(); w.writerows(rec)
print(f"{len(rec)} contract rows -> {os.path.normpath(out)}")
