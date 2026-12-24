import sys
from PIL import Image

im = Image.open(sys.argv[1]).convert('RGB').resize((320, 180))
green = sum(
    1
    for x in range(80, 160)
    for y in range(60, 120)
    if (lambda p: p[1] > 150 and p[0] < 90 and 90 < p[2] < 190)(im.getpixel((x, y)))
)
print('picker pixels', green)
sys.exit(0 if green > 500 else 1)
