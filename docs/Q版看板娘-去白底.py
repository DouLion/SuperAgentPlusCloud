"""White background -> alpha for the Q-version mascot renders.

The character is drawn as clean line art on pure white; a border flood fill
(only connected near-white pixels, seeded from the image edges) makes the
background transparent while keeping interior whites (apron, headdress) intact.
"""
import sys
from collections import deque

import numpy as np
from PIL import Image

TOL = 24          # per-channel distance from white still treated as background
SAMPLES = 12      # edge padding used to estimate the background colour


def to_alpha(path_in, path_out, tol=TOL):
    im = Image.open(path_in).convert("RGB")
    a = np.asarray(im).astype(np.int16)
    h, w, _ = a.shape

    edges = np.concatenate([
        a[:SAMPLES].reshape(-1, 3),
        a[-SAMPLES:].reshape(-1, 3),
        a[:, :SAMPLES].reshape(-1, 3),
        a[:, -SAMPLES:].reshape(-1, 3),
    ])
    bg = np.median(edges, axis=0)
    dist = np.abs(a - bg).max(axis=2)
    near = dist <= tol

    # flood fill from the border, 4-connected, through near-white pixels only
    seen = np.zeros((h, w), dtype=bool)
    dq = deque()
    for x in range(w):
        for y in (0, h - 1):
            if near[y, x] and not seen[y, x]:
                seen[y, x] = True
                dq.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if near[y, x] and not seen[y, x]:
                seen[y, x] = True
                dq.append((y, x))
    while dq:
        y, x = dq.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < h and 0 <= nx < w and near[ny, nx] and not seen[ny, nx]:
                seen[ny, nx] = True
                dq.append((ny, nx))

    # soften the rim so the sprite does not get a hard jaggy edge
    alpha = np.where(seen, 0, 255).astype(np.uint8)
    soft = Image.fromarray(alpha, mode="L").filter(
        __import__("PIL.ImageFilter", fromlist=["ImageFilter"]).GaussianBlur(0.6)
    )
    out = im.convert("RGBA")
    out.putalpha(soft)
    out.save(path_out)
    return seen.mean()


if __name__ == "__main__":
    src, dst = sys.argv[1], sys.argv[2]
    tol = int(sys.argv[3]) if len(sys.argv) > 3 else TOL
    frac = to_alpha(src, dst, tol)
    print(f"{dst}  bg_fraction={frac:.3f}")