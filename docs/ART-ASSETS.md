# Expedition artwork

The three atlases in `src/assets/` were generated for this fictional game with the image-generation tool during the internal-playtest follow-up. They depict fictional people, equipment and materials; they are not photographs of real crew or scientific observation data. Each was inspected before integration. Original generated PNG files remain in the working environment's `generated_images/` directory. Runtime WebP files are lossless transcodes, verified to preserve visible pixels and alpha.

| Runtime asset | Dimensions | Bytes | Use |
|---|---|---:|---|
| `crew-atlas.webp` | 1024 × 1536 | 1,641,734 | Four consistent naturalistic crew portraits, Mira's notebook and ECHO's physical instrument display. |
| `equipment-atlas.webp` | 1263 × 1245, alpha | 945,644 | Kestrel hull, rover upper body, observatory and habitat. Legs, wheels, suspension, attitude, heat shield and thrust remain rendered from live state. |
| `terrain-atlas.webp` | 1254 × 1254 | 2,323,022 | Regolith, rock, sand and ice material. Clipped to the existing terrain, never used to change elevation, horizon occlusion, collision, traction or resource placement. |

Equipment/terrain tiles use an LRU cache bounded to 16 decoded 256/512 px tiles. Source atlases total 4,910,400 bytes. All three hashed production assets are included in the offline shell. Decorative adventure covers share the playable renderers and redraw at 1 fps rather than 60 fps.

The homecoming header `home-horizon.webp` was generated on 3 December 2026 as scenic art, then losslessly transcoded and checked for identical decoded RGB pixels. It is 2172 × 724 px, 1,306,998 bytes, SHA-256 `b0137d5e3dd987efdb7a579760dba70a5ad16e055c36991edeb149456d0ff1a4`. It depicts a plausible thin atmosphere, sunlit clouds and open ocean with one lighting direction and a starless daylight exposure. The visible caption identifies it as an illustration. It is not an actual photograph, geographical reconstruction, weather record or instrument exposure. The separate arrival camera renders the actual simulated landing site and time. The hashed scenic asset is included in the offline shell.

Scientific telescope images and adventure sky disks are procedural. Generated art supplies no apparent diameter, phase, parallax displacement, eclipse contact or measurement answer. Surface coloration on fictional planets is illustrative and static; the observing tools explain that it is not a recovered map or rotation clock.

The cabin interior `src/assets/cabin-interior.webp` was generated on 4 December 2026 as decorative environment artwork for the GFX-25 pass. It is 1536 × 1024 px and 1,541,694 bytes, SHA-256 `537549030613f756c19d3d42451f84ec063ee516cf65bceb5723df602c901811`. The lossless WebP transcode was checked for identical decoded RGB pixels against `/workspace/generated_images/exec-1727bbda-fec4-492a-bcdd-5d553afca727.png`. It contains no people, instrument observations or narrative clues. Crew status, tasks and acquired objects are separate state-driven UI; the illustration does not certify berth occupancy or discovered evidence. The hashed runtime asset is included by the offline build.

SHA-256:

- Crew: `c6cd34655d97c058c0089964069fecfcb765a339f19d564d50abbe4e5c01e5df`
- Equipment: `15f80fef9d84216de77c81d587c28998f66e71430f965d957eaa8f955167d2e5`
- Terrain: `360c342d05c83c9a437da77503d73ea806ecb4de02da2607226dd2748183db0f`

## Opening landing (17 December 2026)

`src/assets/ground/` holds tiling regolith and rock textures with normal maps for the 3D landing. They are cut from the terrain atlas above by `scripts/make_ground_textures.py`; no outside assets are used. The sky, haze, dust, rocks, mountains and the navigator figure are made in code (`src/render3d/landing*.ts`, `navigator.ts`).

The low sun in this scene is staged for the shot. It does not follow the star's real altitude at the landing site, and nothing in the scene is a measurement. The shadow in the doorway is the navigator: the four crew are in cryo at touchdown. It is an outline drawn in code (`landingDoor.ts`).

`src/assets/cabin/` holds the waking-cabin scene. `scripts/make_cabin_textures.py` makes the pod wall, its relief and the glass from `cabin-interior.webp`, and `crew-asleep.webp` from four paintings of the sleeping crew supplied by Tonmay (the paintings themselves are not in the repository; their faces are darkened in the runtime file). The metal and padding textures for the window side are cut from the same cabin painting.

The navigator in the first shot (`navigator.bin`) is sculpted in code by `scripts/make_navigator.py`: seated, seen from behind and against the light. It shows no face and is not one of the four crew.

The cabin, fold, planet, clouds, air, entry plasma and galaxy band in the opening are also made in code (`foldCabin.ts`, `spacePlanet.ts`, `PrologueScene3D.ts`). Stars and the Milky Way come from the system's own catalogue, so they match the sky the player later observes. The planet's relief and craters are illustrative.

## Camp ground (17 December 2026)

The ground, stones and hills in the camp view are worked out per pixel in `src/render/campGround.ts` from the same soil and rock textures as the landing (`src/assets/ground/`). The sunlight and shadows use the star's real direction at that moment. The skyline comes from the same ridge profiles as before, so the horizon has not moved. Stones, craters, tracks and gullies are decoration and are not measurement data. With low graphics quality, or without WebGL2, the camp uses the earlier plain ground.

The pendulum rig and solar array at camp are small 3D models in `src/render/fieldRig.ts`, drawn through the camp camera. The rig has the same timber A-frame as the pendulum instrument. The panels face the star at the elevation set in the power model, and both cast their own shadows. They are scenery: the instrument and the power model own every number.
