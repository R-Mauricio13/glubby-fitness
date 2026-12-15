# Serves a web build on http://127.0.0.1:8765 (or --port N).
#   python3 scripts/serve-web.py dist                 # expo export -p web, with the COOP/COEP headers expo-sqlite needs
#   python3 scripts/serve-web.py site-build --pages   # like GitHub Pages: no special headers, site at /glubby-fitness/,
#                                                     # unknown addresses get 404.html (the web app's sw.js adds the headers)
import http.server, os, sys
root = sys.argv[1]
pages = '--pages' in sys.argv
port = int(sys.argv[sys.argv.index('--port') + 1]) if '--port' in sys.argv else 8765
PREFIX = '/glubby-fitness'
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(s, *a, **k): super().__init__(*a, directory=root, **k)
    def end_headers(s):
        if not pages:
            s.send_header('Cross-Origin-Embedder-Policy', 'credentialless')
            s.send_header('Cross-Origin-Opener-Policy', 'same-origin')
        s.send_header('Cache-Control', 'max-age=600')
        super().end_headers()
    def send_head(s):
        if pages: return s.pages_head()
        p = s.translate_path(s.path.split('?')[0])
        if not os.path.exists(p) and not os.path.exists(p + '.html'):
            s.path = '/index.html'
        elif os.path.exists(p + '.html'):
            s.path = s.path.split('?')[0] + '.html'
        return super().send_head()
    def pages_head(s):
        path = s.path.split('?')[0]
        if path == PREFIX: path = PREFIX + '/'
        if path.startswith(PREFIX + '/'):
            rel = path[len(PREFIX):]
            p = s.translate_path(rel)
            if os.path.isdir(p) and not rel.endswith('/'):
                s.send_response(301); s.send_header('Location', path + '/'); s.end_headers(); return None
            if os.path.isfile(p) or os.path.isfile(os.path.join(p, 'index.html')):
                s.path = rel + s.path[len(s.path.split('?')[0]):]
                return super().send_head()
        f = open(os.path.join(root, '404.html'), 'rb')
        s.send_response(404); s.send_header('Content-Type', 'text/html'); s.end_headers()
        return f
    def log_message(s, *a): pass
http.server.ThreadingHTTPServer(('127.0.0.1', port), H).serve_forever()
