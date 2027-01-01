"""Recolours the Cyberpunk kit's sign sheet to two neons on near-black, so signs glow without shouting.
Usage: python3 -I tools/build-signs.py <folder holding Texture_Sign.png> <out.png>"""
import colorsys, sys
from PIL import Image
src = Image.open(sys.argv[1] + '/Texture_Sign.png').convert('RGB'); out = Image.new('RGB', src.size, (20, 24, 44)); px, to = src.load(), out.load()
PINK, CYAN, CREAM = (255, 92, 150), (84, 220, 255), (255, 214, 150)
# x0, y0, x1, y1, hue range of the lettering (degrees), its new colour
SIGNS = [(55, 0, 260, 565, 35, 55, PINK), (275, 5, 810, 170, 270, 300, CYAN), (275, 255, 775, 405, 5, 45, CREAM), (285, 415, 595, 530, 140, 170, CYAN), (50, 575, 305, 675, 310, 335, PINK),
         (375, 520, 800, 670, 236, 252, CYAN), (805, 365, 975, 672, 35, 55, PINK), (35, 735, 430, 870, 0, 360, CYAN), (490, 742, 595, 848, 310, 335, PINK), (600, 742, 708, 848, 140, 170, CYAN),
         (716, 742, 822, 848, 236, 260, CREAM), (60, 880, 560, 1000, 140, 170, CYAN), (570, 876, 982, 994, 215, 245, CREAM)]
for x0, y0, x1, y1, lo, hi, ink in SIGNS:
    for y in range(y0, min(y1, src.size[1])):
        for x in range(x0, min(x1, src.size[0])):
            h, s, v = colorsys.rgb_to_hsv(*(c / 255 for c in px[x, y]))
            if lo <= h * 360 <= hi and v > .3 and s > .5: to[x, y] = PINK if ink is CYAN and lo == 0 and h * 360 > 290 else ink
out.save(sys.argv[2], optimize=True)
