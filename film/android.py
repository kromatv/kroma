"""Turns the posters of "Pour vous" under a finger on a simulated Android phone, and films it."""
import os, socket, subprocess, sys, time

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


def film(name, *gestures):
    watch = subprocess.Popen(['adb', 'shell', f'screenrecord --bit-rate 12000000 /sdcard/{name}.mp4'])
    time.sleep(1.5)
    took = [time.sleep(one) if isinstance(one, float) else finger(*one) for one in gestures]
    time.sleep(2)
    shell('pkill -INT screenrecord')
    watch.wait(timeout=30)
    time.sleep(0.5)
    adb('pull', f'/sdcard/{name}.mp4', f'{out}/{name}.mp4')
    print(name, gestures, 'ms', took, flush=True)


def home():
    """Back to the row, when a gesture left it."""
    if heading() is None:
        print('the home was left', flush=True)
        shot(f'left-{time.time():.0f}')
        shell('input keyevent KEYCODE_BACK')
        time.sleep(2)
        shell('monkey -p tv.kroma.app -c android.intent.category.LAUNCHER 1')
        time.sleep(2)


for _ in range(12):
    at = heading()
    print('the row stands at', at, flush=True)
    if at is not None and at < 340:
        break
    far = 220 if at is None else max(60, min(500, at - 260))
    finger(60, 900, 60, 900 - far, 0.9)
    time.sleep(1.5)
else:
    shot('lost')
    sys.exit('the row was not found')
time.sleep(2)
shot('row')
y = at + 315
left, right = (360, y, 190, y, 0.09), (180, y, 350, y, 0.09)
for turn in range(1, 6):
    film(f'quick-{turn}', left)
    home()
film('quick-back', right)
home()
film('slow', (360, y, 190, y, 1.2))
home()
film('beside', (475, y, 305, y, 0.12))
home()
for wait in (0.02, 0.1, 0.2, 0.3):
    film(f'again-{wait}', left, wait, (225, y, 315, y, 1.4))
    home()
    film(f'twice-{wait}', left, wait, left)
    home()
    film(f'back-{wait}', right, wait, right)
    home()
shot('before-a-slanted-finger')
film('slanted', (320, y, 250, y - 195, 0.35))
shot('after-a-slanted-finger')
for _ in range(4):
    finger(60, 400, 60, 900, 0.3)
    time.sleep(0.5)
time.sleep(2)
shot('top')
film('top-quick', (420, 520, 190, 520, 0.09))
film('top-again', (420, 520, 190, 520, 0.09), 0.1, (225, 520, 345, 520, 1.4))
film('top-slow', (420, 520, 150, 520, 1.2))
shot('end')
