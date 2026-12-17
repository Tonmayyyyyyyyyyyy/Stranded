"""Bake the waking-cabin textures for the opening.

Takes the cabin painting and the four sleeping-crew paintings and writes the
pieces the game relights as the ship turns: the pod wall with its painted light
divided out, its relief, the distance to the edge of each window, and the crew
with their faces already in shadow.

Usage: python3 scripts/make_cabin_textures.py TOMA AKEEM SAQUIBUS FREYR
The four source paintings are not kept in the repository.
"""
import sys
from pathlib import Path
import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'src/assets/cabin'; OUT.mkdir(parents=True, exist_ok=True)
LUM = np.array([.11, .59, .30], np.float32)

im = cv2.imread(str(ROOT / 'src/assets/cabin-interior.webp')).astype(np.float32) / 255
lin = im ** 2.2; H, W = im.shape[:2]
lum = lin @ LUM
albedo = np.clip(lin / (cv2.GaussianBlur(lum, (0, 0), 70) + .012)[..., None] * .16, 0, 1.2)
albedo = (albedo @ LUM)[..., None] * .55 + albedo * .45
cv2.imwrite(str(OUT / 'pod-wall.webp'), ((albedo / 1.2) ** (1 / 2.2) * 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 90])

# Relief: how much each spot leans toward the light that comes through the window.
height = cv2.GaussianBlur(np.log(lum + .004), (0, 0), 1.1)
gx, gy = cv2.Sobel(height, cv2.CV_32F, 1, 0, ksize=3), cv2.Sobel(height, cv2.CV_32F, 0, 1, ksize=3)
relief = np.clip(1 + (-gx * .95 - gy * .30) * .45, .2, 2.2) / 2.2
cv2.imwrite(str(OUT / 'pod-relief.webp'), (relief * 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 84])

GLASS = [[(452,310),(530,310),(549,338),(545,515),(524,542),(449,542),(425,514),(436,338)],
         [(641,310),(717,310),(738,338),(738,515),(716,542),(643,542),(621,514),(622,338)],
         [(830,310),(905,310),(925,338),(928,515),(905,542),(832,542),(811,514),(810,338)],
         [(1010,310),(1087,310),(1106,338),(1123,514),(1101,541),(1027,541),(1005,515),(990,338)]]
mask = np.zeros((H, W), np.uint8)
for q in GLASS: cv2.fillPoly(mask, [np.array(q, np.int32)], 255)
signed = cv2.distanceTransform(mask, cv2.DIST_L2, 5) - cv2.distanceTransform(255 - mask, cv2.DIST_L2, 5)
cv2.imwrite(str(OUT / 'pod-glass.webp'), np.clip(96 + signed * 6, 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 101])

# The crew: one tile per pod, four times the wall's detail, lined up with it.
CX, SET = [487, 680, 868, 1058], [(.505, .385, 6.5), (.575, .385, 7.5), (.515, .335, 8), (.555, .355, 6.5)]
K, TW, TH, TOP = 4, 132, 252, 300
tiles = []
for (cx, (fx, fy, rot), path) in zip(CX, SET, sys.argv[1:5]):
    art = cv2.imread(path); h, w = art.shape[:2]; scale = 122 * K / (w * .70)
    m = cv2.getRotationMatrix2D((fx * w, fy * h), rot, scale); m[0, 2] += TW / 2 * K - fx * w; m[1, 2] += (400 - TOP) * K - fy * h
    t = (cv2.warpAffine(art, m, (TW * K, TH * K), flags=cv2.INTER_AREA if scale < 1 else cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE).astype(np.float32) / 255) ** 2.2
    y, x = np.mgrid[0:TH * K, 0:TW * K].astype(np.float32) / K; dx, yy = x - TW / 2, y + TOP
    face = np.exp(-((dx + 5) / 25) ** 4 - ((yy - 404) / 36) ** 4)
    tiles.append(t * (1 - .93 * face * np.clip(1.5 - dx / 24, 0, 1))[..., None])
cv2.imwrite(str(OUT / 'crew-asleep.webp'), (np.clip(np.hstack(tiles), 0, 1) ** (1 / 2.2) * 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 88])
