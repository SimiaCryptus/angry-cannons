/**
 * Bridge generator (structural truss puzzle):
 * Spans a canyon with concrete piers and wood/steel bridge decks holding deck
 * and hanging bullseye targets.
 */
import { mulberry32, hashParams, addGroundFills, deriveAmmoBudget } from './util.js';

const FLOOR_Y = 2;

const PARAMS = Object.freeze([
  { key: 'seed', label: 'Seed', type: 'int', min: 1, max: 999999, default: 303, layout: true },
  { key: 'spans', label: 'Bridge Spans', type: 'int', min: 2, max: 4, default: 3, layout: true },
  {
    key: 'deckHeight',
    label: 'Deck Height',
    type: 'int',
    min: 4,
    max: 8,
    default: 5,
    layout: true,
  },
  {
    key: 'trussMaterial',
    label: 'Deck Material',
    type: 'select',
    default: 'wood',
    layout: true,
    options: [
      { value: 'wood', label: 'Timber Truss' },
      { value: 'steel', label: 'Steel Girder' },
    ],
  },
  { key: 'wind', label: 'Canyon Wind', type: 'number', min: -5, max: 5, step: 0.5, auto: true },
]);

function autoParams(p) {
  return { wind: p.deckHeight >= 6 ? 2.0 : 0.5 };
}

function build(p) {
  const rng = mulberry32(hashParams(['bridge', p.seed, p.spans, p.deckHeight, p.trussMaterial]));
  const spanLen = p.trussMaterial === 'steel' ? 6 : 5;
  const bridgeStart = 18;
  const bridgeEnd = bridgeStart + p.spans * spanLen;
  const w = Math.max(46, bridgeEnd + 10);
  const h = Math.max(20, FLOOR_Y + p.deckHeight + 10);
  const d = 16;
  const midZ = Math.floor(d / 2);

  const fills = [];
  addGroundFills(fills, w, d, FLOOR_Y);

  // Carve shallow canyon under bridge (keeping y=0 earth floor so piers anchor cleanly)
  fills.push({
    type: 'air',
    from: [bridgeStart + 1, 1, 1],
    to: [bridgeEnd - 1, FLOOR_Y - 1, d - 2],
  });
  fills.push({ type: 'earth', from: [2, FLOOR_Y, midZ - 1], to: [5, FLOOR_Y, midZ + 1] });

  const deckY = FLOOR_Y + p.deckHeight;
  const z0 = midZ - 2;
  const z1 = midZ + 2;

  // Concrete piers at each span boundary
  for (let i = 0; i <= p.spans; i++) {
    const px = bridgeStart + i * spanLen;
    fills.push({ type: 'concrete', from: [px, 1, z0], to: [px, deckY - 1, z0] });
    fills.push({ type: 'concrete', from: [px, 1, z1], to: [px, deckY - 1, z1] });
    // Cross-brace at mid-height
    fills.push({ type: p.trussMaterial, from: [px, FLOOR_Y + 2, z0], to: [px, FLOOR_Y + 2, z1] });
  }

  // Continuous bridge deck (within cantilever reach of wood=4 / steel=7)
  fills.push({ type: p.trussMaterial, from: [bridgeStart, deckY, z0], to: [bridgeEnd, deckY, z1] });

  // Side railings
  fills.push({
    type: p.trussMaterial,
    from: [bridgeStart, deckY + 1, z0],
    to: [bridgeEnd, deckY + 1, z0],
  });
  fills.push({
    type: p.trussMaterial,
    from: [bridgeStart, deckY + 1, z1],
    to: [bridgeEnd, deckY + 1, z1],
  });

  const targets = [];
  for (let i = 0; i < p.spans; i++) {
    const cx = bridgeStart + i * spanLen + Math.floor(spanLen / 2);
    // Deck bullseye
    targets.push({ pos: [cx, deckY + 1, midZ], kind: 'stand' });
    // Hanging bullseye underneath alternating spans
    if (i % 2 === 1 || rng() < 0.5) {
      targets.push({ pos: [cx, deckY - 1, midZ], kind: 'hanging' });
    }
    // TNT on first pier
    if (i === 0) {
      fills.push({
        type: 'tnt',
        from: [bridgeStart + spanLen, deckY + 1, midZ - 1],
        to: [bridgeStart + spanLen, deckY + 1, midZ - 1],
      });
    }
  }

  const ammo = deriveAmmoBudget({
    targets: targets.length,
    hasSteel: p.trussMaterial === 'steel',
    hasConcrete: true,
    hasSand: false,
    hasWood: p.trussMaterial === 'wood',
    difficulty: p.spans + 2,
  });

  return {
    name: `Canyon Bridge #${p.seed}`,
    description: `Snap the ${p.trussMaterial} bridge piers and trusses to drop all ${targets.length} deck & hanging targets.`,
    biomeIndex: (p.seed + 2) % 5,
    size: [w, h, d],
    cannon: { pos: [4, FLOOR_Y + 1, midZ], pitch: 32, yaw: 0, power: 26, maxPower: 42 },
    targets,
    ammo,
    wind: [p.wind, 0],
    fills,
  };
}

export default Object.freeze({
  id: 'bridge',
  label: 'Bridge — Canyon Truss',
  description:
    'Multi-span concrete-and-truss canyon bridges with deck and hanging bullseye targets.',
  params: PARAMS,
  autoParams,
  build,
});
