# Angry Cannons

_No birds. Just a cartoon cannon, real structural voxel physics, and nothing that's invincible._

## What Is This?

**Angry Cannons** is a static-site 3D voxel artillery game built with plain HTML5, native ES6 modules, and Three.js (zero runtime bundler dependencies). You command a chunky, non-era-specific Looney-Tunes cannon firing comical ordnance at practice archery bullseye targets perched on, hanging beneath, and hidden inside destructible voxel fortresses.

## Core Features

### Structural Voxel Physics — Nothing Is Invincible
Every voxel in the 3D world — including the ground — has finite HP, density, compressive load capacity, cantilever reach, and blast attenuation:
- **Sand:** Granular cellular automata that slumps and avalanches into voids at ~45° repose while absorbing blast shockwaves.
- **Wood:** Light, elastic framing that holds medium spans and splinters violently to trigger dramatic chain collapses.
- **Concrete:** High compressive strength, brittle under bending/cantilever loads, and heavy enough to crush targets and timber beneath it when slabs detach.
- **Steel:** High cantilever reach and glancing ricochets, yet still yields under accumulated strain and cracks under Drill shells, Cartoon Anvils, or repeated hits.
- **Earth & TNT:** Destructible foundations that crater under blasts, plus explosive TNT voxels for chain reactions.

Toggle the **Stress** heatmap at any time to inspect live load-path and cantilever strain across the fortress.

### Cartoon Ordnance & Powerups
Press **Space** (or click **SPECIAL**) while a shell is airborne to activate its mid-air ability:
- **Iron Ball (`IRON`):** Classic heavy kinetic slug.
- **Cluster Shot (`SPLIT`):** Splits mid-air into 4 spread mini-cannonballs.
- **Cartoon Anvil (`ANVIL`):** Halts horizontal momentum and slams straight down to crush concrete roofs.
- **Powder Keg (`BOOM`):** Manual or impact detonation with a wide, material-occluded shockwave.
- **Bunker Drill (`DRILL`):** High-velocity armor-piercing round that bores through steel and concrete.
- **Rubber Boing (`BOING`):** Super-bouncy sphere that ricochets off walls into tucked-away alcoves.

### 12-Level Campaign, Programmatic Generators & Shareable Worldbuilder
- **Campaign:** 12 deterministic stages generated across four pluggable architectural archetypes (`fortress`, `tower`, `bridge`, `bunker`), all verified by CLI for zero-shot structural stability before you fire.
- **3D Voxel Worldbuilder (`B` or `Build`):** Paint or erase materials, toggle Z-symmetry, place bullseye targets and the cannon, undo/redo, preview structural stress, and playtest immediately with instant pre-shot snapshot restore.
- **Zero-Backend Sharing:** Click **Share** (or **Copy Share Link**) to encode any custom or generated level into a `#level=...` URL hash, export/import JSON files, or save to your local browser library.

### Living ThemeCAD Colors & Adaptive Tartlet Audio
- **ThemeCAD Chromatic Graph:** 8 Canonical Core Cognotik themes + 2 Looney-Tunes signature themes (`canyonPop`, `acmeCarnival`) solved in perceptual OKLab space, dynamically interpolating across level biomes, destruction combos, blast pulses, and last-shot tension (with a **Lock Theme** toggle and `cognotik:theme` site-wide sync).
- **Tartlet Procedural Audio:** Zero-asset adaptive D-minor soundtrack (`cutoff`, `energy`, `space`, `tension`) paired with voice-budgeted procedural SFX — including material-specific impacts, structural collapse rumbles, scale-quantized bullseye chimes, and a sustained Looney-Tunes projectile whistle.

## Controls

| Input | Action |
| :--- | :--- |
| `W`/`S` or `↑`/`↓` | Adjust cannon pitch |
| `A`/`D` or `←`/`→` | Adjust cannon yaw |
| `Q`/`E` | Decrease / increase cannon power |
| `Space` | Fire cannon / trigger mid-air powerup |
| `R` | Reset current level |
| `B` | Toggle 3D Voxel Worldbuilder |
| `M` | Toggle audio mute |
| Mouse drag / scroll | Orbit, pan, and zoom 3D camera |

## Local Development & Verification

```bash
cd games/angry-cannons
npm start          # Serve statically in your browser
npm test           # Run headless physics, RLE/hash, and generator unit tests
npm run levels:check   # Validate all 12 campaign levels for schema & zero-shot stability
npm run solve:theme    # Solve ThemeCAD OKLab palettes strictly (unmetCount === 0)
npm run solve:paths    # Regenerate ThemeCAD OKLab interpolation keyframes
npm run check:audio    # Validate audio/soundtrack.tartlet with check & sanity
```
