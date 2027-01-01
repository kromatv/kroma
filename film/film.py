"""Turns the posters of "Pour vous" under a finger on a simulated iPhone, and films it."""
import json, os, signal, subprocess, sys, time, urllib.request

udid, out = sys.argv[1], sys.argv[2]
DRIVER = 'http://127.0.0.1:8100'


def ask(method, path, body=None):
    data = None if body is None else json.dumps(body).encode()
    request = urllib.request.Request(DRIVER + path, method=method, data=data, headers={'content-type': 'application/json'})
    with urllib.request.urlopen(request, timeout=120) as answer:
        return json.loads(answer.read())


for _ in range(120):
    try:
        ask('GET', '/status')
        break
    except Exception:
        time.sleep(2)
session = ask('POST', '/session', {'capabilities': {'alwaysMatch': {}}})
base = '/session/' + (session.get('sessionId') or session['value']['sessionId'])
ask('POST', base + '/appium/settings', {'settings': {'waitForIdleTimeout': 0, 'animationCoolOffTimeout': 0, 'snapshotMaxDepth': 100}})


def finger(points):
    steps = [{'type': 'pointerMove', 'duration': 0, 'x': points[0][0], 'y': points[0][1]}, {'type': 'pointerDown', 'button': 0}]
    for x, y, ms in points[1:]:
        steps.append({'type': 'pointerMove', 'duration': ms, 'x': x, 'y': y})
    steps.append({'type': 'pointerUp', 'button': 0})
    ask('POST', base + '/actions', {'actions': [{'type': 'pointer', 'id': 'finger', 'parameters': {'pointerType': 'touch'}, 'actions': steps}]})


def smooth(x0, x1, y, ms):
    count = max(2, ms // 16)
    return [(round(x0 + (x1 - x0) * i / count, 1), y, 16) for i in range(1, count + 1)]


def places(node, name):
    found = [node['rect']] if name in (node.get('label'), node.get('name')) else []
    return found + [place for child in node.get('children') or [] for place in places(child, name)]


def places_of(name):
    found = ask('POST', base + '/elements', {'using': 'predicate string', 'value': f'label == "{name}"'})['value']
    return [ask('GET', base + '/element/' + next(iter(one.values())) + '/rect')['value'] for one in found]


def heading():
    try:
        quick = places_of('Pour vous')
        if quick:
            return quick[0]['y']
    except Exception as error:
        print('no quick answer:', error, flush=True)
    seen = places(ask('GET', base + '/source?format=json')['value'], 'Pour vous')
    return seen[0]['y'] if seen else None


TARGET = 135


def glided(x, y, by):
    ask('POST', base + '/wda/pressAndDragWithVelocity', {'fromX': x, 'fromY': y, 'toX': x, 'toY': y - by, 'pressDuration': 0, 'velocity': 400, 'holdDuration': 0.4})


def dragged(x, y, by):
    ask('POST', base + '/wda/dragfromtoforduration', {'fromX': x, 'fromY': y, 'toX': x, 'toY': y - by, 'duration': 0.05})


def stepped(x, y, by):
    finger([(x, y, 0)] + [(x, round(y - by * i / 30, 1), 16) for i in range(1, 31)] + [(x, y - by, 300)])


def eased(x, y, by):
    finger([(x, y, 0)] + [(x, round(y - by * (1 - (1 - i / 50) ** 3), 1), 16) for i in range(1, 51)])


def wide(x, y, by):
    finger([(x, y, 0)] + [(x, round(y - by * i / 8, 1), 60) for i in range(1, 9)] + [(x, y - by, 300)])


def move(way, x, y, by):
    started = time.time()
    try:
        way(x, y, by)
    except Exception as error:
        print(way.__name__, 'refused:', error, flush=True)
    took = time.time() - started
    time.sleep(1.5)
    return took


def opened():
    subprocess.run(['xcrun', 'simctl', 'launch', '--terminate-running-process', udid, 'tv.kroma.app', '-AppleLanguages', '(fr-FR)', '-AppleLocale', 'fr_FR'])
    time.sleep(15)


def picture(name):
    subprocess.run(['xcrun', 'simctl', 'io', udid, 'screenshot', out + '-' + name + '.png'])


ready = [place for place in places_of('Lecture') if 300 < place['y'] < 760]
play = ready[0] if ready else {'x': 16, 'y': 600, 'width': 238, 'height': 56}
print('the play buttons in view are at', ready, flush=True)
on = round(play['y'] + play['height'] / 2)
picture('home')
at = heading()
print('heading at', at, flush=True)
works = None
if out.endswith('before'):
    for way in (glided, stepped, wide, dragged, eased):
        for name, x, y in (('the bars', 200, on + 65), ('the play button', 130, on), ('the picture', 330, on - 110)):
            took = move(way, x, y, 200)
            now = heading()
            print(f'{way.__name__} from {name}: heading {at} to {now}, {took:.1f} s', flush=True)
            if now != at:
                works = works or way
                opened()
                at = heading()
CHOSEN = '/tmp/chosen-drag'
ways = {way.__name__: way for way in (glided, stepped, wide, dragged, eased)}
if works:
    open(CHOSEN, 'w').write(works.__name__)
elif os.path.exists(CHOSEN):
    works = ways[open(CHOSEN).read()]
works = works or glided
print('the page is moved with', works.__name__, flush=True)
for _ in range(20):
    if at is None:
        opened()
        at = heading()
        continue
    if abs(at - TARGET) <= 25:
        break
    far = at - TARGET
    move(works, 200, on + 65 if far > 0 else 300, max(-200, min(200, far)))
    at = heading()
    print('heading at', at, flush=True)
else:
    picture('row')
    sys.exit('the row never came to its place')
picture('row')
film = subprocess.Popen(['xcrun', 'simctl', 'io', udid, 'recordVideo', '--codec', 'h264', '--force', out + '.mov'])
time.sleep(3)
Y = at + 200
finger([(320, Y, 0)] + smooth(320, 180, Y, 1100) + [(180, Y, 300)] + smooth(180, 318, Y, 900) + [(318, Y, 120)])
time.sleep(1.2)
for _ in range(3):
    finger([(320, Y, 0)] + smooth(320, 150, Y, 220) + [(150, Y, 120)])
    time.sleep(1.1)
finger([(320, Y, 0)] + smooth(320, 130, Y, 1200) + [(130, Y, 200)])
time.sleep(1.2)
for _ in range(2):
    finger([(90, Y, 0)] + smooth(90, 260, Y, 220) + [(260, Y, 120)])
    time.sleep(1.1)


def line(x0, y0, x1, y1, ms):
    count = max(2, ms // 16)
    return [(round(x0 + (x1 - x0) * i / count, 1), round(y0 + (y1 - y0) * i / count, 1), 16) for i in range(1, count + 1)]


def say(what):
    time.sleep(1.5)
    print(what, 'heading at', heading(), flush=True)
    picture(what.replace(' ', '-'))


say('before the slow swipe')
finger([(200, Y, 0)] + smooth(200, 60, Y, 1400) + [(60, Y, 200)])
say('after a slow swipe from the middle poster')
finger([(200, Y + 60, 0)] + line(200, Y + 60, 150, Y - 180, 450) + [(150, Y - 180, 200)])
say('after a slanted finger up')
finger([(150, Y - 120, 0)] + line(150, Y - 120, 200, Y + 120, 450) + [(200, Y + 120, 200)])
say('after a slanted finger down')
film.send_signal(signal.SIGINT)
film.wait(timeout=60)
