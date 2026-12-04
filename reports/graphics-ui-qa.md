# Graphics and UI implementation — release QA

4 December 2026. Implements the agreed [GFX-01–30 register](../docs/GRAPHICS-UI-IMPLEMENTATION.md) in four stages, from baseline `5ec8f7c`. The change keeps the existing scientific, difficulty, scoring, save and pause contracts. This is a software/rendering release with engineering evidence, not a new full-campaign completion or a claim of universal enjoyment.

## What changed

- Shared material/source-light context, stable terrain relief and contact treatment; constructed spacecraft struts/pads, rover contacts, instrument fixtures and camp equipment. The measured skyline and collision profile are unchanged. Local ascent reconstruction uses the launch site; later orbital diagrams identify their scale and enlarged craft.
- SVG technical icons, restrained emphasis, readable standard text/HUD surfaces, contextual camp labels, activity-first Flight School and keyboard-operable mission actions. All title play routes and the landing-first journey remain available.
- Measured camera-safe flight regions, continuous primary instruments, paused full telemetry, effect-based guidance labels and bounded readable captions. Compact and enlarged-text layouts preserve manual input and explicit assistance. Offscreen culling is opt-in for pure views; experiment/flight draw callbacks and private lesson clocks continue while their field is scrolled away.
- Shared optical phase/resolution/seeing policy, adaptive blurred lunar views, true-pixel inspection, manual frame/wire provenance and readable responsive charts. Observations, hypotheses, forecasts, classifications and reconstructed views are distinguished.
- Searchable named worksheet quantities accompany the existing constellation; selected dependencies can be emphasized without editing evidence. Transfer summaries and stellar evidence foreground the next decision; the optional giant-relative velocity inset uses committed model vectors.
- True solar-normal/star geometry, directly operated drill/valve apparatus and honest extraction/process diagrams. Map/profile scales, terrain/return reserve, towing/contact and geological limits remain tied to the existing models.
- All-four crew roster/current work precedes utilities; a naturalistic cabin surrounds state-driven keepsakes. Archive workspaces and Journal read/edit/export organization foreground actual memories. Homecoming reuses the real arrival photograph and retained route/crew choices before optional numerical debrief.

## Four-stage delivery

1. Corrected the confirmed phone hull obstruction, solar illustration mismatch, low-contrast meaningful text, mission keyboard actions, school activity placement and cabin hierarchy.
2. Inspected actual camp day/night, flight, apparatus, school and cabin at native desktop/phone sizes. Intermediate terrain treatments were rejected when they produced conspicuous polygon or gully stamps; the shipped material relief stays within the unchanged skyline. The cabin was recomposed into side-by-side work/interior at desktop and a phone stack.
3. Extended shared construction, lighting, layout and scientific display rules through the tools, flight phases, surface/resource workflows, nine adventures, archives and ending. Remaining display inconsistencies found during integration were corrected before the release build.
4. Ran the checks below, then froze a production artifact for before/after inspection and offline/update validation. Native-device and subjective boundaries are explicit below.

## Verification

| Check | Observed result |
|---|---|
| Full unit suite | **503 tests in90 files passed** with one worker, unchanged test limits/assertions. One earlier parallel run under concurrent browsers timed out in an existing observing test; that test passed alone and the complete suite passed serially. |
| TypeScript and production build | Passed after the final product edits. |
| Worksheet | **744 ordinary node clicks** across all nine chapters and four layouts; all targets accessible, no root horizontal overflow. An additional16 list/search/focus cases preserve observations, estimates, reserve and simulation time. |
| Fold worksheet | Seven required inputs, actual unique measured location, stale-fix rejection and phone/landscape expansion passed. |
| General UI | Six layout/text contexts:320/390 phones, landscape844, tablet1024, desktop1366 and130% text. Activity-first school, all routes/stations, search/empty states, Navigator keyboard actions and real practice return passed. |
| Flight | Seven active ascent, five entry/descent, six departure/giant and three simultaneous-touch/long-caption/frozen-resize cases passed. Critical readings remain available; full data cuts manual thrust and pauses. The maintained departure and flight-control regressions retain manual/automatic burn accounting, hard-mode scoring, rescue, saved model and real contact/result actions. |
| Flight School motion | Actual correction trial, manual aim, nested Access and independent save holds, Earth/Mars entry trials and genuine completion passed at1363/390/844; expedition clock unchanged. A final landscape retry exposed generic culling freezing a scrolled-away field. The corrected code passes both fully offscreen Earth/Mars trials, explicit hold/release and real completion, with the expedition still at123s. |
| Optical geometry | Three phases, resolving limits, poor seeing, cropped field, glare and frozen images checked. Frozen repeated pixels match; a×1.5 backing resize maps the same physical radius102.4→153.6px. Poor seeing reduces spatial detail rather than revealing it. |
| Scientific actions/charts | Manual micrometer/parallax/DPR/frozen-frame checks, physical-hour cursor/ranges, competing moon models/manual restrictions, probe schedules/gaps/loss, actual lunar eclipse and hill brace/tripod/travel checks passed.320px charts at130% text were visually inspected. |
| Surface/resources | Real solar pointer/keyboard actions; unknown→core estimate→physical drill contact disclosure; actual extraction adds2.5kg and consumes charge/time; keyboard/pointer valve authorizes real2kg capped orders. Desktop/390/320 checks passed. |
| Adventures | All nine model completion routes pass.21 active UI scenario/layout cases plus nested Access at five sizes preserve independent adventure time, saves and the campaign clock; no page errors. These bounded UI checks are not nine complete manual playthroughs. |
| Surface integration | Desktop/390 actual packing, tow/reverse, nonzero hitch, valid winch pull/release and redeploy; both exact boundaries and12m-inside approaches at×240; generated frost/dust/rockfall; real final0.5kg deposit exhaustion; zero-charge park→fuel-cell2kWh recovery passed. |
| Story/records | Finite repair parts, saved call sign/cursor, safe queued watches, real artifact registration, archive search return, Journal read/edit/export, actual arrival-photo reuse and ending before truth passed. |
| Save/restore | Exact ascent and descent snapshots survive reload; backup export/import and competing-tab detection passed. The Photograph component also passes original→missing→original ID changes without displaying another record's pixels. |
| Touchdown interaction | A final maintained regression exposed an empty caption region intercepting Continue. Empty regions are now click-through and untabbable; populated feedback is placed below the result summary. Four pointer/keyboard portrait/landscape cases pass, with and without captions, plus the long-caption/touch/resize stress checks. |
| Presentation | Real high-DPI photograph export, nested focus, pause, half-speed rig/counter, captions/haptics, chart keyboard/paging, cancellable workers, touch toggles and paused full flight data passed with no page errors. |
| Offline release | **92 local cached files**, zero external assets/errors. Full browser restart without network, waiting update, active save/recovery copy and photograph retention passed on the frozen production build. |
| Rendering lifecycle | Desktop headless DPR1 callback CPU sample: median1.3ms,95th percentile3.8ms. Declared pure-view offscreen paint calls0; active experiment callbacks keep advancing offscreen, explicit holds freeze them, and paused-resize/visible resume pass. Lesson-owned callbacks are never culled. This is neither GPU frame time nor a phone FPS promise. |

## Frozen artifact

The checked build contains93 files totaling11,375,989 bytes. Offline shell: `2ebc78710b2aee2b`. The offline checker excludes the worker itself from its92 cached URLs. It tested a separate disposable copy and restored its temporary worker change. The final source fingerprint is recorded in the private working evidence; reports and screenshots do not change the runtime artifact.

## Visual evidence

The paired camp, cabin, solar and School captures use the same isolated save state, seed, date, viewport and preferences in baseline and candidate builds. Resume recaps and the one-time greeting are dismissed using visible controls before comparison. These are engineering fixtures, not earned campaign records. Active flight/optical captures also identify their fixture context.

| Area | Before | After |
|---|---|---|
| Camp | [Baseline](evidence/graphics-ui/before-camp-desktop.png) | [Candidate](evidence/graphics-ui/after-camp-desktop.png) |
| Crew cabin | [Baseline](evidence/graphics-ui/before-cabin-desktop.png) | [Candidate](evidence/graphics-ui/after-cabin-desktop.png) |
| Phone Flight School | [Baseline](evidence/graphics-ui/before-school-phone.png) | [Candidate](evidence/graphics-ui/after-school-phone.png) |
| Solar geometry | [Baseline](evidence/graphics-ui/before-solar-desktop.png) | [Candidate](evidence/graphics-ui/after-solar-desktop.png) |

Additional evidence: [active phone ascent](evidence/graphics-ui/ascent-phone-active.png), [manual true-pixel inspection](evidence/graphics-ui/micrometer-phone.png), [planned giant-relative velocity view](evidence/graphics-ui/giant-inset-phone.png).

## Reproduction

Run `npm test -- --maxWorkers=1`, `npm run build`, and the relevant existing browser scripts against Vite on5173: `check_graphics_navigation.py`, `check_sheet_layout.py`, `check_fold_sheet.py`, `check_lesson_motion.py`, `check_lesson_visibility.py`, `check_canvas_lifecycle.py`, `check_departure.py`, `check_flight_controls.py`, `check_presentation.py`, `check_story.py`, `check_save_reliability.py`, `check_parallax.py`, `check_micrometer.py`, `check_hill.py`, `check_moon.py`, `check_probe_listening.py` and `check_chart_units.py`. These use disposable engineering states and must not share a player profile. Source changes/HMR during a timed run invalidate that run; final timed flight checks used an HMR-disabled instance.

For production/offline verification, copy `dist/` into a disposable directory, serve it at a localhost root URL and run `python scripts/check_offline.py URL DIRECTORY`. The checker deliberately changes that copy's worker to exercise a waiting update. All local asset/font/worker requirements remain included.

## Limits

Actual scientific values, observing resolution, mode restrictions and uncertainty models were not made easier by the graphics settings. Decorative planetary patterns are illustrative, cabin art is an illustration, reconstructed galleries are identified, and engineering markers/vertical exaggeration are disclosed. Existing baked-light equipment imagery receives approximate scenic material treatment; it is not calibrated radiometry or a recovered physical map.

Very short screens still have constrained scene space, especially320×568 at130% text with a long caption. Optional information moves to paused views; the stress case retains an unobstructed small scene, a bounded keyboard-scrollable caption and the controls. These checks establish availability and non-overlap, not generous visual comfort at every size.

Browser evidence is Linux Chromium with emulated viewports/touch. Native Safari/iOS/iPadOS, physical Android input, low-power GPU/memory behavior, sustained enjoyment and final human aesthetic acceptance remain unverified. A complete campaign was previously tested; this release uses focused checks of the changed screens and contracts rather than claiming another complete campaign run.
