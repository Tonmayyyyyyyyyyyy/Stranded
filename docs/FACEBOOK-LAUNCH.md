# Facebook launch preparation

## Point 1 — link previews

Agreed and implemented on 5 December 2026: camp at dusk, the current game's
Kestrel and equipment, and “Measure an unknown star system. Fly home.”

- `index.html` supplies static Open Graph and Twitter/X large-image metadata,
  descriptions, image alternative text and the canonical HTTPS domain.
- `public/og.png` is a 1200×630 PNG at
  `https://stranded-astro.games/og.png`. It is copied unchanged into the build.
- The image uses the actual camp renderer and the game's bundled Space Grotesk
  and Inter fonts. Only branding text and readability gradients are added. It is
  promotional artwork, not a recorded scientific observation.
- Capture fixture: chapter 1, system 316, camp latitude 20.269°, time 10,140 s;
  the star is setting at altitude −0.512°. The capture uses the existing Photo
  mode scene source without UI, at a 1200×720 browser viewport and 1× pixels.

To reproduce, start the normal Vite development server and run:

```sh
python scripts/capture_social_preview.py http://127.0.0.1:5173/
npm run build
```

The script uses a disposable browser context and the same Python Playwright and
system Chromium setup as the browser checks. It overwrites only the generated
preview image and its evidence under `work/social-preview/`.

Before announcement, submit `https://stranded-astro.games/` to
[Facebook's Sharing Debugger](https://developers.facebook.com/tools/debug/).
Inspect the card and use **Scrape Again** if Facebook retains an older preview.
Facebook controls its cache and display; correct published metadata alone does
not establish that its cached card has refreshed.

## Point 2 — creator credits

Agreed and implemented on 5 December 2026 with the user's exact spelling and
order: **Made by Ibteeker Mahir Ishum and Tasdik Ahmed Tonmay**.

The starting-page footer follows the visible play options in the normal scroll
flow. Each name stays together where space allows; the line wraps on phones
without covering controls. It uses the existing interface typography and a
readable dark backing over the animated sky.

The remaining recommendations in the Facebook plan are separate decisions.
