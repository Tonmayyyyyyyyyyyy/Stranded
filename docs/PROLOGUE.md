# Prologue rebuild: plan and script

December 2026. Covers the opening sequence in `src/ui/Prologue.tsx` (first arrival only; hops and destination landings keep the current flow until this one is done).

## What I can build well, and what I won't attempt

**Build, and expect it to look good**

- The Kestrel as a real 3D model (done: `tools/kestrel/build.py`, rebuilt from code).
- Space: a seeded planet sphere with surface detail, an atmosphere glow that scatters at the rim, the sun, and stars taken from the game's own star catalogue, so the sky in the prologue is the same sky the player measures later.
- Entry effects: shield glow that runs hottest at the stagnation point, a plasma sheath trailing behind, sparks, heat shimmer, camera shake.
- Camera work: letterbox bars, cuts between a chase camera and a "window" view, slow pushes, whip pans on impacts.
- Music and sound in the existing synth engine. The honest target is an electronic film score (low organ, pulses, drum hits, sub bass), not an orchestra. Synths do that well; fake strings sound cheap, so I won't use them.
- Cockpit instruments as a clean overlay styled like real displays, plus four crew pod heartbeats.
- Pacing, dialogue, and the UI cleanup.

**Build carefully**

- The 3D descent. The landing physics is a 2D side view and must not change, so the 3D terrain is extruded from the same height profile and checked against it. The landing site and collision must not drift.

**Won't attempt**

- People. The crew stay asleep in cryo for the whole prologue (that is also canon: their watches start after the first measurement). We see their pods, not their faces.
- A modelled 3D cockpit interior. The "window" view is a dark frame with window edges and the instruments; it sells the idea without a half-finished interior.

**Phones and old laptops** fall back to the current 2D renderer. Three.js is loaded only for the prologue.

## Story constraints this script follows

- The crew are in cryo. Only ECHO and the Navigator are awake. The Navigator never speaks; the player's inputs are their voice.
- The fold misfire comes from an automatic beacon handshake that accepted a stale calibration frame. The prologue only shows the log line. ECHO doesn't explain it yet.
- No act card interrupts a burn, approach or touchdown. The title card plays before the player has control; "Day 1" plays after touchdown has settled.
- The one choice (power during blackout) changes how entry plays and is saved as a shared choice. It does not touch the oxygen, food or fuel budgets.

## Target length

About 3½ minutes for a first-time player, down from 6–10. Every stage ends as soon as its tension is spent.

| | Beat | Player does | Time |
|---|---|---|---|
| 0 | Cold open | nothing (skippable) | 0:00–0:25 |
| 1 | Tumble | nothing, then controls appear | 0:25–0:33 |
| 2 | Stabilize | stops the spin | 0:33–0:50 |
| 3 | Deorbit | aligns and burns, then time-lapse | 0:50–1:15 |
| 4 | Entry | holds the corridor, makes one choice | 1:15–2:15 |
| 5 | Shield and chute | deploys the chute | 2:15–2:40 |
| 6 | Final descent | picks a site, flies the burn | 2:40–3:25 |
| 7 | Aftermath | nothing | 3:25–3:45 |

## Script

Format: **PICTURE** / **SOUND** / *ECHO lines*. ECHO's voice is restrained and exact. Short sentences, no jokes, no exclamation marks except when something is breaking.

### 0. Cold open (no control, skip button only)

**PICTURE.** Black, with letterbox bars. A line of telemetry types itself at the bottom: `FOLD TRANSIT · T+00:41:12 · CRYO 4/4 · NAV: ECHO`. Fade up on the window view: the fold tunnel, long pale streaks sliding past, very slow. The four pod heartbeats sit in the lower corner, slow and even.

**SOUND.** Ship hum. A single low organ note, barely there.

*ECHO: Fold exit in twenty seconds. Nothing for you to do, Navigator.*

**PICTURE.** The log adds a line, in the same calm type as the others: `BEACON HANDSHAKE · AUTOMATIC FRAME ACCEPTED`. Nothing happens for two seconds. Hold on it.

*ECHO: …That isn't our frame.*

**PICTURE.** Hard white flash. Cut to the exterior: the Kestrel thrown out of the fold, tumbling end over end, a huge planet filling the lower half of the frame. A hull panel tears away and spins past the camera.

**SOUND.** The hum cuts out completely for the flash. Then everything at once: a deep impact, metal shriek, alarm tones, the pod heartbeats jumping.

**PICTURE.** On the next drum hit, black frame, title: **STRANDED**. Two seconds. Cut back to the tumble.

### 1. Tumble

**PICTURE.** Window view, the planet wheeling through the glass. Instruments flicker on one by one. Spin rate climbing. One heartbeat is faster than the others.

**SOUND.** Alarm settles into a repeating tone. Low rumble.

*ECHO: Attitude control is down. Restarting it. Hold on.*

After about 6 seconds the rotate controls fade in. Letterbox bars slide away.

### 2. Stabilize

*ECHO: Thrusters back. Push against the spin. Small taps.*

If the player pushes the wrong way:

*ECHO: Other way. You're adding to it.*

If nothing happens for 12 seconds, ECHO helps damp the spin (the current wait is 45 seconds; far too long).

*ECHO: I'll take some of it. Keep going.*

When the spin is near zero:

**PICTURE.** The planet slides into the window and stops. Silence for a beat: the alarm stops, only the hum.

*ECHO: Holding.*

*ECHO: No beacon. No star I recognise.*

*ECHO: We're falling toward that planet whatever we do. Better we choose where.*

### 3. Deorbit

**PICTURE.** Chase camera, low behind the ship, planet curving below. A green burn marker on the instruments.

*ECHO: Nose to the green marker, then hold the burn.*

While burning: low camera shake, the nose thrusters firing in short bright pulses, the pulse in the music speeding up.

*ECHO: Burn complete.*

**PICTURE.** Camera pulls far back. The orbit line bends down into the atmosphere. Time-lapse at speed; the terminator slides across the planet.

*ECHO: Eleven minutes to the air.*

### 4. Entry

**PICTURE.** The first faint pink glow under the shield. Buffeting starts. Chase camera from the side: the plasma sheath builds into a long orange tail. The window view goes orange-white at the edges.

**SOUND.** Drums enter. Roar builds under them.

*ECHO: Keep us in the corridor. Too steep and we burn. Too shallow and we bounce off.*

Corridor corrections only, fewer and bigger than now. Short ECHO calls when needed:

*ECHO: Too steep.* / *ECHO: Shallow. Nose down.*

**PICTURE.** Radio blackout. Static over the instruments; some readouts drop to dashes.

*ECHO: Blackout. Ninety seconds.*

**The choice.** Eight seconds, the ship still shaking:

*ECHO: The power bus is failing. I can keep the pod heaters running or my flight computer. Not both.*

- **Keep the computer.** ECHO holds the corridor with you; entry is assisted. The pod temperatures dip on screen for the rest of entry. Saved as a shared choice; Ada can mention it at her first watch ("You kept the computer. I'd have done the same. My feet are still cold.").
- **Keep the pods warm.** Corridor is fully manual and the shaking is worse. Heartbeats stay even. Saved as a shared choice; ECHO can mention it later.
- No answer in eight seconds: ECHO keeps the computer and says so.

*ECHO (either): Done.*

**PICTURE.** A bang. Through the window, a glowing panel tears free and tumbles away into the tail.

*ECHO: Antenna fairing. We can live without it.*

**SOUND.** The static thins out. The roar fades. Music drops to one held note.

*ECHO: Out of blackout. Still here.*

### 5. Shield and chute

**PICTURE.** A sharp bang; exterior shot from below as the heat shield falls away, still glowing, spinning down into the haze. The landing legs' bays are visible on the skirt now.

*ECHO: Shield away. Chute when the pressure's in the green.*

Player deploys the chute. Chute crack, a hard lurch, the camera snaps, then everything slows.

*ECHO: Chute's good.*

If the chute tears, ECHO says it plainly:

*ECHO: Chute's gone. Engine only. Start braking early.*

### 6. Final descent

**PICTURE.** The high part of the descent runs at time-lapse automatically; it slows to normal at about 1,500 m. The terrain comes up in 3D, lit by a low unknown sun. The landing scan picks out sites as it does now.

*ECHO: Pick somewhere flat.*

Then the burn. Short calls only:

*ECHO: Slow down.* / *ECHO: Upright.* / *ECHO: Under four metres a second.*

**SOUND.** Music builds. Then, about two seconds before touchdown, it cuts out completely. Only the engine and the wind.

**PICTURE.** Touchdown. Dust blows out and swallows the camera. Engine cut.

### 7. Aftermath

**PICTURE.** Hold on dust. It settles slowly and the window view clears: a horizon nobody has seen, a strange sun low in the sky. The four heartbeats, slowing.

**SOUND.** Wind. Hull ticking as it cools. Nothing else for three seconds.

*ECHO: Four heartbeats. All steady.*

Pause.

*ECHO: Navigator. I don't know where we are.*

**PICTURE.** Card, small and quiet: **DAY 1**. The low organ note comes back, very softly, and the game hands over to camp.

### Failure and rescue

Keep the current rule (ECHO takes over, the run continues as assisted). The lines get shorter:

*ECHO: I have it.* … *ECHO: We're down. The legs took a hit.*

## Music cues

| Cue | Where | What it is |
|---|---|---|
| Transit | cold open | one low organ note, slow pad |
| Impact | flash, title | silence, then a sub hit and a metallic drum hit on the title |
| Tumble | 1–2 | detuned pulse, alarm tone in key |
| Resolve | stabilized | everything drops to the pad |
| Burn | 3 | eighth-note pulse rising with thrust |
| Entry | 4 | drums, distorted bass, rising organ chords |
| Blackout | 4 | the same with static filtered over it |
| Chute | 5 | drop to one held note |
| Descent | 6 | rebuild with drums, then a hard cut 2 s before touchdown |
| Day 1 | 7 | the opening organ note, softer |

## Build order

1. Pacing, dialogue and UI cleanup in the current 2D renderer. Makes it feel better straight away and gives the timing the 3D work has to match.
2. Music cues and sound design.
3. The power choice and its saved record.
4. 3D space scene: planet, atmosphere, stars, the Kestrel, the cold open.
5. 3D entry effects and the shield separation.
6. 3D descent terrain, with an automated check that it matches the physics profile.
7. Low-end fallback, then play-through on phone and laptop.

## Waking cabin (on trial, 17 December 2026)

Add `?opening=new` to the address to play it. It replaces beats 1 to 3 (tumble, stabilize, deorbit); everything from entry on is unchanged. Without the flag the opening is the same as before.

| Beat | Player does |
|---|---|
| The dark | nothing: planet light crosses the four pods, and pod 1's lamp turns red |
| Restart | holds the handle until ECHO comes back |
| Be my eyes | calls each time the planet fills the window (three calls, two turns) |
| Stopped | nothing: ECHO fires the jets using the player's timing |
| Burn | nothing: the ship from outside, ECHO flying |

ECHO takes the turn time as (last call − first call) / 2. A steady reaction delay cancels, so calling late every time still gives the right spin; uneven calls leave a little spin, which ECHO then corrects. It is the same idea as timing a pendulum over several swings. A missed pass restarts the count. Nothing can fail, and the scene finishes by itself if nobody plays. Rules are in `src/game/wakeCabin.ts`.

The crew are seen asleep behind misted glass with their faces in shadow, which replaces the "their pods, not their faces" rule above for this scene.
