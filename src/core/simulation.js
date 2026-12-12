/**
 * Headless fixed-timestep simulation for Angry Cannons.
 * Manages cannon firing, projectiles, granular sand, structural integrity,
 * detached clusters, bullseye targets, scoring, combos, and win/loss state.
 */
import { getMaterial } from './materials.js';
import { buildWorld } from '../world/level-loader.js';
import { mulberry32 } from './rng.js';
import { stepGranular } from './granular.js';
import { solveStructuralIntegrity, computeStructuralStress } from './structural.js';
import { createCluster, stepCluster } from './cluster.js';
import { createProjectile, stepProjectile, activateProjectileSpecial } from './projectile.js';
import { createTarget } from './target.js';
import { getDifficultyConfig } from '../difficultyConfig.js';

export const GRAVITY = -22.0;
export const FIXED_DT = 1 / 60;

export class Simulation {
  constructor(level, seed = 1337, difficultyConfig = null) {
    this.level = level;
    this.difficulty = difficultyConfig || getDifficultyConfig('grade-10');
    this.classicMode = Boolean(level.classic || (level.size && level.size[2] === 1));
    this.rng = mulberry32(seed);
    this.world = buildWorld(level);
    this.initialWorld = this.world.clone();

    this.cannon = {
      pos: {
        x: level.cannon.pos[0] + 0.5,
        y: level.cannon.pos[1] + 0.5,
        z: level.cannon.pos[2] + 0.5,
      },
      yaw: this.classicMode ? 0 : level.cannon.yaw || 0, // degrees (-45..45 around +X)
      pitch: level.cannon.pitch || 32, // degrees (5..78)
      power: level.cannon.power || 24, // muzzle speed
      maxPower: level.cannon.maxPower || 38,
      recoil: 0,
    };

    const baseAmmo = [...level.ammo];
    const ammoDelta = this.difficulty.ammoDelta || 0;
    if (ammoDelta > 0) {
      for (let i = 0; i < ammoDelta; i++) {
        baseAmmo.push('iron');
      }
    } else if (ammoDelta < 0) {
      const minAmmo = Math.min(
        baseAmmo.length,
        Math.max(3, Math.ceil(level.targets.length * 0.75))
      );
      const nextLen = Math.max(minAmmo, baseAmmo.length + ammoDelta);
      baseAmmo.length = nextLen;
    }
    this.ammoQueue = baseAmmo;
    this.selectedAmmoIndex = 0;

    const hpScale = this.difficulty.targetHpScale ?? 1;
    this.targets = level.targets.map((spec, i) => {
      const t = createTarget(spec, i);
      if (hpScale !== 1) {
        const scaledHp = Math.max(10, Math.round(t.maxHp * hpScale));
        t.hp = scaledHp;
        t.maxHp = scaledHp;
      }
      return t;
    });
    this.projectiles = [];
    this.clusters = [];
    const baseWind = level.wind || [0, 0];
    const windScale = this.difficulty.windScale ?? 1;
    this.wind = [baseWind[0] * windScale || 0, baseWind[1] * windScale || 0];

    this.score = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.shotsFired = 0;
    this.status = 'playing'; // 'playing' | 'won' | 'lost'
    this.settleTimer = 0;
    this.elapsed = 0;
    this._granularAccum = 0;
    this._structuralAccum = 0;
    this.events = [];

    computeStructuralStress(this.world);
  }

  getRemainingTargets() {
    let n = 0;
    for (const t of this.targets) if (t.alive) n++;
    return n;
  }

  getActiveAmmo() {
    if (this.ammoQueue.length === 0) return null;
    const idx = Math.max(0, Math.min(this.ammoQueue.length - 1, this.selectedAmmoIndex));
    return this.ammoQueue[idx];
  }

  selectAmmo(index) {
    if (index >= 0 && index < this.ammoQueue.length) {
      this.selectedAmmoIndex = index;
    }
  }

  setAim(yaw, pitch, power) {
    this.cannon.yaw = this.classicMode ? 0 : Math.max(-55, Math.min(55, yaw));
    this.cannon.pitch = Math.max(4, Math.min(80, pitch));
    this.cannon.power = Math.max(8, Math.min(this.cannon.maxPower, power));
  }

  getMuzzleVelocity() {
    const pitchRad = (this.cannon.pitch * Math.PI) / 180;
    const yawRad = (this.cannon.yaw * Math.PI) / 180;
    const horiz = Math.cos(pitchRad) * this.cannon.power;
    return {
      x: Math.cos(yawRad) * horiz,
      y: Math.sin(pitchRad) * this.cannon.power,
      z: Math.sin(yawRad) * horiz,
    };
  }

  getMuzzlePos() {
    const v = this.getMuzzleVelocity();
    const l = Math.hypot(v.x, v.y, v.z) || 1;
    return {
      x: this.cannon.pos.x + (v.x / l) * 1.4,
      y: this.cannon.pos.y + 0.65 + (v.y / l) * 1.4,
      z: this.cannon.pos.z + (v.z / l) * 1.4,
    };
  }

  setDifficulty(difficultyConfig) {
    this.difficulty = difficultyConfig || getDifficultyConfig('grade-10');
  }

  /**
   * Computes parabolic trajectory preview points for the HUD / 3D aim arc.
   */
  getTrajectoryPreview(steps = this.difficulty?.trajectorySteps ?? 22, stepDt = 0.065) {
    if (steps <= 0) return [];
    const pts = [];
    const pos = this.getMuzzlePos();
    const vel = this.getMuzzleVelocity();
    let x = pos.x;
    let y = pos.y;
    let z = pos.z;
    let vx = vel.x;
    let vy = vel.y;
    let vz = vel.z;
    for (let i = 0; i < steps; i++) {
      pts.push({ x, y, z });
      vx += this.wind[0] * 0.25 * stepDt;
      vz += this.wind[1] * 0.25 * stepDt;
      vy += GRAVITY * stepDt;
      x += vx * stepDt;
      y += vy * stepDt;
      z += vz * stepDt;
      if (y < 0) break;
    }
    return pts;
  }

  fire() {
    if (this.status !== 'playing') return null;
    if (this.ammoQueue.length === 0) return null;
    const idx = Math.max(0, Math.min(this.ammoQueue.length - 1, this.selectedAmmoIndex));
    const ammoId = this.ammoQueue.splice(idx, 1)[0];
    if (this.selectedAmmoIndex >= this.ammoQueue.length) {
      this.selectedAmmoIndex = Math.max(0, this.ammoQueue.length - 1);
    }

    const pos = this.getMuzzlePos();
    const vel = this.getMuzzleVelocity();
    const proj = createProjectile(ammoId, pos, vel, this.difficulty);
    this.projectiles.push(proj);
    this.cannon.recoil = 1.0;
    this.shotsFired++;
    this.settleTimer = 0;
    this.events.push({ type: 'fire', ammoId, x: pos.x, y: pos.y, z: pos.z });
    return proj;
  }

  triggerSpecial() {
    if (this.classicMode) return false;
    const newChildren = [];
    for (const p of this.projectiles) {
      if (p.alive && !p.specialUsed && p.def.special) {
        const children = activateProjectileSpecial(p, this.world, this.targets, this.events);
        newChildren.push(...children);
      }
    }
    if (newChildren.length > 0) {
      this.projectiles.push(...newChildren);
    }
    return newChildren.length > 0;
  }

  _bumpCombo(amount = 1) {
    this.combo = Math.min(5, this.combo + amount);
    this.comboTimer = 2.6;
  }

  _stepTargets(dt) {
    for (const t of this.targets) {
      if (!t.alive) continue;
      t.wobble = Math.max(0, t.wobble - dt * 2.5);

      const gx = Math.floor(t.pos.x);
      const gy = Math.floor(t.pos.y);
      const gz = Math.floor(t.pos.z);

      // Check support depending on target kind
      let supported = false;
      if (t.kind === 'hanging') {
        supported = this.world.isSolid(gx, gy + 1, gz) || this.world.isSolid(gx, gy - 1, gz);
      } else {
        supported = gy <= 0 || this.world.isSolid(gx, gy - 1, gz);
      }

      if (!supported) {
        t.falling = true;
        t.vel.y += GRAVITY * dt;
        const dy = t.vel.y * dt;
        t.pos.y += dy;
        t.fallDistance += Math.abs(dy);

        const nextGy = Math.floor(t.pos.y - 0.35);
        if (
          nextGy < 0 ||
          (this.world.inBounds(gx, nextGy, gz) && this.world.isSolid(gx, nextGy, gz))
        ) {
          // Impact on landing
          if (t.fallDistance >= 1.8) {
            t.hp -= t.fallDistance * 22;
            t.wobble = 1;
            if (t.hp <= 0) {
              t.alive = false;
              t.killReason = 'fall';
              this.events.push({
                type: 'targetKill',
                target: t,
                reason: 'fall',
                x: t.pos.x,
                y: t.pos.y,
                z: t.pos.z,
              });
            }
          }
          t.pos.y = nextGy + 1.5;
          t.vel.y = 0;
          t.falling = false;
          t.fallDistance = 0;
        }
      } else {
        t.vel.y = 0;
        t.falling = false;
        t.fallDistance = 0;
      }
    }
  }

  step(dt = FIXED_DT) {
    this.elapsed += dt;
    this.events.length = 0;
    this.cannon.recoil = Math.max(0, this.cannon.recoil - dt * 4.5);

    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }

    // 1. Step projectiles
    for (const p of this.projectiles) {
      stepProjectile(p, this.world, this.targets, dt, GRAVITY, this.wind, this.events);
    }
    this.projectiles = this.projectiles.filter((p) => p.alive);

    // 2. Granular sand avalanches (20 Hz)
    this._granularAccum += dt;
    let sandMoved = 0;
    if (this._granularAccum >= 0.05) {
      this._granularAccum -= 0.05;
      sandMoved = stepGranular(this.world, this.rng);
      if (sandMoved > 0) {
        this.events.push({ type: 'sandSlide', count: sandMoved });
      }
    }

    // 3. Structural integrity & detachment solver (when dirty, throttled to ~15 Hz)
    this._structuralAccum += dt;
    if (this.world.dirtyStructural && this._structuralAccum >= 0.065) {
      this._structuralAccum = 0;
      const { fractured, detachedClusters } = solveStructuralIntegrity(this.world);
      for (const f of fractured) {
        this.events.push({ type: 'voxelBreak', x: f.x, y: f.y, z: f.z, id: f.id, speed: 6 });
      }
      for (const island of detachedClusters) {
        const cl = createCluster(island, { x: 0, y: -0.6, z: 0 });
        this.clusters.push(cl);
        this.events.push({
          type: 'collapse',
          mass: cl.mass,
          count: island.length,
          x: cl.pos.x,
          y: cl.pos.y,
          z: cl.pos.z,
        });
      }
    }

    // 4. Step dynamic falling clusters
    for (const cl of this.clusters) {
      stepCluster(cl, this.world, this.targets, dt, GRAVITY, this.events);
    }
    this.clusters = this.clusters.filter((c) => c.alive);

    // 5. Step targets (falling / unsupported)
    this._stepTargets(dt);

    // 6. Process scoring from events
    const scoreMult = this.difficulty?.scoreMultiplier ?? 1;
    for (const ev of this.events) {
      if (ev.type === 'voxelBreak' || (ev.type === 'voxelHit' && ev.destroyed)) {
        const mat = getMaterial(ev.id);
        const mult = 1 + Math.min(4, Math.floor(this.combo));
        this.score += Math.round(mat.scoreValue * mult * scoreMult);
        this._bumpCombo(0.15);
      } else if (ev.type === 'targetKill') {
        this._bumpCombo(1.0);
        const mult = 1 + Math.min(4, Math.floor(this.combo));
        const bonus =
          ev.reason === 'crush' || ev.reason === 'fall' ? 750 : ev.reason === 'direct' ? 500 : 250;
        this.score += Math.round((ev.target.score + bonus) * mult * scoreMult);
      }
    }

    // 7. Win / Loss settle check
    const activeMotion =
      this.projectiles.length > 0 ||
      this.clusters.length > 0 ||
      sandMoved > 0 ||
      this.targets.some((t) => t.alive && t.falling);

    if (this.status === 'playing') {
      const remainingTargets = this.getRemainingTargets();
      if (remainingTargets === 0) {
        if (!activeMotion) {
          this.settleTimer += dt;
          if (this.settleTimer >= 0.75) {
            // Award unused shot bonus
            const scoreMult = this.difficulty?.scoreMultiplier ?? 1;
            this.score += Math.round(this.ammoQueue.length * 1500 * scoreMult);
            this.status = 'won';
            this.events.push({ type: 'levelWon', score: this.score, stars: this.getStars() });
          }
        } else {
          this.settleTimer = 0;
        }
      } else if (this.ammoQueue.length === 0 && !activeMotion) {
        this.settleTimer += dt;
        if (this.settleTimer >= 1.2) {
          this.status = 'lost';
          this.events.push({ type: 'levelLost', remaining: remainingTargets });
        }
      } else {
        this.settleTimer = 0;
      }
    }

    return this.events;
  }

  getStars() {
    const thresholds = this.level.stars || [1500, 3500, 6000];
    if (this.status !== 'won') return 0;
    if (this.score >= thresholds[2]) return 3;
    if (this.score >= thresholds[1]) return 2;
    return 1;
  }

  getTension() {
    if (this.status !== 'playing') return 0;
    const remTargets = this.getRemainingTargets();
    if (remTargets === 0) return 0;
    if (this.ammoQueue.length === 0) return 1;
    if (this.ammoQueue.length === 1) return 0.75;
    if (this.ammoQueue.length === 2) return 0.35;
    return 0;
  }
}
