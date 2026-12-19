# Angry Cannons

[![CI](https://github.com/Simiacryptus/angry-cannons/actions/workflows/ci.yml/badge.svg)](https://github.com/Simiacryptus/angry-cannons/actions/workflows/ci.yml)
[![Play on GitHub Pages](https://img.shields.io/badge/Play-GitHub%20Pages-brightgreen)](https://Simiacryptus.github.io/angry-cannons/)
[![Cognotik Games](https://img.shields.io/badge/Arcade-Cognotik%20Games-blue)](https://games.cognotik.com/games/angry-cannons/)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache--2.0-yellow.svg)](LICENSE)

> **Aim a cartoon cannon at destructible 3D voxel fortresses where nothing is invincible — blast sand, wood, concrete, and steel with trick shells and topple towers onto bullseye targets.**

![Angry Cannons screenshot](demo/series/01-cannon-basics/screenshots/03-first-impact.webp)

## Play Online

- **Play this repo (GitHub Pages):** https://Simiacryptus.github.io/angry-cannons/
- **Play in the arcade:** https://games.cognotik.com/games/angry-cannons/
- **Player guide & game overview:** See [`COGNOTIK.md`](COGNOTIK.md).

## Quick Start (Local Development)

Requires **Node.js 20+** ([download here](https://nodejs.org/)).

```bash
git clone https://github.com/Simiacryptus/angry-cannons.git
cd angry-cannons
./setup
./serve
```

Open **http://localhost:8080** in your browser.
_(On Windows PowerShell/CMD, run `npm run setup` and `npm run serve`.)_

## Fork & Make It Yours

This repo is designed to be forked, customized, and self-hosted for free on GitHub Pages:

1. Click **Fork** at the top right of this repository.
2. In your fork, go to **Settings → Pages** and set **Source** to **GitHub Actions**.
3. Push any change to `main` — your live playable version will automatically deploy to `https://<your-username>.github.io/angry-cannons/`!

### Easy First Tweaks (5-Minute Experiments)

- **Change the colors:** Edit [`theme.themecad.js`](theme.themecad.js) and run `npm run solve:theme` (and `npm run solve:paths` for living OKLab transitions).
- **Tune cannonball power & trick shells:** Adjust mass, blast radius, and damage for `iron`, `split`, `anvil`, and other ordnance in [`src/core/ammo.js`](src/core/ammo.js).
- **Adjust block strength & collapse physics:** Tweak `maxHp`, `cantileverReach`, and `maxCompression` in [`src/core/materials.js`](src/core/materials.js).
- **Customize the procedural soundtrack:** Edit [`audio/soundtrack.tartlet`](audio/soundtrack.tartlet) and validate with `npm run check:audio`.
- **Add or tweak campaign fortresses:** Edit level builders under [`src/world/generators/`](src/world/generators/) and verify with `npm run levels:check`.

## Project Map

```text
├── index.html          # Main entry page, HUD & import map
├── src/
│   ├── core/           # Pure voxel structural physics, ammo, materials & simulation (unit-tested)
│   ├── world/          # Voxel grid, level loader & procedural fortress generators
│   ├── render/         # Three.js cannon, voxel meshes, targets & destruction effects
│   ├── audio/          # Tartlet adaptive soundtrack manager & Web Audio SFX engine
│   ├── color/          # Living OKLab chromatic graph & ThemeCAD sync
│   ├── ui/             # HUD controls & built-in voxel fortress editor
│   └── main.js         # App bootstrap & game loop
├── audio/              # Tartlet procedural soundtrack (.tartlet)
├── levels/             # Campaign level manifests
├── tests/              # Fast unit tests (run with ./test)
├── e2e/                # Playwright browser tests & demo scripts
├── theme.themecad.js   # ThemeCAD color palette definitions
├── COGNOTIK.md         # Player-facing arcade description
├── scripts/build.mjs   # Zero-dependency static bundler for dist/
├── setup / serve / build / test / check  # Standard lifecycle scripts
└── .github/workflows/  # CI validation & GitHub Pages auto-deploy
```

## Scripts

| Command   | Windows / npm   | What it does                                                   |
| :-------- | :-------------- | :------------------------------------------------------------- |
| `./setup` | `npm run setup` | Checks Node version and installs dev dependencies              |
| `./serve` | `npm run serve` | Starts local dev server at `http://localhost:8080`             |
| `./test`  | `npm test`      | Runs fast unit tests (`./test --coverage` for coverage)        |
| `./build` | `npm run build` | Builds standalone static bundle in `dist/`                     |
| `./check` | `npm run check` | Runs format, lint, theme, audio, level, test, and build checks |

## Contributing & License

Ideas, bug reports, custom fortresses, and pull requests are all welcome! See [`CONTRIBUTING.md`](CONTRIBUTING.md) for a beginner-friendly walkthrough.

Licensed under the [Apache License 2.0](LICENSE).
