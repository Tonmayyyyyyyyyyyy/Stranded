# Playtest omission audit

3 December 2026 (Asia/Dhaka). Checked against release `d8c1b11`.

## Scope

Rechecked all six internal session action logs/handoffs, the newcomer’s notes, the interruption snapshots and all 85 screenshots in six overview sheets, with focused views where needed. Cross-checked the readable external master/worker reports and the Antigravity worker reports against their disposition registers. All **66 external issue IDs and 87 Antigravity register entries** remain accounted for; no numbered finding mentioned in those worker reports lacks a register entry. This verifies tracking, not that all 153 entries are distinct bugs or were independently reproduced on the current build. The earlier unreadable external binary evidence and native-device gaps remain unchanged.

The first follow-up missed details outside its numbered-finding summary. The three corrections below are concrete; the other concerns remain hypotheses with explicit status.

| ID | Omission and source | Resolution |
|---|---|---|
| ART-04 | Internal desktop newcomer `notes.txt` calls both clouds **and the orange/white parachute** schematic/cartoonish. The first art pass revised clouds, not the canopy. | Curved panels now converge at the canopy apex, with fabric shading, seams and a scalloped hem instead of flat radial wedges. The renderer stops depicting an inflated suspended canopy after touchdown. Suspension anchors, drag and chute state are unchanged. [Revised view](evidence/internal-playtest-round-01/canopy-1440-audit.png). This addresses the omitted rendering detail, not whole-game aesthetic acceptance. |
| INT-07 | External tester A19 narrative hypothesis: the player is told to compare timed bearings, but only lines are shown. Source inspection also found no acquisition timestamp in saved bearings. The first follow-up’s landmark key did not address this. | Expandable **Recorded bearings** log shows each station, physical exercise time, receiver-entered direction and position. Directions use 0° north / 90° east. A successful lock now retains its acquisition time. Legacy saves show **Not recorded**; no date or true source position is invented. [Phone log](evidence/internal-playtest-round-01/bearings-390-audit.png). |
| DOC-01 | Internal touch action log explicitly uses **Select it for me** during the night-sky attempt, omitted from the summary’s assistance description. | Summary corrected: 8/8 goals with target-selection assistance, Finish still pending. Existing game code already flags that helper as assisted. No independent planet-identification or completed exercise is claimed. |

## Narrative concerns retained for testing

- **Ice braking anticipation** — External tester A19 worried that players would underestimate stopping distance before gates. Low traction and braking are deliberate, and the brief already advises slow entry. The shared keyboard/focus fixes address accidental failure to brake, but no unfamiliar-player evidence establishes that the remaining coaching is sufficient. **Open usability hypothesis**, not an omitted confirmed physics defect. Check an actual unfamiliar player’s first crossing before altering traction or adding another readout.
- **Short twilight sighting windows** — External tester A04 described overshooting the year tracker’s observing interval using coarse warp steps. The existing observing/planning/auto-log tools do not by themselves prove that a newcomer discovers the right workflow. **Open usability hypothesis**. Reassess actual acquisition with manual and automated logging; no fake observation or automatic completion was added.

Other narrative concerns map to existing fixes: fresh pendulum releases versus revisions, optional observed swing counting, target centering, coarse-pointer targets, retained guide instructions, checkpoint recovery/confirmation, backup discovery, keyboard focus, assistance labels and completion-versus-mastery wording. A19’s orbital simplification concern is already addressed by the current planar Hill dynamics and analytic-coast regression; it does not require undoing the model based on an old-build observation.

Three external entries explicitly remain **not reproduced**, not “fixed”: External report `CC-A25-009` (Access Escape), Antigravity `STR-A10-003` (native slider drag) and `STR-A14-003` (Free Roam replacement with a school exercise). Existing reports record successful representative paths and the missing original device/harness evidence.

## Verification of these corrections

- **476 tests / 84 files pass**, including acquisition times tied to the actual moving-source lock, save retention and legacy untimed records. The lock integrates in 0.025 s steps; the test accounts for that threshold resolution rather than assuming exact floating-point arrival at 2.000 s.
- Production TypeScript/build passes. Existing large-bundle advisory remains.
- `scripts/check_playtest_omissions.py` exercises legacy/new bearing display, normalized direction, saved date after reload and layouts at 1440, 390 and 320 px. It opens a real practice flight and checks the revised open-canopy view at desktop/phone with idle throttle. No page errors or horizontal overflow captured. These are explicit engineering fixtures, not earned-progress or landing-completion evidence.
- Rendered desktop canopy and phone/small-phone bearing logs were visually inspected. No new physics parameter, campaign reward, mandatory UI panel or save-version reset was introduced.

Full-campaign completion, native Safari/physical devices, unfamiliar-player comprehension, ice braking and twilight pacing remain evidence gaps. They were not established by the earlier passing automated suite and are not declared resolved here.
