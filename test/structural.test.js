import test from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../src/world/world.js';
import { VOXEL } from '../src/world/voxel.js';
import { mulberry32 } from '../src/core/rng.js';
import { stepGranular } from '../src/core/granular.js';
import { solveStructuralIntegrity } from '../src/core/structural.js';

test('Sand slumps and avalanches when unsupported', () => {
  const world = new World(10, 8, 5);
  world.fillBox([0, 0, 0], [9, 0, 4], VOXEL.EARTH);
  // Tall narrow sand pillar
  world.fillBox([5, 1, 2], [5, 5, 2], VOXEL.SAND);

  const rng = mulberry32(42);
  let totalMoved = 0;
  for (let i = 0; i < 20; i++) {
    totalMoved += stepGranular(world, rng);
  }
  assert.ok(totalMoved > 0, 'Sand column should slump diagonally');
  assert.equal(world.get(5, 5, 2), VOXEL.AIR, 'Top of narrow sand tower should collapse');
});

test('Concrete shears on long cantilever while steel holds the same span', () => {
  const concreteWorld = new World(14, 8, 4);
  concreteWorld.fillBox([0, 0, 0], [13, 0, 3], VOXEL.EARTH);
  concreteWorld.fillBox([2, 1, 1], [2, 4, 1], VOXEL.CONCRETE);
  // 5-voxel concrete cantilever (exceeds concrete reach of 2)
  concreteWorld.fillBox([3, 4, 1], [7, 4, 1], VOXEL.CONCRETE);
  const resC = solveStructuralIntegrity(concreteWorld);
  assert.ok(
    resC.fractured.length > 0 || resC.detachedClusters.length > 0,
    'Over-cantilevered concrete beam must shear'
  );

  const steelWorld = new World(14, 8, 4);
  steelWorld.fillBox([0, 0, 0], [13, 0, 3], VOXEL.EARTH);
  steelWorld.fillBox([2, 1, 1], [2, 4, 1], VOXEL.STEEL);
  // 5-voxel steel cantilever (within steel reach of 7)
  steelWorld.fillBox([3, 4, 1], [7, 4, 1], VOXEL.STEEL);
  const resS = solveStructuralIntegrity(steelWorld);
  assert.equal(resS.fractured.length, 0, 'Steel beam within reach should hold');
  assert.equal(resS.detachedClusters.length, 0, 'Steel beam within reach should stay attached');
});

test('Nothing is invincible: steel can be damaged and destroyed', () => {
  const world = new World(6, 6, 6);
  world.set(2, 2, 2, VOXEL.STEEL);
  let destroyed = false;
  for (let i = 0; i < 5; i++) {
    const res = world.damage(2, 2, 2, 70);
    if (res.destroyed) destroyed = true;
  }
  assert.equal(destroyed, true, 'Steel must be destructible under sufficient damage');
  assert.equal(world.get(2, 2, 2), VOXEL.AIR);
});
