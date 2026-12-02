# Visual direction and scientific image contract

User direction, clarified 2 December 2026: **detailed, attractive graphics without a cartoon look anywhere; scientifically correct observation and instrument graphics.** Players should be able to see what to do without being overwhelmed. The [first internal persona round](../reports/internal-playtest-round-01.md) identified the original flat crew/environment illustration as an acceptance gap. The [implementation follow-up](../reports/internal-playtest-followup.md) replaces those reported assets and records the remaining coverage limits.

## Overall appearance

Use a grounded expedition aesthetic: believable anatomy and equipment proportions, restrained color, directional light, material variation and depth. Metal, fabric, insulation, regolith, ice and glass should look different. Wear belongs at contacts, seams and exposed surfaces. Night should preserve readable equipment through plausible local lighting, not universal neon outlines. Detail should be strongest around the action and reduce with distance and screen size.

The current 2D/canvas architecture can support a substantial 2.5D material and lighting pass. This is a feasible starting point, not a declaration that adding textures alone will satisfy the brief. Judge the rendered result at native play size. Do not call the work complete while portraits, spacecraft, terrain or scenic rewards still read as cartoons.

## Scene acceptance criteria

| Area | Concrete direction | Acceptance evidence |
|---|---|---|
| Crew | Natural facial structure, skin/hair/fabric detail, consistent lighting and portrait crop. Vale: composed command presence; Ada: attentive clinical warmth; Tomas: practical engineering character; June: observant field scientist. Preserve each identity across dialogue, introductions and cabin. Mira remains an archived physical notebook. | Inspect all four at introduction size and small cabin size; identities remain distinguishable without exaggerated features or costume caricatures. |
| Kestrel / rover | Credible construction, heat-shield and engine/nozzle distinction, restrained windows, articulated suspension/legs, service details and material response. Decorative parts do not imply extra physics or controls. Use the same vehicle design in flight, camp, driving and photos. | Matching views across scenes, daylight/night, entry heat and scale changes. No toy silhouette, excessive bloom or misleading force/exhaust direction. |
| Terrain | Geological structure, irregular rock/ice/sediment surfaces, contact shadows, atmospheric depth and local landmarks consistent with the biome. Seeded detail must remain stable when revisited. | Day/night and revisits at multiple camera sizes; the navigable surface, terrain classification, collision profile and scientific horizon still agree. |
| Adventures / memories | A strong scene reward tied to what the player actually framed and earned. Preserve time, location, aim and scenario state. Detailed scenery should reward exploration and observation without becoming a new mandatory management layer. | Replay Vale's actual photograph and return to its saved memory. It should be an appealing keepsake and remain the same acquired event. |
| Interface | Clear hierarchy and restrained typography; instruments/scene are the focus. Replace inconsistent decorative emoji/icon treatment with a coherent technical icon family where suitable. Keep short immediate instructions and expandable depth. | Title preserves directly visible route options; each hands-on screen has a clear current action and no essential target under a panel. Inspect 320 px phone through desktop, both orientations and enlarged text. |

## Observations and instruments

An observation image is evidence. Its appearance must follow the same date, observer site, projection and geometry used by the measurement. A scientifically correct number alongside an inconsistent picture is a failure.

- **Scale and projection:** derive apparent diameters, separations, field boundaries, parallax shifts and reticle mapping from the displayed field and current canvas dimensions. Resize must not change the recorded angular value. Use explicit angular/physical units. A schematic can exaggerate sizes for legibility only when the distinction is clear and it does not supply an observational reading.
- **Illumination:** phase, bright-limb orientation, shadows and occultation/eclipse contacts follow the light source and observer geometry. Do not paint an always-full planet when it should be gibbous/crescent, make a dark body self-luminous, or retain stars through an opaque disk. Telescope displays and frozen paired exposures must agree about the captured event.
- **Resolution:** seeing, glare and pixel limits constrain what can be resolved. Texture quality may improve with rendering resolution; it must not imply that an unresolved object has measurable surface detail. Wire increment is not optical resolution or uncertainty. No wire/reticle snaps to an unknown true edge.
- **Atmosphere and horizon:** preserve skyline occlusion, daylight visibility, low-altitude/refraction behavior and weather restrictions. Do not add decorative ridges over the horizon used by a dip experiment or paint a clear sky while the tool says the field is obscured.
- **Time and site:** observation motion follows simulation time. Paused and frozen exposures must not rotate a planet merely because presentation seconds pass. Background stars remain a shared reference in paired images. Distinguish live view, replay and teaching model.
- **Uncertainty:** retain blur, edge judgement, calibration/shared errors and dated model limitations. Extra decorative precision, repeated revisions and attractive narrow error bars do not establish accuracy. A picture or success animation must not silently certify the unknown truth.
- **Mechanical/energy graphics:** pendulum length is pivot to bob center, a full cycle returns to the same endpoint, and forces/motion agree. Panel normal and sunlight direction agree with the power calculation; flows, tank states and electrical/chemical energy units agree with the current process. Do not illustrate a closed-loop energy gain.
- **Diagrams:** technical clarity is compatible with the no-cartoon direction. Use clean scientific plots and annotated technical drawings, with legend/viewpoint, units, scale/exaggeration and relevant assumptions. Do not make scientific labels harder to read to imitate photography.

Surface patterns on fictional planets are illustrative, not a terrain map to infer from. Their phase, silhouette, angular size, occlusion and resolving limits still carry scientific meaning. Do not invent identifiable continents or physical findings in narrative feedback solely because a decorative texture exists.

## Review and release gate

For each scene change, compare actual before/after renders at matching state and framing. Test a correct geometry case, an intentionally misleading/poor-observation case and the smallest usable layout. Perform a real action—place wires, mark parallax, time swings, steer, route energy or take the photograph—rather than only opening the screen.

Keep the visual/scientific review separate from playability and enjoyment. One detailed still does not demonstrate consistent art across the campaign; an automated pass does not establish human comfort; Apple-sized Chromium is not native Safari. Re-run unfamiliar-player tasks after the coordinated art pass, preserving the evidence and assistance used.

## Implemented follow-up

Shared naturalistic crew portraits, vehicle/building bodies and terrain materials now serve the reported camp, flight, driving, dialogue and adventure scenes. Vale’s recorded exposure and eclipse memories use procedural angular geometry; giant/blue phase imagery follows the actual observer and capture date. See [asset provenance and rendering limits](ART-ASSETS.md) and the [before/after evidence](../reports/internal-playtest-followup.md). These changes address the reported scenes; they do not certify every later environment, native Apple rendering or human aesthetic acceptance.

The [omission audit](../reports/playtest-omission-audit.md) also replaces the remaining flat parachute wedges with curved, shaded fabric panels and seams, while retaining chute/drag state and suspension anchors.
