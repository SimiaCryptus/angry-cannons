/**
 * Fortress generator (primary campaign archetype):
 * Multi-tier mixed-material fortresses with optional sand berms, wood roofs,
 * concrete walls, steel lintels, TNT caches, and interior/parapet bullseye targets.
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
  { key: 'seed', label: 'Seed', type: 'int', min: 1, max: 999999, default: 101, layout: true },
  {
    key: 'difficulty',
    label: 'Difficulty',
    type: 'int',
    min: 1,
    max: 10,
    default: 3,
    layout: true,
  },
  {
    key: 'sections',
    label: 'Fort Sections',
    type: 'int',
    min: 1,
    max: 3,
    default: 2,
    layout: true,
  },
  { key: 'berm', label: 'Sand Berm', type: 'boolean', default: true, layout: true },
  { key: 'wind', label: 'Crosswind', type: 'number', min: -5, max: 5, step: 0.5, auto: true },
]);

function autoParams(p) {
  const diff = p.difficulty || 3;
  return {
    wind: diff >= 5 ? (p.seed % 2 === 0 ? 1 : -1) * Math.min(4, (diff - 4) * 0.6) : 0,
  };
}

function build(p) {
  const rng = mulberry32(hashParams(['fortress', p.seed, p.difficulty, p.sections, p.berm]));
  const diff = p.difficulty;
  const w = 44 + p.sections * 4;
  const h = 22;
  const d = 16;
  const midZ = Math.floor(d / 2);

  const fills = [];
  addGroundFills(fills, w, d, FLOOR_Y);

  // Cannon platform
  fills.push({ type: 'earth', from: [2, FLOOR_Y, midZ - 1], to: [5, FLOOR_Y, midZ + 1] });

  const targets = [];
  let hasSteel = false;
  let hasConcrete = false;
  let hasWood = false;
  let hasSand = false;

  // Optional protective sand berm in front of the fort
  const fortStartX = 22;
  if (p.berm) {
    const bermH = diff >= 6 ? 3 : 2;
    addStableSandBerm(fills, fortStartX - 4, FLOOR_Y, midZ - 4, midZ + 4, bermH);
    hasSand = true;
  }

  for (let s = 0; s < p.sections; s++) {
    const x0 = fortStartX + s * 8;
    const x1 = x0 + 5;
    const z0 = midZ - 3;
    const z1 = midZ + 3;
    const wallH = Math.min(7, 3 + Math.floor(diff / 2) + (s === p.sections - 1 ? 1 : 0));

    const lowerMat = diff >= 4 ? 'concrete' : 'wood';
    const roofMat = diff >= 6 ? 'steel' : diff >= 3 ? 'concrete' : 'wood';
    if (lowerMat === 'concrete') hasConcrete = true;
    else hasWood = true;
    if (roofMat === 'steel') hasSteel = true;
    else if (roofMat === 'concrete') hasConcrete = true;
    else hasWood = true;

    // Four sturdy corner pillars (zero cantilever overhang -> 100% stable)
    fills.push({ type: lowerMat, from: [x0, FLOOR_Y, z0], to: [x0, FLOOR_Y + wallH - 1, z0] });
    fills.push({ type: lowerMat, from: [x1, FLOOR_Y, z0], to: [x1, FLOOR_Y + wallH - 1, z0] });
    fills.push({ type: lowerMat, from: [x0, FLOOR_Y, z1], to: [x0, FLOOR_Y + wallH - 1, z1] });
    fills.push({ type: lowerMat, from: [x1, FLOOR_Y, z1], to: [x1, FLOOR_Y + wallH - 1, z1] });

    // Side & back walls with doorway opening facing cannon
    fills.push({ type: lowerMat, from: [x0, FLOOR_Y, z0], to: [x1, FLOOR_Y + wallH - 1, z0] });
    fills.push({ type: lowerMat, from: [x0, FLOOR_Y, z1], to: [x1, FLOOR_Y + wallH - 1, z1] });
    fills.push({ type: lowerMat, from: [x1, FLOOR_Y, z0], to: [x1, FLOOR_Y + wallH - 1, z1] });

    // Front wall with window slit
    fills.push({
      type: lowerMat,
      from: [x0, FLOOR_Y, z0 + 1],
      to: [x0, FLOOR_Y + wallH - 1, z1 - 1],
    });
    fills.push({ type: 'air', from: [x0, FLOOR_Y + 1, midZ - 1], to: [x0, FLOOR_Y + 2, midZ + 1] });

    // Roof slab (spanning from side walls — max 3 cells from wall, wood/steel hold easily;
    // for concrete roof, add central interior pillar so cantilever <= 2)
    if (roofMat === 'concrete') {
      fills.push({
        type: 'wood',
        from: [x0 + 2, FLOOR_Y, midZ],
        to: [x0 + 2, FLOOR_Y + wallH - 1, midZ],
      });
      hasWood = true;
    }
    fills.push({ type: roofMat, from: [x0, FLOOR_Y + wallH, z0], to: [x1, FLOOR_Y + wallH, z1] });

    // Optional TNT crate tucked inside first section
    if (s === 0 && rng() < 0.75) {
      fills.push({ type: 'tnt', from: [x0 + 1, FLOOR_Y, z0 + 1], to: [x0 + 1, FLOOR_Y, z0 + 1] });
    }

    // Interior bullseye target
    targets.push({
      pos: [x0 + 3, FLOOR_Y, midZ],
      kind: diff >= 7 && s === p.sections - 1 ? 'armored' : 'stand',
    });

    // Parapet bullseye target on roof
    if (s === p.sections - 1 || rng() < 0.65) {
      targets.push({
        pos: [x0 + 2, FLOOR_Y + wallH + 1, midZ + (s % 2 === 0 ? -1 : 1)],
        kind: diff >= 8 ? 'armored' : 'stand',
      });
    }
  }

  const ammo = deriveAmmoBudget({
    targets: targets.length,
    hasSteel,
    hasConcrete,
    hasSand,
    hasWood,
    difficulty: diff,
  });

  return {
    name: `Fortress #${p.seed}`,
    description: `Breach the ${p.sections}-section fortress (${hasSteel ? 'steel, ' : ''}${hasConcrete ? 'concrete, ' : ''}${hasWood ? 'wood' : ''}${hasSand ? ' & sand berm' : ''}) and shatter all ${targets.length} bullseye targets.`,
    biomeIndex: p.seed % 5,
    size: [w, h, d],
    cannon: { pos: [4, FLOOR_Y + 1, midZ], pitch: 30, yaw: 0, power: 25, maxPower: 40 },
    targets,
    ammo,
    wind: [p.wind, 0],
    fills,
  };
}

export default Object.freeze({
  id: 'fortress',
  label: 'Fortress — Mixed-Material Fort',
  description:
    'Tiered fortresses combining sand berms, timber framing, concrete walls, and steel roofs.',
  params: PARAMS,
  autoParams,
  build,
});
