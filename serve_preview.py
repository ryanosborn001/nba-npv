# Preview of Peak, NPV history and factor breakdowns: the site built into data/preview, with this folder's site/ on top. http://127.0.0.1:8774
import functools, http.server, os, re, shutil
here = os.path.dirname(os.path.abspath(__file__)); live = os.path.join(here, "..", "NBA NPV", "docs", "season"); out = os.path.join(here, "data", "preview")

if not os.path.exists(out): shutil.copytree(live, out)
shutil.copytree(os.path.join(here, "site"), out, dirs_exist_ok=True)
class H(http.server.SimpleHTTPRequestHandler):
    def end_headers(self): self.send_header("Cache-Control", "no-cache"); super().end_headers()
    def log_message(self, *a): pass
http.server.ThreadingHTTPServer(("127.0.0.1", 8774), functools.partial(H, directory=out)).serve_forever()
