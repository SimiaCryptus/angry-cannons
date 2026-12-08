/**
 * Granular cellular automata for sand slumping & avalanches (angle of repose ~45 deg).
 */
import { VOXEL } from '../world/voxel.js';

const DIAGS = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

/**
 * Runs one granular pass bottom-to-top. Returns number of sand cells moved.
 */
export function stepGranular(world, rng) {
  const { w, h, d } = world;
  let moved = 0;

  for (let y = 1; y < h; y++) {
    // Alternate scan direction each layer to reduce directional bias
    const flipX = (y & 1) === 1;
    for (let z = 0; z < d; z++) {
      for (let xi = 0; xi < w; xi++) {
        const x = flipX ? w - 1 - xi : xi;
        if (world.get(x, y, z) !== VOXEL.SAND) continue;

        // 1. Straight down
        if (world.get(x, y - 1, z) === VOXEL.AIR) {
          const hp = world.getHp(x, y, z);
          world.set(x, y - 1, z, VOXEL.SAND, hp);
          world.clear(x, y, z);
          moved++;
          continue;
        }

        // 2. Diagonal slump (angle of repose ~45 deg)
        const start = Math.floor(rng() * 4);
        for (let k = 0; k < 4; k++) {
          const [dx, dz] = DIAGS[(start + k) & 3];
          const nx = x + dx;
          const nz = z + dz;
          if (!world.inBounds(nx, y - 1, nz)) continue;
          if (world.get(nx, y, nz) === VOXEL.AIR && world.get(nx, y - 1, nz) === VOXEL.AIR) {
            const hp = world.getHp(x, y, z);
            world.set(nx, y - 1, nz, VOXEL.SAND, hp);
            world.clear(x, y, z);
            moved++;
            break;
          }
        }
      }
    }
  }
  return moved;
}
