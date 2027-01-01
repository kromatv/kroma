"""Counts what the posters of "Pour vous" do under many fingers on a simulated Android phone."""
import colorsys, io, os, socket, subprocess, sys, time

from PIL import Image

out = sys.argv[1]
os.makedirs(out, exist_ok=True)
WIDE, HIGH = 540, 1200
PACE = 0.008


def adb(*words):
    return subprocess.run(['adb', *words], check=True, capture_output=True).stdout


def shell(words):
    return adb('shell', words).decode(errors='replace')


console = socket.create_connection(('127.0.0.1', 5554))


def tell(words):
    console.sendall((words + '\n').encode())
    said = b''
    while not (said.endswith(b'OK\r\n') or b'KO' in said):
        said += console.recv(4096)
    if b'KO' in said:
        sys.exit(f'{words}: {said}')


console.recv(4096)
time.sleep(0.5)
console.setblocking(False)
try:
    console.recv(4096)
except BlockingIOError:
    pass
console.setblocking(True)
tell('auth ' + open(os.path.expanduser('~/.emulator_console_auth_token')).read().strip())


def finger(x0, y0, x1, y1, seconds):
    since = time.monotonic()
    tell(f'event mouse {x0} {y0} 0 1')
    steps = max(3, round(seconds / PACE))
    for step in range(1, steps + 1):
        time.sleep(max(0, since + step * seconds / steps - time.monotonic()))
        tell(f'event mouse {round(x0 + (x1 - x0) * step / steps)} {round(y0 + (y1 - y0) * step / steps)} 0 1')
    tell(f'event mouse {x1} {y1} 0 0')
    return round((time.monotonic() - since) * 1000)


def shot(name):
    open(f'{out}/{name}.png', 'wb').write(adb('exec-out', 'screencap', '-p'))
    return f'{out}/{name}.png'


def heading():
    seen = subprocess.run(['tesseract', shot('look'), '-', '-l', 'eng', '--psm', '11', 'tsv'], capture_output=True, text=True).stdout
    rows = [line.split('\t') for line in seen.splitlines()[1:]]
    for one, two in zip(rows, rows[1:]):
        if one[11].strip() == 'Pour' and two[11].strip().startswith('vous'):
            return int(one[7])
    return None


def seen():
    """The poster in the middle, and how high its top stands."""
    picture = Image.open(io.BytesIO(adb('exec-out', 'screencap', '-p'))).convert('RGB')
    column = [picture.getpixel((270, y)) for y in range(150, 900)]
    def hue(colour):
        h, s, v = colorsys.rgb_to_hsv(*[part / 255 for part in colour])
        return h * 360 if s > 0.5 and v > 0.3 else None
    for y in range(len(column) - 120):
        one = hue(column[y])
        if one is not None and all((h := hue(c)) is not None and abs(h - one) < 6 for c in column[y:y + 120:10]):
            near = min(range(14), key=lambda i: abs((i * 137.5 - one + 180) % 360 - 180))
            return near, y + 150
    return None, None


def settle():
    for _ in range(12):
        at = heading()
        if at is not None and 200 < at < 340:
            return at
        print('the row stands at', at, flush=True)
        far = 220 if at is None else max(-450, min(450, at - 270))
        finger(60, 650 + far // 2, 60, 650 - far // 2, 0.9)
        time.sleep(1.2)
    shot('lost')
    sys.exit('the row was not found')


def tried(name, *gesture, pause=1.3):
    before = seen()
    finger(*gesture)
    time.sleep(pause)
    after = seen()
    print(name, before, '->', after, flush=True)
    return before, after


at = settle()
time.sleep(2)
y = at + 315
for ms in (0.09, 0.15, 0.25):
    turned = 0
    for turn in range(12):
        left = turn % 6 < 3
        a, b = (360, 190) if left else (180, 350)
        was, now = tried(f'swipe {ms} {"left" if left else "right"}', a, y, b, y, ms)
        turned += was[0] is not None and now[0] == was[0] + (1 if left else -1)
    print(f'RESULT {out} swipes of {ms} s: {turned} of 12 turned one poster', flush=True)
for kind, away in (('slanted', 70), ('straight', 0)):
    moved = []
    for turn in range(10):
        up = turn % 2 == 0
        start = y if up else y - 150
        was, now = tried(f'{kind} {"up" if up else "down"}', 320, start, 320 - away, start + (-170 if up else 170), 0.35)
        moved.append((None if None in (was[1], now[1]) else now[1] - was[1], now[0] == was[0]))
    print(f'RESULT {out} {kind} fingers, how far the page went and whether the poster stayed: {moved}', flush=True)
shot('end-of-count')
