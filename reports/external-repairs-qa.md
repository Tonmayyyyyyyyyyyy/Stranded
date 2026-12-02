# External round-01 repair evidence

Date: 2026-12-02. Follows the Antigravity repair release `b9d2582`.

## Input and scope

Reviewed the shared manifest, merged issue/agent/coverage indexes, all seven worker/reviewer reports and A04's action log. The source package contains six primary testers plus R1, 66 reports and 57 root-cause groups. All 149 coverage rows identify the older `index-DeT7uXMl.js` build, inferred by the external tester to be `e486bbc`; the package itself does not verify that commit by rebuilding it. None tested the subsequent `98ed4d6` or `b9d2582` release.

The parsed coverage statuses are 98 PASS, 16 PARTIAL, seven FAIL, four BLOCKED_GAME, 21 NOT_TESTED, two BLOCKED_ENVIRONMENT and one NOT_APPLICABLE. The master report's status totals are stale. The issue index identifies eight independently reproduced findings; the master says seven. These are AI/harness observations, not human learning or enjoyment evidence. The [66-row disposition register](external-issue-status.csv) preserves report IDs and distinguishes changes, prior repairs, clarified scientific behavior, the withdrawn harness blocker and the unreproduced Escape claim.

## Save and recovery repairs

- Backup replacement inhibits autosave through pagehide/reload. The original failure was reproduced with genuinely distinct A/B saves: main state stayed B while slots became A. The replacement now restores both together, validates ownership and snapshot actions, verifies storage readback and rolls back a failed commit. An interrupted multi-key transaction is completed or rolled back before hydration.
- A recovery copy preserves the previous expedition and its slots. Imported photos are staged under new IDs, including references in archived records/checkpoints, so a reused incoming ID cannot overwrite an existing photograph. Export gathers available photographs throughout the saved collection. A practice backup can preserve its original expedition's checkpoint ownership; unrelated stale slot stores are excluded.
- Checkpoint mutations share the main save's competing-tab guard and synchronously detect a changed main save before queued storage events arrive. The UI disables changes in the stale tab.
- Loading requires an in-game confirmation, with an undo snapshot that does not refund hint/verification costs. Slots show expedition day and wall-clock save time. The checkpoint menu pauses advancement; warp selection preserves pause state.
- Saves & backups is available from title, Menu and debrief. Starting another expedition, including after a debrief, uses a game confirmation and retains a recovery copy. Invalid JSON receives a readable message and no replacement action.

## Flight and scientific repairs

The planner's old transfer trials assumed a perfect midcourse correction using the trial world's actual target position. Live cruise fitted telescope sightings against the player's model. This was a material mismatch, even with ECHO executing the requested burn exactly.

Direct-route forecasts now use the same three noisy optical watches, fitted state and executed correction policy as live ECHO cruise. Sampled world values create the observations; they do not supply the correction command. The reported seed `228849941` and reconstructed measurements give the reported departure at expedition day 1322.36. The old ideal trials return 36/36 successes; the corresponding observed-navigation trials return 0/36, exposing the risk before launch. Accurate-input routes for seeds 316 and 228849941 reach physical encounters with reserve fuel. This reconstruction does not replay A04's exact two flown escapes: that playable backup was not supplied.

Being within a stated sigma interval cannot guarantee arrival. The repair makes the forecast reflect the navigational limits and explains improving orbital scale/timing, comparing routes and inspecting the fix. Giant-assist forecasts remain explicitly identified as ideal automatic encounter trials. Manual ascent performance, correlated/systematic measurement errors and survival are not silently included in the trial count.

Missed-encounter text no longer invents empty tanks. The error-budget comparison replans both its baseline and each one-input counterfactual consistently; it is labelled non-additive, rather than attributing the same actual correction fuel to every measurement. Ascent rescue pauses and asks once before transferring control. Its debrief distinguishes the actual reference difference from the difficulty-capped expedition adjustment.

Angular readings remain tied to individual observing dates in the sender, worksheet, crew evidence review and teaching helper. The worksheet labels editable dates as elapsed days and suppresses fictitious cross-date means. Pendulum training requires fresh releases and independent-source counts, not three revisions of one release. The ruler supports draft typing, shows its initial nominal hairline and retains the pointer resolution. Count entry selects the prefill, distinguishes automatic cycles from taps and uses a consistent centisecond stop value. Partial cycles remain partial; no hidden gravity answer is substituted. Basic Training records automatic counter, slow-practice and supplied-correction assistance. School debrief identifies the practice model rather than labelling supplied corrections as solely the player's work.

## Interaction and presentation repairs

The Flight School guide occupies its own row or short-landscape column. It cannot cover the instrument workspace or intercept its gestures. Instructions remain visible on step changes, with intentional minimization available; a new step focuses its heading. Dark-horizon guidance and an observed-loop check help players recover from missing an observing window without fabricating past sightings. Selected telescope targets start centered. Hill results are revealed and focused after reading.

Mode radios support arrows/Home/End with one tab stop. Scene transitions and control-finding actions move focus to their destinations. Uncertainty controls name the quantity and unit; forecast sliders expose physical values instead of logarithms. The HUD announces expedition day/local solar time and the current pause/resume action. Backup input naming is explicit. Earlier shared lesson-dialog/stack, dock, landing, vibration, camp-label and SVG repairs remain in place.

Adventure Start/resume transfers focus to the controls. Map/background shortcuts work, movement keys prevent scrolling, failed collection/docking attempts give feedback and Blue Crossing states its final action. Signal strength has a named accessible percentage and visible value. Lander vertical speed states its sign convention. Standard and slower-practice stars are shown separately. Queued orbital coaching refers to dated evidence instead of claiming an event is still imminent.

## Verification

- `npm test -- --maxWorkers=2`: 473 tests in 82 files, including distinct-save replacement, write failure, interrupted transaction, photo collision, practice checkpoint ownership, independent releases, assistance provenance, recorded loops and the flight forecast reconstruction.
- `npm run build`: TypeScript and production bundle pass; existing font-resolution/large-chunk build advisories remain.
- `scripts/check_external_repairs.py`: real UI backup download/upload, cancelled and completed restoration, previous-expedition recovery, checkpoint cancel/load/undo, paused menu/warp, stale-tab UI/action protection, ruler typing/focus, radio keys, adventure keyboard/feedback/meter values and five guide/instrument layouts (390×844, 844×390, 800×1280, 1280×800, 1440×900).
- `check_school.py`, `check_flight_controls.py`, `check_save_reliability.py`, `check_presentation.py`, `check_pendulum.py` and `check_playtest_fixes.py`: guided practice/progress/return, explicit rescue consent, ascent/descent restore, photo-bearing backup, nested presentation/focus, physical stopwatch behavior and the preceding eight-size layout regression.
- `check_distance_scale.py`: dated distance/angular selection, worksheet date editing, own-model diagrams, unchanged epochs while planning, outer/inner teaching comparisons and saved cards/reloads on phone/desktop.
- `check_offline.py`: production offline browser restart, waiting update, preserved main save/recovery and photo database; all 86 cached resources are local.

Browser fixtures use disposable Chromium contexts. Engineering fixtures and exposed development state establish distinct saves and inspect invariants; they are not claimed as source-blind player campaigns. Screenshots, exports and logs remain in `work/`, not the repository.

## Evidence limits

No new full campaign or all-nine-adventure completion claim is made. The external report's old-build nine-adventure completion and Basic Training completion remain useful external observations. Physical-device ergonomics, native Apple/Safari, human screen-reader operation and enjoyment remain open. A current Gecko run was attempted, but the Firefox download was blocked by the environment's outbound domain policy (HTTP 403); no Gecko pass is claimed. Original binary screenshots could not be materialized through the environment's outbound proxy, so this pass uses readable original reports/logs and its own local screenshots.
