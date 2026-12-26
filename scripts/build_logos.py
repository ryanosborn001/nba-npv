# Logos teams have dropped -> data/preview/logos/<team>-<last season>.webp, and the WORN list in site/app.js.
# The pictures are ESPN's own files from those years, from the Internet Archive. python scripts/build_logos.py <folder of originals>   (needs pillow)
import sys, os, re, json, glob
from PIL import Image, ImageDraw
SRC, OUT = sys.argv[1], "data/preview/logos"
# team: file and the last season (ending year) it was worn, oldest first
W = {"ATL": "atl.T0408 2007 atl.T1108 2015 atl.51602 2020", "BKN": "nj.T0404 2012 bkn.51407 2024", "CHA": "cha.T0803 2012 cha.T1212 2014", "CLE": "cle.T0402 2010 cle.51501 2017 cle.51707 2022",
  "DAL": "dal.51408 2017", "DEN": "den.T0408 2008 den.51501 2018", "DET": "det.T0404 2005 det.51501 2017", "GSW": "gs.T0602 2010 gs.51602 2019", "HOU": "hou.51310 2019", "IND": "ind.51310 2017",
  "LAC": "lac.T0303 2010 lac.51405 2015 lac.51602 2024", "MEM": "mem.T0302 2004 mem.51501 2018", "MIL": "mil.L0602 2006 mil.51501 2015", "MIN": "min.T0602 2008 min.51501 2017 min.51708 2026",
  "NOP": "no.T0602 2008 no.T1111 2013 no.51501 2023", "OKC": "sea.T0803 2008", "ORL": "orl.L0602 2010 orl.51602 2025", "PHI": "phi.L0602 2009 phi.51412 2015", "PHX": "phx.T0602 2013 phx.51412 2023",
  "POR": "por.51501 2017", "SAS": "sa.51501 2017", "SAC": "sac.51305 2016", "TOR": "tor.T0803 2008 tor.T0812 2015 tor.51602 2020", "UTA": "utah.L0602 2010 utah.T1111 2016 utah.51707 2022 utah.52211 2025",
  "WAS": "wsh.L0602 2011 wsh.T1111 2015"}
os.makedirs(OUT, exist_ok=True); [os.remove(f) for f in glob.glob(OUT + "/*.webp")]
worn = {}
for tm, w in W.items():
    w = w.split(); worn[tm] = []
    for f, y in zip(w[::2], w[1::2]):
        im = Image.open(glob.glob(f"{SRC}/{f}.*")[0]).convert("RGBA")
        if ".L" in f:   # these come on white: clear it from the corners in
            for c in ((0, 0), (im.width - 1, 0), (0, im.height - 1), (im.width - 1, im.height - 1)):
                if im.getpixel(c)[3] and min(im.getpixel(c)[:3]) > 235: ImageDraw.floodfill(im, c, (255, 255, 255, 0), thresh=40)
        im = im.crop(im.getchannel("A").getbbox()); s = max(im.size); sq = Image.new("RGBA", (s, s), (0, 0, 0, 0)); sq.paste(im, ((s - im.width) // 2, (s - im.height) // 2))
        if s > 144: sq = sq.resize((144, 144), Image.LANCZOS)
        sq.save(f"{OUT}/{tm}-{y}.webp", quality=90, method=6); worn[tm].append(int(y))
s = open("site/app.js", encoding="utf-8", newline="").read()
s, n = re.subn(r"const WORN = \{.*?\};", lambda m: "const WORN = " + json.dumps(worn, separators=(",", ":")).replace('"', "") + ";", s, count=1); assert n == 1
open("site/app.js", "w", encoding="utf-8", newline="").write(s)
print(sum(map(len, worn.values())), "logos,", sum(os.path.getsize(f) for f in glob.glob(OUT + "/*.webp")) // 1024, "KB")
