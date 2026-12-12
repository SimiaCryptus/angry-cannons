/**
 * Projectile ballistics, swept voxel/target collisions, blast occlusion, and ammo specials.
 */
import { VOXEL, isExplosive } from '../world/voxel.js';
import { getMaterial } from './materials.js';
import { getAmmo } from './ammo.js';

let nextProjId = 1;

export function createProjectile(ammoId, pos, vel, difficulty = null) {
  const baseDef = getAmmo(ammoId);
  const damageScale = difficulty?.damageScale ?? 1;
  const blastRadiusScale = difficulty?.blastRadiusScale ?? 1;
  const def =
    damageScale === 1 && blastRadiusScale === 1
      ? baseDef
      : {
          ...baseDef,
          damage: baseDef.damage * damageScale,
          blastDamage: baseDef.blastDamage * damageScale,
          blastRadius: baseDef.blastRadius * blastRadiusScale,
        };
  return {
    id: nextProjId++,
    ammoId: def.id,
    def,
    damageScale,
    blastRadiusScale,
    pos: { x: pos.x, y: pos.y, z: pos.z },
    vel: { x: vel.x, y: vel.y, z: vel.z },
    radius: def.radius,
    bouncesLeft: def.bounces,
    penetrationsLeft: def.penetrationSteps || 0,
    specialUsed: false,
    age: 0,
    alive: true,
    trail: [],
  };
}

/**
 * Triggers an occluded spherical blast in the voxel world and against targets.
 * Sand and concrete attenuate blast energy along each ray until destroyed.
 */
export function applyBlast(world, targets, center, radius, baseDamage, events) {
  if (radius <= 0.1 || baseDamage <= 0) return;
  events.push({ type: 'blast', x: center.x, y: center.y, z: center.z, radius, power: baseDamage });

  const rCeil = Math.ceil(radius);
  const cx = Math.floor(center.x);
  const cy = Math.floor(center.y);
  const cz = Math.floor(center.z);
  const pendingTnt = [];

  for (let dy = -rCeil; dy <= rCeil; dy++) {
    for (let dz = -rCeil; dz <= rCeil; dz++) {
      for (let dx = -rCeil; dx <= rCeil; dx++) {
        const vx = cx + dx;
        const vy = cy + dy;
        const vz = cz + dz;
        if (!world.inBounds(vx, vy, vz)) continue;
        const id = world.get(vx, vy, vz);
        if (id === VOXEL.AIR) continue;

        const d = Math.hypot(vx + 0.5 - center.x, vy + 0.5 - center.y, vz + 0.5 - center.z);
        if (d > radius) continue;

        // Simple 3-step occlusion raycast from center -> voxel
        let attenuation = 1.0;
        const steps = Math.max(1, Math.ceil(d * 1.5));
        for (let s = 1; s < steps; s++) {
          const t = s / steps;
          const sx = Math.floor(center.x + (vx + 0.5 - center.x) * t);
          const sy = Math.floor(center.y + (vy + 0.5 - center.y) * t);
          const sz = Math.floor(center.z + (vz + 0.5 - center.z) * t);
          if (sx === vx && sy === vy && sz === vz) break;
          const sid = world.get(sx, sy, sz);
          if (sid !== VOXEL.AIR) {
            attenuation *= 1 - getMaterial(sid).blastAttenuation;
            if (attenuation < 0.08) break;
          }
        }

        const falloff = Math.max(0, 1 - d / (radius + 0.25));
        const dmg = baseDamage * falloff * attenuation;
        if (dmg < 2) continue;

        const res = world.damage(vx, vy, vz, dmg);
        if (res.destroyed) {
          events.push({ type: 'voxelBreak', x: vx, y: vy, z: vz, id: res.id, speed: 12 });
          if (isExplosive(res.id)) {
            pendingTnt.push({ x: vx + 0.5, y: vy + 0.5, z: vz + 0.5 });
          }
        }
      }
    }
  }

  // Damage targets in blast radius
  for (const t of targets) {
    if (!t.alive) continue;
    const d = Math.hypot(t.pos.x - center.x, t.pos.y - center.y, t.pos.z - center.z);
    if (d <= radius + t.radius) {
      const falloff = Math.max(0.15, 1 - d / (radius + t.radius + 0.3));
      t.hp -= baseDamage * falloff * 0.9;
      t.wobble = 1;
      if (t.hp <= 0) {
        t.alive = false;
        t.killReason = 'blast';
        events.push({
          type: 'targetKill',
          target: t,
          reason: 'blast',
          x: t.pos.x,
          y: t.pos.y,
          z: t.pos.z,
        });
      }
    }
  }

  // Chain-detonate TNT blocks
  for (const tnt of pendingTnt) {
    applyBlast(world, targets, tnt, 4.2, 175, events);
  }
}

/**
 * Triggers a projectile's mid-air special ability (Space / click).
 * Returns array of newly spawned child projectiles (e.g. for `split`).
 */
export function activateProjectileSpecial(proj, world, targets, events) {
  if (!proj.alive || proj.specialUsed || !proj.def.special) return [];
  proj.specialUsed = true;
  events.push({
    type: 'special',
    ammoId: proj.ammoId,
    x: proj.pos.x,
    y: proj.pos.y,
    z: proj.pos.z,
  });

  if (proj.def.special === 'split') {
    const children = [];
    const spreads = [
      { dy: 3.4, dz: -2.4 },
      { dy: 1.4, dz: 2.4 },
      { dy: -1.8, dz: -1.6 },
      { dy: -2.6, dz: 1.8 },
    ];
    const dmgScale = proj.damageScale ?? 1;
    const radScale = proj.blastRadiusScale ?? 1;
    for (const sp of spreads) {
      const child = createProjectile('iron', proj.pos, {
        x: proj.vel.x * 1.04,
        y: proj.vel.y + sp.dy,
        z: proj.vel.z + sp.dz,
      });
      child.damageScale = dmgScale;
      child.blastRadiusScale = radScale;
      child.radius = 0.36;
      child.def = {
        ...child.def,
        damage: 62 * dmgScale,
        blastRadius: 1.35 * radScale,
        blastDamage: 45 * dmgScale,
        bounces: 0,
      };
      child.bouncesLeft = 0;
      children.push(child);
    }
    proj.alive = false;
    return children;
  }

  if (proj.def.special === 'anvil') {
    proj.vel.x *= 0.08;
    proj.vel.z *= 0.08;
    proj.vel.y = Math.min(proj.vel.y - 16, -26);
    return [];
  }

  if (proj.def.special === 'boom') {
    applyBlast(world, targets, proj.pos, proj.def.blastRadius, proj.def.blastDamage, events);
    proj.alive = false;
    return [];
  }

  if (proj.def.special === 'drill') {
    proj.vel.x *= 1.35;
    proj.vel.y *= 1.2;
    proj.vel.z *= 1.35;
    proj.penetrationsLeft += 2;
    return [];
  }

  if (proj.def.special === 'boing') {
    proj.vel.y = Math.max(10, Math.abs(proj.vel.y) + 6);
    proj.bouncesLeft += 2;
    return [];
  }

  return [];
}

/**
 * Steps a single projectile with sub-stepped swept collision.
 */
export function stepProjectile(proj, world, targets, dt, gravity, wind, events) {
  if (!proj.alive) return;
  proj.age += dt;
  if (proj.age > 12) {
    proj.alive = false;
    return;
  }

  // Record breadcrumb trail
  if (
    proj.trail.length === 0 ||
    Math.hypot(
      proj.pos.x - proj.trail[proj.trail.length - 1].x,
      proj.pos.y - proj.trail[proj.trail.length - 1].y,
      proj.pos.z - proj.trail[proj.trail.length - 1].z
    ) > 0.65
  ) {
    proj.trail.push({ x: proj.pos.x, y: proj.pos.y, z: proj.pos.z });
    if (proj.trail.length > 64) proj.trail.shift();
  }

  proj.vel.x += wind[0] * 0.25 * dt;
  proj.vel.z += wind[1] * 0.25 * dt;
  proj.vel.y += gravity * dt;

  const speed = Math.hypot(proj.vel.x, proj.vel.y, proj.vel.z);
  const steps = Math.max(1, Math.ceil((speed * dt) / 0.32));
  const subDt = dt / steps;

  for (let s = 0; s < steps; s++) {
    if (!proj.alive) return;
    const nx = proj.pos.x + proj.vel.x * subDt;
    const ny = proj.pos.y + proj.vel.y * subDt;
    const nz = proj.pos.z + proj.vel.z * subDt;

    // 1. Direct bullseye target hit check
    for (const t of targets) {
      if (!t.alive) continue;
      const d = Math.hypot(nx - t.pos.x, ny - t.pos.y, nz - t.pos.z);
      if (d <= proj.radius + t.radius) {
        t.hp -= proj.def.damage * 1.4;
        t.wobble = 1;
        if (t.hp <= 0) {
          t.alive = false;
          t.killReason = 'direct';
          events.push({
            type: 'targetKill',
            target: t,
            reason: 'direct',
            x: t.pos.x,
            y: t.pos.y,
            z: t.pos.z,
          });
        }
        if (proj.def.blastRadius > 1.8) {
          applyBlast(
            world,
            targets,
            { x: nx, y: ny, z: nz },
            proj.def.blastRadius,
            proj.def.blastDamage,
            events
          );
          proj.alive = false;
          return;
        }
      }
    }

    // 2. Floor or voxel collision
    const vx = Math.floor(nx);
    const vy = Math.floor(ny);
    const vz = Math.floor(nz);

    if (ny < 0) {
      applyBlast(
        world,
        targets,
        { x: nx, y: 0.2, z: nz },
        proj.def.blastRadius,
        proj.def.blastDamage,
        events
      );
      proj.alive = false;
      return;
    }

    if (world.inBounds(vx, vy, vz) && world.isSolid(vx, vy, vz)) {
      const id = world.get(vx, vy, vz);
      const mat = getMaterial(id);

      // Estimate surface normal from previous cell
      const px = Math.floor(proj.pos.x);
      const py = Math.floor(proj.pos.y);
      const pz = Math.floor(proj.pos.z);
      let normX = px !== vx ? Math.sign(px - vx) : 0;
      let normY = py !== vy ? Math.sign(py - vy) : 0;
      let normZ = pz !== vz ? Math.sign(pz - vz) : 0;
      if (normX === 0 && normY === 0 && normZ === 0) normY = 1;
      const nl = Math.hypot(normX, normY, normZ);
      normX /= nl;
      normY /= nl;
      normZ /= nl;

      const vn = proj.vel.x * normX + proj.vel.y * normY + proj.vel.z * normZ;
      const incidence = Math.abs(vn) / Math.max(0.01, speed);

      // Kinetic damage scaled by impact speed & armor pierce
      const speedFactor = Math.max(0.4, Math.min(2.2, speed / 18));
      const armorFactor = id === VOXEL.STEEL ? 0.55 + proj.def.armorPierce : 1.0;
      const kineticDmg = proj.def.damage * speedFactor * armorFactor;
      const res = world.damage(vx, vy, vz, kineticDmg);

      events.push({
        type: 'voxelHit',
        x: vx,
        y: vy,
        z: vz,
        id,
        destroyed: res.destroyed,
        speed,
      });

      if (res.destroyed && isExplosive(res.id)) {
        applyBlast(world, targets, { x: vx + 0.5, y: vy + 0.5, z: vz + 0.5 }, 4.2, 175, events);
      }

      // Drill penetration
      if (proj.penetrationsLeft > 0 && res.destroyed) {
        proj.penetrationsLeft--;
        proj.vel.x *= 0.84;
        proj.vel.y *= 0.84;
        proj.vel.z *= 0.84;
        proj.pos.x = nx;
        proj.pos.y = ny;
        proj.pos.z = nz;
        continue;
      }

      // Glancing ricochet off steel or bouncy rubber ball
      const shouldBounce =
        proj.bouncesLeft > 0 &&
        (proj.ammoId === 'boing' ||
          (mat.ricochetAngle > 0 && incidence < mat.ricochetAngle && !res.destroyed));

      if (shouldBounce) {
        proj.bouncesLeft--;
        const rest =
          proj.ammoId === 'boing'
            ? proj.def.restitution
            : Math.max(proj.def.restitution, mat.restitution);
        proj.vel.x = (proj.vel.x - 2 * vn * normX) * rest;
        proj.vel.y = (proj.vel.y - 2 * vn * normY) * rest;
        proj.vel.z = (proj.vel.z - 2 * vn * normZ) * rest;
        events.push({ type: 'ricochet', x: nx, y: ny, z: nz, id, speed });
        continue;
      }

      // Detonate / stop on impact
      applyBlast(
        world,
        targets,
        { x: nx, y: ny, z: nz },
        proj.def.blastRadius,
        proj.def.blastDamage,
        events
      );
      proj.alive = false;
      return;
    }

    proj.pos.x = nx;
    proj.pos.y = ny;
    proj.pos.z = nz;

    // Out of bounds
    if (nx < -14 || nx > world.w + 18 || nz < -14 || nz > world.d + 14 || ny > world.h + 40) {
      proj.alive = false;
      return;
    }
  }
}
