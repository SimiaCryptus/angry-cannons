/**
 * Hybrid Structural Integrity Solver:
 * 1. Computes vertical compressive load & horizontal cantilever distance from anchored columns.
 * 2. Updates voxel strain (0..255) for diegetic cracks / editor stress heatmap.
 * 3. Shears overloaded or over-cantilevered voxels.
 * 4. Runs connectivity BFS from y = 0 to detach unsupported islands into dynamic clusters.
 */
import { VOXEL } from '../world/voxel.js';
import { getMaterial } from './materials.js';

const NEIGHBORS_6 = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];

const HORIZ_4 = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/**
 * Evaluates structural stress across the voxel grid without destroying anything.
 * Useful for both the live editor stress heatmap and the fracture pass.
 */
export function computeStructuralStress(world) {
  const { w, h, d } = world;
  const total = w * h * d;
  const colSupport = new Uint8Array(total); // 1 if vertically supported down to y=0
  const horizDist = new Uint16Array(total); // horizontal hops to nearest supported column
  const loadAbove = new Float32Array(total); // accumulated mass above
  horizDist.fill(0xffff);

  // 1. Vertical column support sweep (bottom -> top)
  const queue = new Int32Array(total);
  let qHead = 0;
  let qTail = 0;

  for (let y = 0; y < h; y++) {
    for (let z = 0; z < d; z++) {
      for (let x = 0; x < w; x++) {
        const i = world.idx(x, y, z);
        const id = world.data[i];
        if (id === VOXEL.AIR) continue;
        if (y === 0 || colSupport[world.idx(x, y - 1, z)] === 1) {
          colSupport[i] = 1;
          horizDist[i] = 0;
          queue[qTail++] = i;
        }
      }
    }
  }

  // 2. Multi-source BFS for horizontal cantilever distance (same-layer or stepping up from support)
  while (qHead < qTail) {
    const cur = queue[qHead++];
    const x = cur % w;
    const rem = (cur - x) / w;
    const z = rem % d;
    const y = (rem - z) / d;
    const curDist = horizDist[cur];
    const curId = world.data[cur];
    const curMat = getMaterial(curId);
    // Sand cannot transmit cantilever tension at all
    if (curMat.cantileverReach === 0 && curDist > 0) continue;

    for (let k = 0; k < 4; k++) {
      const nx = x + HORIZ_4[k][0];
      const nz = z + HORIZ_4[k][1];
      if (nx < 0 || nx >= w || nz < 0 || nz >= d) continue;
      const ni = world.idx(nx, y, nz);
      const nid = world.data[ni];
      if (nid === VOXEL.AIR) continue;
      const nd = curDist + 1;
      if (nd < horizDist[ni]) {
        horizDist[ni] = nd;
        queue[qTail++] = ni;
      }
    }
    // Also allow upward transfer from cantilevered beams
    if (y + 1 < h) {
      const ui = world.idx(x, y + 1, z);
      if (world.data[ui] !== VOXEL.AIR && curDist < horizDist[ui]) {
        horizDist[ui] = curDist;
        queue[qTail++] = ui;
      }
    }
  }

  // 3. Top-down compressive load accumulation
  for (let y = h - 1; y >= 0; y--) {
    for (let z = 0; z < d; z++) {
      for (let x = 0; x < w; x++) {
        const i = world.idx(x, y, z);
        const id = world.data[i];
        if (id === VOXEL.AIR) continue;
        const mat = getMaterial(id);
        const totalMass = loadAbove[i] + mat.density;
        if (y > 0) {
          const bi = world.idx(x, y - 1, z);
          if (world.data[bi] !== VOXEL.AIR) {
            loadAbove[bi] += totalMass;
          }
        }
      }
    }
  }

  // 4. Write normalized strain (0..255) onto world.strain
  const overstressed = [];
  for (let y = 0; y < h; y++) {
    for (let z = 0; z < d; z++) {
      for (let x = 0; x < w; x++) {
        const i = world.idx(x, y, z);
        const id = world.data[i];
        if (id === VOXEL.AIR) {
          world.strain[i] = 0;
          continue;
        }
        const mat = getMaterial(id);
        const hpRatio = Math.max(0.2, world.hp[i] / Math.max(1, mat.maxHp));
        const effReach = mat.cantileverReach * hpRatio;
        const effComp = mat.maxCompression * hpRatio;

        const hd = horizDist[i];
        let cantRatio = 0;
        if (hd === 0xffff) {
          cantRatio = 2.0; // floating!
        } else if (hd > 0) {
          cantRatio = effReach <= 0 ? 2.0 : hd / effReach;
        }
        const compRatio = effComp > 0 ? loadAbove[i] / effComp : 0;
        const dmgStrain = (1 - world.hp[i] / Math.max(1, mat.maxHp)) * 0.7;
        const ratio = Math.max(cantRatio, compRatio, dmgStrain);

        world.strain[i] = Math.max(0, Math.min(255, Math.round(ratio * 220)));
        if (y > 0 && (cantRatio > 1.05 || compRatio > 1.05)) {
          overstressed.push({ x, y, z, id, ratio, cantRatio, compRatio });
        }
      }
    }
  }

  return { overstressed };
}

/**
 * Runs a full structural integrity step:
 * - Fractures voxels that exceed compressive or cantilever yield thresholds.
 * - Detaches any connected components no longer anchored to y = 0.
 * Returns { fractured: [{x,y,z,id}], detachedClusters: [ [{x,y,z,id,hp}, ...] ] }.
 */
export function solveStructuralIntegrity(world) {
  const { overstressed } = computeStructuralStress(world);
  const fractured = [];

  // Shear overstressed voxels (highest ratio first, capped per pass for dramatic progressive collapse)
  if (overstressed.length > 0) {
    overstressed.sort((a, b) => b.ratio - a.ratio);
    const limit = Math.min(overstressed.length, 48);
    for (let k = 0; k < limit; k++) {
      const cell = overstressed[k];
      if (world.get(cell.x, cell.y, cell.z) === VOXEL.AIR) continue;
      // Sand slumps via granular pass unless truly floating (cantRatio >= 2)
      if (cell.id === VOXEL.SAND && cell.cantRatio < 1.9) continue;
      const mat = getMaterial(cell.id);
      const excess = (cell.ratio - 1.0) * mat.maxHp * 0.85 + 12;
      const res = world.damage(cell.x, cell.y, cell.z, excess);
      if (res.destroyed) {
        fractured.push({ x: cell.x, y: cell.y, z: cell.z, id: res.id });
      }
    }
  }

  // Connectivity BFS from y = 0 anchored voxels
  const { w, h, d } = world;
  const total = w * h * d;
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let qHead = 0;
  let qTail = 0;

  for (let z = 0; z < d; z++) {
    for (let x = 0; x < w; x++) {
      const i = world.idx(x, 0, z);
      if (world.data[i] !== VOXEL.AIR) {
        visited[i] = 1;
        queue[qTail++] = i;
      }
    }
  }

  while (qHead < qTail) {
    const cur = queue[qHead++];
    const x = cur % w;
    const rem = (cur - x) / w;
    const z = rem % d;
    const y = (rem - z) / d;
    for (let k = 0; k < 6; k++) {
      const nx = x + NEIGHBORS_6[k][0];
      const ny = y + NEIGHBORS_6[k][1];
      const nz = z + NEIGHBORS_6[k][2];
      if (nx < 0 || nx >= w || ny < 0 || ny >= h || nz < 0 || nz >= d) continue;
      const ni = world.idx(nx, ny, nz);
      if (visited[ni] === 0 && world.data[ni] !== VOXEL.AIR) {
        visited[ni] = 1;
        queue[qTail++] = ni;
      }
    }
  }

  // Collect disconnected islands into detached clusters
  const detachedClusters = [];
  for (let y = 1; y < h; y++) {
    for (let z = 0; z < d; z++) {
      for (let x = 0; x < w; x++) {
        const i = world.idx(x, y, z);
        if (world.data[i] === VOXEL.AIR || visited[i] === 1) continue;
        // Flood-fill this floating island
        const island = [];
        qHead = 0;
        qTail = 0;
        visited[i] = 1;
        queue[qTail++] = i;
        while (qHead < qTail) {
          const cur = queue[qHead++];
          const cx = cur % w;
          const crem = (cur - cx) / w;
          const cz = crem % d;
          const cy = (crem - cz) / d;
          const cid = world.data[cur];
          const chp = world.hp[cur];
          island.push({ x: cx, y: cy, z: cz, id: cid, hp: chp });
          world.data[cur] = VOXEL.AIR;
          world.hp[cur] = 0;
          world.strain[cur] = 0;

          for (let k = 0; k < 6; k++) {
            const nx = cx + NEIGHBORS_6[k][0];
            const ny = cy + NEIGHBORS_6[k][1];
            const nz = cz + NEIGHBORS_6[k][2];
            if (nx < 0 || nx >= w || ny < 0 || ny >= h || nz < 0 || nz >= d) continue;
            const ni = world.idx(nx, ny, nz);
            if (visited[ni] === 0 && world.data[ni] !== VOXEL.AIR) {
              visited[ni] = 1;
              queue[qTail++] = ni;
            }
          }
        }
        if (island.length > 0) {
          detachedClusters.push(island);
          world.version++;
        }
      }
    }
  }

  world.dirtyStructural = false;
  return { fractured, detachedClusters };
}
