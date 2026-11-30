# Saving, reliability and engineering evidence

Date: 2026-11-30. Ruleset 12; save schema 3.

## Implemented

- Validated persistence with a last-good recovery record, visible storage failures and retention of an unreadable primary. Version-2 saves retain tutorial progress during migration; absent nested schema fields receive defaults without replacing recorded arrays or quantities.
- Ascent and opening/destination flight snapshots retain physical state, fuel, stage, assistance/intervention history and selected landing survey/waypoint. Reopening pauses the flight and clears manual thrust/turn input. Completed phase snapshots are discarded before a later flight. Existing departure, correction and hop persistence remains in place.
- Checkpoint actions enforce slot bounds, phase, truth-state and mode restrictions. Checkpoint/rewind usage is also recorded in the checkpoint store; verification, hint and assistance policies remain preserved.
- Downloadable expedition backups include available photo blobs and checkpoint records. Import inspects the file before replacement. A separate previewed diagnostic report contains only setup identifiers, phase, counts, clock and storage status. No automatic upload.
- Another tab writing the save pauses the older tab and suppresses its later writes. This detects competing writes; it is not a distributed transaction or tamper protection.
- New worksheet entries record time, rules and available kept reading IDs. These IDs identify available evidence, not a claim that a manually entered number was calculated from it. Derived results with recorded inputs retain model version, variant and exact input quantities/dates. Observing-site notes remain tied to capture coordinates. Existing records with missing conditions continue to say so.
- Workshop salvage/repair/build jobs now persist as simulation operations, recheck live inventory and settle once across reloads. A timed activity no longer awards its completion callback after the expedition leaves play. Resource partition checks compare one 48-hour advance with hourly advances and a JSON reload across three seeds in all five difficulties.
- Observatory, probe and gnomon code loads separately. The offline build continues to cache all generated chunks. The main script fell from approximately 629 kB to 390 kB compressed; a large-bundle advisory remains.

## Reproduce

`npm test`, `npm run typecheck`, `npm run build`.

With a fresh Vite process on localhost:5173, run `python scripts/check_save_reliability.py`. It uses disposable saves and verifies exact ascent/descent reload snapshots, backup export/import with a photo, paused recovery and competing tabs. Do not edit app sources while running browser checks.

`npx tsx scripts/validate-accessible-routes.ts 1` writes a local report in `work/`. The argument is seeds per chapter/difficulty. The sampled run covered 45 systems, finding available optical channels and at least one feasible sampled rover round trip in each. Routes test 3000/500/50 km baselines at three start times using the actual solar charging planner. The 3000 km reference route failed in the five chapter-6 cases; a shorter baseline was feasible. Feasibility does not establish sufficient parallax precision or inference success.

For production offline checks, copy the completed build to `work/pwa-site/Stranded`, serve its parent at localhost:4173, and run `python scripts/check_offline.py`. This checks a closed-browser offline restart and waiting update with save, recovery copy and photo retention. Test assets and diagnostic output remain local in `work/`.

## Evidence and limits

443 unit tests in 76 files, TypeScript and production build pass. Desktop/touch presentation regression passed with zero JavaScript errors. Save browser checks passed for exact ascent/landing snapshots, backup export/import with a photo and two-tab write suppression. The production offline/update regression passed with 86 local files cached, no external assets, and retained save/recovery/photo data. Resource partition checks use 15 seed/difficulty cases and aligned hourly boundaries; they do not establish arbitrary time-step equivalence for every nonlinear process. Browser snapshot tests compare the last saved physical state exactly, not unsaved milliseconds before a process is terminated. Last-good recovery and main saves share a browser storage budget; downloaded backups protect against eviction or cleared site data.

The observing/rover audit is stronger than a synthetic bot win but is not a complete human-route certificate. Full inference schedules, required special events, every challenge combination, arbitrary queued local tool callbacks, adversarial imports and native mobile process termination still require further evidence. Existing chapter/tool browser scripts and the previous presentation/audio/story reports remain relevant; none establishes that every seed is enjoyable or educational.

A portfolio video remains a separate presentation deliverable. This evidence page and the previewed local diagnostic export are provided now. No player analytics service or account is required.
