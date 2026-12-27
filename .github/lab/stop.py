"""stop.py DATA PID N   kill the app the moment it changes a film's file, or a little later"""
import os, random, signal, sys, time
data, pid, n = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
FOLDERS = [f'{data}/Documents', f'{data}/Documents/kroma-downloads', f'{data}/Library/Application Support/kroma-downloads']
def seen():
    found = {}
    for folder in FOLDERS:
        try:
            with os.scandir(folder) as names:
                for name in names:
                    if name.name.endswith(('.kmov', '.mp4', 'index.json')):
                        found[name.path] = name.stat().st_size
        except FileNotFoundError:
            pass
    return found
random.seed(n)
before, start, moved = seen(), time.time(), None
while time.time() - start < 12:
    try:
        now = seen()
    except FileNotFoundError:
        continue
    if now != before:
        moved = time.time() - start
        time.sleep(random.choice([0, 0, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.25, 0.5]))
        break
    time.sleep(0.0005)
try:
    os.kill(pid, signal.SIGKILL)
except ProcessLookupError:
    print('  THE APP WAS GONE', end='')
print(f" {'at its first change, after %.1f s' % moved if moved else 'with nothing changed in 12 s'}, killed at {time.time() - start:.2f} s", end='')
