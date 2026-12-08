/**
 * Canonical voxel type registry.
 * Nothing is invincible: every non-air material has finite HP & structural limits.
 */
export const VOXEL = Object.freeze({
  AIR: 0,
  EARTH: 1,
  SAND: 2,
  WOOD: 3,
  CONCRETE: 4,
  STEEL: 5,
  TNT: 6,
});

export const VOXEL_NAMES = Object.freeze([
  'air',
  'earth',
  'sand',
  'wood',
  'concrete',
  'steel',
  'tnt',
]);

export const VOXEL_BY_NAME = Object.freeze({
  air: VOXEL.AIR,
  earth: VOXEL.EARTH,
  sand: VOXEL.SAND,
  wood: VOXEL.WOOD,
  concrete: VOXEL.CONCRETE,
  steel: VOXEL.STEEL,
  tnt: VOXEL.TNT,
});

export function isSolid(id) {
  return id !== VOXEL.AIR;
}

export function isGranular(id) {
  return id === VOXEL.SAND;
}

export function isExplosive(id) {
  return id === VOXEL.TNT;
}
