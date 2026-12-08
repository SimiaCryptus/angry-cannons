/**
 * Shared deterministic helpers for Angry Cannons level generators.
 */
import { mulberry32, randInt, clampInt } from '../../core/rng.js';

export { mulberry32, randInt, clampInt };

export function hashParams(values) {
  let h = 2166136261 >>> 0;
  for (const v of values) {
    const s = String(v);
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
  }
  return h >>> 0;
}

/**
 * Adds a standard ground bed (y=0..floorY-1) of earth so nothing is invincible.
 */
export function addGroundFills(fills, w, d, floorY = 2) {
  fills.push({ type: 'earth', from: [0, 0, 0], to: [w - 1, floorY - 1, d - 1] });
}

/**
 * Adds a sloped sand berm (45-degree stable pyramid profile so sand won't slump on frame 0).
 */
export function addStableSandBerm(fills, xCenter, floorY, z0, z1, height) {
  for (let dy = 0; dy < height; dy++) {
    const halfW = Math.max(0, height - 1 - dy);
    const zz0 = z0 + dy;
    const zz1 = z1 - dy;
    if (zz0 > zz1) break;
    fills.push({
      type: 'sand',
      from: [xCenter - halfW, floorY + dy, zz0],
      to: [xCenter + halfW, floorY + dy, zz1],
    });
  }
}

/**
 * Derives a fair ammo loadout based on materials & targets placed.
 */
export function deriveAmmoBudget({ targets, hasSteel, hasConcrete, hasSand, hasWood, difficulty }) {
  const ammo = [];
  const baseShots = Math.max(4, Math.min(8, Math.ceil(targets * 1.15) + (difficulty >= 7 ? 2 : 1)));
  if (hasSteel) ammo.push('drill');
  if (hasSand) ammo.push('boom');
  if (hasConcrete) ammo.push('anvil');
  if (hasWood) ammo.push('split');
  if (difficulty >= 4) ammo.push('boing');
  while (ammo.length < baseShots) {
    ammo.push(ammo.length % 3 === 0 ? 'boom' : 'iron');
  }
  return ammo.slice(0, baseShots);
}
