# External flight follow-up — 6 December 2026

The user supplied six findings in chat. The original c37 capture, expedition
export, seed/chapter/mode and input history were not included. This follow-up
reproduces the relevant code paths with isolated engineering fixtures; it does
not claim to replay the original flight or complete a player campaign.

| Finding | Assessment and change |
| --- | --- |
| 64.7 million km forecast, 5,153 m/s proposal, safe coast, execution error | Confirmed reporting defects: fixed-time separation was easy to read as an encounter miss, and choosing to coast retained the proposed burn as the commanded burn. The correction screen now separately shows modeled closest approach over the simulator's coast horizon, separation at the requested arrival epoch, available fuel and an explicit proposed-burn shortfall. Forecasts are identified as worksheet estimates. Coasting records a zero command/delivery, creates no burn-handling assessment, and the debrief says **Not attempted · deliberate coast**, including for old records. Zero-burn playback has no correction sound. The debrief separately reports actual closest approach. Tests verify that a nominal coast can reach the encounter, that an off-course zero-burn flight stays lost without an automatic rescue correction, and that a shifted requested arrival epoch can have large separation despite a close encounter. **The exact numerical forecast in c37 remains unverified.** Model bias, observation geometry and encounter timing must be distinguished using that run's data. |
| Readiness margin and actual launch fuel differ | Confirmed omission: guided ascent deducted a wind adjustment after the preflight margin, and the surface allowance and optional orbital-climb estimate were insufficiently distinguished. A shared guided-launch budget function now supplies the reference-climb wind accounting to launch execution, readiness and hold quotes. The planner displays standard allowance after prior use, weather adjustment, adjusted guided allowance and adjusted margin. The optional parking-orbit quote explicitly includes a reference-climb allowance and is not fuel already remaining in orbit. Manual ascent/departure still charges actual flown fuel; the wind adjustment is not also deducted from that route. Debrief exposes the departure allowance, departure spend, correction spend and approach charge. Browser checks compare an actual confirmed guided launch's stored budget with the preflight budget. **The original 3.77 km/s value was not available for replay.** |
| Skipping below 12 km says Safe in orbit | Confirmed. Skipping now reports **Descent skipped**, states that neither orbit nor touchdown is confirmed, and preserves the time and supplies used by entry/descent up to interruption. No touchdown coordinates or precision medal are invented. A browser fixture interrupts an open-parachute descent at 11 km and verifies the actual elapsed-time debit and debrief wording. Existing chapter/assistance policy is retained. |
| Day rolls over at 07:00–08:00 | The two clocks have different meanings. Mission days are elapsed 86,400-second intervals from the expedition epoch; the clock is local solar time. Changing mission-day boundaries to local midnight would change existing timestamps and survival accounting. The HUD now visibly labels **Mission** and **local**, and the clock's event dialog explains the distinction. Tests verify the elapsed-day boundary independently of local solar midnight. |
| Disabled probe launch has an inconspicuous reason | Confirmed usability defect. A prominent requirement panel adjacent to the button explains missing/invalid radius, a probe in transit, exhausted stock or insufficient fuel. The button references that description for assistive technology. Missing-radius guidance has working rover, sky and worksheet actions. The launch handler rechecks current conditions. Buttons wrap at 320 px with enlarged text. |
| All observations makes moon fit disappear beyond 50 days | The guard is intentional: the changing-distance/envelope approximation is local. It is retained. Long logs now default to an explicitly labelled latest-20-day fit over the full, retained observation chart. **Full log · recent fit** restores that view; 10/20/50-day choices and manual date selection remain. An explicitly oversized interval explains the guard and offers **Fit latest 20 days**. Coverage, minimum observation count, unresolved swings and manual-fit challenge rules still apply. Browser tests retain all 401 fixture observations while switching full-log/local views and recovering from an oversized selection. |

## Verification

- `tests/externalFlightReview.test.ts`: physical coast outcomes, no phantom
  corrections, encounter timing, fuel ledger, interrupted-flight time, probe
  prerequisites, retained moon records and independent mission/solar clocks.
- `scripts/check_external_flight_review.py`: actual UI flows at 1440×900,
  390×844, 320×568 with 130% text, and 844×390 landscape. Uses a known worksheet,
  synthetic moon/planet logs and an interrupted-descent fixture.
- The camp/Flight School overlap regression is repeated at 320×568 and
  568×320, at standard and enlarged text sizes, after the clock labels change.
- All 526 unit tests pass across 93 files. The production build succeeds.
- Isolated production-build smoke checks restore a saved camp and use the
  first-discovery rig at 320×568 and 568×320, without development game hooks.

Screenshots and numerical logs are local engineering evidence under
`work/external-flight-review/`. These are Chromium checks, not native iOS or
Facebook in-app browser verification or human enjoyment findings.
