"""Local dev server: like `python3 -m http.server`, but tells the browser never to cache,
so a normal reload always shows the latest files."""
import http.server, sys

class NoCache(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store, must-revalidate")
        self.send_header("Expires", "0")
        super().end_headers()

port = int(sys.argv[1]) if len(sys.argv) > 1 else 5173
http.server.ThreadingHTTPServer(("localhost", port), NoCache).serve_forever()
