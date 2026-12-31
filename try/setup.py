import json, os, shutil, subprocess, sys, time, urllib.error, urllib.request

HERE = '/tmp/slides'
FILMS = ['Alien (1979)', 'Arrival (2016)', 'Coco (2017)', 'Dune (2021)', 'Gravity (2013)', 'Her (2013)', 'Inception (2010)', 'Interstellar (2014)', 'Moonlight (2016)', 'Oppenheimer (2023)', 'Parasite (2019)', 'Ratatouille (2007)', 'The Matrix (1999)', 'Whiplash (2014)']


def media():
    os.makedirs(HERE, exist_ok=True)
    ffmpeg = ['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi']
    one = HERE + '/one.mkv'
    subprocess.run([*ffmpeg, '-i', 'color=c=black:s=640x360:r=1:d=5400', '-c:v', 'libx264', '-preset', 'ultrafast', '-g', '10', one], check=True)
    subprocess.run([*ffmpeg, '-i', 'testsrc2=s=1280x720:r=24:d=40', '-f', 'lavfi', '-i', 'sine=frequency=220:duration=40', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'ultrafast', '-c:a', 'aac', '-movflags', '+faststart', HERE + '/clip.mp4'], check=True)
    for film in FILMS:
        os.makedirs(f'{HERE}/media/{film}', exist_ok=True)
        shutil.copy(one, f'{HERE}/media/{film}/{film}.mkv')


def call(method, path, body=None, token=None):
    headers = {'content-type': 'application/json', **({'authorization': 'Bearer ' + token} if token else {})}
    data = None if body is None else json.dumps(body).encode()
    request = urllib.request.Request('http://127.0.0.1:4140/api' + path, method=method, data=data, headers=headers)
    try:
        with urllib.request.urlopen(request) as answer:
            read = answer.read()
            return json.loads(read) if read else None
    except urllib.error.HTTPError as error:
        return {'error': error.code, 'text': error.read().decode()[:300]}


def account():
    session = call('POST', '/auth/register', {'email': 'owner@kroma.test', 'username': 'Max', 'password': 'kroma-owner-pass'})
    token, user = session['token'], session['user']
    print('setup', call('POST', '/admin/setup/end', {}, token))
    server = 'http://localhost:4144'
    held = {
        'kroma.mobile.accounts': json.dumps([{'serverUrl': server, 'accessToken': session['accessToken'], 'user': user}]),
        'kroma.mobile.pref.servers': json.dumps([{'url': server, 'name': 'KROMA', 'lastUsedAt': 3}]),
        'kroma.mobile.pref.active': json.dumps({'serverUrl': server, 'userId': user['id']}),
        'kroma.mobile.pref.locale': 'fr',
        'kroma.mobile.pref.systemLocale': 'fr',
    }
    for _ in range(40):
        listed = call('GET', '/movies?view=card', None, token)
        rows = listed if isinstance(listed, list) else next((v for v in listed.values() if isinstance(v, list)), [])
        if len(rows) >= len(FILMS):
            break
        time.sleep(5)
    print(len(rows), 'films', json.dumps(rows[:1])[:900])
    with open(HERE + '/held.json', 'w') as out:
        json.dump({'held': held, 'token': token, 'films': [row['id'] for row in rows]}, out)
    time.sleep(60)
    home = call('GET', '/home', None, token)
    print('home', json.dumps(home)[:600])


{'media': media, 'account': account}[sys.argv[1]]()
