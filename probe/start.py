import ctypes, glob, os, subprocess, sys, time
from ctypes import wintypes
from PIL import ImageChops, ImageGrab

ctypes.windll.user32.SetProcessDPIAware()
setup, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
user = ctypes.windll.user32
subprocess.run([setup, '/S'], check=True)
time.sleep(3)
program = next(p for p in (os.path.join(os.environ['LOCALAPPDATA'], q) for q in ('KROMA/kroma-desktop.exe', 'Programs/KROMA/KROMA.exe')) if os.path.exists(p))
subprocess.run(['taskkill', '/F', '/IM', 'kroma-desktop.exe'], capture_output=True)
time.sleep(2)
desktop = ImageGrab.grab().convert('RGB')
desktop.save(f'{out}/desktop.png')


def inside():
    found = []

    @ctypes.WINFUNCTYPE(ctypes.c_bool, wintypes.HWND, wintypes.LPARAM)
    def each(window, _):
        name = ctypes.create_unicode_buffer(64)
        user.GetWindowTextW(window, name, 64)
        if name.value == 'KROMA' and user.IsWindowVisible(window):
            box, corner = wintypes.RECT(), wintypes.POINT(0, 0)
            user.GetClientRect(window, ctypes.byref(box))
            user.ClientToScreen(window, ctypes.byref(corner))
            found.append((corner.x, corner.y, corner.x + box.right, corner.y + box.bottom))
        return True

    user.EnumWindows(each, 0)
    return found[0] if found and found[0][2] - found[0][0] > 200 else None


def watch(tag, seconds):
    start, last = time.time(), ''
    while time.time() - start < seconds:
        at = round((time.time() - start) * 1000)
        box = inside()
        if box is None:
            time.sleep(0.02)
            continue
        now = ImageGrab.grab().convert('RGB')
        part, behind = now.crop(box), desktop.crop(box)
        small = (160, 100)
        diff = ImageChops.difference(part.resize(small), behind.resize(small)).convert('L')
        same = sum(1 for p in diff.tobytes() if p < 8) * 100 // (small[0] * small[1])
        middle = part.resize((1, 1)).getpixel((0, 0))
        said = f'{same // 10 * 10}% desktop, mean {tuple(c // 8 * 8 for c in middle)}'
        if said != last:
            print(tag, f'{at} ms: {same}% of the window is the desktop, mean colour {middle}', flush=True)
            now.resize((960, 540)).save(f'{out}/{tag}-{at:05d}.png')
            last = said


for turn in ('first', 'second'):
    subprocess.Popen([program], stderr=subprocess.DEVNULL)
    watch(f'{turn}-start', 15)
    if turn == 'second':
        found = subprocess.run(['powershell', '-Command', "Get-CimInstance Win32_Process -Filter \"Name='msedgewebview2.exe'\" | Where-Object CommandLine -match 'type=renderer' | ForEach-Object { Stop-Process -Id $_.ProcessId -Force; $_.ProcessId }"], capture_output=True, text=True)
        print('stopped the page:', found.stdout.split(), flush=True)
        watch('page-gone', 6)
    subprocess.run(['taskkill', '/F', '/IM', os.path.basename(program)], capture_output=True)
    time.sleep(2)
