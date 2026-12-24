from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import unquote
import subprocess
import time

now = ['0 idle']


def note(text):
    with open('/tmp/lab-out/notes.txt', 'a') as out:
        out.write(time.strftime('%H:%M:%S ') + text + '\n')


class Lab(BaseHTTPRequestHandler):
    def do_GET(self):
        path, _, query = self.path.partition('?')
        if path == '/set':
            count = int(now[0].split(' ', 1)[0]) + 1
            now[0] = f'{count} {unquote(query)}'
            time.sleep(2.5)
        if path == '/look':
            done = subprocess.run(['xcrun', 'simctl', 'ui', 'booted', 'appearance', query], capture_output=True, text=True)
            read = subprocess.run(['xcrun', 'simctl', 'ui', 'booted', 'appearance'], capture_output=True, text=True)
            note(f'look {query}: {done.returncode} {done.stderr.strip()} reads {read.stdout.strip()}')
            time.sleep(4)
        if path == '/note':
            note(unquote(query))
        if path == '/relaunch':
            subprocess.run(['xcrun', 'simctl', 'terminate', 'booted', 'tv.kroma.app'])
            subprocess.run(['xcrun', 'simctl', 'launch', 'booted', 'tv.kroma.app', '-AppleLanguages', '(fr)', '-AppleLocale', 'fr_FR'])
            note('relaunched')
            time.sleep(6)
        if path == '/shoot':
            subprocess.Popen(['bash', '-c', f'for n in 01 02 03 04 05 06 07 08 09 10 11 12; do xcrun simctl io booted screenshot /tmp/lab-out/flow/{query}-hold$n.png; done'])
        body = now[0].encode()
        self.send_response(200)
        self.send_header('content-type', 'text/plain')
        self.send_header('content-length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *args):
        pass


ThreadingHTTPServer(('127.0.0.1', 9191), Lab).serve_forever()
