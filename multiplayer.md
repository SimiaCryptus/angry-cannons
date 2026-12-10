# Angry Cannons — Multiplayer Design

> **Pattern:** Turn-Based Shared Board (`turnMode: true`) + Seeded Race  
> **Players:** 2–4 (Alternating Siege) / 2–8 (Fewest-Shots Race)  
> **Server Primitives Used:** Monotonic `seq`, Ring Buffer (`?since=seq`), `turnMode` (`turn:move` + `endTurn`), `claimKey` (optional stage-vote / match-end deduplication)  
> **Hosting / Origin:** Same-origin on `games.cognotik.com` (`/api/mp/*`, `/ws/mp/*`) — zero CSP changes needed (`connect-src 'self' https://unpkg.com` already allows same-origin HTTPS/WSS)

---

## 1. Concept & Player Experience

Angry Cannons turns 3D structural voxel demolition into a social artillery showdown in two flavors:

- **Alternating Siege (Turn-Based Shared Fortress, 2–4 players):** Friends share one 3D destructible fortress and take turns at the cannon. Watching a friend blow out a sand berm or drop a Cartoon Anvil (`ANVIL`) through a concrete roof — and then trying to capitalize on the half-collapsed structure on your own turn — creates natural table-talk tension without any live voice/chat infrastructure.
- **Fewest-Shots Race (Parallel Seeded Challenge, 2–8 players):** Everyone loads the exact same seeded fortress (a campaign stage, a procedurally generated range, or a Worldbuilder `#level=...` blueprint) and plays independently in parallel. Compact rival badges track targets remaining and shots fired, turning each fortress into a golf-style efficiency shootout.

**Explicitly NOT synced:**

- 60 Hz projectile positions, voxel meshes, falling cluster transforms, or debris particles — every client simulates physics locally at `FIXED_DT = 1 / 60`.
- Camera orbit/pan/zoom, Stress Heatmap toggle (`stress`), ThemeCAD palette (`lockTheme`), and Tartlet audio/SFX state — strictly per-client.
- Live 3D Worldbuilder painting (`editor.open`) — Worldbuilder is disabled during active rooms (hosts can build/share a level beforehand, then host a room on it).

---

## 2. Codebase Readiness Audit

| Area                | Current State in `games/angry-cannons/`                                                                                                                                                                                                                                                                                                                                                                                                    | Multiplayer Readiness & Gaps                                                                                                                                                                                                                                 |
| :------------------ | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --- | ----------------------------------------------------------------------------------------------------------------- |
| **Core Simulation** | `src/core/simulation.js` (`Simulation`) is already cleanly headless with fixed-timestep `step(FIXED_DT)` (`1/60s`), swept projectile collisions (`src/core/projectile.js`), structural stress/detachment (`src/core/structural.js`, `src/core/cluster.js`), and 20 Hz granular sand (`src/core/granular.js`).                                                                                                                              | **High readiness.** Needs 3 small additions: a monotonic `simTick` counter, a `isSettled()` helper (exposing `!activeMotion`), and a way to reset `_granularAccum`/`_structuralAccum` + attribute per-turn score deltas to a `seatIndex` in Turn-Based mode. |
| **RNG & Seeding**   | `src/core/rng.js` implements deterministic `mulberry32(seed)`. Core simulation (`stepGranular` in `src/core/granular.js`) and all 4 generators (`fortress`, `tower`, `bridge`, `bunker` in `src/world/generators/`) **never call `Math.random()`**. `Math.random()` only appears in visual camera shake (`src/render/renderer.js`), particle debris (`src/render/effects.js`), and the editor's "Random Seed" button (`src/ui/editor.js`). | **Major win — already deterministic.** Only gap: `loadLevel()` in `src/main.js` (line 124) hardcodes `new Simulation(level, 1337 + (level.biomeIndex                                                                                                         |     | 0) \* 31)`instead of accepting an injected`roomSeed`, and `buildCampaignLevel()`uses fixed`CAMPAIGN_SPECS` seeds. |
| **Modes & Levels**  | 12 campaign stages (`CAMPAIGN_SPECS` in `src/world/level-builder.js`), 4 procedural generators (`buildLevel`), Classic 2D slab converter (`toClassicLevel`), and Base64URL custom levels (`encodeLevelHash`/`decodeLevelHash` in `src/world/level-loader.js`).                                                                                                                                                                             | **Ready.** Needs a small `multiplayerMode` branch so room config can pick a campaign index, a generator + `seed`, or a compact level hash (within the 4 KB event / room settings budget).                                                                    |
| **URL Settings**    | `src/urlSettings.js` (`createUrlSettings`) manages `?level=0..11`, `?stress=1`, `?lockTheme=1`, `?editor=1` without clobbering unrelated params (`?room=` is automatically preserved). Custom levels live in `#level=<b64url>`.                                                                                                                                                                                                            | **Ready.** `urlSettings.write()` preserves `?room=<tag>-<code>`.                                                                                                                                                                                             |
| **Local 2P / AI**   | None — single cannon, single `ammoQueue`, single `score` in `Simulation`.                                                                                                                                                                                                                                                                                                                                                                  | **Gap:** Need per-seat score map and turn lock (`activeSeat === mySeat`) in the multiplayer adapter.                                                                                                                                                         |
| **CSP & Origin**    | `index.html` line 8: `connect-src 'self' https://unpkg.com`. `<cognotik-game-bar>` is already wired (`/js/game-bar.js`).                                                                                                                                                                                                                                                                                                                   | **Zero CSP changes required.** Same-origin `/api/mp/*` and `/ws/mp/*` work out of the box.                                                                                                                                                                   |

---

## 3. Multiplayer Modes & Rules

### Mode 1: Alternating Siege (`siege` — Turn-Based Shared Fortress)

- **Players:** 2–4 | **`turnMode: true`**
- **Setup:** All clients instantiate the identical level and `new Simulation(level, roomSeed)`. Ammo pool is scaled for multiplayer (`ammoQueue` repeated or padded to `Math.max(level.ammo.length, players.length * 3)` so every player gets at least 3 shots).
- **Turn Flow:**
  1. Only the player at `players[active_seat]` has active aim sliders, ammo selector, and **FIRE** button. Spectators see a status pill (`<Name>'s turn — aiming…`) and can freely orbit the 3D camera or toggle Stress view.
  2. The active player fires locally (and triggers any mid-air special such as `SPLIT`, `ANVIL`, `BOOM`, `DRILL`, or `BOING`).
  3. **Atomic Shot Commit:** For `iron` (no special), the client emits `turn:move` (`endTurn: true`) immediately on fire. For trick shells, the client emits `turn:move` (`endTurn: true`) the instant the special is triggered (recording exact integer `specialTickOffset = sim.simTick - fireTick`) or as soon as the projectile impacts without using its special.
  4. All peers enqueue and execute the shot deterministically (`setAim` → `selectAmmo` → `fire` → auto-trigger `triggerSpecial()` at `fireTick + specialTickOffset`), then step `Simulation` until `isSettled()`. Points earned during that shot (`scoreAfter - scoreBefore`) are credited to `ev.senderId`.
- **Win Condition:** When `sim.getRemainingTargets() === 0` or `sim.ammoQueue.length === 0` after settling, highest cumulative player score wins (tiebreaker: most `targetKill`s, then earliest seat). Host can advance to the next campaign stage (`stage:next`).

### Mode 2: Fewest-Shots Race (`race` — Seeded Parallel Challenge)

- **Players:** 2–8 | **`turnMode: false`**
- **Setup:** All clients load the same level + `roomSeed` and play independently on their own local `Simulation` instance. `Reset (R)` is disabled during an active race round (or counts as a forfeit/restart penalty).
- **Gameplay:** Clients emit a lightweight `race:progress` event after each settled shot (never faster than 1 Hz) containing `{ shotsFired, targetsLeft, score }`. When `sim.status` transitions to `'won'` or `'lost'`, the client emits `race:finish`.
- **Win Condition:** Once all connected players finish (or a 60s grace timer expires after the first clear), players are ranked by: (1) Cleared (`status === 'won'`) over Failed, (2) **Fewest `shotsFired`**, (3) Highest `score`, (4) Fastest `elapsedMs`.

---

## 4. Room Settings, Determinism & URL Format

`getSettings()` returns a compact JSON object (< 500 bytes, well below the 4 KB limit) describing the stage:

```json
{
  "source": "campaign",
  "level": 4,
  "classic": false,
  "generator": null,
  "genParams": null
}
```

- **Campaign stages (`source: "campaign"`):** `level` (`0..11`) indexes `CAMPAIGN_SPECS` via `buildCampaignLevel(settings.level, { classic })`.
- **Procedural stages (`source: "generator"`):** `generator` (`"fortress" | "tower" | "bridge" | "bunker"`) + `genParams` passed to `buildLevel(generator, { ...genParams, seed: roomSeed })`.
- **Custom `#level=...` stages:** Kept in the invite URL hash (`#level=...`) when under ~3 KB; clients decode it via `decodeLevelHash(location.hash)` rather than stuffing large RLE payloads into `POST /api/mp/rooms`.
- **How `seed` guarantees fairness:** The server-assigned `room.seed` (32-bit unsigned integer) seeds both `buildLevel(..., { seed })` (for procedural ranges) and `new Simulation(level, roomSeed)` (`mulberry32(roomSeed)` for `stepGranular` sand avalanches). Because `Simulation.step(FIXED_DT)` is purely deterministic and `turn:move` stamps `specialTickOffset` as an integer tick count, every client produces bit-identical crater geometry, structural collapses, and target kills.

**Example Share URL:**

```text
https://games.cognotik.com/games/angry-cannons/?level=4&room=k4x9m2-7p2q8r
```

---

## 5. Event Bus Protocol

| Event `type`    | Direction            | `turnMode` / `claimKey`            | Payload JSON (≤ 4 KB)                                                                            | Rate / Frequency                        |
| :-------------- | :------------------- | :--------------------------------- | :----------------------------------------------------------------------------------------------- | :-------------------------------------- |
| `turn:move`     | Active player → Room | `turnMode: true`, `endTurn: true`  | `{ "shotSeq": 3, "ammoIndex": 1, "yaw": -8, "pitch": 34, "power": 27, "specialTickOffset": 42 }` | ~1 per 5–15s (1 per turn)               |
| `aim:preview`   | Active player → Room | None (advisory, optional)          | `{ "yaw": -8, "pitch": 34, "power": 27, "ammoIndex": 1 }`                                        | Throttled ≤ 2 Hz while dragging sliders |
| `race:progress` | Any player → Room    | None                               | `{ "shotsFired": 2, "targetsLeft": 3, "score": 2150 }`                                           | On shot settle only (~0.1–0.3 Hz)       |
| `race:finish`   | Any player → Room    | `claimKey: "finish:<uid>:<round>"` | `{ "status": "won", "shotsFired": 3, "score": 5400, "stars": 3, "elapsedMs": 28400 }`            | Once per player per round               |
| `stage:next`    | Host → Room          | `claimKey: "stage:<round>"`        | `{ "round": 2, "source": "campaign", "level": 5, "seed": 918273 }`                               | Once between rounds                     |

**Reconnect & Replay (`?since=seq`):**

- **Alternating Siege:** Because each `turn:move` is a complete deterministic command (typically 6–20 events per stage, trivially within the 500-event ring buffer), a reconnecting tab connects with `?since=0` (or its last applied `seq`), resets `Simulation` to the round's initial level + `roomSeed`, and fast-forwards each `turn:move` synchronously in a headless loop (`while (!sim.isSettled()) sim.step(FIXED_DT)`) before resuming live 3D rendering. Zero `state:snapshot` payloads needed!
- **Fewest-Shots Race:** Reconnecting replays `race:progress` and `race:finish` to rebuild the rival leaderboard; the player's own local `Simulation` continues uninterrupted if the tab merely blipped offline.

---

## 6. Client Integration Plan

### Files to Modify / Add

1. **`games/angry-cannons/src/core/simulation.js`** — Add `this.simTick = 0` (incremented in `step()`), `isSettled()` helper, `resetAccumulators()` between turns, and optional `scheduledSpecialTick` support so remote/replayed shots fire specials on the exact tick.
2. **`games/angry-cannons/src/main.js`** — Update `loadLevel(level, frameCam, { seed } = {})` to pass `seed` into `new Simulation(level, seed)` instead of hardcoding `1337 + biomeIndex * 31`; wire multiplayer gating on `onFire`, `onSpecial`, `onAimChange`, `onReset`, and `toggleEditor`.
3. **`games/angry-cannons/src/multiplayerAdapter.js`** _(new, ~120 lines)_ — Registers with `window.CognotikMultiplayer`, manages seat turn-locking, atomic `turn:move` commit/replay, and race leaderboard state.
4. **`games/angry-cannons/src/ui/hud.js` & `games/angry-cannons/style.css`** — Add a compact `#mp-strip` banner directly beneath `.hud-top` (preserving `top: calc(var(--cognotik-bar-height, 0px) + 10px)` and `left: max(12px, var(--cognotik-safe-left, 0px))` clearance) styled purely with ThemeCAD tokens (`--color-surface-1`, `--color-surface-2`, `--color-brand`, `--color-accent`, `--color-border`, `--color-text`).

### Registration Sketch (`src/multiplayerAdapter.js`)

```js
export function initMultiplayer({ getSim, loadRoomLevel, hud, getSettings }) {
  if (!window.CognotikMultiplayer) return null;

  const mp = {
    active: false,
    mode: null,
    myUid: null,
    activeSeat: 0,
    seats: [],
    scores: new Map(),
  };

  window.CognotikMultiplayer.registerGame({
    gameId: 'angry-cannons',
    modes: [
      { id: 'siege', label: 'Alternating Siege', minPlayers: 2, maxPlayers: 4, turnMode: true },
      { id: 'race', label: 'Fewest-Shots Race', minPlayers: 2, maxPlayers: 8, turnMode: false },
    ],
    getSettings,
    applyRoomConfig: ({ settings, seed, mode, selfUid, players, activeSeat }) => {
      mp.active = true;
      mp.mode = mode;
      mp.myUid = selfUid;
      mp.seats = players;
      mp.activeSeat = activeSeat ?? 0;
      mp.scores.clear();
      loadRoomLevel({ settings, seed, mode, playerCount: players.length });
      hud.setMultiplayerState(mp);
    },
    onPresence: ({ players, activeSeat }) => {
      mp.seats = players;
      if (typeof activeSeat === 'number') mp.activeSeat = activeSeat;
      hud.setMultiplayerState(mp);
    },
    onEvent: (ev) => {
      if (ev.type === 'turn:move') applyRemoteOrReplayShot(getSim(), ev, mp, hud);
      else if (ev.type === 'aim:preview' && ev.senderId !== mp.myUid) {
        const sim = getSim();
        if (sim.isSettled()) sim.setAim(ev.payload.yaw, ev.payload.pitch, ev.payload.power);
      } else if (ev.type === 'race:progress' || ev.type === 'race:finish') {
        hud.updateRivalProgress(ev.senderId, ev.payload);
      } else if (ev.type === 'stage:next') {
        loadRoomLevel({
          settings: ev.payload,
          seed: ev.payload.seed,
          mode: mp.mode,
          playerCount: mp.seats.length,
        });
      }
    },
  });

  return mp;
}
```

---

## 7. Edge Cases & Verification

### Edge Cases

- **Disconnect mid-turn (Siege):** If the active player disconnects before emitting `turn:move`, the server removes or marks their seat offline and advances `active_seat` (or host can skip after a 30s turn timeout). No partial shot was broadcast, so the shared fortress stays clean and synchronized.
- **Late-shot race / double-fire:** Local UI locks `btn-fire` immediately upon clicking Fire until the shot settles and `turn:move` is acknowledged; the server's `turnMode` gate rejects any duplicate `turn:move` from a non-active seat.
- **Host leaves:** Because room state lives in the server's ring buffer (no host-authoritative physics), the match continues uninterrupted. `<cognotik-game-bar>` promotes the next seated player to host for `stage:next`.
- **Single-player offline isolation:** `src/multiplayerAdapter.js` checks `if (!window.CognotikMultiplayer) return null`. Without `?room=` or opening the Multiplayer menu, zero network requests are made and single-player campaign + Worldbuilder remain 100% anonymous and offline.

### 2-Player Playwright E2E Verification Plan

Extend `games/angry-cannons/e2e/` (using the existing `webgl: true` Playwright setup in `e2e/playwright.config.ts`) against a local Rust server (`cargo run` in `server/`) and static dev server:

1. **Context A (Host)** signs in via local dev auth cookie, opens `/games/angry-cannons/?level=0`, creates an **Alternating Siege** room, and copies the `?level=0&room=<id>` invite URL.
2. **Context B (Guest)** opens the invite URL; verify both contexts report identical `sim.world.version`, target count, and `roomSeed` via `window.__angryCannons.getSim()`.
3. Assert Context B's `#btn-fire` is disabled while it is Context A's turn; Context A aims (`yaw: 0, pitch: 28, power: 26`), fires, and triggers a mid-air special on a trick shell.
4. Wait until `sim.isSettled()` on both contexts; assert **identical remaining target count, voxel `world.encodeRle()` hash, and turn handoff** (Context B's `#btn-fire` becomes enabled).
5. **Reconnect test:** Reload Context B with the same `?room=` URL; verify `?since=0` fast-forwards Context A's shot and produces the exact same cratered `world.encodeRle()` as Context A.
6. **Unit test:** Add a headless determinism test in `games/angry-cannons/test/simulation.test.js` (`npm test`) asserting two `Simulation` instances with the same `seed` and `specialTickOffset` produce byte-identical `world.data` after 300 ticks.
