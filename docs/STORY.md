# Stranded — story bible

This is the canon for the Kestrel campaign and the implementation contract for Section 10 of [GAME-REVIEW.md](GAME-REVIEW.md). Scripts live in [story.ts](../src/game/story.ts). Persistent relationships, duties, discoveries and scene progress live in [narrativeState.ts](../src/game/narrativeState.ts) and [narrative.ts](../src/game/narrative.ts).

## The agreed destination

Every successful campaign brings the Navigator, Ira Vale, Ada Okoye, Tomas Rhee and June Halverson home. Their relationships, watches, repaired objects, reports and responses reflect what the player did. There is no hidden perfect grade or morally preferred dialogue required for the authentic ending.

Mira Sato died at her last camp on Mars. The site, final journal and dated medical telemetry corroborate her death. The failure was carbon-dioxide removal without a working replacement scrubber. Oxygen remaining in a tank cannot remove exhaled CO₂. Her “two years” refers to the next low-energy opportunity in her surviving plan, not a universal interval to every possible Mars departure.

The first fold misfired when the controller accepted a stale calibration frame in an **automatic beacon handshake**. No lonely computer intentionally lured the Kestrel. ECHO inherits an earlier Halcyon navigation core. Its damaged memory and the beacon’s later archive are related records, not supernatural knowledge. ECHO acknowledges the harm, preserves the record and helps repair the process. Tomas isolates automatic frame adoption. The independently measured three-star origin remains the gate for the next jump.

## Narrative rules

1. The player performs the observations and first field procedures. Crew members interpret, check, prepare equipment and supervise repetitions. They cannot secretly measure a missing navigation value.
2. A scientific clue distinguishes observation, supported inference and open question. A disagreement can be worth retaining. Instrument context and error bars stay attached.
3. The speculative fold drive connects systems. Navigation within a system uses the existing physical simulation. Crew watch scheduling and cryo are fictional mission infrastructure; their provisioning stays within the established game budget.
4. Scenes wait for camp, the cabin, the Codex, a supported stellar-fix briefing, or a settled result. No scene or act card interrupts a measurement, driving, a launch countdown, burn, approach or touchdown. Optional discoveries stay as unread logs.
5. Skipping is valid. Acquired evidence and pages are retained before playback. Scene position survives reload. Quiet watches collect the same narrative without automatically opening scenes; coaching and difficulty remain separate settings.
6. Dialogue is warm, specific and economical. A short answer or silence can express agency. Nobody grades the player’s manners.
7. Mira is present through her artifacts and words. Her portrait slot is her notebook and stitched bird, never a living crew portrait.
8. A memory must have a saved cause. ECHO may recall an excluded reading, an actual review, a recorded rewind or a shared personal choice. It must not invent a previous failure or measurement.

## People and their work

| Character | Voice and visual identity | Gameplay responsibility | What home means |
|---|---|---|---|
| Navigator | Unseen and gender-neutral; optional call sign, “Navigator” remains valid | Observations, first procedures, route decisions, repair choice and interpretation | The player may choose a named sky, people waiting, or rest from keeping watch |
| Ira Vale | Concise and dry; silver hair, slate uniform, small command bars | Mission judgment, departure review, the return manifest, a distinct watch in every chapter | Her daughter and one ordinary sunrise |
| Ada Okoye | Precise but attentive; teal work clothes, glasses, medical mark | Pod diagnosis, independent supply review, uncertainty and flare exposure | The garden she planted with her brother |
| Tomas Rhee | Practical and tactile; copper work clothes, tools in the pocket | Instrument preparation, reference-frame isolation, route cost review, repeat plant and tow work | An unfinished boat that will move very slowly |
| June Halverson | Observant and curious; olive field clothes, headband and sample tag | Core samples, water fraction, cairn interpretation, environmental history, repeat sampled-deposit hauls | An ordinary Earth pebble |
| ECHO | Restrained, candid; a signal trace in the same portrait frame | Navigation arithmetic, explicit sensor checks, archive registration and evidence-linked memory | Delivering Mira’s originals and corrections together |
| Mira Sato | Wry, private, willing to cross out a cherished conclusion; paper, ink and a stitched bird | A relationship built through technical entries, personal leaves and correction leaves | The journey her reader can still complete |

Ada’s first watch follows the player’s first saved instrument reading. Tomas joins after instrument work, relay recovery, probe deployment or plant work. June joins after a radius reading, a core or a surface find. Later chapter entry supplies the corresponding established watch roster, including for legacy saves. Vale joins the middle act’s command watch. Characters without an available watch are identified as saved notes when an older scene is reread.

The crew are available on scheduled watches, with cryo between duties. These watches are already included in the campaign’s crew provisions. Waking a specialist does not silently multiply oxygen consumption or invent a second health timer.

## The connected trail

The first damaged recorder preserves “automatic exchange accepted” but loses its reference-frame field. The relay’s HALCYON marking establishes earlier visitors and its connector pattern connects to the Kestrel. The first cache introduces a repaired suit and a little stitched bird. Both technical craftsmanship and the bird recur on the service record and at Mira’s last camp.

The far surface recorder preserves the outgoing half of the exchange. Blue Dusk’s supplies and service slip corroborate the maintenance history. These are optional additions. The ordinary chain of beacon caches and the final stellar fix supply the essential reveal without requiring the long surface detour.

Mira’s entries are recovered out of recording order. Day 501 in Inward precedes Day 455 in the Kestrel’s Red Dwarf recovery order. The network retains packets from different visits. Every leaf labels **Mira’s recording day** separately from **the chapter in which the Kestrel recovers it**. Original mistakes remain visible; the player adds a separate interpretation.

## Nine chapters

| Chapter | Playable inquiry and its limit | Crew and emotional movement |
|---|---|---|
| First Light | Multiple telescope sightings and the coded reflector identify Halcyon hardware. An optional circular-orbit hypothesis uses measured gravity/radius and sight lines. Later sightings test its prediction; a good fit is not a unique orbit or a date. | Ada and Tomas establish watches. Vale asks to be shown morning on Earth. The cache adds the journal to the return manifest. |
| The Silent Planet | Probe work opens the associated deployment/ranging record. Intersect an altitude-loss envelope with a dated packet interval. Present decay alone is not an age measurement. | Tomas owns probe preparation. Ada separates the pod loop from cabin supplies. Vale keeps checking five names. |
| Thick Air | Brush the cairn scan and align its north tracing. Compare two dated station columns against the player’s real synchronized noon-shadow captures. Scratches alone do not provide radius. | June gives the material context. Her sample tray acquires labels after actual sampling. The crew gives their coffee an honest label too. |
| The Long Ellipse | Register two reference stars on a beacon scan, then fit three independent proper motions. The weighted epoch estimate retains registration uncertainty; it is not exactly forty years. | Ada offers a finite pod repair. Mira’s lost crewmate, Okafor, has a cup and an unfinished wish to record rain. |
| Inward | Align a periodic overlay against independent beacon receiver edges. Keep those timings separate from solar-camera planet transits. The packet’s coverage identifies the marked missed cycle and excludes shorter aliases. | Tomas separates the two channels. Vale asks what home means. June explains the deliberately out-of-order diary packets. |
| Red Dwarf | Compare Mira’s count/exposure with actual retained flare sessions and 90% Poisson risk intervals. Missing exposure is not quiet exposure. Both agreement and disagreement may be recorded. | Ada owns exposure risk. June explains the limits of a ridge’s shielding. Vale makes room for a quiet watch without promising a quiet star. |
| Slingshot | Propagate a dated reference orbit using the player’s fitted mass/scale and a measured sky orientation. Aim a telescope search field and compare the independent exposure with the predicted region. Approximation and phase uncertainty remain visible. | Tomas and Vale discuss actual reserves. The power coil and reference module are distinct components. Repair never creates unexplained delta-v. |
| Lost Among Stars | The existing uniquely supported three-star fix supplies an independent origin. It registers the two recorder frames and unlocks the causal reveal. No redundant numeric gate is added. | Tomas disables automatic frame adoption. Ada allows explanation without erasing harm. The Navigator can ask for an audit, an explanation or time. |
| Home | Brush the last-camp plate, preserve the medical record and fill a separate transfer column from the player’s own present estimates. The regular ending also preserves Mira’s fate if this optional close inspection is skipped. | Five people arrive. The original journal and annotations are delivered. The repaired pod, sample tray, home choice and actual fuel margin change the responses. |

The debris, plate and beacon-clock records are fictional Halcyon instrument artifacts with explicit units and assumptions. They do not supply hidden numerical answers to the navigation sheet. Flare comparisons use actual campaign observations. Relay and stage tests separate the player’s hypothesis from the observed rays/exposure.

## Choices that persist

- **Report style** changes Vale’s later review and ECHO’s personal recall. A full uncertainty explanation, a short plan or quiet company all retain the same evidence.
- **Home** changes the homecoming callback. The player is not forced to speak the old fixed “sky I can name” line.
- **Pod coupling** is a one-time repair from Chapter 4. A replaced seal uses two actual spare parts and supports longer command watches. A brace uses one part and keeps closer medical watches. Both update the cabin and later lines. Ada can continue monitoring while the player defers. Neither adds oxygen, fuel or a new arbitrary deadline.
- **Duty assignment** requires a qualified available crewmate and the player’s first procedure. Tomas supervises repeat plant work or an established tow; June supervises a sampled deposit. Actual orders retain the supervisor and completion records name them. The existing automatic controller remains available and all energy, time and material limits still apply.
- **Departure** records the route actually dispatched. Vale’s next watch can refer to it. An unflown preference is not treated as a memory.
- **ECHO’s reveal and arrival response** allow distinct replies without different rescue outcomes or a hidden relationship score.

Sequential successful campaign legs carry the crew’s state forward. A new independent expedition starts a new relationship state. Checkpoints restore current choices, repairs, costs and watches. The separate acquired/read archive survives, including failure evidence. Paid reviews retain their existing paid-use rules and never become free because a human signs them.

## Homecoming and setbacks

The successful final campaign shows home and the people aboard before the optional numerical debrief. The player can reread the final watch, choose their reply, use the existing arrival photograph view and then open the numerical report. Assisted arrivals receive the same genuine homecoming. Grounded and orbital/skipped-arrival wording differ.

Flyby retains the receding-cloud observation and Vale’s distinction between reaching and braking. A grounded abort refers to the departure’s limiting burn. A lost flight preserves the correction record and uses Mira’s words only if that page was acquired. Exhaustion leads to emergency cryo and a beacon with names and observations; rescue is uncertain, not guaranteed. The archive is written before a rewind or final debrief, without revealing hidden system truth early.

## Presentation and implementation

The cabin, story scenes and practical crew messages share illustrated vector portraits, restrained colors, responsive layouts and keyboard controls. Mira’s journal uses its own notebook illustration and reading texture. The cabin shelf shows the pod lights, open coil housing, return manifest and earned sample tray. Portraits remain identifiable by silhouette and accessories without relying on color alone.

Scene snapshots and line cursors are persisted. Safe-point checks cover story scenes and act cards. No global reuse of `vale1` remains. Optional archive pages are browsable in Logs; current evidence and the retained archive are separate views. ECHO does not cover the cabin or Codex with a coaching overlay.

Primary verification lives in [narrative.test.ts](../tests/narrative.test.ts), [check_story.py](../scripts/check_story.py) and the existing flight, relay, stellar-fix, verification and home-chapter checks. Changes to the story must preserve the physical gates and the distinction between a recorded fact, a model and a remembered choice.
