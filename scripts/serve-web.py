# Serves the web build (expo export -p web) on http://127.0.0.1:8765 with the COOP/COEP headers expo-sqlite needs.
# Usage: python3 scripts/serve-web.py dist
import http.server, os, sys
root = sys.argv[1]
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(s, *a, **k): super().__init__(*a, directory=root, **k)
    def end_headers(s):
        s.send_header('Cross-Origin-Embedder-Policy', 'credentialless')
        s.send_header('Cross-Origin-Opener-Policy', 'same-origin')
        super().end_headers()
    def send_head(s):
        p = s.translate_path(s.path.split('?')[0])
        if not os.path.exists(p) and not os.path.exists(p + '.html'):
            s.path = '/index.html'
        elif os.path.exists(p + '.html'):
            s.path = s.path.split('?')[0] + '.html'
        return super().send_head()
    def log_message(s, *a): pass
http.server.ThreadingHTTPServer(('127.0.0.1', 8765), H).serve_forever()
