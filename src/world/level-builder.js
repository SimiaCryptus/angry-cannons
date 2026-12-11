/**
 * Pluggable level generator framework & 12-level campaign progression
 * (modeled on marching-orders/src/world/level-builder.js).
 */
import { GENERATORS } from './generators/index.js';
import { normalizeLevel, buildWorld } from './level-loader.js';
import { World } from './world.js';
import { VOXEL } from './voxel.js';
import { clamp, clampInt } from '../core/rng.js';

export const CAMPAIGN_SPECS = Object.freeze([
  {
    id: 'fortress',
    name: '1. Timber Range',
    params: { seed: 101, difficulty: 1, sections: 1, berm: false },
  },
  {
    id: 'tower',
    name: '2. Jenga Outpost',
    params: { seed: 204, towers: 1, stories: 2, materialMix: 'timber' },
  },
  {
    id: 'fortress',
    name: '3. Sand Berm Bastion',
    params: { seed: 112, difficulty: 2, sections: 1, berm: true },
  },
  {
    id: 'bridge',
    name: '4. Timber Trestle',
    params: { seed: 308, spans: 2, deckHeight: 4, trussMaterial: 'wood' },
  },
  {
    id: 'tower',
    name: '5. Twin Concrete Stacks',
    params: { seed: 219, towers: 2, stories: 3, materialMix: 'mixed' },
  },
  {
    id: 'fortress',
    name: '6. Concrete Keep',
    params: { seed: 135, difficulty: 4, sections: 2, berm: true },
  },
  {
    id: 'bunker',
    name: '7. Dune Pillbox',
    params: { seed: 411, bunkers: 1, sandCover: true, steelArmor: false },
  },
  {
    id: 'bridge',
    name: '8. Steel Viaduct',
    params: { seed: 325, spans: 3, deckHeight: 5, trussMaterial: 'steel' },
  },
  {
    id: 'fortress',
    name: '9. Ironclad Citadel',
    params: { seed: 158, difficulty: 6, sections: 2, berm: true },
  },
  {
    id: 'bunker',
    name: '10. Armored Compound',
    params: { seed: 444, bunkers: 2, sandCover: true, steelArmor: true },
  },
  {
    id: 'tower',
    name: '11. Steel Skyline',
    params: { seed: 288, towers: 3, stories: 3, materialMix: 'steel' },
  },
  {
    id: 'fortress',
    name: '12. Grand Acme Fortress',
    params: { seed: 199, difficulty: 9, sections: 3, berm: true },
  },
]);

export function listGenerators() {
  return Object.values(GENERATORS);
}

export function getGenerator(id) {
  const gen = GENERATORS[id];
  if (!gen) throw new Error(`Unknown generator "${id}"`);
  return gen;
}

export function normalizeParams(gen, raw = {}) {
  const out = {};
  for (const p of gen.params) {
    const val = raw ? raw[p.key] : undefined;
    if (p.auto && (val === undefined || val === null || val === '')) {
      out[p.key] = null;
      continue;
    }
    if (p.type === 'int') {
      const n =
        val === undefined || val === null || val === '' ? (p.default ?? p.min ?? 0) : Number(val);
      out[p.key] = clampInt(Number.isFinite(n) ? n : (p.default ?? 0), p.min ?? -1e9, p.max ?? 1e9);
    } else if (p.type === 'number') {
      const n =
        val === undefined || val === null || val === '' ? (p.default ?? p.min ?? 0) : Number(val);
      out[p.key] = clamp(Number.isFinite(n) ? n : (p.default ?? 0), p.min ?? -1e9, p.max ?? 1e9);
    } else if (p.type === 'boolean') {
      if (val === undefined || val === null) out[p.key] = !!p.default;
      else if (typeof val === 'string') out[p.key] = val === 'true' || val === '1';
      else out[p.key] = !!val;
    } else if (p.type === 'select') {
      const allowed = p.options.map((o) => o.value);
      out[p.key] = allowed.includes(val) ? val : (p.default ?? allowed[0]);
    } else {
      out[p.key] = val === undefined || val === null ? String(p.default ?? '') : String(val);
    }
  }
  return out;
}

export function resolveParams(gen, raw = {}) {
  const stored = normalizeParams(gen, raw);
  const autoVals = typeof gen.autoParams === 'function' ? gen.autoParams(stored) : {};
  const resolved = { ...stored };
  for (const p of gen.params) {
    if (p.auto && resolved[p.key] === null) {
      const v = autoVals[p.key];
      if (p.type === 'int')
        resolved[p.key] = clampInt(v ?? p.default ?? p.min ?? 0, p.min ?? -1e9, p.max ?? 1e9);
      else if (p.type === 'number')
        resolved[p.key] = clamp(v ?? p.default ?? p.min ?? 0, p.min ?? -1e9, p.max ?? 1e9);
      else resolved[p.key] = v ?? p.default ?? '';
    }
  }
  return { stored, resolved };
}

export function buildLevel(genOrId, rawParams = {}) {
  const gen = typeof genOrId === 'string' ? getGenerator(genOrId) : genOrId;
  const { stored, resolved } = resolveParams(gen, rawParams);
  const rawLevel = gen.build(resolved, { generator: gen, stored });
  const level = normalizeLevel(rawLevel);
  level.generator = { id: gen.id, ...stored };
  return level;
}

/**
 * Converts any 3D Angry Cannons level into a Classic 2D Side-View Artillery level:
 * - Single-slab depth=1 structure (center Z-slice + target supports preserved)
 * - Yaw locked to 0° (2D angle + power aiming)
 * - Standard iron cannonballs only (no trick shells)
 * - 2D horizontal wind only
 */
export function toClassicLevel(level) {
  const srcWorld = buildWorld(level);
  const { w, h, d } = srcWorld;
  const midZ = Math.floor(d / 2);
  const classicWorld = new World(w, h, 1);

  // Collect target (x, y) positions first so projected pillars never bury a target
  const targetCells = new Set();
  for (const t of level.targets) {
    targetCells.add(`${t.pos[0]},${t.pos[1]}`);
  }

  // Project center slice (z = midZ) plus structural pillars/edges (voxels with an open X-side)
  // so 3D corner columns, bridge piers, and front/back walls carry their loads in 2D without
  // filling in hollow interior chambers behind side walls.
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let id = srcWorld.get(x, y, midZ);
      if (id === VOXEL.AIR && !targetCells.has(`${x},${y}`)) {
        // Search outward from midZ for a structural pillar/edge voxel at this (x, y)
        for (let dz = 1; dz < d; dz++) {
          for (const sign of [-1, 1]) {
            const z = midZ + dz * sign;
            if (z < 0 || z >= d) continue;
            const cand = srcWorld.get(x, y, z);
            if (cand === VOXEL.AIR) continue;
            const leftOpen = x === 0 || srcWorld.get(x - 1, y, z) === VOXEL.AIR;
            const rightOpen = x === w - 1 || srcWorld.get(x + 1, y, z) === VOXEL.AIR;
            if (leftOpen || rightOpen) {
              id = cand;
              break;
            }
          }
          if (id !== VOXEL.AIR) break;
        }
      }
      if (id !== VOXEL.AIR) {
        classicWorld.set(x, y, 0, id);
      }
    }
  }

  // Project targets onto z=0, ensuring no duplicate (x,y) and preserving support underneath
  const seenTargets = new Set();
  const classicTargets = [];
  for (const t of level.targets) {
    const tx = t.pos[0];
    const ty = t.pos[1];
    const tz = t.pos[2];
    const key = `${tx},${ty}`;
    if (seenTargets.has(key)) continue;
    seenTargets.add(key);

    // Clear target cell itself in case a wall sat at midZ where a side target projected
    if (classicWorld.get(tx, ty, 0) !== VOXEL.AIR) {
      classicWorld.clear(tx, ty, 0);
    }

    // Ensure standing targets have solid support directly below if they were supported in 3D
    if (t.kind !== 'hanging' && ty > 0 && !classicWorld.isSolid(tx, ty - 1, 0)) {
      const supportId = srcWorld.get(tx, ty - 1, tz);
      if (supportId !== VOXEL.AIR) {
        classicWorld.set(tx, ty - 1, 0, supportId);
        // Extend vertical pillar down to solid ground if needed so it doesn't float
        for (let py = ty - 2; py >= 0 && !classicWorld.isSolid(tx, py, 0); py--) {
          const belowId = srcWorld.get(tx, py, tz);
          classicWorld.set(tx, py, 0, belowId !== VOXEL.AIR ? belowId : VOXEL.WOOD);
        }
      }
    }

    classicTargets.push({ pos: [tx, ty, 0], kind: t.kind });
  }

  // Ensure cannon sits on solid ground at z=0
  const cx = level.cannon.pos[0];
  const cy = level.cannon.pos[1];
  if (cy > 0 && !classicWorld.isSolid(cx, cy - 1, 0)) {
    classicWorld.set(cx, cy - 1, 0, VOXEL.EARTH);
  }

  const shotCount = Math.max(5, level.ammo.length + 1);
  const classicAmmo = Array.from({ length: shotCount }, () => 'iron');

  return normalizeLevel({
    name: level.name,
    description: level.description,
    biomeIndex: level.biomeIndex || 0,
    size: [w, h, 1],
    classic: true,
    cannon: {
      pos: [cx, cy, 0],
      yaw: 0,
      pitch: level.cannon.pitch,
      power: level.cannon.power,
      maxPower: level.cannon.maxPower,
    },
    targets: classicTargets,
    ammo: classicAmmo,
    wind: [level.wind ? level.wind[0] : 0, 0],
    stars: level.stars,
    voxels: { rle: classicWorld.encodeRle() },
    generator: level.generator,
    campaign: level.campaign,
  });
}

export function buildCampaignLevel(index, { classic = false } = {}) {
  const i = Math.max(0, Math.min(CAMPAIGN_SPECS.length - 1, index | 0));
  const spec = CAMPAIGN_SPECS[i];
  const level = buildLevel(spec.id, spec.params);
  level.name = spec.name;
  level.biomeIndex = i;
  level.campaign = { index: i, length: CAMPAIGN_SPECS.length };
  return classic ? toClassicLevel(level) : level;
}
