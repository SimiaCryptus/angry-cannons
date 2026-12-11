/**
 * Tower generator (Jenga-style stacked skyscrapers):
 * Tall narrow mixed-material towers where knocking out lower pillars causes
 * dramatic toppling cascades into neighboring towers and targets.
 */
import { mulberry32, hashParams, addGroundFills, deriveAmmoBudget } from './util.js';

const FLOOR_Y = 2;

const PARAMS = Object.freeze([
  { key: 'seed', label: 'Seed', type: 'int', min: 1, max: 999999, default: 202, layout: true },
  { key: 'towers', label: 'Towers', type: 'int', min: 1, max: 3, default: 2, layout: true },
  { key: 'stories', label: 'Stories', type: 'int', min: 2, max: 5, default: 3, layout: true },
  {
    key: 'materialMix',
    label: 'Structure Style',
    type: 'select',
    default: 'mixed',
    layout: true,
    options: [
      { value: 'timber', label: 'Timber Frame' },
      { value: 'mixed', label: 'Wood + Concrete' },
      { value: 'steel', label: 'Steel Skyscraper' },
    ],
  },
  { key: 'wind', label: 'Crosswind', type: 'number', min: -5, max: 5, step: 0.5, auto: true },
]);

function autoParams(p) {
  return { wind: p.stories >= 4 ? (p.seed % 2 === 0 ? 1.5 : -1.5) : 0 };
}

function build(p) {
  const rng = mulberry32(hashParams(['tower', p.seed, p.towers, p.stories, p.materialMix]));
  const w = 44 + p.towers * 5;
  const h = Math.max(22, FLOOR_Y + p.stories * 4 + 6);
  const d = 16;
  const midZ = Math.floor(d / 2);

  const fills = [];
  addGroundFills(fills, w, d, FLOOR_Y);
  fills.push({ type: 'earth', from: [2, FLOOR_Y, midZ - 1], to: [5, FLOOR_Y, midZ + 1] });

  const targets = [];
  const colMat = p.materialMix === 'steel' ? 'steel' : p.materialMix === 'mixed' ? 'wood' : 'wood';
  const deckMat =
    p.materialMix === 'steel' ? 'steel' : p.materialMix === 'mixed' ? 'concrete' : 'wood';

  for (let t = 0; t < p.towers; t++) {
    const x0 = 22 + t * 8;
    const x1 = x0 + 4;
    const zOffset = t === 1 && p.towers === 3 ? (rng() < 0.5 ? -2 : 2) : 0;
    const z0 = midZ - 2 + zOffset;
    const z1 = midZ + 2 + zOffset;

    for (let st = 0; st < p.stories; st++) {
      const yBase = FLOOR_Y + st * 3;
      // Four corner columns (each 2 voxels high)
      fills.push({ type: colMat, from: [x0, yBase, z0], to: [x0, yBase + 1, z0] });
      fills.push({ type: colMat, from: [x1, yBase, z0], to: [x1, yBase + 1, z0] });
      fills.push({ type: colMat, from: [x0, yBase, z1], to: [x0, yBase + 1, z1] });
      fills.push({ type: colMat, from: [x1, yBase, z1], to: [x1, yBase + 1, z1] });

      // Floor/deck slab (span between corners is 3 cells -> max cantilever 2 from each corner)
      fills.push({ type: deckMat, from: [x0, yBase + 2, z0], to: [x1, yBase + 2, z1] });

      // Place target on alternating stories and always on top roof
      if (st === 0 || st === p.stories - 1) {
        targets.push({
          pos: [x0 + 2, yBase, z0 + 2],
          kind: st === 0 && p.materialMix === 'steel' ? 'armored' : 'stand',
        });
      }
    }

    // Roof bullseye
    const topY = FLOOR_Y + p.stories * 3;
    targets.push({ pos: [x0 + 2, topY, z0 + 2], kind: 'stand' });

    // Optional TNT at base of first tower
    if (t === 0) {
      fills.push({ type: 'tnt', from: [x0 + 1, FLOOR_Y, z0 + 1], to: [x0 + 1, FLOOR_Y, z0 + 1] });
    }
  }

  const ammo = deriveAmmoBudget({
    targets: targets.length,
    hasSteel: p.materialMix === 'steel',
    hasConcrete: p.materialMix === 'mixed',
    hasSand: false,
    hasWood: p.materialMix !== 'steel',
    difficulty: p.stories + p.towers,
  });

  return {
    name: `Skyscraper #${p.seed}`,
    description: `Topple ${p.towers} stacked ${p.stories}-story ${p.materialMix} tower(s) to crush all ${targets.length} targets.`,
    biomeIndex: (p.seed + 1) % 5,
    size: [w, h, d],
    cannon: { pos: [4, FLOOR_Y + 1, midZ], pitch: 34, yaw: 0, power: 26, maxPower: 42 },
    targets,
    ammo,
    wind: [p.wind, 0],
    fills,
  };
}

export default Object.freeze({
  id: 'tower',
  label: 'Tower — Jenga Skyscrapers',
  description: 'Tall stacked mixed-material towers built for domino collapses and Anvil slams.',
  params: PARAMS,
  autoParams,
  build,
});
