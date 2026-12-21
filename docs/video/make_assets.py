"""Generate deterministic light-film grain texture for the stage background."""
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent
ASSETS = ROOT / "assets"
ASSETS.mkdir(exist_ok=True)
rng = np.random.default_rng(20261218)
n = 512
# Soft monochrome grain: low-frequency film-like clumps plus fine noise.
fine = rng.normal(0.0, 1.0, (n, n))
coarse = rng.normal(0.0, 1.0, (n // 4, n // 4))
coarse_img = Image.fromarray(np.uint8(np.clip(128 + coarse * 44, 0, 255))).resize((n, n), Image.Resampling.BICUBIC).filter(ImageFilter.GaussianBlur(0.5))
coarse_arr = (np.asarray(coarse_img).astype(np.float32) - 128) / 44
gray = np.clip(128 + fine * 27 + coarse_arr * 17, 0, 255).astype(np.uint8)
Image.fromarray(gray, mode="L").save(ASSETS / "grain.png")
print("wrote", ASSETS / "grain.png")
