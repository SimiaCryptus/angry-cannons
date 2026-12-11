import test from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../src/world/world.js';
import { VOXEL } from '../src/world/voxel.js';
import {
  normalizeLevel,
  buildWorld,
  exportLevel,
  encodeLevelHash,
  decodeLevelHash,
} from '../src/world/level-loader.js';

test('World fillBox, RLE encode/decode, and URL hash sharing round-trip', () => {
  const raw = {
    name: 'Test Range',
    description: 'Unit test level',
    size: [20, 12, 10],
    cannon: { pos: [3, 2, 5], pitch: 30, yaw: 0, power: 22 },
    targets: [{ pos: [15, 3, 5], kind: 'stand' }],
    ammo: ['iron', 'boom', 'drill'],
    fills: [
      { type: 'earth', from: [0, 0, 0], to: [19, 1, 9] },
      { type: 'wood', from: [14, 2, 4], to: [16, 2, 6] },
    ],
  };

  const level = normalizeLevel(raw);
  const world = buildWorld(level);
  assert.equal(world.get(15, 2, 5), VOXEL.WOOD);
  assert.equal(world.get(0, 0, 0), VOXEL.EARTH);

  const exported = exportLevel(level, world);
  assert.ok(Array.isArray(exported.voxels.rle));
  const hash = encodeLevelHash(exported);
  const decoded = decodeLevelHash(`#${hash}`);
  assert.equal(decoded.name, 'Test Range');
  assert.deepEqual(decoded.ammo, ['iron', 'boom', 'drill']);

  const rebuilt = buildWorld(decoded);
  assert.deepEqual(rebuilt.data, world.data);
});
