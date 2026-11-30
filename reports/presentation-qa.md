# Presentation, audio and accessibility QA

Date: 2026-11-30. Covers the agreed UX-01–UX-14 implementation in GAME-REVIEW.md.

## Reproduce

- `npm test`
- `npm run typecheck`
- `npm run build`
- Start a fresh Vite process with `npm run dev -- --host 0.0.0.0` after source edits. Do not edit app sources during browser checks: HMR can give test-only dynamic imports a different module instance from the running app.
- `python scripts/check_presentation.py`
- `python scripts/check_audio.py --output work/presentation-audio`
- `python scripts/check_story.py`
- Copy `dist/` to a disposable `work/pwa-site/Stranded/`; serve `work/pwa-site` at port 4173. Run `python scripts/check_offline.py`. The script changes only that copied service worker to test a second release. It uses a fresh browser profile in `work/pwa-check`.

Browser scripts use installed Python Playwright and `/usr/bin/chromium`. Screenshots/metrics stay in `work/`; synthetic test saves and downloaded photographs are not repository assets. Development ignores `work/` so report generation does not trigger a hot reload during a check.

## Verified run

- TypeScript check and production build: passed. Unit tests: **435 passed in 74 files**.
- Desktop/touch regression: passed with **zero JavaScript errors**, including actual manual-flight toggles, keyboard chart controls, 130% text at three phone/landscape sizes and scrollable flight readouts.
- Audio regression: passed. **32 rendered cases**, no clipped or non-finite samples; maximum sample peak 0.696. Mute/re-enable, separate levels, live textures, background suspension and unsupported-API fallback passed.
- Worker generation: 1.54 s with 38 UI-timer ticks; deterministic cache identity preserved. A 500-observation circle/ellipse fit took 3.08 s with 70 UI-timer ticks; returned periods/uncertainties/predictions matched the direct solver exactly. Cancellation and the actual orbit comparison UI passed. These are responsiveness samples, not universal speed targets.
- Production offline/update regression: passed with **80 local cached files**, no external assets or JavaScript errors. Full browser restart without network, waiting update activation, active save/recovery copy and photograph retention all passed.
- Crew-story regression: passed for desktop/mobile cabin, finite repair, saved call sign/scene cursor, safe queued dialogue, artifact alignment and homecoming before the truth screen. Reload checks dismiss the new recap after the worker has restored the world.
- Build advisory: the main script remains 1,911.80 kB (628.80 kB gzip). Both computation workers are separately built and included in the offline cache.

## Evidence

- The unit suite covers scientific difficulty/motor-preference separation; full-cycle counting from observed motion at multiple frequencies/start phases; pace restrictions; recorded method identity and validation; checkpoint/practice/new-game preferences; nested pause time; exclusive flight toggles; recap provenance; and local-only speech selection/volume/pause/stop/fallback.
- Browser checks cover desktop at 1440×1000 / DPR 2 and a 390×844 touch viewport / DPR 3, including 130% text, larger controls and strong contrast. Flight readouts also reflow at 320×740 and 844×390, with keyboard-scrollable telemetry and instructions. They operate the actual rig and stopwatch, export a real PNG and inspect Journal metadata, assert no clock advancement while framing/reading settings, check focus restoration and keyboard confinement, move a crew-adventure rover, and bound a 1,200-reading log to 50 displayed observations.
- Original main-thread generation samples for Legend chapters 1/5/7/8/9 at seeds 316/42 ranged from about 17 to 2,599 ms. Chapter 7 measured 1,410–2,599 ms. Its new browser worker is checked while a UI timer continues; the returned world is installed in the same deterministic world cache. No generation/scoring rules changed.
- Orbit fitting samples on this machine took 112/461/936 ms for circle fits and 418/1,855/3,617 ms for ellipse fits at 100/500/1,200 observations. The actual Orbit and Giant panels now use a cancellable worker. Fitted elements cross the worker boundary; trajectory functions are reconstructed without refitting or rounding. Unit and browser checks compare periods, uncertainties and predicted directions exactly, and exercise both cancellation and the actual fit/comparison UI.
- The audio renderer verifies finite, unclipped output from the original score and all effects, including ordinary/sand/rock/ice rover textures. Live checks cover gesture startup, independent music/effects controls, muting, persistence, background suspension, real pendulum/rover/telescope activity and teardown, transfer/landing, and a browser with Web Audio unavailable. A queued crew scene previously muted field textures before being shown; suppression now follows actual scene availability.
- Production caching includes the app shell, worker, optional chunks, fonts, icons and manifest. The offline test closes the full browser, launches a new process with the same disk profile and network disabled, and resumes the saved expedition. A subsequent release waits before activation, preserves both the active save and its recovery copy, and retains the IndexedDB photograph. Cached URLs are all within the installation scope.

## Boundaries

No universal frame-rate or time-to-enjoyment guarantee is made. Chromium touch emulation is not physical-phone testing. Native Safari, assistive-technology playthroughs, real vibration motors, local system voice availability and subjective listening comfort need device/player evidence. The existing large-main-chunk build advisory remains. Lower canvas resolution does not reduce numerical physics or change input geometry; the statistical/physical experiment conditions remain part of the record.

Photo mode freezes the actual rendered site/time and crops it; it does not synthesize unseen objects or create a new astronomical exposure. Scientific body colors remain physical when the chart palette changes. Cue feedback celebrates saved work and updated relationships, not hidden-answer correctness. Notification scheduling remains deferred because wall time and simulation time can diverge.
