/**
 * Detached dynamic voxel clusters (falling/toppling chunks that crush structures & targets).
 */
import { VOXEL } from '../world/voxel.js';
import { getMaterial } from './materials.js';

let nextClusterId = 1;

export function createCluster(cells, initialVel = { x: 0, y: 0, z: 0 }) {
  let mass = 0;
  let cx = 0;
  let cy = 0;
  let cz = 0;
  for (const c of cells) {
    const m = Math.max(0.5, getMaterial(c.id).density);
    mass += m;
    cx += (c.x + 0.5) * m;
    cy += (c.y + 0.5) * m;
    cz += (c.z + 0.5) * m;
  }
  cx /= mass;
  cy /= mass;
  cz /= mass;

  const localCells = cells.map((c) => ({
    dx: c.x + 0.5 - cx,
    dy: c.y + 0.5 - cy,
    dz: c.z + 0.5 - cz,
    id: c.id,
    hp: c.hp,
  }));

  return {
    id: nextClusterId++,
    pos: { x: cx, y: cy, z: cz },
    vel: { x: initialVel.x, y: initialVel.y, z: initialVel.z },
    rot: { x: 0, y: 0, z: 0 },
    angVel: {
      x: Math.sin(cx * 3.1) * 0.6,
      y: Math.cos(cz * 2.7) * 0.35,
      z: Math.cos(cy * 2.3) * 0.65,
    },
    mass,
    cells: localCells,
    sleepTime: 0,
    alive: true,
  };
}

/**
 * Steps a dynamic cluster under gravity, checks collisions with static world & targets,
 * applies crush damage on high-speed impact, and settles back onto the grid when calm.
 */
export function stepCluster(cluster, world, targets, dt, gravity, events) {
  if (!cluster.alive) return;

  cluster.vel.y += gravity * dt;
  const nextX = cluster.pos.x + cluster.vel.x * dt;
  const nextY = cluster.pos.y + cluster.vel.y * dt;
  const nextZ = cluster.pos.z + cluster.vel.z * dt;

  // Check if any cell hits floor or solid voxel
  let collided = false;
  const hitCells = [];

  for (const c of cluster.cells) {
    const wx = Math.floor(nextX + c.dx);
    const wy = Math.floor(nextY + c.dy);
    const wz = Math.floor(nextZ + c.dz);

    if (wy < 0) {
      collided = true;
      break;
    }
    if (world.inBounds(wx, wy, wz) && world.isSolid(wx, wy, wz)) {
      collided = true;
      hitCells.push({ wx, wy, wz, cell: c });
    }
  }

  // Check target crushing along path
  const speed = Math.hypot(cluster.vel.x, cluster.vel.y, cluster.vel.z);
  if (speed > 2.2) {
    for (const t of targets) {
      if (!t.alive) continue;
      for (const c of cluster.cells) {
        const wx = nextX + c.dx;
        const wy = nextY + c.dy;
        const wz = nextZ + c.dz;
        const d = Math.hypot(wx - t.pos.x, wy - t.pos.y, wz - t.pos.z);
        if (d < t.radius + 0.55) {
          const crushDmg = speed * Math.min(24, cluster.mass * 1.4);
          t.hp -= crushDmg;
          t.wobble = 1;
          if (t.hp <= 0) {
            t.alive = false;
            t.killReason = 'crush';
            events.push({
              type: 'targetKill',
              target: t,
              reason: 'crush',
              x: t.pos.x,
              y: t.pos.y,
              z: t.pos.z,
            });
          }
          break;
        }
      }
    }
  }

  if (!collided) {
    cluster.pos.x = nextX;
    cluster.pos.y = nextY;
    cluster.pos.z = nextZ;
    cluster.rot.x += cluster.angVel.x * dt;
    cluster.rot.y += cluster.angVel.y * dt;
    cluster.rot.z += cluster.angVel.z * dt;
    cluster.sleepTime = 0;

    // Out-of-bounds cleanup
    if (cluster.pos.y < -8 || cluster.pos.x < -12 || cluster.pos.x > world.w + 12) {
      cluster.alive = false;
    }
    return;
  }

  // Impact! Apply kinetic crush damage to struck voxels and the cluster itself
  const impactSpeed = Math.abs(cluster.vel.y) + Math.hypot(cluster.vel.x, cluster.vel.z) * 0.5;
  if (impactSpeed > 3.5) {
    const energy = impactSpeed * Math.min(18, Math.sqrt(cluster.mass) * 4.5);
    events.push({
      type: 'clusterImpact',
      mass: cluster.mass,
      speed: impactSpeed,
      x: cluster.pos.x,
      y: cluster.pos.y,
      z: cluster.pos.z,
    });

    for (const h of hitCells) {
      const res = world.damage(h.wx, h.wy, h.wz, energy);
      if (res.destroyed) {
        events.push({
          type: 'voxelBreak',
          x: h.wx,
          y: h.wy,
          z: h.wz,
          id: res.id,
          speed: impactSpeed,
        });
      }
      // Also damage the falling cell
      h.cell.hp -= energy * 0.75;
    }

    // Filter out shattered cells from cluster
    const survivors = [];
    for (const c of cluster.cells) {
      if (c.hp > 0) {
        survivors.push(c);
      } else {
        const wx = Math.floor(cluster.pos.x + c.dx);
        const wy = Math.floor(cluster.pos.y + c.dy);
        const wz = Math.floor(cluster.pos.z + c.dz);
        events.push({ type: 'voxelBreak', x: wx, y: wy, z: wz, id: c.id, speed: impactSpeed });
      }
    }
    cluster.cells = survivors;
    if (cluster.cells.length === 0) {
      cluster.alive = false;
      return;
    }
  }

  // Bounce / damp velocity
  cluster.vel.y = -cluster.vel.y * 0.16;
  cluster.vel.x *= 0.55;
  cluster.vel.z *= 0.55;
  cluster.angVel.x *= 0.4;
  cluster.angVel.y *= 0.4;
  cluster.angVel.z *= 0.4;

  if (Math.hypot(cluster.vel.x, cluster.vel.y, cluster.vel.z) < 1.2) {
    cluster.sleepTime += dt;
  }

  // Settle back into the static voxel grid once asleep (or dissolve tiny 1-2 voxel rubble)
  if (cluster.sleepTime >= 0.28) {
    if (cluster.cells.length >= 2) {
      for (const c of cluster.cells) {
        const wx = Math.floor(cluster.pos.x + c.dx);
        const wy = Math.floor(cluster.pos.y + c.dy);
        const wz = Math.floor(cluster.pos.z + c.dz);
        if (world.inBounds(wx, wy, wz) && world.get(wx, wy, wz) === VOXEL.AIR) {
          world.set(wx, wy, wz, c.id, Math.max(8, c.hp));
        }
      }
    }
    cluster.alive = false;
  }
}
