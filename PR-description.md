## The first 20 minutes, reworked

No game mechanics changed. Everything here is presentation, guidance, art, sound and text.

**Opening and landing**
- Cinematic 3D prologue: cold open, space, atmospheric entry and landing around the Kestrel model, with a score cue for each stage.
- One continuous move from entry to touchdown: shield drops away, the ship flips and lights its engine in the cloud, then a short automatic landing.
- Nose-thruster flames and a thruster sound on the deorbit burn, kept through entry. Mars-style dust storm over the landing.
- The 2D ship in flight and launch screens is now the same Kestrel.

**Story and crew**
- After landing, the crew talks through the plan while an animated Hohmann diagram plays, and the commander introduces the Sheet.
- The player is asked their name, then gets a short note from us with two choices: start the mission or take the crash course.
- Crew are now Toma Tabakova (commander), Saquibus Chariarius (engineer), Akeem Salifu (medic) and Freyr Hammer (geologist), with new portraits. Their cards lead with what each person does in the game.

**Guidance and UI**
- ECHO points new players to the Sheet, then back to camp for the first discovery. An amber glow marks the next step.
- An "i" button on every screen says who runs it, what it does and what to do next.
- Full-screen game view, a cleaner HUD, round camp buttons, a cleaner Observatory (identify button, ecliptic toggle) and a cleaner pause menu with Save & exit at the top.
- Reopening the game lands on the home page; Continue resumes.

**Flight School**
- Shorter text, done stamps, extras folded away; the landing drill is removed.
- A crash course for players new to astronomy: eight short animated pages covering the whole game.
- Tools offer a one-minute practice when a player seems stuck.

**Music**
- One theme, arranged per place: tense outdoors and in camp by day, uneasy at the pendulum, soothing under the night sky, calmer camp at night, building on the Sheet.

**Merge notes**
- Includes Mahir's 7 December commit (4f4412e). Its pendulum HUD fix, scripts and launch notes are kept as they were. For the homepage, camp and game layout, this branch's versions are kept because they replace the same parts further.
- `public/CNAME` and the Pages workflow match the upstream branch again, so stranded-astro.games keeps working after the merge.
- All 536 tests pass and the build is clean.
- Not yet checked on real devices: 3D smoothness, how the music and thruster sound feel, and the sideways-phone pendulum.
