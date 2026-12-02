# Different players and sustained enjoyment

Date: 2026-11-30; opening/crew revision verified 2026-12-01. Covers ENG-01–ENG-05.

## Implemented experience

The title now has Start journey, Continue when applicable, directly visible play modes, and Access. Start journey opens chapter one through landing → camp → first discovery. Recorded crew introductions follow touchdown; optional cabin profiles remain available later. Campaign, direct Free Roam, Flight School and nine adventures remain reachable without completing the recommendation. No personality questionnaire or ability gate is introduced.

“Try an instrument · unscored practice” opens the actual pendulum in an isolated, unscored practice system. The previous expedition is held in the existing practice-return snapshot, including across reloads. In the main journey, the optional Cadet/Stargazer guide uses the real expedition instead: time, supplies, scoring and worksheet submission retain their normal rules. It does not create a practice-return snapshot or hide the campaign gauges. There are no supplied gravity/length/period answers. Tomas introduces measuring; June introduces prediction and reflection. Guidance follows a kept manual reading, a committed field forecast and an actual subsequent kept observation. Automatic counting is an equivalent optional input method; it does not supply a measurement. The first activity hides flight-readiness/fuel/life gauges, unrelated worksheet submission and the separate estimation exercise, while retaining the real ruler, release, stopwatch, log and conditions.

Instructions change only following the player's evidence/actions. After a saved reading or forecast, the next instruction is brought into view; a navigation button finds the ruler, trial or comparison. No elapsed-time interruption or boredom detector is added. Unrelated background Codex/crew notices are suppressed during the introduction; saved-reading feedback remains. A 1 kg weight comparison uses the player's first gravity result, explicitly retains mass and makes no independent accuracy claim. The length/period relationship is identified as a small-angle model at unchanged local gravity. Field forecasts compare recorded observations and award no campaign points. Repeat trials are available.

The optional “Your question, your route home” section links the current scientific goal, chapter idea and practical next choices. It appears within existing goal panels and the expedition menu, including for players who hide ordinary guidance. Formula-bearing explanations respect disabled formula help, Legend and the no-formula challenge. Tradeoffs describe repeated measurement, shared errors, climb time, observing conditions and baseline/charging considerations. Surface, camp and crew breaks are chosen by the player. Established automation, manual-flight policies, supplies and scoring remain in force.

Act cards now use the shared focus-trapped dialog, allow immediate Continue/Escape, and preserve the play phase when saving to title. The existing recap supplies return context. Practice offers a return to the preserved expedition, including after freely exploring the practice camp through the menu.

Optional experience notes are directly available on the title and in the expedition menu. Four optional prompts cover clarity, useful action, control comfort and interest in another question. Eleven interests describe today's activity, rather than assigning a permanent player type. Drafts live only in the mounted screen. Preview/download is explicit; notes are not uploaded and confer no reward. Existing optional local pacing reports remain distinct from subjective feedback. No streak, expiry, absence penalty, payment, notification or scheduled interruption is introduced.

## Reproduce

- `npm test`, `npm run typecheck`, `npm run build`.
- Start a fresh Vite process on localhost:5173 after source changes.
- `python scripts/check_engagement.py`: fresh desktop entry; two actual timed pendulum measurements; visible ruler marks; forecast/comparison; intermediate reload; original expedition restoration; optional notes preview/download; goal alternatives; touch entry and direct Free Roam at 390×744. Test counting uses the optional observed-cycle counter. Short automated timings establish the interaction path, not ideal technique or numerical accuracy.
- `python scripts/check_presentation.py`: direct title modes, nested dialogs, adventure controls, photographs, experiment time, mobile text/flight controls, chart keyboard access, workers and recap.
- `python scripts/check_opening_crew.py`: desktop, phone and tablet title → landing (existing assisted skip) → camp → recorded introductions → same-campaign instrument; persisted intro cursor, profiles and replay. See [opening/crew evidence](opening-crew-qa.md).
- `python scripts/check_story.py`: crew, repair, safe scene queues, saved cursor, artifact alignment and homecoming.
- Production offline/update check: copy `dist/` to disposable `work/pwa-site/Stranded`, serve its parent at localhost:4173 and run `python scripts/check_offline.py`.

Screenshots, synthetic saves and feedback stay in `work/`. Do not edit app sources during browser checks. Unit tests ensure that the new guidance follows kept manual evidence and real field comparisons, rather than supplied readings or hidden numerical answers.

## Verified functional run

- **473 tests in 82 files passed**, with TypeScript and the production build passing.
- The real first-discovery loop, intermediate reload, original expedition restoration, local notes download, route navigation and formula restrictions passed with zero JavaScript errors.
- Desktop and 390×744 touch entry passed; 130% text kept the guide within the phone width and its control-finding button operated. Free Roam and the preserved-expedition return remain accessible.
- The broader presentation regression and desktop/mobile crew-story regression passed. Production offline restart/update passed with 86 cached local files and retained save/recovery/photo data.
- The main-bundle advisory remains. Chromium touch emulation is not a native-device or participant study.

## Audience playtest protocol

These are intended human playtests, not completed participant studies. Offer the stated activity, observe without directing unless help is requested, then invite optional notes. Record whether the goal was understood and what support was used. Quiet watching, reading, leaving and choosing another activity are valid outcomes.

| Interest | Concrete activity to observe |
|---|---|
| Newcomer / younger learner | Make a reading, explain what was measured, predict a change and find the next action. |
| Curious explorer | Reach a chosen site, notice an observation and preserve a personal record. |
| Olympiad / expert | Choose an uncertainty-aware method and inspect a demanding setup's restrictions. |
| Relaxed stargazer | Enter Free Roam directly, compose a view and leave without score pressure. |
| Flight enthusiast | Complete a manual manoeuvre and explain the handling record. |
| Driving / logistics | Plan a workable route and energy reserve, then choose handling or delegation. |
| Story-focused | Follow a crew-owned task and identify a consequence of an action. |
| Completionist / builder | Keep a meaningful field record or appearance choice without repeating an activity for currency. |
| Social | Share a setup without spoilers and recognize conditions relevant to fair comparison. |
| Teacher / club | Reproduce a seed, inspect a method and export a usable observation record. |
| Returning / short session | Use the recap, name the saved question and complete one useful action. |

Check text enlargement, keyboard/touch, reduced motion and preferred motor controls with representative participants. Do not infer skill from age or infer boredom from idle time. Compare support needs and reported clarity/agency/comfort across interests. A short session or voluntary exit is not a failed playtest.

## Evidence limits

Functional checks establish that the offered flows work and preserve scientific/state boundaries. They do not establish universal enjoyment, a ten-minute first success for every person, a required 10–15-minute activity change, educational effectiveness, native-device comfort or retention improvement. The new experience must be tested with intended players before making those claims. Online boards, cooperative sessions and wall-clock notifications remain separate deferred proposals.

The 2026-12-02 [Antigravity repair pass](antigravity-repairs-qa.md) replaces floating dock/message overlap with reserved layout space, fixes nested lesson focus and stopwatch shortcuts, adds a complete station list and improves practice/Journal discovery. Fresh journeys default to Cadet while existing run preferences are retained.

The 2026-12-02 [external repair pass](external-repairs-qa.md) adds recovery-safe backup/checkpoint operations, live-policy transfer forecasts, reserved guide space, independent repeat gates and assistance/focus/keyboard corrections. Native-device and human-experience claims remain outside these synthetic checks.
