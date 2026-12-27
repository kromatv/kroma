"""films.py note DATA FILE   remember each download's film (sha256 of its bytes)
films.py bulk DATA N         clone the first download N times with heavy subtitles
films.py check DATA FILE     find every remembered film again, whatever holds it now"""
import hashlib, json, os, shutil, struct, subprocess, sys, urllib.parse
ID = bytes.fromhex('1029f5e215d14d3d878d67fe94a3bc1a')
what, data = sys.argv[1:3]
FOLDERS = [f'{data}/Library/Application Support/kroma-downloads', f'{data}/Documents/kroma-downloads', f'{data}/Documents']
def index():
    for folder in FOLDERS:
        if os.path.exists(f'{folder}/index.json'):
            return folder, json.load(open(f'{folder}/index.json'))
    return None, []
def sha(path, size):
    digest, left = hashlib.sha256(), size
    with open(path, 'rb') as f:
        while left:
            piece = f.read(min(left, 1 << 22))
            if not piece:
                return None
            digest.update(piece)
            left -= len(piece)
    return digest.hexdigest()
def local(uri):
    tail = urllib.parse.unquote(uri.split('/Data/Application/')[-1].split('/', 1)[-1])
    return f'{data}/{tail}'
def parts(path, size):
    names, at, end = [], size, os.path.getsize(path)
    with open(path, 'rb') as f:
        while at < end:
            f.seek(at)
            head = f.read(28)
            if len(head) < 28 or head[4:8] != b'uuid' or head[8:24] != ID:
                return names, end - at
            length, said = struct.unpack('>I', head[:4])[0], struct.unpack('>I', head[24:28])[0]
            if at + length > end:
                return names, end - at
            names.append((json.loads(f.read(said))['part'], length - 28 - said))
            at += length
    return names, 0
def left_out(path):
    names = subprocess.run(['xattr', path], capture_output=True, text=True).stdout
    return 'com_apple_backup_excludeItem' in names
folder, entries = index()
if what == 'note':
    noted = {e['itemId']: {'title': e['item']['title'], 'size': e['sizeBytes'], 'sha': sha(local(e['fileUri']), e['sizeBytes']), 'disk': os.path.getsize(local(e['fileUri']))} for e in entries}
    json.dump(noted, open(sys.argv[3], 'w'))
    for e in entries:
        n = noted[e['itemId']]
        print(f"  {n['title']:<20} {local(e['fileUri'])[len(data) + 1:]:<60} index says {n['size']}, on disk {n['disk']}, subs {len(e.get('subs') or [])}, previews {bool(e.get('storyboard'))}")
elif what == 'bulk':
    first = next(e for e in entries if e['item']['kind'] == 'movie')
    film = local(first['fileUri'])
    for n in range(int(sys.argv[3])):
        e = json.loads(json.dumps(first))
        e['itemId'] = e['item']['id'] = f'bulk{n:02d}'
        e['item']['title'], e['item']['year'] = f'Bulk {n:02d}', 2000
        e.pop('storyboard', None)
        name = os.path.basename(film).replace(first['itemId'], e['itemId']) if first['itemId'] in film else f'Bulk {n:02d} (2000).mp4'
        to = f'{os.path.dirname(film)}/{name}'
        shutil.copyfile(film, to)
        with open(to, 'r+b') as f:
            f.seek(12)
            f.write(struct.pack('>I', 0x4B000000 + n))
        e['fileUri'] = 'file://' + urllib.parse.quote(to)
        e['sizeBytes'] = os.path.getsize(to)
        subs = f"{folder}/{e['itemId']}.e0.vtt"
        with open(subs, 'wb') as f:
            f.write(b'WEBVTT\n\n' + b'NOTE heavy\n' * (3 << 20))
        e['subs'] = [{'index': 0, 'language': 'fre', 'title': None, 'forced': False, 'path': 'file://' + urllib.parse.quote(subs)}]
        entries.append(e)
    json.dump(entries, open(f'{folder}/index.json', 'w'))
else:
    noted = json.load(open(sys.argv[3]))
    quiet = len(sys.argv) > 4
    held = {e['itemId']: local(e['fileUri']) for e in entries}
    found, torn, done, lost = 0, 0, 0, []
    everywhere = [f'{where}/{name}' for where in FOLDERS if os.path.isdir(where) for name in os.listdir(where) if name.endswith(('.mp4', '.kmov', '.mov', '.m4v'))]
    for item, film in noted.items():
        here = held.get(item)
        spots = ([here] if here and os.path.exists(here) else []) + everywhere
        at = next((p for p in spots if os.path.getsize(p) >= film['size'] and sha(p, film['size']) == film['sha']), None)
        if not at:
            lost.append(film['title'])
            continue
        found += 1
        names, tail = parts(at, film['size'])
        torn += tail > 0
        done += at.endswith('.kmov') and not tail and len(names) >= 2
        if not quiet:
            print(f"  {film['title']:<20} {at[len(data) + 1:]:<46} film intact, {'listed' if at == here else 'NOT WHERE THE LIST SAYS'}, {'left out of backup' if left_out(at) else 'BACKED UP'}, torn {tail}, {names}")
    print(f'  {found} of {len(noted)} films intact, {torn} with a part cut short, {done} complete' + (f', LOST {lost}' if lost else ''))
    sys.exit(1 if lost else 0 if done == len(noted) else 3)
