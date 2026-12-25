"""Cut every mascot source with rembg (u2net + alpha matting)."""
import glob
import os
import sys

sys.path.insert(0, r"D:\work\SuperAgentPlusCloud\.edge\pylibs")

from rembg import new_session, remove  # noqa: E402
from PIL import Image  # noqa: E402

OUT = r"C:\Users\PC\AppData\Local\Comfy-Desktop\ComfyUI-Shared\output"

SOURCES = [
    "whale_sleepy2_color_00001_.png",
    "whale_busy2_color_00001_.png",
    "whale_busy3_color_00001_.png",
    "whale_done2_color_00001_.png",
    "claude_sleepy2_color_00001_.png",
    "claude_busy2_color_00001_.png",
    "claude_busy3_color_00001_.png",
    "claude_done2_color_00001_.png",
]

session = new_session("u2net")
for name in SOURCES:
    src = os.path.join(OUT, name)
    if not os.path.exists(src):
        print("MISSING", name)
        continue
    dst = os.path.join(OUT, name.replace("_color_00001_.png", "_rembg.png"))
    im = Image.open(src).convert("RGB")
    out = remove(
        im,
        session=session,
        alpha_matting=True,
        alpha_matting_foreground_threshold=240,
        alpha_matting_background_threshold=10,
        alpha_matting_erode_size=10,
    )
    out.save(dst)
    print("ok", os.path.basename(dst), out.size)