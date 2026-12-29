import http.server, os, re, sys, time
root, delay = sys.argv[1], float(sys.argv[2]) / 1000

class Film(http.server.BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    def log_message(self, *a): pass
    def do_HEAD(self): self.answer(False)
    def do_GET(self): self.answer(True)
    def answer(self, body):
        time.sleep(delay)
        path = os.path.join(root, os.path.basename(self.path))
        size = os.path.getsize(path)
        asked = re.match(r'bytes=(\d+)-(\d*)', self.headers.get('Range') or '')
        first = int(asked[1]) if asked else 0
        last = min(int(asked[2]) if asked and asked[2] else size - 1, size - 1)
        self.send_response(206 if asked else 200)
        self.send_header('Content-Type', 'video/mp4')
        self.send_header('Accept-Ranges', 'bytes')
        self.send_header('Content-Length', str(last - first + 1))
        if asked: self.send_header('Content-Range', f'bytes {first}-{last}/{size}')
        self.end_headers()
        if not body: return
        with open(path, 'rb') as film:
            film.seek(first)
            left = last - first + 1
            while left > 0:
                part = film.read(min(65536, left))
                try: self.wfile.write(part)
                except OSError: return
                left -= len(part)

http.server.ThreadingHTTPServer(('127.0.0.1', int(sys.argv[3])), Film).serve_forever()
