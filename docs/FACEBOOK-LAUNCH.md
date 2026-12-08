# Facebook launch preparation

## Homepage direction updated — 7 December 2026

The user superseded the earlier point-7 decision to display every choice on
the starting page. The quiet homepage now presents Start journey (Continue
for an unfinished save) and More. All secondary choices remain in a grouped,
scrollable More dialog, including starting another journey for returning
players, Campaign, adventures, Flight School, instrument practice, single/Daily
expeditions, Free Roam, records, notes and help. Saves, Access and both creator
credits remain available. Nested dialogs use the existing focus/close behavior.

The camp's real renderer now fills the viewport behind the HUD, guidance and
navigation, with label coordinates translated back into their reserved control
pane. Other active instruments extend behind the top HUD and lower dock with measured
control insets. Flight School retains its reserved hands-on pane and Focus rig.
No instrument readings, physics or save formats change.

Repeatable checks: `scripts/check_home_redesign.py` covers compact-title
choices, nested dialogs, focus restoration, full camp canvas bounds, station
access and instrument/dock geometry at desktop, tablet, phone, enlarged-text
phone and landscape sizes. `scripts/check_title_mobile.py` now checks the
updated More flow, returning saves, conditional records and the actual assisted
opening. These are responsive Chromium checks, not native-device evidence.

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
guards, and save protection. Daily links are covered by point 5 below.

## Point 5 — Daily system links

Agreed and implemented on 5 December 2026. The evergreen address
`https://stranded-astro.games/?daily=1` previews the current UTC day's system,
using chapter 1, Cadet mode, simplified supplies and no challenge modifiers by
default. The starting page's **Single expedition → Daily system** action uses
the player's selected chapter, mode, supplies and modifiers with the same
calendar seed. Both paths show the shared-setup preview before launching.

The preview names its UTC date and explains the **00:00 UTC / 6:00 AM Bangladesh**
changeover. Its date and setup are captured once; leaving it open through
midnight cannot switch the challenge underneath the player. **Copy dated
challenge link** produces a fully specified setup URL with `daily=YYYY-MM-DD`,
explicit seed, chapter, mode and rule/scoring versions, plus relevant optional
context. It reopens that setup on a later day. Use this dated link for a post
about a specific challenge; the evergreen link always selects the current day.
These are reproducible setups, not an online leaderboard or timed competition.

Clipboard rejection or absence reveals a labelled, read-only link and a
**Select link** action. Starting still obeys compatibility/chapter/modifier gates
and the existing explicit recovery-copy confirmation for an active expedition.
The Daily date is saved with the run and its field records, so Journal and
result sharing also retain the dated setup. Links contain no numerical answers,
story discoveries or saved progress. Ordinary runs clear the Daily label.

The calendar seed now uses padded `YYYYMMDD` and exact 32-bit multiplication.
This removes the old January 11 / November 1 ambiguity and floating-point
rounding. Existing saves and links with explicit seeds keep their original
systems; older runs are not retrospectively assigned a Daily date. Dated links
require an actual calendar date and matching seed; ambiguous/malformed fields
are rejected and unsupported rule/scoring versions remain blocked.

Verification: all 518 unit tests pass, including an independent integer oracle,
all 365 dates in 2026, UTC/Bangladesh midnight boundaries, leap dates, historical
versions, old links and state reset. `scripts/check_daily_links.py` exercises
the preview across midnight, dated copying, clipboard fallbacks, 1440/390/320 px
layouts, saved provenance, cancellation/replacement protection, selected title
settings and real Journal/result sharing in isolated Chromium profiles.
The existing expedition/result-sharing browser regressions also pass. These
checks use local builds; direct public-domain browser access remains blocked
by the workspace proxy, and native Apple devices were not tested.

Follow-up agreed on 5 December: **Expedition menu → Records & memories → Share
expedition** now opens a setup-link dialog without requiring a finished run or
Journal entry. It shows the chosen setup, explains what is shared, and provides
**Copy link** and **Select link** actions. Daily systems use the preserved UTC
date, including when shared on a later day. The Journal's **Share and export →
Copy expedition link** keeps its immediate-copy behaviour; blocked clipboard
access now opens the same labelled, selectable fallback instead of displaying
an unstructured URL. Both use the public HTTPS domain. The starting Daily
preview and result share actions remain available too.

## Point 6 — branded loading and recovery

Agreed and implemented on 5 December 2026. The initial HTML includes the
Stranded wordmark, navigation emblem, the established tagline and a restrained
layered horizon in the game's blue/amber/dark palette. This is decorative
branding, not a scientific observation, plotted orbit or image of the selected
system. The design uses inline styles and SVG, without an image download,
animation, flashing, fictional percentages or an artificial minimum wait.

A small bootstrap dynamically imports the game and its stylesheet. This lets
the branded HTML paint before the large files arrive; fonts are nonblocking
with system fallbacks. **Loading Stranded…** changes to **Restoring your
expedition…** when preparing a saved run. React replaces the screen when ready
and clears the startup watchdog, listeners and temporary styles.

After twelve seconds, a neutral message explains a possible slow connection
and offers waiting or **Retry loading**. Failed bootstrap/game scripts or game
stylesheets show an explicit load error and retry. Retry reloads the current
address, preserving its query/fragment and browser saves; no storage is cleared
and no automatic reload loop is introduced. JavaScript-disabled browsers get a
specific explanation. Status text is announced politely, controls have visible
keyboard focus, and the design supports short/wide viewports and forced colours.

Verification: `scripts/check_boot_and_setup_sharing.py` exercises the production
build with game files and fonts held back, then released; 1440/1024/390/320 px
and landscape layouts; slow-load guidance; missing entry/game scripts and CSS;
safe retry; disabled JavaScript; and real saved-run restoration. It also checks
menu and Journal sharing with successful, rejected and missing clipboard access,
dated payloads, selection, focus restoration and unchanged expedition state.
All 518 unit tests and the production build pass. Daily/Journal/result sharing
and legacy/short-link browser regressions also pass. Browser evidence is from
local builds in isolated Chromium profiles; public-site navigation and native
Apple hardware have not been verified here.

## Point 7 — a clearer starting menu on phones

Agreed and implemented on 5 December 2026 with the user's requirement to keep
all starting choices directly available. The PDF's proposed **More** fold was
not adopted. The menu instead groups choices into **Your journey**, **Quick
adventures**, **Practice & exploration**, and **Records & help**. Saves and
accessibility settings have their own row at the top of the same scrolling page.

**Start journey** is the strongest action for a newcomer. **Continue** takes
that emphasis when an expedition is saved; Campaign remains available for
chapter selection. The introductory copy is shorter, with the opening route
stated next to the main action. All existing controls, including conditional
Atlas and local pacing reports, remain available without an extra disclosure.
The opening remains landing, camp/crew introductions, then first discovery.

The layout uses the established sky renderer, interface typography, technical
icons and blue/amber palette. Dark grouped surfaces keep labels readable over
the sky. On phones the groups stack, with two-column practice choices and
wrapping labels. Wide layouts use two columns for the lower groups. Controls
have at least 44 px touch targets (menu actions at least 48 px), and the page
scrolls naturally even in short landscape views. Settings and credits follow
normal page flow, so they cannot cover the choices. Creator names and order
are unchanged. The decorative wordmark's sizing was corrected to avoid clipping.

Verification: the production build and `scripts/check_title_mobile.py` cover
320–1440 px layouts, phone landscape, tablet, 130% text with stronger contrast,
fresh and returning profiles, optional record buttons, direct choice visibility,
touch targets, overlaps, horizontal overflow, scroll reachability and keyboard
focus restoration. Setup opening/dismissal preserves the run. The actual phone
opening is also checked through chapter 1, the existing assisted landing skip,
camp and first discovery; this does not claim a manual landing or native-device
playtest. Browser captures use isolated Chromium profiles.

## Point 8 — in-game confirmations

Agreed and implemented on 5 December 2026. The two remaining native browser
confirmations have been replaced by the game's standard dialog surfaces:

- **End this departure attempt?** explains that acceptance ends the attempt and
  opens its debrief, with **Keep flying** and **End attempt & open debrief**.
- **Remove this sketch?** names the selected sketch and explains that removal
  affects the active expedition while existing Atlas snapshots remain, with
  **Keep sketch** and **Remove sketch**.

The shared confirmation helper supports context-specific cancel labels and a
destructive action style while retaining the existing replacement dialog's
wording and recovery-copy behaviour. Its description is associated with the
dialog for screen readers. The safe action gets initial focus; Escape, Close
and backdrop dismissal cancel. Buttons wrap and have at least 44 px targets.
A backdrop pointer-focus issue found during testing was corrected so dismissal
returns focus to the opener instead of moving it to the page.

Confirmation pauses the presentation. Departure also explicitly pauses flight
and releases held steering/thrust before asking. Cancellation leaves the
position, velocity, elapsed time and spent fuel intact; resuming requires a
separate player action, with manual throttle at idle. Acceptance uses the
existing abort/debrief path and preserves the flown fuel/time accounting.
Sketch removal filters the latest active sketch collection by the selected ID;
it does not modify other sketches or existing Atlas records.

Repeated requests cannot create duplicate confirmations or settle an action
twice. Pending sketch/departure confirmations cancel when their caller leaves or the expedition,
phase or committed departure plan changes, preventing a stale decision from
affecting a different context. Presentation holds and listeners are released.

Verification: `scripts/check_confirmation_dialogs.py` blocks native browser
dialogs and checks desktop, phone, short landscape and 130% text layouts.
It exercises real star-field capture and saved sketches, four cancellation
paths, nested focus, descriptive text, literal sketch names, duplicate clicks,
single-target deletion, Atlas preservation and context cancellation. Engineered
parking-orbit fixtures verify a live manual burn, paused cancellation, explicit
idle resume and one debrief transition with the actual spent fuel retained.
These fixtures do not claim a manual ascent or campaign completion. Departure
physics/presentation tests and legacy/short-link replacement browser regressions
also pass; captures use isolated Chromium profiles.

## Point 9 — mobile camp and Flight School overlap audit

Agreed and implemented on 5 December 2026. The audit reproduced a 320 px camp
toolbar covering the first-discovery instructions, instrument controls slipping
under the HUD, and cramped guide content/actions in short landscape views.
It also found a React key collision introduced by the earlier recap change:
the camp screen and recap used the same sibling key, allowing old camp screens
to remain after starting another run. Both keys now include their component role.

The HUD owns a measured grid row. The instrument workspace begins below it,
with guidance, captions and navigation in separate rows or a landscape sidebar.
Camp objectives no longer float over the stations. Station controls and crew
access share a bounded, scrollable dock; scene labels avoid that dock and retain
their real station anchors. The station list remains usable with labels off.
The first-discovery action comes before the longer camp explanation. Initial
journey guidance introduces flight-readiness information after the first field
discovery; finite life support and the expedition clock remain available.

Guide titles and long instructions scroll together, leaving Back/Next/Skip and
exit controls accessible. Short landscape views use compact guide chrome while
retaining readable text and touch targets. Instruction and camp-guide regions
can receive keyboard focus for scrolling. Long captions have a bounded scroll
area. A step reveals its target once; ongoing updates do not repeatedly pull
the player's scroll position back or refocus an instrument heading after the
player starts using its controls.

Small-screen pendulum controls offer **Focus rig**. This explicitly makes room
for the actual bob and stopwatch together, with **Exit focus** and **Access**
available in the watch. Changing focus is disabled during timing or swing-count
entry. The guide teaches this option. It changes presentation, with the same
physical length scale, pendulum motion, experiment clock, counting technique and
reading calculation. Exiting returns to the preserved guide/tool state.
Conflicting phone grid rules and a stale stopwatch bottom offset were corrected.

Evidence and repeatable checks:

- `scripts/check_mobile_camp_school.py`: twelve responsive configurations from
  320 to 1440 px, including 568×320 and 844×390 landscape, tablets, and 130% text.
  Two camp modes, expanded goals, panning, labels off, real station/crew access,
  long captions, three gravity-guide steps, warnings, keyboard scrolling,
  focus stability, exercise return and saved-run reload are checked. Multiple
  run replacements must leave one live game screen and no duplicate-key warnings.
- `scripts/check_school_hands_on.py`: eleven other guided exercise entry points
  in four layouts (44 views), plus actual ruler/release/stopwatch/count/calculate/
  keep-reading flows in enlarged-text portrait and short landscape. These use
  the optional automatic swing counter and remain unscored practice. The actual
  opening is checked through the existing assisted landing skip, camp/crew and
  first discovery; this does not claim a manual landing or campaign completion.

Captures and measurements are from isolated Chromium profiles. They provide
automated responsive/UI evidence, not human enjoyment findings or native Apple
device verification. The existing expedition replacement and confirmation
regressions also pass after these layout changes. All 518 unit tests pass and the
production build succeeds. Isolated production-build profiles restore a saved
camp and enter/exit the first-discovery rig at 320×568 and 568×320 without relying
on development-only game hooks.

The remaining recommendations in the Facebook plan are separate decisions.
