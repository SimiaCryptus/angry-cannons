/**
 * Visual effects pool: voxel debris splinters, blast shockwaves, cannon smoke puffs, and screen shake.
 */
import * as THREE from 'three';

const MAX_PARTICLES = 600;

export class EffectsPool {
  constructor(scene) {
    this.scene = scene;
    this.particles = [];
    this.shockwaves = [];
    this.shake = 0;
    this.reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const geo = new THREE.BoxGeometry(0.32, 0.32, 0.32);
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.65, metalness: 0.1 });
    this.mesh = new THREE.InstancedMesh(geo, mat, MAX_PARTICLES);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);

    this._dummy = new THREE.Object3D();
    this._color = new THREE.Color();
    this._waveGeo = new THREE.SphereGeometry(1, 16, 12);
  }

  spawnDebris(x, y, z, color, count = 6, speed = 7) {
    const n = this.reducedMotion ? Math.max(1, Math.floor(count * 0.4)) : count;
    for (let i = 0; i < n; i++) {
      if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
      const ang = Math.random() * Math.PI * 2;
      const spd = (0.4 + Math.random() * 0.9) * speed;
      this.particles.push({
        x: x + (Math.random() - 0.5) * 0.6,
        y: y + (Math.random() - 0.5) * 0.6,
        z: z + (Math.random() - 0.5) * 0.6,
        vx: Math.cos(ang) * spd,
        vy: 2.5 + Math.random() * spd * 0.85,
        vz: Math.sin(ang) * spd,
        rot: Math.random() * 6.28,
        vrot: (Math.random() - 0.5) * 10,
        scale: 0.55 + Math.random() * 0.85,
        life: 0,
        maxLife: 0.55 + Math.random() * 0.65,
        color: color.clone(),
      });
    }
  }

  spawnBlast(x, y, z, radius, color) {
    this.shake = Math.min(1.2, this.shake + Math.min(0.8, radius * 0.16));
    const mat = new THREE.MeshBasicMaterial({
      color: color.clone(),
      transparent: true,
      opacity: 0.62,
      wireframe: false,
    });
    const sphere = new THREE.Mesh(this._waveGeo, mat);
    sphere.position.set(x, y, z);
    sphere.scale.setScalar(0.3);
    this.scene.add(sphere);
    this.shockwaves.push({
      mesh: sphere,
      maxRadius: Math.max(1.2, radius * 1.15),
      life: 0,
      maxLife: 0.34,
    });
    this.spawnDebris(x, y, z, color, 14, 11);
  }

  update(dt) {
    this.shake = Math.max(0, this.shake - dt * 3.2);

    // Update particles
    let write = 0;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) continue;
      p.vy -= 22 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.15) {
        p.y = 0.15;
        p.vy *= -0.3;
        p.vx *= 0.65;
        p.vz *= 0.65;
      }
      p.rot += p.vrot * dt;

      const fade = 1 - p.life / p.maxLife;
      this._dummy.position.set(p.x, p.y, p.z);
      this._dummy.rotation.set(p.rot, p.rot * 0.7, 0);
      this._dummy.scale.setScalar(p.scale * fade);
      this._dummy.updateMatrix();
      this.mesh.setMatrixAt(write, this._dummy.matrix);
      this.mesh.setColorAt(write, p.color);
      this.particles[write] = p;
      write++;
    }
    this.particles.length = write;
    this.mesh.count = write;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;

    // Update shockwave spheres
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const w = this.shockwaves[i];
      w.life += dt;
      if (w.life >= w.maxLife) {
        this.scene.remove(w.mesh);
        w.mesh.material.dispose();
        this.shockwaves.splice(i, 1);
        continue;
      }
      const t = w.life / w.maxLife;
      const ease = 1 - Math.pow(1 - t, 3);
      w.mesh.scale.setScalar(0.3 + ease * w.maxRadius);
      w.mesh.material.opacity = (1 - t) * 0.55;
    }
  }
}
