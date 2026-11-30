# Opening, crew introductions and landing readability

Date: 2026-12-01. User follow-up to ENG-01 and the crew/flight review.

## Implemented

All title play modes are directly visible. Start journey opens chapter one’s mode selection, then its existing flown opening. It does not launch standalone instrument practice. Cadet/Stargazer reach a camp card leading to their first real pendulum investigation; other modes retain their existing scientific guidance policy. The same expedition, camp, supplies, clock, worksheet and scoring rules remain in force. Separate unscored instrument practice preserves the prior expedition.

After the first landing, five short pre-flight personnel recordings introduce Vale, Ada, Tomas, June and ECHO with their established portraits, roles and distinct voices. The modal pauses expedition time, can be deferred, saves its cursor and can be replayed from camp or the cabin. It waits outside flight, active field work, Flight School and active story scenes. A newly mounted camp paints a static first frame behind the paused introduction instead of remaining black. These recordings do not wake the crew. Optional cabin profiles explain each person’s approach, collaboration, personal goal and speaking style without supplying future mystery reveals. Watch availability and procedure requirements accompany assignments; the explanatory text and assignment action share the same prerequisite check. The camp guide replaces the redundant generic welcome speech in this route.

Landing telemetry has bounded label/value columns and wraps long values. A ResizeObserver places instructions and readouts beneath the actual wrapped toolbar and reserves room above flight controls/skip; the side panels remain separate at enlarged text sizes. Both panels scroll where needed. No flight physics, control limits, assistance or scoring rules changed.

The steering menu is labelled Nose direction, with a short explanation of its selected attitude hold. Explain holds and Controls open paused explanations of Off, Kill Rotation, Level and Retrograde, distinguishing alignment from ground-relative descent. The shared Flight School guide explains the four principal readouts, chute pressure limits and a hands-on comparison in existing landing practice. It explicitly separates rotation, velocity and thrust. Landing view is labelled as camera/flag/light settings and pauses flight while open; closing help or view settings leaves an explicit Resume action.

## Reproduce

Start a fresh Vite server on port 5173 after source changes.

- `npm test -- --maxWorkers=2`
- `npm run build` (includes TypeScript)
- `python scripts/check_opening_crew.py`
- `python scripts/check_landing_readability.py`
- `python scripts/check_engagement.py`
- `python scripts/check_presentation.py`
- `python scripts/check_story.py`
- `python scripts/check_flight_controls.py`
- Copy the production build into disposable `work/pwa-site/Stranded`, serve its parent on port 4173, then `python scripts/check_offline.py`.

The opening test uses the existing assisted Skip button after observing the real landing screen. This proves routing and continuity, not manual piloting. Landing layout checks use explicit near-descent fixtures; the existing control regression exercises real steering/thrust and attitude fallback. Screenshots and scratch saves stay in `work/`.

## Verified results

- 448 tests in 78 files passed; TypeScript and production build passed.
- Desktop 1440×1000, phone 390×744 and tablet 1024×768 completed opening → assisted landing skip → recorded introductions → same-campaign discovery → profiles/replay. Intro cursor survived reload; the paused camp painted, supplies and cryo state stayed intact, and assigning unavailable crew stayed disabled.
- Nine landing layouts passed label/value containment, separate side panels, toolbar/instruction separation, control clearance and paused help/view checks: 1440×900, 1366×768, 1024×768, 900×600 at 130%, 1280×500, 900×500 at 130%, 844×390 at 100% and 130%, and 390×844 at 130%. No JavaScript errors were reported.
- The full flight-control regression passed attitude targets/defaults, override/fallback, variable throttle, worksheet forecast, practice return and assisted/scored boundaries. Its older selectors were updated for the existing accessibility switch, recap and persistent story-scene cursor.
- The engagement, presentation and story browser regressions passed, including two real timed practice measurements, expedition restoration, nested focus, photo export, frozen instrument time and crew/story continuity.

- Production offline restart and waiting-update protocol passed with 86 cached local files; the save, recovery backup and IndexedDB photo survived. No external assets or JavaScript errors were reported.

## Evidence limits

Chromium desktop/touch layouts are emulation, not native Safari, iPad or human playtesting. These checks establish operational/state boundaries, not universal enjoyment or educational effectiveness. The production bundle-size advisory remains.
