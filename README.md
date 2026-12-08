# Angry Cannons

**No birds. Just a cartoon cannon, real structural voxel physics, and nothing that's invincible.**

## What is this?

Angry Cannons is a 3D voxel artillery destruction game. You command a chunky Looney-Tunes cannon across a range of destructible fortresses, aiming pitch, yaw, and power to launch comical ordnance at practice archery bullseye targets perched on ledges, hanging beneath beams, or tucked deep inside bunkers.

Clear every bullseye target before your ammo queue runs dry to win the stage and earn up to three stars. Because every shot can undermine a whole structure, a single well-placed shell at the base of a tower can bring the entire fortress crashing down onto the targets inside.

## The idea in brief

Unlike arcade artillery games with indestructible floors or pre-scripted collapse animations, every voxel in Angry Cannons — including the earth beneath the fortress — has finite hit points, density, compressive load capacity, cantilever reach, and blast attenuation.

When you blow out a supporting column or crater the ground under a foundation, the simulation recomputes load paths in real time. Over-stressed beams snap, unsupported slabs detach and fall under gravity, and granular sand slumps into voids at a natural angle of repose.

## Why it's interesting

- **Nothing is invincible.** Sand avalanches into craters at ~45° repose and absorbs blast shockwaves; wood carries medium spans and splinters into chain collapses; concrete handles heavy compression but snaps under bending strain; steel deflects glancing blows yet yields to drills, anvils, and accumulated stress; even the earth craters under explosions, and TNT sets off chain reactions. Toggle the **Stress** heatmap at any time to inspect live load paths and cantilever strain across the fortress.
- **Six cartoon shells with mid-air specials.** Press **Space** (or click **SPECIAL**) while a shell is airborne to activate its ability:
  - **Iron Ball (`IRON`)** — classic heavy kinetic slug.
  - **Cluster Shot (`SPLIT`)** — splits mid-air into four spread mini-cannonballs.
  - **Cartoon Anvil (`ANVIL`)** — halts horizontal momentum and slams straight down to crush concrete roofs.
  - **Powder Keg (`BOOM`)** — manual or impact detonation with a wide, material-occluded shockwave.
  - **Bunker Drill (`DRILL`)** — high-velocity armor-piercing round that bores through steel and concrete.
  - **Rubber Boing (`BOING`)** — super-bouncy sphere that ricochets off walls into tucked-away alcoves.
- **Twelve campaign stages plus a 3D Voxel Worldbuilder.** Work through twelve deterministic stages spanning fortress, tower, bridge, and bunker archetypes — each verified for zero-shot structural stability before you fire. Press **B** (or click **Build**) to paint or erase materials with optional Z-symmetry, place bullseyes and cannons, undo/redo, tweak procedural generators, and playtest immediately with instant pre-shot restore.
- **Living colors and adaptive procedural audio.** Ten perceptual OKLab themes (including Looney-Tunes palettes) interpolate dynamically across level biomes, destruction combos, blast pulses, and last-shot tension, with a **Lock Theme** toggle whenever you want a steady palette. An adaptive D-minor soundtrack and material-specific procedural sound effects respond live to every shot, collapse, and airborne whistle.

## Who might enjoy this

- Fans of classic artillery and physics-destruction games looking for true 3D structural collapses instead of rigid, pre-scripted blocks.
- Tactical players who enjoy reading load paths on the Stress heatmap, spotting weak foundations, and timing mid-air shell abilities for high-efficiency clears.
- Builders and tinkerers who want to craft custom destructible fortresses, save them locally, or challenge friends with a single shareable link.

## Playing a game

Use the sliders in the bottom dock or keyboard shortcuts to dial in your shot, then fire and trigger mid-air specials at the right moment:

| Input | Action |
| :--- | :--- |
| `W`/`S` or `↑`/`↓` | Adjust cannon pitch |
| `A`/`D` or `←`/`→` | Adjust cannon yaw |
| `Q`/`E` | Decrease / increase cannon power |
| `Space` | Fire cannon / trigger mid-air special |
| `R` | Reset current level |
| `B` | Toggle 3D Voxel Worldbuilder |
| `M` | Toggle audio mute |
| Mouse drag / scroll | Orbit, pan, and zoom the 3D camera |

Your selected campaign stage, Stress heatmap toggle, theme lock, and custom Worldbuilder ranges (`#level=...`) are stored in the URL so any setup can be bookmarked or shared directly. Angry Cannons runs natively in your browser with zero installs.
