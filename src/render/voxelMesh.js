/**
 * High-FPS InstancedMesh voxel renderer with neighbor-occlusion culling,
 * per-voxel damage/strain tinting, and live structural stress heatmap mode.
 */
import * as THREE from 'three';
import { VOXEL } from '../world/voxel.js';
import { getMaterial } from '../core/materials.js';

const MAX_INSTANCES = 32768;

export class VoxelMesh {
  constructor(scene) {
    this.geometry = new THREE.BoxGeometry(0.985, 0.985, 0.985);
    this.material = new THREE.MeshStandardMaterial({
      roughness: 0.68,
      metalness: 0.12,
    });
    this.mesh = new THREE.InstancedMesh(this.geometry, this.material, MAX_INSTANCES);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);

    this.lastVersion = -1;
    this.stressMode = false;
    this._dummy = new THREE.Object3D();
    this._color = new THREE.Color();
    this._indexToVoxel = [];
  }

  getVoxelAtInstance(instanceId) {
    return this._indexToVoxel[instanceId] || null;
  }

  sync(world, sceneTheme, forceColor = false) {
    if (!world || !sceneTheme) return;
    if (world.version === this.lastVersion && !forceColor) return;
    this.lastVersion = world.version;

    const { w, h, d } = world;
    let count = 0;
    this._indexToVoxel.length = 0;

    for (let y = 0; y < h; y++) {
      for (let z = 0; z < d; z++) {
        for (let x = 0; x < w; x++) {
          const id = world.get(x, y, z);
          if (id === VOXEL.AIR) continue;

          // Skip completely buried interior voxels (all 6 neighbors solid)
          if (
            x > 0 &&
            x < w - 1 &&
            y > 0 &&
            y < h - 1 &&
            z > 0 &&
            z < d - 1 &&
            world.get(x + 1, y, z) !== VOXEL.AIR &&
            world.get(x - 1, y, z) !== VOXEL.AIR &&
            world.get(x, y + 1, z) !== VOXEL.AIR &&
            world.get(x, y - 1, z) !== VOXEL.AIR &&
            world.get(x, y, z + 1) !== VOXEL.AIR &&
            world.get(x, y, z - 1) !== VOXEL.AIR
          ) {
            continue;
          }

          if (count >= MAX_INSTANCES) break;

          this._dummy.position.set(x + 0.5, y + 0.5, z + 0.5);
          this._dummy.scale.set(1, 1, 1);
          this._dummy.updateMatrix();
          this.mesh.setMatrixAt(count, this._dummy.matrix);

          const strain = world.getStrain(x, y, z) / 255;
          if (this.stressMode) {
            this._color
              .copy(sceneTheme.colors.stressLow)
              .lerp(sceneTheme.colors.stressHigh, Math.min(1, strain * 1.15));
          } else {
            const base = sceneTheme.colors[id] || sceneTheme.colors[VOXEL.WOOD];
            this._color.copy(base);
            // Subtle deterministic per-voxel tonal variation for crisp cartoon readability
            const hash = ((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) & 15;
            const jitter = 0.94 + (hash / 15) * 0.12;
            this._color.multiplyScalar(jitter);
            // Darken / warm-tint damaged or strained voxels
            const hp = world.getHp(x, y, z);
            const maxHp = Math.max(1, getMaterial(id).maxHp);
            const dmg = 1 - hp / maxHp;
            if (dmg > 0.05) {
              this._color.lerp(sceneTheme.colors.stressHigh, dmg * 0.45);
              this._color.multiplyScalar(1 - dmg * 0.25);
            }
          }

          this.mesh.setColorAt(count, this._color);
          this._indexToVoxel[count] = [x, y, z];
          count++;
        }
      }
    }

    this.mesh.count = count;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.mesh.computeBoundingSphere();
  }
}
