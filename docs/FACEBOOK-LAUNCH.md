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

Facebook's card was confirmed on 5 December 2026 from the user's Sharing
Debugger screenshot: the image, title, description and canonical domain were
recognised. The separate `fb:app_id` warning did not block the preview.

## Point 2 — creator credits

Agreed and implemented on 5 December 2026 with the user's exact spelling and
order: **Made by Ibteeker Mahir Ishum and Tasdik Ahmed Tonmay**.

The starting-page footer follows the visible play options in the normal scroll
flow. Each name stays together where space allows; the line wraps on phones
without covering controls. It uses the existing interface typography and a
readable dark backing over the animated sky.

## Point 3 — playable links in shared results

Agreed and implemented on 5 December 2026. **Share result** and **Share assisted
journey** retain their existing result summary and append **Try this expedition:**
with an HTTPS link on `stranded-astro.games` using the existing setup format.

The link preserves seed, chapter, mode, rules/scoring versions, survival,
challenges and the sender's assistance/measurement-method context. It contains
no worksheet answers, player progress, personal notes or story discoveries.
The recipient's existing chapter, modifier and compatibility checks still apply;
their own assistance and measurement methods are recorded independently.

Missing, rejected or synchronously blocked clipboard access opens a labelled
in-game dialog with read-only share text and **Select text**/**Done** actions.
It uses the normal dialog focus/close behaviour, without a native prompt, and
only reports **Copied!** after a successful clipboard write.

Verification: `python scripts/check_result_sharing.py` against Vite covers
clipboard paths, desktop/phone/landscape layouts, selection and dismissal,
setup-only payloads, link round trips and fresh-recipient unlock guards.
Existing reward/presentation tests also cover setup identity and version checks.
The shorter syntax was subsequently agreed and implemented in point 4 below.

## Point 4 — readable expedition links

Agreed and implemented on 5 December 2026. New result and Journal setup links
use readable query parameters, for example:

```text
https://stranded-astro.games/?seed=316&ch=1&mode=cadet&rules=12&score=3
```

Seed, chapter, mode, rules and scoring versions are explicit and required.
Nondefault `survival=1`, `assisted=1`, comma-separated `challenges` and recorded
`methods` are included when needed. Omitted optional fields mean false/empty.
Both sharing actions use the same encoder. It removes unrelated query fields
and fragments from the base URL and never serializes answers or saved progress.

Existing `?expedition=` JSON links continue to work, including older links
without method metadata. Tracking parameters do not change the setup.
Ambiguous duplicate/mixed setup fields and malformed numbers, flags or lists
are rejected. Unsupported positive rule/scoring versions show the existing
incompatibility message and cannot launch; they are never silently upgraded.

The setup preview, chapter/modifier gates and explicit replacement confirmation
remain in place. Sender method/assistance metadata does not turn on assistance
or measurement aids for the recipient. Browser checks cover both formats with
an existing saved expedition on the title screen, at camp and during landing: opening and cancelling keep
its seed, run ID, readings, worksheet and clock intact; starting requires the
normal recovery-copy confirmation.

The visible-browser follow-up exposed a restored-run edge case: the preview
previously belonged only to the title screen, so a link could restore a saved
flight without displaying its setup. The preview now has an application-wide
host that pauses the underlying activity. Closing it keeps the existing phase;
launching still requires recovery-copy confirmation. Resume recaps follow the
run identity, so an old run's recap cannot cover a newly launched setup.
The corrected production build was exercised through the visible Cloud browser
on localhost. Direct public-domain navigation was blocked by the workspace's
network proxy (`ERR_TUNNEL_CONNECTION_FAILED`), not verified as a live-site check.

Verification: `tests/shareExpedition.test.ts`, reward/presentation suites,
`scripts/check_result_sharing.py`, and `scripts/check_expedition_links.py` cover
the shared schema, old links, real result/Journal copy actions, version/unlock
guards, and save protection. Daily links remain the separate point 5 decision.

The remaining recommendations in the Facebook plan are separate decisions.
