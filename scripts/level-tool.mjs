#!/usr/bin/env node
/**
 * CLI Level Validator for Angry Cannons.
 * Verifies schema, bounds, target support, and 60-tick zero-shot structural stability.
 */
import fs from 'node:fs';
import path from 'node:path';
import { CAMPAIGN_SPECS, buildCampaignLevel } from '../src/world/level-builder.js';
import { normalizeLevel, buildWorld } from '../src/world/level-loader.js';
import { Simulation, FIXED_DT } from '../src/core/simulation.js';

function validateLevel(level, label) {
  const errors = [];
  const warnings = [];

  if (!level.targets || level.targets.length === 0) {
    errors.push('Level has zero targets');
  }
  if (!level.ammo || level.ammo.length === 0) {
    errors.push('Level has zero ammo');
  }

  const world = buildWorld(level);
  const initialSolid = world.countSolid();

  // Check target placement
  for (let i = 0; i < level.targets.length; i++) {
    const t = level.targets[i];
    const [x, y, z] = t.pos;
    if (world.isSolid(x, y, z)) {
      errors.push(`Target #${i + 1} at [${x},${y},${z}] is embedded inside a solid voxel`);
    }
    if (t.kind === 'hanging') {
      if (!world.isSolid(x, y + 1, z)) {
        errors.push(
          `Hanging target #${i + 1} at [${x},${y},${z}] has no solid ceiling voxel above it`
        );
      }
    } else if (y > 0 && !world.isSolid(x, y - 1, z)) {
      errors.push(`Target #${i + 1} at [${x},${y},${z}] is floating with no support beneath it`);
    }
  }

  // Zero-shot stability simulation (60 ticks = 1.0 second)
  const sim = new Simulation(level, 1337);
  let collapsedVoxels = 0;
  for (let tick = 0; tick < 60; tick++) {
    const evs = sim.step(FIXED_DT);
    for (const ev of evs) {
      if (ev.type === 'voxelBreak') collapsedVoxels++;
      if (ev.type === 'collapse') collapsedVoxels += ev.count;
    }
  }
  const survivingTargets = sim.getRemainingTargets();
  if (survivingTargets < level.targets.length) {
    errors.push(
      `Zero-shot instability: ${level.targets.length - survivingTargets} target(s) died before firing`
    );
  }
  const collapseRatio = initialSolid > 0 ? collapsedVoxels / initialSolid : 0;
  if (collapseRatio > 0.02) {
    errors.push(
      `Zero-shot instability: ${collapsedVoxels} voxels collapsed before firing (${(collapseRatio * 100).toFixed(1)}%)`
    );
  }

  return {
    label,
    ok: errors.length === 0,
    errors,
    warnings,
    targets: level.targets.length,
    ammo: level.ammo.length,
  };
}

const args = process.argv.slice(2);
const checkCampaign = args.includes('--campaign') || args.length === 0;
const results = [];

if (checkCampaign) {
  for (let i = 0; i < CAMPAIGN_SPECS.length; i++) {
    const lvl = buildCampaignLevel(i);
    results.push(validateLevel(lvl, `campaign[${i}] ${lvl.name}`));
  }
}

for (const arg of args) {
  if (arg.startsWith('--')) continue;
  const full = path.resolve(arg);
  if (fs.existsSync(full) && fs.statSync(full).isFile()) {
    const raw = JSON.parse(fs.readFileSync(full, 'utf8'));
    results.push(validateLevel(normalizeLevel(raw), arg));
  }
}

let failed = 0;
for (const r of results) {
  const status = r.ok ? 'PASS' : 'FAIL';
  console.log(`[${status}] ${r.label} (${r.targets} targets, ${r.ammo} shots)`);
  for (const e of r.errors) console.error(`   ERROR: ${e}`);
  if (!r.ok) failed++;
}

if (failed > 0) {
  console.error(`\n${failed} level(s) failed validation.`);
  process.exit(1);
}
console.log(`\nAll ${results.length} level(s) passed structural & schema validation.`);
