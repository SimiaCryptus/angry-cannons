import test from 'node:test';
import assert from 'node:assert/strict';
import {
  listGenerators,
  buildLevel,
  buildCampaignLevel,
  CAMPAIGN_SPECS,
} from '../src/world/level-builder.js';
import { stringifyLevel } from '../src/world/level-loader.js';
import { Simulation, FIXED_DT } from '../src/core/simulation.js';

test('All registered generators are deterministic and handle min/max parameter bounds', () => {
  const gens = listGenerators();
  assert.ok(gens.length >= 4);

  for (const gen of gens) {
    const a = buildLevel(gen.id, { seed: 777 });
    const b = buildLevel(gen.id, { seed: 777 });
    assert.equal(stringifyLevel(a), stringifyLevel(b), `${gen.id} must be deterministic`);

    // Extreme min params
    const minParams = {};
    const maxParams = {};
    for (const p of gen.params) {
      if (p.type === 'int' || p.type === 'number') {
        minParams[p.key] = p.min ?? 1;
        maxParams[p.key] = p.max ?? 1;
      } else if (p.type === 'boolean') {
        minParams[p.key] = false;
        maxParams[p.key] = true;
      } else if (p.type === 'select') {
        minParams[p.key] = p.options[0].value;
        maxParams[p.key] = p.options[p.options.length - 1].value;
      }
    }
    const minLvl = buildLevel(gen.id, minParams);
    const maxLvl = buildLevel(gen.id, maxParams);
    assert.ok(minLvl.targets.length > 0, `${gen.id} min params must place targets`);
    assert.ok(maxLvl.targets.length > 0, `${gen.id} max params must place targets`);
  }
});

test('All 12 campaign levels are structurally stable for 60 ticks before firing', () => {
  for (let i = 0; i < CAMPAIGN_SPECS.length; i++) {
    const level = buildCampaignLevel(i);
    const sim = new Simulation(level, 1337);
    for (let t = 0; t < 60; t++) sim.step(FIXED_DT);
    assert.equal(
      sim.getRemainingTargets(),
      level.targets.length,
      `Campaign level ${level.name} lost targets before firing`
    );
  }
});

test('All 12 Classic 2D campaign levels are depth=1, iron-only, yaw-locked, and stable for 60 ticks', () => {
  for (let i = 0; i < CAMPAIGN_SPECS.length; i++) {
    const level = buildCampaignLevel(i, { classic: true });
    assert.equal(level.size[2], 1, `${level.name} classic depth must be 1`);
    assert.equal(level.classic, true, `${level.name} must set classic=true`);
    assert.ok(level.targets.length > 0, `${level.name} classic must have targets`);
    assert.ok(
      level.ammo.every((a) => a === 'iron'),
      `${level.name} classic ammo must be iron cannonballs only`
    );
    const sim = new Simulation(level, 1337);
    assert.equal(sim.classicMode, true);
    sim.setAim(25, 35, 26);
    assert.equal(sim.cannon.yaw, 0, 'Classic mode must lock yaw to 0');
    for (let t = 0; t < 60; t++) sim.step(FIXED_DT);
    assert.equal(
      sim.getRemainingTargets(),
      level.targets.length,
      `Classic campaign level ${level.name} lost targets before firing`
    );
  }
});
