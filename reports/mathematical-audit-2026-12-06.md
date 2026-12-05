# Mathematical audit — 6 December 2026

This audit follows the six external findings. It checks the implementation and
its mathematical contracts, with independent analytic references, numerical
invariants, generated-system sweeps and targeted UI flows. It is not a proof
that every possible calculation is correct, or a human campaign playtest.

## Confirmed defects fixed

| ID | Finding and independent evidence | Change |
| --- | --- | --- |
| MATH-01 | Near-180° Lambert transfers rotated the interpolation endpoints with the wrong sign. On a normalized 1→1.5-radius transfer at π ± 0.0015 radians, propagation missed by about 0.0045 distance units. Linear interpolation also retained an endpoint error at exactly π. | Corrected the endpoint rotations, then refined the starting velocity against the actual endpoint using Kepler propagation. Both the departure and arrival velocities now belong to the same closed trajectory. The same cases close within about 3×10⁻¹³ distance units; exact-opposition error is about 1.6×10⁻¹². This is a solver error independent of the missing c37 run. |
| MATH-02 | Universal-variable propagation used an unguarded Newton iteration and accepted its last iterate after 100 steps. Fast hyperbolic states produced wrong energies, enormous reverse-time errors or NaNs. A 180-state initial sweep found 29 failures. | Bracketed the monotone Kepler root and safeguarded Newton steps with bisection. Hyperbolic initial estimates use a logarithmic scale. Analytic elliptic/hyperbolic anomaly tests, positive/negative time, energy and reversibility checks cover the corrected solver. |
| MATH-03 | The telescope used spherical angular diameter, 2 asin(R/d), while the worksheet, micrometer interpretation and size lesson inverted a flat disk with d tan(α/2). | Use R = d sin(α/2), its matching derivatives, and the same spherical reference diameter for scoring. Updated the worksheet explanation and lesson equation. The lesson’s sightlines now touch the depicted sphere tangentially; they no longer end at the top/bottom of its central plane. The correction is small at real game angles, but matters to scientific consistency. |
| MATH-04 | A powered giant flyby clamped the outgoing periapsis speed above escape speed after a braking burn. This could create uncharged energy when the physical result should be capture by the giant. | A bound post-burn state has no outgoing hyperbolic leg. The simulator ends that onward route and the map does not draw a fictitious second leg. A μ=1, rₚ=1 energy test verifies that excessive braking binds the craft; an unpowered encounter preserves excess speed. |
| MATH-05 | Ascent’s parking-orbit check accepted a high-periapsis unbound trajectory. Another outward escape could remain in the ascent loop rather than being recognized as an escape. | Require a finite apoapsis for parking orbit. Detect outward positive-energy ascent separately, label it **Escape energy reached**, and hand its actual state/fuel to departure review. A standard departure cannot replace an already-flown escape. Practice does not credit this as a completed parking-orbit exercise. The completion copy distinguishes the optional standard-departure penalty cap from full actual fuel charged on the flown route. |
| MATH-06 | Period fitting scanned within the requested bounds, then refined outside them: the sine fit extended one grid cell beyond the limits and the changing-envelope fit extended ±10% without clamping. | Both refinements remain within the requested physical period interval. A signal just below the lower boundary tests that refinement does not escape it. |
| MATH-07 | Constant observations could produce a nominal sine period despite no identifiable oscillation, with undefined period uncertainty. Malformed or nonchronological datasets also reached the solver. | Return no sine fit for constant, mismatched, nonfinite or nonchronological input; keep the observations available to the calling UI. |
| MATH-08 | The disagreement statistic returned 0/0 for identical exact estimates, and squaring very large uncertainties could overflow to infinity and falsely erase disagreement. | Identical estimates give zero disagreement; unequal exact estimates remain infinitely discrepant. Combined uncertainty uses overflow-resistant `hypot`. |

## Coverage and checks

| Area | Reviewed paths and evidence |
| --- | --- |
| Orbits/navigation | Universal propagation, Lambert solving, Hohmann/reference Solar System transfers, departure energy, powered/unpowered flybys, optical-navigation fitting, modeled vs flown coasts, arrival-route energy and fuel ledgers. Independent analytic conic equations and physical invariants supplement round-trip tests. |
| Measurement/units | Pendulum period and timing interpretation, horizon dip/refraction, shadow geometry, parallax baseline and camera coordinates, angular diameter/radius/uncertainty, yearly drift/unwrapping, moon periods/viewing correction, probe energy and stellar parallax. Existing reference/measurement suites remain relevant; this audit adds the sphere and fit-boundary regressions. |
| Resources/surface | Water splitting and recombination, liquid-water fuel-cell heat, Mars oxygen and methane stoichiometry, rocket mass/Δv conversions, rover traction/work/braking, harvesting/plant stores and time partitions. Independent mass and rocket-equation checks supplement the existing end-to-end economy/surface suites. |
| Time/scoring | Mission vs local solar clocks, event ordering, cruise/arrival supply debit, actual vs estimated fuel, shared-input uncertainty propagation, log scoring and disagreement. Existing tests cover saved-state and partition boundaries. |
| Scientific presentation | Instrument vs forecast labels, scalar angular units, tangent geometry in the size lesson, parked vs unbound flight states, preservation of actual fuel on the escape handoff. Three responsive Chromium UI flows exercise the new behavior. |

`npx tsx scripts/audit_math.ts 20` spans **900 generated systems**: twenty
seeds, five difficulties and all nine chapters. It checks 900 known-value
chains, 2,700 spherical-diameter inversions, 2,700 horizontal-frame round trips,
80 independently reconstructed transfer endpoints, 30 entry-route energies,
200 resource/rocket-equation cases and 600 additional Lambert arcs.
Known-value chain recovery is a consistency check, not independent evidence
by itself. Independent conic, tangent-triangle, energy and Solar System
reference tests are kept separately in the test suite.

`tests/mathAudit.test.ts` and `scripts/check_math_audit.py` retain the new
regressions. Browser checks use isolated profiles at 1440×900, 390×844 and
844×390. The ascent state is an engineering fixture; the handoff and displayed
fuel are exercised through the real UI. It does not claim a full manual ascent.
Numerical logs and captures are under `work/math-audit/`.

The full suite passes **535 tests across 94 files** and the production build
succeeds. The previous six-finding external UI regression also passes at desktop,
phone, enlarged-text phone and landscape sizes after these numerical changes.

## Scientific/model limits retained

- Orbits remain coplanar, with patched-conic encounters and idealized
  atmospheres/constant-acceleration controls. Small-angle parallax and local
  changing-envelope moon fits remain approximations with their stated guards.
- First-order error propagation assumes independent primary inputs. Shared
  calibration errors, multimodal aliases and nonlinear uncertainty are not
  made into calibrated confidence claims. Long gaps can hide whole angular
  turns; no direction-only fit can infer that missing cycle count uniquely.
- Guided transfer quotes can report negative feasibility margins for a plan
  requiring more fuel than available. Such a quote is not a record of a manual
  actuator delivering negative fuel or unlimited thrust. Giant-assist guidance
  still uses its documented automatic encounter model.
- Archived records are retained; this audit does not rewrite old outcomes.
  Recomputed estimates and future integrations use the corrected calculations.
- The original c37 expedition remains unavailable. These defects are reproduced
  independently; none is presented as the verified cause of that exact run.
- Responsive Chromium checks do not establish native iOS/Facebook-browser
  compatibility, player enjoyment or an absence of all remaining defects.
