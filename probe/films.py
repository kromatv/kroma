import ctypes, glob, subprocess, sys, time, tkinter
from ctypes import byref, c_char_p, c_int, c_int64, c_void_p
from PIL import ImageGrab

ctypes.windll.user32.SetProcessDPIAware()
mpv = ctypes.CDLL(sys.argv[1])
film = sys.argv[2].encode()
out = sys.argv[3]
mpv.mpv_create.restype = c_void_p
for name, args in {
    'mpv_initialize': [c_void_p],
    'mpv_terminate_destroy': [c_void_p],
    'mpv_set_option_string': [c_void_p, c_char_p, c_char_p],
    'mpv_command': [c_void_p, ctypes.POINTER(c_char_p)],
}.items():
    getattr(mpv, name).argtypes = args

APP = {'vo': 'gpu', 'hwdec': 'auto-safe', 'hr-seek': 'yes', 'cache': 'yes', 'sub-auto': 'no', 'sid': 'no', 'ao': 'null'}
WAYS = {
    'app': {},
    'bilinear': {'scale': 'bilinear', 'cscale': 'bilinear', 'dscale': 'bilinear'},
    'fast': {'profile': 'fast'},
    'next': {'vo': 'gpu-next'},
    'software-decoding': {'hwdec': 'no'},
}

root = tkinter.Tk()
root.configure(bg='black')
root.geometry('1920x1080+0+0')
root.overrideredirect(True)
root.attributes('-topmost', True)
root.update()


def command(player, *words):
    line = (c_char_p * (len(words) + 1))(*[w if isinstance(w, bytes) else w.encode() for w in words], None)
    return mpv.mpv_command(player, line)


def wait(seconds):
    end = time.time() + seconds
    while time.time() < end:
        root.update()
        time.sleep(0.02)


def lines(picture):
    w, h = picture.size
    px = picture.load()
    dark = lambda p: max(p) < 6
    cols = sum(all(dark(px[x, y]) for y in range(700, 1000, 37)) for x in range(300, 1600))
    rows = sum(all(dark(px[x, y]) for x in range(300, 1600, 61)) for y in range(560, 1000))
    return cols, rows


def show(way, options, tag, loads):
    player = mpv.mpv_create()
    frame = tkinter.Frame(root, width=1920, height=1080, bg='black')
    frame.pack()
    root.update()
    settings = {**APP, **options, 'wid': str(frame.winfo_id()), 'log-file': f'{out}/{tag}-{way}.log'}
    for key, value in settings.items():
        code = mpv.mpv_set_option_string(player, key.encode(), value.encode())
        if code < 0:
            print(way, 'refused', key, value, code)
    mpv.mpv_initialize(player)
    found = []
    for turn in range(loads):
        command(player, 'loadfile', film, 'replace')
        wait(2)
        command(player, 'seek', str(20 + turn * 30), 'absolute')
        wait(2.5)
        picture = ImageGrab.grab().convert('RGB')
        cols, rows = lines(picture)
        found.append(f'{cols}x{rows}')
        if cols or rows or turn == 0:
            picture.save(f'{out}/{tag}-{way}-{turn}.png')
        command(player, 'stop')
        wait(0.5)
    mpv.mpv_terminate_destroy(player)
    frame.destroy()
    print(tag, way, 'black columns x rows at each load:', ' '.join(found), flush=True)


loads = int(sys.argv[4])
for tag in ('calm', 'busy'):
    others = []
    if tag == 'busy':
        others = [subprocess.Popen([sys.executable, '-c', 'while True: pass']) for _ in range(4)]
    for way, options in WAYS.items():
        show(way, options, tag, loads)
    for other in others:
        other.kill()
