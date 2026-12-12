import test from 'node:test';
import assert from 'node:assert/strict';
import { DIFFICULTY_LEVELS } from '../src/difficultySync.js';
import { getDifficultyConfig } from '../src/difficultyConfig.js';
import { buildCampaignLevel, CAMPAIGN_SPECS } from '../src/world/level-builder.js';
import { Simulation } from '../src/core/simulation.js';

test('All 11 difficulty levels have valid, finite, monotonic parameters anchored at grade-10', () => {
  assert.equal(DIFFICULTY_LEVELS.length, 11);
  const configs = DIFFICULTY_LEVELS.map((lvl) => getDifficultyConfig(lvl.id));

  for (const cfg of configs) {
    for (const key of [
      'rank',
      'trajectorySteps',
      'ammoDelta',
      'damageScale',
      'blastRadiusScale',
      'targetHpScale',
      'windScale',
      'scoreMultiplier',
    ]) {
      assert.equal(typeof cfg[key], 'number', `${cfg.id}.${key} must be a number`);
      assert.ok(Number.isFinite(cfg[key]), `${cfg.id}.${key} must be finite`);
    }
  }

  for (let i = 1; i < configs.length; i++) {
    const prev = configs[i - 1];
    const curr = configs[i];
    assert.ok(curr.rank > prev.rank, 'rank strictly increases');
    assert.ok(curr.trajectorySteps <= prev.trajectorySteps, 'trajectorySteps non-increasing');
    assert.ok(curr.ammoDelta <= prev.ammoDelta, 'ammoDelta non-increasing');
    assert.ok(curr.damageScale <= prev.damageScale, 'damageScale non-increasing');
    assert.ok(curr.blastRadiusScale <= prev.blastRadiusScale, 'blastRadiusScale non-increasing');
    assert.ok(curr.targetHpScale >= prev.targetHpScale, 'targetHpScale non-decreasing');
    assert.ok(curr.windScale >= prev.windScale, 'windScale non-decreasing');
    assert.ok(curr.scoreMultiplier >= prev.scoreMultiplier, 'scoreMultiplier non-decreasing');
  }

  const normal = getDifficultyConfig('grade-10');
  assert.equal(normal.trajectorySteps, 22);
  assert.equal(normal.ammoDelta, 0);
  assert.equal(normal.damageScale, 1);
  assert.equal(normal.blastRadiusScale, 1);
  assert.equal(normal.targetHpScale, 1);
  assert.equal(normal.windScale, 1);
  assert.equal(normal.scoreMultiplier, 1);
});

test('Simulation applies difficulty config across all 12 campaign levels safely', () => {
  const g3 = getDifficultyConfig('grade-3');
  const g10 = getDifficultyConfig('grade-10');
  const insane = getDifficultyConfig('insane');

  for (let i = 0; i < CAMPAIGN_SPECS.length; i++) {
    const level = buildCampaignLevel(i);
    const simDefault = new Simulation(level, 1337);
    const simNormal = new Simulation(level, 1337, g10);
    const simEasy = new Simulation(level, 1337, g3);
    const simInsane = new Simulation(level, 1337, insane);

    // Grade 10 matches default Simulation exactly
    assert.deepEqual(simNormal.ammoQueue, simDefault.ammoQueue);
    assert.deepEqual(simNormal.wind, simDefault.wind);
    assert.equal(simNormal.targets[0].hp, simDefault.targets[0].hp);

    // Grade 3 is gentler: extra ammo, calm wind, lower target HP, fuller arc
    assert.equal(simEasy.ammoQueue.length, level.ammo.length + g3.ammoDelta);
    assert.deepEqual(simEasy.wind, [0, 0]);
    assert.ok(simEasy.targets[0].hp < simNormal.targets[0].hp);
    assert.ok(simEasy.getTrajectoryPreview().length > 0);

    // Insane is challenging yet solvable: >= 3 shots, 0 preview dots, stronger targets
    assert.ok(simInsane.ammoQueue.length >= Math.min(3, level.ammo.length));
    assert.equal(simInsane.getTrajectoryPreview().length, 0);
    assert.ok(simInsane.targets[0].hp > simNormal.targets[0].hp);
  }
});
