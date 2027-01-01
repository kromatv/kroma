"""Turns the posters of "Pour vous" under a finger on a simulated Android phone, and films it."""
import os, subprocess, sys, time

out = sys.argv[1]
os.makedirs(out, exist_ok=True)
WIDE, HIGH = 720, 1600


def adb(*words):
    return subprocess.run(['adb', *words], check=True, capture_output=True).stdout


def shell(words):
    return adb('shell', words).decode(errors='replace')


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


def film(name, gestures):
    watch = subprocess.Popen(['adb', 'shell', f'screenrecord --bit-rate 16000000 /sdcard/{name}.mp4'])
    time.sleep(1.5)
    shell(gestures)
    time.sleep(2)
    shell('pkill -INT screenrecord')
    watch.wait(timeout=30)
    time.sleep(0.5)
    adb('pull', f'/sdcard/{name}.mp4', f'{out}/{name}.mp4')
    print(name, gestures, flush=True)


for _ in range(12):
    at = heading()
    print('the row stands at', at, flush=True)
    if at is not None and at < 420:
        break
    far = 300 if at is None else min(700, at - 300)
    shell(f'input swipe 20 {1200} 20 {1200 - far} 900')
    time.sleep(1.5)
else:
    shot('lost')
    sys.exit('the row was not found')
time.sleep(2)
shot('row')
y = at + 420
left, right = f'input swipe 480 {y} 250 {y}', f'input swipe 240 {y} 470 {y}'
for turn in range(1, 5):
    film(f'quick-{turn}', f'{left} 90')
film('quick-back', f'{right} 90')
film('slow', f'{left} 1200')
film('beside', f'input swipe 680 {y} 450 {y} 120')
for wait in ('0', '0.06', '0.12', '0.2', '0.3'):
    film(f'again-{wait}', f'{left} 90; sleep {wait}; input swipe 300 {y} 420 {y} 1400')
    film(f'twice-{wait}', f'{left} 90; sleep {wait}; {left} 90')
shot('before-a-slanted-finger')
film('slanted', f'input swipe 430 {y} 330 {y - 260} 350')
shot('after-a-slanted-finger')
for _ in range(4):
    shell('input swipe 20 500 20 1200 300')
    time.sleep(0.5)
time.sleep(2)
shot('top')
film('top-quick', 'input swipe 560 700 250 700 90')
film('top-again', 'input swipe 560 700 250 700 90; sleep 0.1; input swipe 300 700 460 700 1400')
film('top-slow', 'input swipe 560 700 200 700 1200')
shot('end')
