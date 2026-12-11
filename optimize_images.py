"""Resize and compress every image in images_original/ into images/."""
import os
from PIL import Image, ImageOps

SRC, OUT = "images_original", "images"
MAX_WIDTH = 600      # pixels
QUALITY = 80         # 75–85 is a good balance of size and sharpness

os.makedirs(OUT, exist_ok=True)
for f in sorted(os.listdir(SRC)):
    stem, ext = os.path.splitext(f)
    if ext.lower() not in (".jpg", ".jpeg", ".png", ".tif", ".tiff", ".webp"):
        continue
    img = ImageOps.exif_transpose(Image.open(os.path.join(SRC, f)))
    if img.mode not in ("RGB", "L"):
        img = img.convert("RGB")
    if img.width > MAX_WIDTH:
        img = img.resize((MAX_WIDTH, round(img.height * MAX_WIDTH / img.width)), Image.LANCZOS)
    out = os.path.join(OUT, stem + ".jpg")
    img.save(out, "JPEG", quality=QUALITY, optimize=True, progressive=True)
    print(f"{f}: {os.path.getsize(os.path.join(SRC, f)) // 1024} KB -> {os.path.getsize(out) // 1024} KB")