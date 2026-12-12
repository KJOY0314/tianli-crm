# -*- coding: utf-8 -*-
"""给说明书截图加红框与编号：读 shots/<role>/manifest.json 的 boxes（CSS 像素），按 deviceScaleFactor 缩放后绘制。"""
import json, os, sys
from PIL import Image, ImageDraw, ImageFont

role = sys.argv[1]
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'shots', role)
man = json.load(open(os.path.join(root, 'manifest.json'), encoding='utf-8'))
SCALE = 2.0
RED = (206, 32, 32)


def font(size):
    for p in ['C:/Windows/Fonts/msyhbd.ttc', 'C:/Windows/Fonts/msyh.ttc', 'C:/Windows/Fonts/simhei.ttf']:
        if os.path.exists(p):
            try:
                return ImageFont.truetype(p, size)
            except Exception:
                pass
    return ImageFont.load_default()


for item in man:
    path = item['file']
    if not os.path.exists(path):
        print('skip', path); continue
    img = Image.open(path).convert('RGB')
    d = ImageDraw.Draw(img)
    f = font(int(22 * SCALE))
    for n, b in enumerate(item.get('boxes', []), 1):
        x, y, w, h = [b[k] * SCALE for k in ('x', 'y', 'w', 'h')]
        pad = 5 * SCALE
        d.rounded_rectangle([x - pad, y - pad, x + w + pad, y + h + pad], radius=6 * SCALE,
                            outline=RED, width=int(2.5 * SCALE))
        cx, cy = x - pad - 16 * SCALE, y - pad - 16 * SCALE
        r = 15 * SCALE
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=RED)
        label = str(n)
        tb = d.textbbox((0, 0), label, font=f)
        d.text((cx - (tb[2] - tb[0]) / 2, cy - (tb[3] - tb[1]) / 2 - 3 * SCALE), label, fill='white', font=f)
    out = path.replace('.png', '-m.png')
    img.save(out, quality=88)
    print('marked', os.path.basename(out))
