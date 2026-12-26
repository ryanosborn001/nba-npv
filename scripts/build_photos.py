# Free-to-use photos for players neither ESPN nor the NBA has: data/photos/own -> data/preview/photos, with the credits page their licences ask for.
import json, os, shutil, html
d = json.load(open("data/photos/photos.json", encoding="utf-8")); S = open("site/seasons.js", encoding="utf-8").read(); P = json.loads(S[S.index("{"):S.rindex("}") + 1])["players"]
OUT = "data/preview/photos"; shutil.rmtree(OUT, ignore_errors=True); os.makedirs(OUT); e = lambda s: html.escape(str(s or ""), quote=True); rows = []
for i, x in sorted(d["own"].items(), key=lambda q: P[q[0]][0].split(" ", 1)[-1]):
    shutil.copy(f"data/photos/own/{x['file']}", f"{OUT}/{i}.webp")
    lic = f'<a href="{e(x["licence_url"])}">{e(x["licence"])}</a>' if x.get("licence_url") else e(x["licence"])
    rows.append(f'<tr><td><a href="../#/player/{i}">{e(P[i][0])}</a></td><td>{e(x["author"])}</td><td>{lic}</td><td><a href="{e(x["source"])}">Original</a></td></tr>')
open(f"{OUT}/credits.html", "w", encoding="utf-8", newline="\n").write(f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Photo credits · NPV</title>
<script>(function(){{try{{var t=localStorage.getItem("npv-theme");}}catch(e){{}}if(!t)t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";document.documentElement.dataset.theme=t;}})();</script>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Hanken+Grotesk:wght@400..700&display=swap"><link rel="stylesheet" href="../styles.css">
<style>.cr {{ max-width: 860px; margin: 0 auto; padding: 48px 20px 80px; }} .cr h1 {{ margin: 18px 0 10px; }} .cr .w {{ overflow-x: auto; }} .cr table {{ width: 100%; border-collapse: collapse; margin-top: 24px; font-size: 14px; }} .cr th, .cr td {{ text-align: left; padding: 9px 14px 9px 0; border-bottom: 1px solid rgba(128,138,155,.28); vertical-align: top; }} .cr a {{ text-decoration: underline; text-underline-offset: 2px; }}</style></head>
<body><div class="cr"><a href="../#/about">Back to NPV</a><h1>Photo credits</h1>
<p>These photos are free to use under the licence shown. Each was cropped and resized, and some have the background extended at the sides. All other headshots are from ESPN and the NBA.</p>
<div class="w"><table><thead><tr><th>Player</th><th>Photographer</th><th>Licence</th><th>Photo</th></tr></thead><tbody>{"".join(rows)}</tbody></table></div></div></body></html>
""")
print(len(rows), "photos,", sum(os.path.getsize(f"{OUT}/{f}") for f in os.listdir(OUT)) // 1024, "KB")
