"""Sculpt the seated navigator for the opening and save it as a small mesh.

The body is one smooth field (rounded forms blended together), so it has no
joints or seams; cloth folds and hair are pressed into the surface. Seen only
from behind and against the light. Run once; the result is committed.
Units: metres. Origin at the hips, +y up, facing -z.
"""
from pathlib import Path
import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates
from skimage.measure import marching_cubes

OUT = Path(__file__).resolve().parents[1] / 'src/assets/cabin/navigator.bin'
rng = np.random.default_rng(11)
V = lambda *a: np.array(a, np.float32)
def smin(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)
def smax(a, b, k): return -smin(-a, -b, k)
def cone(p, a, b, r0, r1, sq=(1, 1, 1)):
    sq = np.array(sq, np.float32); q, a, b = p / sq, V(*a) / sq, V(*b) / sq; d = b - a; t = np.clip(((q - a) @ d) / (d @ d), 0, 1)
    return np.linalg.norm(q - a - t[..., None] * d, axis=-1) - (r0 + (r1 - r0) * t)
def ball(p, c, r): q = (p - V(*c)) / V(*r); k0 = np.linalg.norm(q, axis=-1); k1 = np.linalg.norm(q / V(*r), axis=-1); return k0 * (k0 - 1) / np.maximum(k1, 1e-6)
NOISE = [gaussian_filter(rng.standard_normal((48, 48, 48)), 1.1, mode='wrap') for _ in range(3)]
NOISE = [n / n.std() for n in NOISE]
def noise(p, scale, i=0): q = np.moveaxis(p / np.array(scale, np.float32) * 4, -1, 0); return map_coordinates(NOISE[i], q, order=1, mode='grid-wrap')

def jacket(p):
    x = np.abs(p[..., 0]); m = np.stack([x, p[..., 1], p[..., 2]], -1)
    d = cone(p, (0, .05, .0), (0, .40, .012), .138, .150, (1.16, 1, .84))
    d = smin(d, cone(m, (.05, .455, .018), (.150, .462, .012), .105, .078), .07)
    d = smin(d, cone(m, (.030, .592, .010), (.165, .512, .008), .050, .046), .055)          # slope from neck to shoulder
    for s, el, wr in [(1, (.292, .215, -.015), (.262, .200, -.262)), (-1, (-.300, .205, .0), (-.235, .165, -.245))]:
        d = smin(d, cone(p, (.196 * s, .478, .008), el, .066, .054), .035); d = smin(d, cone(p, el, wr, .053, .040), .022)
        e = V(*el); near = np.exp(-(np.linalg.norm(p - e, axis=-1) / .085) ** 2)
        along = (p - e) @ (V(*wr) - V(.196 * s, .478, .008)); d += near * .0050 * np.sin(along * 620 + 2.5 * noise(p, (.10, .10, .10)))
    d = smin(d, cone(m, (.085, .02, -.03), (.115, .03, -.42), .088, .070), .05)
    d += .0034 * noise(p, (.13, .045, .13), 1) + .0016 * noise(p, (.05, .025, .05), 2)          # folds, mostly across the body
    n = p - V(0, .588, .004); c, s = np.cos(.22), np.sin(.22); ny, nz = n[..., 1] * c + n[..., 2] * s, -n[..., 1] * s + n[..., 2] * c
    r = np.sqrt((n[..., 0] / 1.0) ** 2 + (nz / 1.06) ** 2); collar = np.sqrt(np.maximum(np.abs(r - .074) - .004, 0) ** 2 + np.maximum(np.abs(ny - .012) - .020, 0) ** 2) - .008
    return smin(d, collar, .012)
def skin(p):
    x = np.abs(p[..., 0]); m = np.stack([x, p[..., 1], p[..., 2]], -1)
    d = cone(p, (0, .54, .010), (0, .70, -.004), .060, .055); d = smin(d, cone(m, (.030, .585, .020), (.034, .69, .030), .030, .026), .03)
    d = smin(d, ball(p, (0, .800, .008), (.076, .100, .096)), .03); d = smin(d, ball(p, (0, .738, -.036), (.056, .066, .062)), .04)
    ear = ball(m, (.079, .772, .004), (.010, .031, .019)); ear = smax(ear, -ball(m, (.090, .774, -.002), (.008, .019, .011)), .004); d = smin(d, ear, .006)
    # Right hand round the lever, left hand at rest.
    d = smin(d, ball(p, (.258, .205, -.300), (.038, .030, .046)), .015)
    for i in range(4): a = -.275 - i * .0205; d = smin(d, cone(p, (.232, .236 - i * .003, a), (.222, .196, a - .004), .0105, .0095), .006); d = smin(d, cone(p, (.270, .232, a), (.232, .238 - i * .003, a), .011, .0105), .006)
    d = smin(d, cone(p, (.285, .205, -.285), (.262, .236, -.335), .012, .010), .008)
    d = smin(d, ball(p, (-.228, .160, -.292), (.040, .020, .050)), .015)
    for i in range(4): d = smin(d, cone(p, (-.252 + i * .0185, .158, -.325), (-.246 + i * .0165, .146, -.392 + abs(i - 1.4) * .007), .0098, .0082), .005)
    return d
def hair(p):
    d = ball(p, (0, .812, .016), (.0835, .1005, .1025)); d = smin(d, ball(p, (0, .755, .058), (.056, .050, .040)), .035)
    line = .712 + .85 * np.maximum(-(p[..., 2] - .020), 0) + .020 * np.exp(-((np.abs(p[..., 0]) - .0) / .03) ** 2) * -1 + np.clip(np.abs(p[..., 0]) - .052, 0, 1) * 1.55
    d = smax(d, line - p[..., 1], .010)
    q = p - V(0, .83, .02); a = np.arctan2(q[..., 0], q[..., 2]); u = np.stack([a * .085, p[..., 1] * .16 + q[..., 2] * .05, p[..., 0] * 0], -1)
    return d - .0011 * noise(u, (.030, .05, .02)) - .0007 * noise(u, (.011, .03, .02), 1) - .0009 * noise(p, (.05, .05, .05), 2)

def mesh(f, lo, hi, h):
    ax = [np.arange(a, b, h, np.float32) for a, b in zip(lo, hi)]; g = np.empty([len(a) for a in ax], np.float32)
    for i, x in enumerate(ax[0]): p = np.stack(np.meshgrid([x], ax[1], ax[2], indexing='ij'), -1)[0].astype(np.float32); g[i] = f(p)
    v, t, _, _ = marching_cubes(g, 0, spacing=(h, h, h)); v = (v + np.array(lo)).astype(np.float32); e = h * .6
    n = np.stack([f(v + np.eye(3, dtype=np.float32)[i] * e) - f(v - np.eye(3, dtype=np.float32)[i] * e) for i in range(3)], -1); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-6)
    if np.einsum('ij,ij->i', np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]), n[t[:, 0]]).sum() < 0: t = t[:, ::-1]
    return v, n, t
parts = [mesh(jacket, (-.40, -.10, -.52), (.40, .66, .20), .0098), mesh(skin, (-.32, .12, -.42), (.32, .93, .14), .0068), mesh(hair, (-.11, .66, -.12), (.11, .94, .14), .0046)]
# File: part count, then per part its vertex and index counts; positions as 16-bit steps of 1/32000 m, normals as bytes.
head = np.array([len(parts)] + [k for v, n, t in parts for k in (len(v), t.size)], np.uint32); blob = head.tobytes()
for v, n, t in parts:
    blob += np.round(v * 32000).astype(np.int16).tobytes(); blob += b'\0' * (-len(blob) % 4)
    blob += np.round(n * 127).astype(np.int8).tobytes(); blob += b'\0' * (-len(blob) % 4)
    blob += t.astype(np.uint16 if len(v) < 65536 else np.uint32).tobytes(); blob += b'\0' * (-len(blob) % 4)
OUT.write_bytes(blob); print(len(blob), [(len(v), len(t)) for v, n, t in parts])
