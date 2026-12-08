import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeLevel } from '../src/world/level-loader.js';
import { Simulation, FIXED_DT } from '../src/core/simulation.js';

function makeSimpleLevel() {
  return normalizeLevel({
    name: 'Determinism Range',
    size: [30, 16, 10],
    cannon: { pos: [3, 2, 5], pitch: 26, yaw: 0, power: 24 },
    targets: [{ pos: [18, 2, 5], kind: 'stand' }],
    ammo: ['boom', 'iron'],
    fills: [
      { type: 'earth', from: [0, 0, 0], to: [29, 1, 9] },
      { type: 'wood', from: [17, 2, 4], to: [19, 4, 6] },
      { type: 'air', from: [18, 2, 5], to: [18, 3, 5] },
    ],
  });
}

test('Simulation is deterministic for identical inputs and seed', () => {
  const level = makeSimpleLevel();
  const a = new Simulation(level, 999);
  const b = new Simulation(level, 999);

  a.setAim(0, 28, 22);
  b.setAim(0, 28, 22);
  a.fire();
  b.fire();

  for (let i = 0; i < 180; i++) {
    a.step(FIXED_DT);
    b.step(FIXED_DT);
  }

  assert.equal(a.score, b.score);
  assert.equal(a.status, b.status);
  assert.deepEqual(a.world.data, b.world.data);
});
