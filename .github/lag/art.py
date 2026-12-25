import os, random
from PIL import Image, ImageDraw, ImageFilter
out = '/tmp/lag-art'
os.makedirs(out, exist_ok=True)
def paint(w, h, seed):
    rng = random.Random(seed)
    small = Image.new('RGB', (w // 4, h // 4))
    draw = ImageDraw.Draw(small)
    for _ in range(160):
        x, y, r = rng.randrange(w // 4), rng.randrange(h // 4), rng.randrange(6, 70)
        draw.ellipse((x - r, y - r, x + r, y + r), fill=tuple(rng.randrange(256) for _ in range(3)))
    img = small.filter(ImageFilter.GaussianBlur(2)).resize((w, h))
    noise = Image.effect_noise((w, h), 18).convert('RGB')
    return Image.blend(img, noise, 0.12)
for seed in range(24):
    base = paint(780, 1170, seed)
    for w in (240, 342, 480, 780):
        base.resize((w, w * 3 // 2)).save(f'{out}/poster-{w}-{seed}.jpg', quality=82)
for seed in range(10):
    base = paint(1600, 900, 100 + seed)
    for w in (960, 1280, 1600):
        base.resize((w, w * 9 // 16)).save(f'{out}/wide-{w}-{seed}.jpg', quality=82)
