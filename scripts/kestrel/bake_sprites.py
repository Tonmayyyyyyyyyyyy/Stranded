"""Re-render src/assets/kestrel-sprites.webp from public/models/kestrel.glb.
Needs the dev server on :5173 (npx vite). Uses SwiftShader, so no GPU is required.
If the model's proportions change, update SPRITE in src/render/ship.ts from the printed anchors."""
import base64, json
from playwright.sync_api import sync_playwright
from PIL import Image
order = [('landed', 1), ('flight', 1), ('shield', 1), ('landed', -1), ('flight', -1), ('shield', -1)]
with sync_playwright() as p:
    b = p.chromium.launch(headless=True, args=['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    pg = b.new_page(); pg.goto('http://localhost:5173/'); pg.wait_for_timeout(2000)
    atlas = Image.new('RGBA', (1152, 1152), (0, 0, 0, 0)); meta = {}
    for k, (variant, side) in enumerate(order):
        r = pg.evaluate("async ([v,s])=>{const m=await import('/scripts/kestrel/bakeSprites.ts');return await m.bake(v,s);}", [variant, side])
        path = f'/tmp/kestrel-{variant}-{side}.png'
        open(path, 'wb').write(base64.b64decode(r['url'].split(',')[1]))
        atlas.alpha_composite(Image.open(path), ((k % 3) * 384, (k // 3) * 576))
        meta[f'{variant}{side:+d}'] = r['anchors']
    atlas.save('src/assets/kestrel-sprites.webp', 'WEBP', quality=88, method=6)
    print(json.dumps(meta, indent=1)); b.close()
