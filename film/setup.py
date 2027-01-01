import json, os, subprocess, sys, urllib.request
work, checkout = sys.argv[1], sys.argv[2]
films = ['Alien (1979)', 'Arrival (2016)', 'Coco (2017)', 'Dune (2021)', 'Gravity (2013)', 'Her (2013)', 'Inception (2010)', 'Interstellar (2014)', 'Moonlight (2016)', 'Oppenheimer (2023)', 'Parasite (2019)', 'Ratatouille (2007)', 'The Matrix (1999)', 'Whiplash (2014)']
shows = {'Black Mirror (2011)': [(1, 3), (2, 3)], 'Severance (2022)': [(1, 4)]}
if sys.argv[3] == 'media':
    os.makedirs(work, exist_ok=True)
    one = work + '/one.mkv'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=black:s=640x360:r=1:d=5400', '-c:v', 'libx264', '-preset', 'ultrafast', '-g', '10', one], check=True)
    paths = [f'{work}/media/movies/{f}/{f}.mkv' for f in films]
    for show, seasons in shows.items():
        for season, count in seasons:
            paths += [f'{work}/media/shows/{show}/Season {season:02}/{show[:-7]} S{season:02}E{e:02}.mkv' for e in range(1, count + 1)]
    for path in paths:
        os.makedirs(os.path.dirname(path), exist_ok=True)
        if not os.path.exists(path):
            subprocess.run(['cp', one, path], check=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=white:s=1280x720', '-frames:v', '1', work + '/white.png'], check=True)
    sys.exit()
def call(method, path, body=None, token=None):
    headers = {'content-type': 'application/json', **({'authorization': 'Bearer ' + token} if token else {})}
    request = urllib.request.Request('http://127.0.0.1:4144/api' + path, method=method, data=None if body is None else json.dumps(body).encode(), headers=headers)
    try:
        with urllib.request.urlopen(request) as answer:
            data = answer.read()
            return json.loads(data) if data else None
    except urllib.error.HTTPError as error:
        return {'error': error.code, 'text': error.read().decode()[:300]}
who = {'email': 'owner@kroma.test', 'username': 'Max', 'password': 'kroma-owner-pass'}
session = call('POST', '/auth/register', who)
if 'token' not in session:
    session = call('POST', '/auth/login', who)
token, user = session['token'], session['user']
print(call('POST', '/admin/setup/end', {}, token))
json.dump({'token': session['accessToken'], 'id': user['id']}, open(work + '/who.json', 'w'))
held = {
    'kroma.mobile.accounts': json.dumps([{'serverUrl': 'http://localhost:4144', 'accessToken': session['accessToken'], 'user': user}]),
    'kroma.mobile.pref.servers': json.dumps([{'url': 'http://localhost:4144', 'name': 'KROMA', 'lastUsedAt': 3}]),
    'kroma.mobile.pref.active': json.dumps({'serverUrl': 'http://localhost:4144', 'userId': user['id']}),
    'kroma.mobile.pref.locale': 'fr',
    'kroma.mobile.pref.systemLocale': 'fr',
}
store = 'const held = new Map<string, string>(Object.entries(' + json.dumps(held) + '));\nconst SecureStore = {\n  getItemAsync: async (key: string): Promise<string | null> => held.get(key) ?? null,\n  setItemAsync: async (key: string, value: string): Promise<void> => { held.set(key, value); },\n  deleteItemAsync: async (key: string): Promise<void> => { held.delete(key); },\n};\n\n'
path = checkout + '/clients/mobile/src/lib/storage.ts'
source = open(path).read()
line = "import * as SecureStore from 'expo-secure-store';\n"
if line in source:
    source = source.replace(line, '')
    at = source.index('const ACCOUNTS_KEY')
    open(path, 'w').write(source[:at] + store + source[at:])
for kind in ('movies', 'shows'):
    listed = call('GET', f'/{kind}?view=card', None, token)
    rows = listed if isinstance(listed, list) else next((v for v in listed.values() if isinstance(v, list)), [])
    print(kind, len(rows), [(r.get('id'), r.get('title')) for r in rows])
