/**
 * Bunker generator (reinforced compound):
 * Low-profile concrete & steel pillboxes shielded by slumping sand dunes.
 * Rewards high-arc mortars, Drill shells, Powder Kegs, and Rubber Boings.
 */
import {
  mulberry32,
  hashParams,
  addGroundFills,
  addStableSandBerm,
  deriveAmmoBudget,
} from './util.js';

const FLOOR_Y = 2;

const PARAMS = Object.freeze([
  { key: 'seed', label: 'Seed', type: 'int', min: 1, max: 999999, default: 404, layout: true },
  { key: 'bunkers', label: 'Bunkers', type: 'int', min: 1, max: 3, default: 2, layout: true },
  { key: 'sandCover', label: 'Sand Dunes', type: 'boolean', default: true, layout: true },
  { key: 'steelArmor', label: 'Steel Roofs', type: 'boolean', default: true, layout: true },
  { key: 'wind', label: 'Desert Wind', type: 'number', min: -5, max: 5, step: 0.5, auto: true },
]);

function autoParams(p) {
  return { wind: p.sandCover ? -1.5 : 0 };
}

function build(p) {
  const rng = mulberry32(hashParams(['bunker', p.seed, p.bunkers, p.sandCover, p.steelArmor]));
  const w = 46 + p.bunkers * 5;
  const h = 20;
  const d = 16;
  const midZ = Math.floor(d / 2);

  const fills = [];
  addGroundFills(fills, w, d, FLOOR_Y);
  fills.push({ type: 'earth', from: [2, FLOOR_Y, midZ - 1], to: [5, FLOOR_Y, midZ + 1] });

  const targets = [];

  if (p.sandCover) {
    addStableSandBerm(fills, 19, FLOOR_Y, midZ - 5, midZ + 5, 3);
  }

  for (let b = 0; b < p.bunkers; b++) {
    const x0 = 24 + b * 8;
    const x1 = x0 + 5;
    const z0 = midZ - 3;
    const z1 = midZ + 3;
    const wallH = 3;
    const roofMat = p.steelArmor ? 'steel' : 'concrete';

    // Thick concrete walls
    fills.push({ type: 'concrete', from: [x0, FLOOR_Y, z0], to: [x1, FLOOR_Y + wallH - 1, z1] });
    // Hollow interior chamber
    fills.push({
      type: 'air',
      from: [x0 + 1, FLOOR_Y, z0 + 1],
      to: [x1 - 1, FLOOR_Y + wallH - 1, z1 - 1],
    });
    // Narrow front firing slit
    fills.push({ type: 'air', from: [x0, FLOOR_Y + 1, midZ - 1], to: [x0, FLOOR_Y + 1, midZ + 1] });

    // Roof slab (if concrete, add interior central support so cantilever <= 2)
    if (roofMat === 'concrete') {
      fills.push({
        type: 'wood',
        from: [x0 + 2, FLOOR_Y, z0 + 2],
        to: [x0 + 2, FLOOR_Y + wallH - 1, z0 + 2],
      });
    }
    fills.push({ type: roofMat, from: [x0, FLOOR_Y + wallH, z0], to: [x1, FLOOR_Y + wallH, z1] });

    // Sand layer piled stably atop bunker roof (sloped inset by 1)
    if (p.sandCover) {
      fills.push({
        type: 'sand',
        from: [x0 + 1, FLOOR_Y + wallH + 1, z0 + 1],
        to: [x1 - 1, FLOOR_Y + wallH + 1, z1 - 1],
      });
    }

    // Interior bullseye target
    targets.push({
      pos: [x0 + 3, FLOOR_Y, midZ],
      kind: p.steelArmor && b === p.bunkers - 1 ? 'armored' : 'stand',
    });

    // Optional TNT buried near rear corner
    if (b === 0 || rng() < 0.5) {
      fills.push({ type: 'tnt', from: [x0 + 1, FLOOR_Y, z1 - 1], to: [x0 + 1, FLOOR_Y, z1 - 1] });
    }
  }

  const ammo = deriveAmmoBudget({
    targets: targets.length,
    hasSteel: p.steelArmor,
    hasConcrete: true,
    hasSand: p.sandCover,
    hasWood: !p.steelArmor,
    difficulty: 4 + p.bunkers * 2,
  });

  return {
    name: `Bunker #${p.seed}`,
    description: `Crack ${p.bunkers} reinforced ${p.steelArmor ? 'steel-roofed ' : ''}concrete bunker(s) and eliminate all ${targets.length} bullseye targets.`,
    biomeIndex: (p.seed + 3) % 5,
    size: [w, h, d],
    cannon: { pos: [4, FLOOR_Y + 1, midZ], pitch: 38, yaw: 0, power: 27, maxPower: 42 },
    targets,
    ammo,
    wind: [p.wind, 0],
    fills,
  };
}

export default Object.freeze({
  id: 'bunker',
  label: 'Bunker — Armored Pillbox',
  description: 'Reinforced concrete and steel pillboxes shielded by slumping sand dunes.',
  params: PARAMS,
  autoParams,
  build,
});
