# Antigravity playtest repair pass

Date: 2026-12-02. Follow-up to the source-blind Windows playtest `20261130T1420Z`.

## Evidence and scope

The newer manifest, agent index and issue index record 18 attempted agent sessions: two assigned-scenario PASS results, 16 PARTIAL and 17 roster entries not run. Coverage contains 157 rows and the issue index 87 raw reports. The master report is an older 16-agent/77-issue snapshot. Repeated reports are not independent root causes. The reported bundle filenames match the pre-repair local build; the manifest's expected source commit was not independently verified by those testers.

The seven smaller report/archive uploads were readable. The large evidence RAR exceeded the attachment transfer limit; its original screenshots and raw harness logs were not inspected. Independent local Chromium UI reproductions confirmed the hidden lessons, stopwatch focus conflict, station clipping, landscape sky-tab interception, photo discovery gap, cold-load vibration warnings and negative Last Light SVG rectangle. Other cases were checked through shared causes and representative layouts, not every original seed or physical device.

The [87-row status register](antigravity-issue-status.csv) keeps the original IDs, severity labels, disposition, change and verification scope. It records 39 fixed reports, 19 addressed by shared layout, three by shared controls, 21 clarified, three intentional policies and two not reproduced. These counts describe report dispositions, not 87 distinct defects or a native-device certification.

## Repairs

- Interactive lessons and school exit confirmations use the shared dialog stack, focus containment, inert background, nested Access and Escape/return behavior. Opaque dialog surfaces, sticky close controls and a conditional “More below” cue support long content. Activity descriptions and the completion gate share one policy; all eight hands-on gates remain in place. Lesson reading pauses the experiment clock as well as expedition advancement.
- The game workspace contains fixed subviews and ends before the dock, crew guidance and captions. Crew messages reserve their final text height while typing. Captions and toasts appear within the active dialog or their own game row. They no longer cover resource headers, photo confirmations or navigation controls.
- Camp station labels are bounded and collision-aware; leader lines retain the real station anchor. A complete station list keeps crowded/off-screen tools accessible. The scientific scene and station locations are not moved to fit labels.
- Release, stopwatch and swing-count actions focus the stopwatch group. Space/C work there while native input/button behavior is preserved elsewhere. The UI distinguishes Stop stopwatch and Stop bob motion. The counting dialog can be cancelled with Escape. Pointer ruler entries use the displayed 0.5 mm increment. Actual timing, uncertain player inputs and the pendulum equation remain unchanged; no hidden true-gravity rejection was added.
- The Journal is reachable from Menu, Photo mode and Codex. Saved Free Roam photographs receive an explicitly unscored field record, survive new runs and reloads, and remain excluded from scoring/calibration. Practice return keeps new practice photo journals and existing annotations while discarding incidental campaign snapshots created by entering practice. Photo geotags use the current camp coordinate with three displayed decimals; scientific coordinates retain full precision.
- Flight readiness is in the toolbar rather than a central paused overlay. Ascent and landing share measured toolbar/instruction/readout placement. Driving readouts scroll above their controls. A paused adventure label is outside the map; Last Light's shadow rectangle cannot have negative width.
- Small-phone title/mode/button layouts wrap, Title Access stays available above the scrolling menu, and coarse-pointer controls/checkbox labels receive 44px hit areas. The HUD measures its wrapped height; the smallest phone shows the Life value beside the clock while retaining a screen-reader Life readout. A fresh journey recommends Cadet; an existing run's preference remains selected. Practice copy identifies practice. Edge chart ticks align inward, archive validation scrolls into view, coincident rover/camp labels are separated, and Noon shadows has an explicit Camp exit. Guide scroll resets on step changes and its header/actions remain available.
- Vibration calls require browser user activation, including cancellation with duration zero. Opted-in pulses stay bounded.

## Policies retained

Navigator is a crew role, Astronomer a difficulty. Balanced rendering intentionally caps canvas DPR at 1.5, with Detailed up to 2 in Access. Scans/help pause flight and require explicit resumption. Leaving school retains a confirmation. Replacing a run requires confirmation; accepting it worked in independent review. Browser Back remains browser navigation. Transient sky-watch panels may close after navigation/reload while the saved time remains safely paused. The native range control was not replaced based on an unconfirmed drag report.

## Verification

- `npm test -- --maxWorkers=2`: 455 tests in 79 files. New checks cover label geometry/control obstacles, unscored photo preservation and practice-return boundaries, calibration exclusion and vibration activation/bounds.
- `npm run build`: TypeScript and production bundle. The existing large-chunk advisory remains.
- `python scripts/check_playtest_fixes.py`: actual UI lesson nesting/completion/gating/focus, Space/C timer operation, ruler resolution, practice recap, label bounds/collisions, station list, Camp exit, sky-tab hit tests and photo/Journal routes. Viewports: 320×568, 390×844, 844×390, 800×1280, 820×1180, 1180×820, 1366×768 and 1440×900. Includes real PNG download, persisted photo retrieval, print-ready Journal and a rendered PDF.
- `python scripts/check_lesson_library.py`: all 33 interactive lessons opened and closed on desktop and touch-tablet viewports; all eight hands-on activities retained completion gates. This is library reachability, not completion of all scientific activities.
- `python scripts/check_school.py`: 57-module library inventory/filter/search, skip/view/complete/repeat, representative guided instrument exercise with labelled assistance, restoration and campaign entry.
- `python scripts/check_pendulum.py`: physical timing/counting, setup locks, clock/warp behavior, propagated uncertainty, retained observation metadata and interrupted timing on phone/desktop.
- `python scripts/check_presentation.py`, `check_engagement.py`, `check_landing_readability.py`, `check_flight_controls.py`, `check_story.py`, `check_expedition_rewards.py`, `check_rover_outing.py`: affected presentation, real measurement/forecast, nine landing layouts, flight/assistance, story, Journal/rewards and real rover arrival/paired-image regressions.
- `python scripts/check_offline.py` against a disposable production build: offline restart/update and retained save, backup and photo storage.

Some older browser scripts were updated to use explicit stopwatch accessible names, handle the existing resume recap, and resolve a genuine counting dialog before interacting with the underlying school guide. No assertion was replaced with a claim that a full campaign or activity had been completed.

## Remaining evidence limits

The original unfinished campaign runs, all nine adventure completions, full scientific Flight School completion, physical touch ergonomics, native Safari/WebKit/Gecko, screen-reader and human-enjoyment/learning studies remain separate testing work. A successful synthetic route or classroom helper is not a completed player campaign. Windows/Blink emulation and these local Chromium regressions do not establish Apple-device compatibility.
