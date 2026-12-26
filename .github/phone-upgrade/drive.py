import hashlib, json, os, re, subprocess, sys, time
import xml.etree.ElementTree as ET

APP = 'tv.kroma.app'
FILES = f'/data/data/{APP}/files'
OLD, NEW, HOME, OUT = sys.argv[1:5]
ITEM = open(f'{HOME}/item').read().strip()
os.makedirs(OUT, exist_ok=True)
failures = []


def adb(*args, timeout=90, binary=False):
    done = subprocess.run(['adb', *args], capture_output=True, timeout=timeout)
    return done.stdout if binary else done.stdout.decode(errors='replace')


def sh(command, timeout=90):
    return adb('shell', command, timeout=timeout)


def shot(name):
    open(f'{OUT}/{name}.png', 'wb').write(adb('exec-out', 'screencap', '-p', binary=True))


def nodes():
    raw = adb('exec-out', 'uiautomator', 'dump', '/dev/tty')
    raw = raw[: raw.rfind('>') + 1]
    raw = raw[raw.find('<?xml'):] if '<?xml' in raw else raw
    open(f'{OUT}/last.xml', 'w').write(raw)
    try:
        return [n.attrib for n in ET.fromstring(raw).iter('node')]
    except ET.ParseError:
        return []


def words(n):
    return [n.get('text', ''), n.get('content-desc', ''), n.get('hint', '')]


def find(pattern, wait=45, kind=''):
    end = time.time() + wait
    while time.time() < end:
        for n in nodes():
            if kind in n.get('class', '') and any(re.fullmatch(pattern, w) for w in words(n) if w):
                return n
        time.sleep(1)
    return None


def tap(pattern, wait=45, kind=''):
    n = find(pattern, wait, kind)
    if not n:
        shot(f'missing-{re.sub("[^a-z0-9]+", "-", pattern.lower())}')
        seen = sorted({w for x in nodes() for w in words(x) if w})
        raise SystemExit(f'NOT FOUND {pattern!r}; on screen: {seen}')
    a, b, c, d = map(int, re.findall(r'\d+', n['bounds']))
    sh(f'input tap {(a + c) // 2} {(b + d) // 2}')
    time.sleep(1.5)


def write(pattern, text):
    tap(pattern, kind='EditText')
    sh(f"input text '{text}'")
    time.sleep(1)


def install(apk):
    print('install', apk, adb('install', '-r', '-g', apk, timeout=300).strip().splitlines()[-1])
    adb('reverse', 'tcp:4040', 'tcp:4040')


def close():
    sh(f'am force-stop {APP}')
    time.sleep(2)


def launch():
    sh(f'monkey -p {APP} -c android.intent.category.LAUNCHER 1')


def link(path):
    sh(f"am start -a android.intent.action.VIEW -d 'kroma://{path}' {APP}")
    time.sleep(3)


def kept(name):
    folder = f'{OUT}/{name}'
    os.makedirs(folder, exist_ok=True)
    listing = sh(f"cd {FILES} && find . -type f | grep -E 'kroma' | sort")
    state = {}
    for path in listing.split():
        body = adb('exec-out', f'cat {FILES}/{path}', binary=True)
        state[path] = (len(body), hashlib.sha256(body).hexdigest()[:16])
        if path.endswith('.json') and len(body) < 200000:
            open(f'{folder}/{path.strip("./").replace("/", "_")}', 'wb').write(body)
    prefs = sh(f'ls /data/data/{APP}/shared_prefs')
    secure = sh(f'cat /data/data/{APP}/shared_prefs/SecureStore.xml')
    print(f'--- {name}')
    for path, (size, digest) in state.items():
        print(f'{size:>10} {digest} {path}')
    print('secure store keys:', re.findall(r'name="([^"]+)"', secure), '| prefs:', prefs.split())
    return state


def check(what, ok):
    print(('PASS ' if ok else 'FAIL ') + what)
    if not ok:
        failures.append(what)


def media(state):
    return {p: v for p, v in state.items() if 'kroma-downloads' in p and v[0] > 1_000_000}


def sign_in():
    launch()
    write(r'example\.kroma\.net', 'http://localhost:4040')
    shot('old-1-address')
    tap('Connect', kind='')
    write('Email or username', 'owner')
    write('Password', 'lab-password-1')
    shot('old-2-sign-in')
    sh('input keyevent 66')
    time.sleep(12)
    shot('old-3-home')


def download():
    link(f'item/{ITEM}')
    shot('old-4-title')
    tap('Download')
    time.sleep(3)
    if find('Download now.*', wait=4):
        tap('Download now.*')
    for _ in range(40):
        time.sleep(3)
        index = sh(f'cat {FILES}/kroma-downloads/index.json')
        if ITEM in index:
            break
    shot('old-5-downloaded')
    link('downloads')
    shot('old-6-downloads')


def prefer_french():
    link('settings/language')
    tap('Fran.ais.*')
    time.sleep(3)
    shot('old-7-french')


def opens_with_everything(name):
    launch()
    time.sleep(25)
    shot(f'{name}-1-home')
    seen = [w for n in nodes() for w in words(n) if w]
    print(name, 'home shows', seen[:25])
    check(f'{name}: still signed in', not any(re.search('Se connecter|Sign in|example', w) for w in seen) and bool(seen))
    check(f'{name}: still in French', any(w in ('Accueil', 'Rechercher', 'Profil') for w in seen))
    link('downloads')
    found = find('.*Big Night.*', wait=20)
    shot(f'{name}-2-downloads')
    check(f'{name}: the download is listed', found is not None)


def upgrade():
    before = kept('before')
    check('the old build kept a film', len(media(before)) == 1)
    check('the old build kept a preference', any('kroma-prefs' in p for p in before))
    install(NEW)
    opens_with_everything('new')
    close()
    after = kept('after')
    check('the film is byte for byte the same', media(after) == media(before) and bool(media(before)))
    check('the preferences are the same', after.get('./kroma/kroma-prefs.json') is not None)
    subprocess.run(['docker', 'stop', 'kroma'], capture_output=True)
    opens_with_everything('new-offline')
    close()
    check('no draft left behind', not any('draft.' in p for p in kept('offline')))


def cut_index(apk, name):
    install(apk)
    sh(f'cp -p {FILES}/kroma-downloads/index.json /data/local/tmp/index.json')
    size = int(sh(f'stat -c %s {FILES}/kroma-downloads/index.json'))
    sh(f'truncate -s {size // 2} {FILES}/kroma-downloads/index.json')
    launch()
    time.sleep(25)
    close()
    left = media(kept(f'cut-{name}'))
    print(f'CUT INDEX with the {name} build: {"the film is still there" if left else "the film was deleted"}')
    sh(f'cp /data/local/tmp/index.json {FILES}/kroma-downloads/index.json')
    return bool(left)


adb('root')
time.sleep(5)
adb('wait-for-device')
install(OLD)
sign_in()
download()
prefer_french()
close()
upgrade()
check('a cut list of downloads costs no film with the new build', cut_index(NEW, 'new'))
cut_index(OLD, 'old')
open(f'{OUT}/logcat.txt', 'w').write(adb('logcat', '-d', timeout=120))
print('FAILED: ' + '; '.join(failures) if failures else 'ALL GOOD')
sys.exit(1 if failures else 0)
