"""Build transparent looping GIFs from static sprites.

Motion: a smooth displacement field (breathing + sway) via bilinear resampling,
so the character art is never redrawn. Effects are composited on top.

kinds:
  sleepy - pulsing snot bubble + rising Zzz
  busy   - two poses alternating + bobbing question mark
  done   - smug smile + orbiting sparkles
  fail   - drooping shoulders + a small cross mark and grey stars falling
"""
import argparse
import math

import numpy as np
from PIL import Image, ImageDraw


# ------------------------------------------------------------------ resize
def resize_premultiplied(img, size, resample=Image.LANCZOS):
    """Downscale RGBA without letting the transparent area tint the edges."""
    a = np.asarray(img, dtype=np.float32)
    alpha = a[..., 3:4] / 255.0
    pre = np.concatenate([a[..., :3] * alpha, a[..., 3:4]], axis=2)
    small = Image.fromarray(pre.clip(0, 255).astype(np.uint8), "RGBA").resize(size, resample)
    b = np.asarray(small, dtype=np.float32)
    out_a = b[..., 3:4]
    safe = np.where(out_a > 0.5, out_a, 1.0)
    rgb = np.clip(b[..., :3] / safe * 255.0, 0, 255)
    return Image.fromarray(np.concatenate([rgb, out_a], axis=2).astype(np.uint8), "RGBA")


# ------------------------------------------------------------------ warp
def mesh_warp(img, fx, fy):
    w, h = img.size
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    sx = np.clip(xx - fx(xx, yy), 0, w - 1)
    sy = np.clip(yy - fy(xx, yy), 0, h - 1)
    x0 = np.floor(sx).astype(np.int32)
    y0 = np.floor(sy).astype(np.int32)
    x1 = np.clip(x0 + 1, 0, w - 1)
    y1 = np.clip(y0 + 1, 0, h - 1)
    wx = (sx - x0)[..., None]
    wy = (sy - y0)[..., None]
    a = np.asarray(img, dtype=np.float32)
    top = a[y0, x0] * (1 - wx) + a[y0, x1] * wx
    bot = a[y1, x0] * (1 - wx) + a[y1, x1] * wx
    return Image.fromarray((top * (1 - wy) + bot * wy).clip(0, 255).astype(np.uint8))


def warp_alpha(img, t, amp_y=0.011, amp_x=0.0035):
    w, h = img.size
    bob = amp_y * h * math.sin(2 * math.pi * t)
    sway = amp_x * w * math.sin(2 * math.pi * t + math.pi / 2)
    return mesh_warp(
        img,
        lambda x, y: sway * (0.4 + 0.6 * y / h),
        lambda x, y: bob * (0.35 + 0.65 * y / h),
    )


def alpha_bbox(img):
    a = np.asarray(img)[..., 3]
    ys, xs = np.where(a > 8)
    if len(xs) == 0:
        return (0, 0, img.width, img.height)
    return (int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1)


# --------------------------------------------------------------- effects
def snot_bubble(size):
    s = size * 4
    im = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    m = s * 0.04
    d.ellipse([m, m, s - m, s - m], fill=(226, 242, 255, 175), outline=(176, 214, 246, 235),
              width=max(2, int(s * 0.035)))
    d.ellipse([s * 0.26, s * 0.24, s * 0.62, s * 0.52], fill=(255, 255, 255, 210))
    d.ellipse([s * 0.60, s * 0.58, s * 0.80, s * 0.74], fill=(198, 226, 250, 130))
    return im.resize((size, size), Image.LANCZOS)


def zzz_sprite(size, color=(150, 172, 214, 230)):
    s = size * 4
    im = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.polygon([(s * 0.16, s * 0.18), (s * 0.84, s * 0.18), (s * 0.84, s * 0.30), (s * 0.34, s * 0.30),
               (s * 0.84, s * 0.70), (s * 0.84, s * 0.82), (s * 0.16, s * 0.82), (s * 0.16, s * 0.70),
               (s * 0.66, s * 0.70), (s * 0.16, s * 0.30)], fill=color)
    return im.resize((size, size), Image.LANCZOS)


def question_sprite(size, color=(126, 156, 208, 240)):
    s = size * 4
    im = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    wdt = max(3, int(s * 0.11))
    d.arc([s * 0.20, s * 0.12, s * 0.80, s * 0.62], start=160, end=20, fill=color, width=wdt)
    d.line([(s * 0.66, s * 0.50), (s * 0.52, s * 0.66)], fill=color, width=wdt)
    d.line([(s * 0.52, s * 0.66), (s * 0.52, s * 0.72)], fill=color, width=wdt)
    r = s * 0.055
    d.ellipse([s * 0.52 - r, s * 0.84 - r, s * 0.52 + r, s * 0.84 + r], fill=color)
    return im.resize((size, size), Image.LANCZOS)


def star_sprite(size, color=(255, 200, 72, 255)):
    s = size * 4
    im = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    pts = []
    for k in range(10):
        ang = -math.pi / 2 + k * math.pi / 5
        r = s * 0.46 if k % 2 == 0 else s * 0.19
        pts.append((s / 2 + r * math.cos(ang), s / 2 + r * math.sin(ang)))
    d.polygon(pts, fill=color)
    return im.resize((size, size), Image.LANCZOS)


def cross_sprite(size, color=(150, 160, 178, 235)):
    """A small x mark - the "failed" glyph, no text needed."""
    s = size * 4
    im = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    wdt = max(3, int(s * 0.16))
    d.line([(s * 0.26, s * 0.26), (s * 0.74, s * 0.74)], fill=color, width=wdt)
    d.line([(s * 0.74, s * 0.26), (s * 0.26, s * 0.74)], fill=color, width=wdt)
    return im.resize((size, size), Image.LANCZOS)


def tear_sprite(size, color=(178, 214, 246, 225)):
    s = size * 4
    im = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.ellipse([s * 0.26, s * 0.30, s * 0.74, s * 0.80], fill=color)
    d.polygon([(s * 0.50, s * 0.10), (s * 0.28, s * 0.44), (s * 0.72, s * 0.44)], fill=color)
    return im.resize((size, size), Image.LANCZOS)


def paste(base, sprite, xy, alpha=1.0):
    if alpha <= 0:
        return
    sp = sprite
    if alpha < 1.0:
        sp = sprite.copy()
        a = np.asarray(sp).astype(np.float32)
        a[..., 3] *= alpha
        sp = Image.fromarray(a.astype(np.uint8))
    base.alpha_composite(sp, (int(xy[0]), int(xy[1])))


# ------------------------------------------------------------------ build
def build_gif(srcs, dst, kind, frames=60, size=440, fps=10):
    bases = []
    for s in srcs:
        im = Image.open(s).convert("RGBA")
        im = im.crop(alpha_bbox(im))
        fit = int(size * 0.78)
        scale = min(fit / im.width, fit / im.height)
        im = resize_premultiplied(im, (max(1, int(im.width * scale)), max(1, int(im.height * scale))))
        canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        canvas.alpha_composite(im, ((size - im.width) // 2, size - im.height - int(size * 0.04)))
        bases.append(canvas)

    W = H = size
    top_y = alpha_bbox(bases[0])[1]
    cx = W // 2

    out = []
    for i in range(frames):
        t = i / frames
        if kind == "busy" and len(bases) > 1:
            phase = (t * 2) % 1.0
            fr = warp_alpha(bases[0 if phase < 0.5 else 1], t).convert("RGBA")
        else:
            fr = warp_alpha(bases[0], t).convert("RGBA")

        if kind == "sleepy":
            pulse = 0.5 + 0.5 * math.sin(2 * math.pi * t * 2)
            sz = int(W * (0.075 + 0.035 * pulse))
            bx = cx + int(W * 0.01) + int(W * 0.012 * math.sin(2 * math.pi * t * 2))
            by = top_y + int(H * 0.235) - int(H * 0.012 * pulse)
            paste(fr, snot_bubble(sz), (bx, by), 0.95)
            for k in range(3):
                ph = (t + k / 3) % 1.0
                a = math.sin(math.pi * ph) ** 0.8
                s = zzz_sprite(int(W * (0.09 + 0.05 * ph)))
                x = cx + int(W * 0.13) + int(W * 0.03 * math.sin(ph * 6))
                y = top_y - int(H * 0.02) - int(H * 0.15 * ph)
                paste(fr, s, (x, y), a * 0.95)

        elif kind == "busy":
            bob = math.sin(2 * math.pi * t * 2)
            q = question_sprite(int(W * 0.16))
            paste(fr, q, (cx + int(W * 0.13), top_y - int(H * 0.03) + int(H * 0.02 * bob)), 0.95)
            for k in range(3):
                ph = (t + k / 3) % 1.0
                a = math.sin(math.pi * ph) ** 0.7
                d = Image.new("RGBA", (12, 12), (0, 0, 0, 0))
                ImageDraw.Draw(d).ellipse([1, 1, 11, 11], fill=(150, 178, 220, 220))
                paste(fr, d, (cx + int(W * 0.10) - int(W * 0.04 * ph), top_y + int(H * 0.09) - int(H * 0.05 * ph)), a * 0.8)

        elif kind == "done":
            for k in range(4):
                ph = (t + k / 4) % 1.0
                a = math.sin(math.pi * ph) ** 0.6
                s = star_sprite(int(W * 0.085))
                ang = 2 * math.pi * (k / 4) + 2 * math.pi * t
                x = cx + int(W * 0.30 * math.cos(ang))
                y = top_y + int(H * 0.14) + int(H * 0.11 * math.sin(ang))
                paste(fr, s, (x, y), a * 0.9)

        else:  # fail - a small x above the head, grey stars drifting down
            wob = math.sin(2 * math.pi * t * 2)
            c = cross_sprite(int(W * 0.13))
            paste(fr, c, (cx + int(W * 0.14), top_y + int(H * 0.03) + int(H * 0.015 * wob)), 0.9)
            for k in range(3):
                ph = (t + k / 3) % 1.0
                a = math.sin(math.pi * ph) ** 0.7
                s = star_sprite(int(W * 0.055), color=(176, 182, 194, 220))
                x = cx + int(W * 0.18) + int(W * 0.02 * math.sin(ph * 5))
                y = top_y + int(H * 0.08) + int(H * 0.16 * ph)
                paste(fr, s, (x, y), a * 0.85)
            # one sweat drop sliding down the side of the head
            ph = (t * 2) % 1.0
            a = math.sin(math.pi * ph) ** 0.6
            paste(fr, tear_sprite(int(W * 0.06)),
                  (cx - int(W * 0.19), top_y + int(H * 0.12) + int(H * 0.10 * ph)), a * 0.9)

        out.append(fr.convert("RGBA"))

    out[0].save(dst, save_all=True, append_images=out[1:], duration=int(1000 / fps),
                loop=0, disposal=2, optimize=True)
    return len(out), dst


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("dst")
    ap.add_argument("--kind", required=True, choices=["sleepy", "busy", "done", "fail"])
    ap.add_argument("--src", action="append", required=True)
    ap.add_argument("--frames", type=int, default=60)
    ap.add_argument("--size", type=int, default=440)
    a = ap.parse_args()
    n, d = build_gif(a.src, a.dst, a.kind, a.frames, a.size)
    print(f"{d}  frames={n}")