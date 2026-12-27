import http.server, json, os, sys
OUT = sys.argv[1]
class Hub(http.server.BaseHTTPRequestHandler):
    def do_POST(self):
        body = self.rfile.read(int(self.headers.get('content-length', 0)))
        with open(f'{OUT}/state.new', 'wb') as f:
            f.write(body)
        os.replace(f'{OUT}/state.new', f'{OUT}/state.json')
        command = b'null'
        try:
            os.rename(f'{OUT}/command.json', f'{OUT}/command.taken')
            command = open(f'{OUT}/command.taken', 'rb').read()
        except FileNotFoundError:
            pass
        self.send_response(200)
        self.send_header('content-type', 'application/json')
        self.send_header('content-length', str(len(command)))
        self.end_headers()
        self.wfile.write(command)
    def log_message(self, *_):
        pass
http.server.ThreadingHTTPServer(('127.0.0.1', 9191), Hub).serve_forever()
