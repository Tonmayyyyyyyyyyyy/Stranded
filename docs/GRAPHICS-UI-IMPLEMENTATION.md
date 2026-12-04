# Graphics and UI implementation — GFX-01–30

Decision: **all 30 recommendations agreed for implementation, 4 December 2026**, using the four-stage sequence. This register tracks implementation and evidence rather than treating agreement as completion. Baseline release: `5ec8f7c`.

The design is a naturalistic scientific expedition: believable places and hardware, faithful observations, precise technical diagrams, clear actions and personal crew memories. Difficulty, scientific equations, hidden-truth policy, manual measurement and safe save/pause behavior remain the existing contracts.

## Four-stage execution

1. Correct confirmed scene obstruction, solar illustration geometry, meaningful-text contrast and keyboard actions; bring school activities and crew work before reference/utility content.
2. Inspect a coordinated working sample: camp day/night, flight, an instrument and cabin, on desktop and phone; operate actual controls.
3. Apply shared lighting/material/typography/icon/state/layout rules across tools, flight, exploration, chapters, adventures and records.
4. Validate scientific/render invariants, active interactions, responsive layouts, performance, saves, photos and offline updates. Record device/subjective boundaries explicitly.

## Decision and implementation register

| Point | Agreed scope | Implementation/evidence status |
|---|---|---|
| GFX-01 | Distinct naturalistic scenes, optical evidence and technical diagrams; view provenance | Implemented — Shared `ViewLabel`, scientific task and observation strips identify live/held, model, forecast, recorded and reconstructed views; diagrams retain technical scales. |
| GFX-02 | Shared lighting/exposure/material contract | Implemented — `render/lighting.ts`, source-spectrum materials and actual site/time feeds serve camp, driving, flight and arrival; lighting tests preserve engine geometry. |
| GFX-03 | Consistent complete equipment family and attachment geometry | Implemented — Shared Kestrel struts/pads/shield, rover contacts, probe service rail and station hardware use coherent metal/material construction; existing identities retained. |
| GFX-04 | Stable geological depth/material/contact shadows; unchanged measurement horizons | Implemented — Bounded world-anchored relief, strata/material mapping and contact shading enrich the existing skyline; physical terrain and occlusion are unchanged. |
| GFX-05 | Technical icon family, typography, semantic colour and restrained emphasis | Implemented — Shared SVG `Icon`, restrained tokens, opaque HUD backgrounds, default meaningful-text contrast and consistent numeric/unit treatments. |
| GFX-06 | Stable scene, control, telemetry and caption regions | Implemented — Camera-safe scene rectangles, primary instruments, paused full data and caption reservation; active and enlarged-text flight checks. |
| GFX-07 | Visible title routes and landing-first opening | Implemented — All title routes stay visible, Start journey remains landing-first, optional training and direct chapter/mode access retained. |
| GFX-08 | Operating camp, contextual labels and full station access | Implemented — Real station lighting/state, selectable all/contextual/off annotations and complete station list preserve camp access. |
| GFX-09 | Activity-first Flight School, search and optional reference | Implemented — Flight School opens with an actual practice action, search and skill filters; reference/recognition material follows the library. |
| GFX-10 | Effect-based control language and actionable state feedback | Implemented — Phase-specific entry commands, stage-specific adventure actions, disabled-rule reasons and native unavailable switches match actual effects. |
| GFX-11 | Naturalistic pendulum/hill/gnomon construction with original geometry | Implemented — Timber/steel fixtures, clamps/bolts, physical bases and contact treatment; direct Release beside watch, hill/gnomon context and manual scales preserved. |
| GFX-12 | Shared physically driven sky/optics, phase/seeing/resolution checks | Implemented — Shared surface/cruise phase/PSF policy, restrained albedo, adaptive lunar backing and seeing convolution; frozen/resize/phase/poor-seeing checks. |
| GFX-13 | Precision controls, manual reticles, frame/site/date provenance | Implemented — Explicit active wires, true-pixel 4× loupe, manual A/B marking and blink with retained frame/site/date provenance; pointer/key/DPR regressions. |
| GFX-14 | Readable responsive charts and data/model/forecast distinctions | Implemented — Text-sized responsive chart axes, semantic line styles, excluded-point crosses, finite trail gaps, exact numerical tables and keyboard ranges. |
| GFX-15 | Visible competing orbital explanations and follow-up action | Implemented — Competing moon models lead with retained observations, distinct hypotheses and optional follow-up forecast; archive/manual/alias checks. |
| GFX-16 | Constellation worksheet plus named quantity list and dependency focus | Implemented — Original constellation plus searchable named quantity list and dependency focus; 744 node actions and16 view cases preserve evidence/model/reserve/time. |
| GFX-17 | Transfer/giant/fold planning hierarchy, scale and model limits | Implemented — Selected-route date/time/reserve summary, clear orbital frame/icon scale, stellar evidence cards and committed encounter diagram; no route solver change. |
| GFX-18 | Honest receiver/watch/capture/reconstruction states | Implemented — Actual receiver schedules/samples and kept-event strips; phase/aurora/meteor reconstructions and eclipse classifications labelled honestly. |
| GFX-19 | Camera-safe responsive flight composition and critical live values | Implemented — Responsive camera-safe flight, visible phase-critical values, optional paused full telemetry and explicit throttle/hold state; compact and large-text cases. |
| GFX-20 | Same-place flight/ground art, pressure-driven exhaust and touchdown staging | Implemented — Local launch reconstruction, shared vehicle construction, pressure-dependent deterministic plumes, actual arrival light and quieter touchdown staging. |
| GFX-21 | Terrain profile viewpoint, axes, exaggeration and uncertain discoveries | Implemented — South–north profile, elevation/distance units, computed exaggeration, material strips and honest measured/unknown resources; 320px disclosure. |
| GFX-22 | Rover/tow/contact/load/route/boundary feedback | Implemented — Ground-contact rocker geometry, hitch/load/anchor/deployment cues, actual landmarks and geological boundary warnings; existing motion/energy model. |
| GFX-23 | True solar orientation, extraction cutaways and real resource flows | Implemented — True panel-normal/star geometry with drag/keys, measured core/drill contact cutaway, real process flows and operable capped-order valve. |
| GFX-24 | Parameter-based chapter/adventure identity and actual earned exposures | Implemented — Scene identity follows actual system/site/time and supported world parameters; nine adventures share hardware with scenario/state-specific landmarks/payloads. |
| GFX-25 | People/current work first; naturalistic cabin and truthful crew states | Implemented — All-four crew roster and selected work precede utilities; naturalistic cabin and causal keepsakes, explicit cryo/watch/recorded states. |
| GFX-26 | Original evidence, interpretation and question; physical investigation | Implemented — Original artifact, interpretation and open question are separate; direct brush/registration/fit actions preserve evidence and keyboard equivalents. |
| GFX-27 | Purpose-based archive workspaces and Journal read/edit/export | Implemented — Five intent-based archive workspaces, search/return context and Journal Memories/Edit/Data/Export views; real photograph covers. |
| GFX-28 | Actual journey/crew memories at recognition and homecoming | Implemented — Actual arrival photograph, committed route and conditional repair/sample/crew memories precede optional debrief; original/explanatory art separated. |
| GFX-29 | Default contrast, touch comfort, keyboard, scaling, caption/motion access | Implemented — Default contrast/touch comfort, native keyboard mission controls, scaled charts, safe captions, reduced motion/flicker and preserved pause/save safeguards. |
| GFX-30 | Bounded memory/caches, stable captures, render cost and offline safety | Implemented — True bounded LRU/relief caches, explicit pure-view offscreen culling (never experiment or lesson callbacks), paused-resize invalidation, deterministic effects and scoped offline-safe art; measured lifecycle checks. |

## Scientific safeguards

Optical geometry is evidence. Render changes cannot alter recorded angles, dates, baselines, body masks, phase, optical resolution or uncertainty. A source texture cannot create a finding. Scenery never replaces the measured skyline or physical collision surface. Prediction and illustration labels do not excuse misleading measured pixels. Keep actual photographs, reconstructed thumbnails, teaching models and forecasts distinguishable.

The solar illustration uses the same panel-normal/star-angle relationship as the power model; decorative rotations must not teach a conflicting relationship. Scientific charts stay technical and readable rather than imitating photographic surfaces. Enlarged body markers and vertical terrain exaggeration require explicit scales.

## Validation record

Integration validation passed:503 unit tests in90 files, TypeScript/production build, targeted scientific/flight/surface/story/save checks, matched production captures and closed-browser offline/update verification. See [graphics/UI QA](../reports/graphics-ui-qa.md) for evidence, commands and the explicit platform/comfort boundaries. Chromium viewport emulation is not native iOS/iPadOS/Safari evidence; functional checks alone cannot establish sustained enjoyment or universal aesthetic acceptance.
