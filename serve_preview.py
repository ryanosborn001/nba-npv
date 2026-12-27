# Local preview of the new Query page and home graph (branch query): http://127.0.0.1:8783  This folder's site/ on top of what is live.
import http.server, os, posixpath, urllib.parse
here = os.path.dirname(os.path.abspath(__file__)); live = os.path.join(here, "..", "NBA NPV", "docs")
class H(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, p):
        q = [x for x in posixpath.normpath(urllib.parse.unquote(p.split("?")[0].split("#")[0])).split("/") if x and x not in (".", "..")]; f = os.path.join(here, "site", *q)
        if not q: return os.path.join(here, "site", "index.html")
        return f if os.path.exists(f) else os.path.join(live, *q)
    def end_headers(self): self.send_header("Cache-Control", "no-cache"); super().end_headers()
    def log_message(self, *a): pass
http.server.ThreadingHTTPServer(("127.0.0.1", 8783), H).serve_forever()
