"""Build the 3D landing's ground textures from the game's own terrain atlas.

Cuts the regolith and rock quarters, makes them tile, and derives normal maps
from their relief. Run once; the results are committed in src/assets/ground/.
"""
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'src/assets/ground'; OUT.mkdir(parents=True, exist_ok=True)
atlas = Image.open(ROOT / 'src/assets/terrain-atlas.webp').convert('RGB')
W = atlas.width // 2
SIZE = 1024

def tile(a):
    """Cross-fade the image with a half-shifted copy so opposite edges meet."""
    n = a.shape[0]; shifted = np.roll(a, (n // 2, n // 2), (0, 1))
    d = np.minimum(np.arange(n), np.arange(n)[::-1]) / n
    edge = np.minimum.outer(d, d)
    k = np.clip(edge / .13, 0, 1); k = (k * k * (3 - 2 * k))[..., None]
    return a * k + shifted * (1 - k)

def build(name, col, row, strength):
    m = 6
    im = atlas.crop((col * W + m, row * W + m, (col + 1) * W - m, (row + 1) * W - m)).resize((SIZE, SIZE), Image.LANCZOS)
    a = tile(np.asarray(im, np.float32) / 255)
    lum = a @ np.array([.3, .59, .11], np.float32)
    flat = np.stack([gaussian_filter(a[..., c], 150, mode='wrap') for c in range(3)], -1)
    albedo = np.clip(a / flat * a.mean((0, 1)), 0, 1)          # no broad light patches, so repeats don't show
    h = lum - gaussian_filter(lum, 60, mode='wrap')
    h = .5 * gaussian_filter(h, 1.2, mode='wrap') + 1.6 * gaussian_filter(h, 4, mode='wrap') + 3 * gaussian_filter(h, 12, mode='wrap')
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * strength; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * strength
    n = np.stack([-gx, -gy, np.ones_like(gx)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    Image.fromarray((albedo * 255).astype('uint8')).save(OUT / f'{name}.webp', quality=82, method=6)
    Image.fromarray(((n * .5 + .5) * 255).astype('uint8')).save(OUT / f'{name}-normal.webp', quality=84, method=6)

build('regolith', 0, 0, 5)
build('rock', 1, 0, 5)
