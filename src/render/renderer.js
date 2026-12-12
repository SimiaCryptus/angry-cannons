/**
 * Main Three.js renderer for Angry Cannons.
 * Manages WebGLRenderer, lighting, camera rig (Artillery / Orbit / Follow-Cam),
 * VoxelMesh, Dynamic Cluster InstancedMesh, CannonMesh, TargetMeshPool, Projectiles, and Raycasting.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { SceneTheme } from '../color/sceneTheme.js';
import { VoxelMesh } from './voxelMesh.js';
import { CannonMesh } from './cannonMesh.js';
import { TargetMeshPool } from './targetMesh.js';
import { EffectsPool } from './effects.js';
import { VOXEL } from '../world/voxel.js';

const MAX_CLUSTER_VOXELS = 4096;

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x1b1e2b, 0.0085);

    this.perspCamera = new THREE.PerspectiveCamera(46, 16 / 9, 0.25, 260);
    this.orthoCamera = new THREE.OrthographicCamera(-24, 24, 14, -14, 0.1, 200);
    this.camera = this.perspCamera;
    this.classicMode = false;
    this._orthoFrustumHeight = 26;
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.maxPolarAngle = Math.PI * 0.485;
    this.controls.minDistance = 8;
    this.controls.maxDistance = 95;

    // WebGL context loss resilience
    this.contextLost = false;
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.contextLost = true;
    });
    canvas.addEventListener('webglcontextrestored', () => {
      this.contextLost = false;
      this.voxelMesh.lastVersion = -1;
      this.resize();
    });

    // Lighting
    this.hemiLight = new THREE.HemisphereLight(0xffffff, 0x444444, 0.95);
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight(0xfff6e5, 1.45);
    this.dirLight.position.set(24, 38, 28);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.set(2048, 2048);
    this.dirLight.shadow.camera.near = 2;
    this.dirLight.shadow.camera.far = 110;
    this.dirLight.shadow.camera.left = -40;
    this.dirLight.shadow.camera.right = 40;
    this.dirLight.shadow.camera.top = 35;
    this.dirLight.shadow.camera.bottom = -25;
    this.dirLight.shadow.bias = -0.0005;
    this.scene.add(this.dirLight);

    this.worldRoot = new THREE.Group();
    this.worldRoot.name = 'angry-cannons-world';
    this.scene.add(this.worldRoot);

    this.sceneTheme = new SceneTheme(this.scene, this.hemiLight, this.dirLight);
    this.voxelMesh = new VoxelMesh(this.worldRoot);
    this.cannonMesh = new CannonMesh(this.worldRoot);
    this.targetPool = new TargetMeshPool(this.worldRoot);
    this.effects = new EffectsPool(this.worldRoot);

    // Dynamic detached voxel clusters mesh
    this.clusterMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.96, 0.96, 0.96),
      new THREE.MeshStandardMaterial({ roughness: 0.65, metalness: 0.12 }),
      MAX_CLUSTER_VOXELS
    );
    this.clusterMesh.castShadow = true;
    this.clusterMesh.receiveShadow = true;
    this.clusterMesh.count = 0;
    this.clusterMesh.frustumCulled = false;
    this.worldRoot.add(this.clusterMesh);

    // Projectiles group
    this.projMeshes = new Map();
    this.projMat = new THREE.MeshStandardMaterial({ roughness: 0.28, metalness: 0.55 });
    this.anvilMat = new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.8 });
    this.boomMat = new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.15 });

    // Editor hover cursor wireframe box
    this.cursorMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.03, 1.03, 1.03),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        wireframe: true,
        transparent: true,
        opacity: 0.85,
      })
    );
    this.cursorMesh.visible = false;
    this.worldRoot.add(this.cursorMesh);

    this.followCam = true;
    this.editorMode = false;
    this._dummy = new THREE.Object3D();
    this._euler = new THREE.Euler();
    this._vec = new THREE.Vector3();
    this._raycaster = new THREE.Raycaster();
    this._groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this._defaultTarget = new THREE.Vector3(22, 6, 8);
    this._defaultCamPos = new THREE.Vector3(16, 17, 34);
    this._lastPaletteTime = 0;

    this.resize();
  }

  resize() {
    const parent = this.canvas.parentElement;
    const w = parent ? parent.clientWidth : window.innerWidth;
    const h = parent ? parent.clientHeight : window.innerHeight;
    const aspect = w / Math.max(1, h);
    this.renderer.setSize(w, h, false);

    this.perspCamera.aspect = aspect;
    this.perspCamera.updateProjectionMatrix();

    // Keep entire classic 2D range framed regardless of portrait or landscape aspect ratio
    const halfH = Math.max(
      this._orthoFrustumHeight * 0.5,
      (this._orthoMinWidth || 48) / Math.max(0.5, 2 * aspect)
    );
    const halfW = halfH * aspect;
    this.orthoCamera.left = -halfW;
    this.orthoCamera.right = halfW;
    this.orthoCamera.top = halfH;
    this.orthoCamera.bottom = -halfH;
    this.orthoCamera.updateProjectionMatrix();
  }

  setClassicMode(enabled) {
    const next = Boolean(enabled);
    this.classicMode = next;
    this.camera = next ? this.orthoCamera : this.perspCamera;
    this.controls.object = this.camera;
    this.controls.enableRotate = !next;
    this.controls.enableZoom = true;
    this.controls.enablePan = true;
    if (next) {
      this.controls.minZoom = 0.7;
      this.controls.maxZoom = 2.4;
      this.orthoCamera.zoom = 1;
      this.orthoCamera.updateProjectionMatrix();
    }
    this.resize();
  }

  frameLevel(level) {
    const [w, h, d] = level.size;
    const isClassic = Boolean(level.classic || d === 1);
    this.setClassicMode(isClassic);
    if (isClassic) {
      this._orthoFrustumHeight = Math.max(24, h + 6);
      this._orthoMinWidth = Math.max(46, w + 4);
      this._defaultTarget.set(w * 0.48, Math.max(8, h * 0.4), 0.5);
      this._defaultCamPos.set(w * 0.48, Math.max(8, h * 0.4), 48);
      this.orthoCamera.zoom = 1;
      this.resize();
    } else {
      this._defaultTarget.set(w * 0.48, Math.min(8, h * 0.32), d * 0.5);
      this._defaultCamPos.set(w * 0.36, Math.max(15, h * 0.78), d + Math.max(20, w * 0.46));
    }
    this.camera.position.copy(this._defaultCamPos);
    this.controls.target.copy(this._defaultTarget);
    this.controls.update();
    this.voxelMesh.lastVersion = -1;
    this.targetPool.clear();
  }

  resetCamera() {
    if (this.classicMode) {
      this.orthoCamera.zoom = 1;
      this.orthoCamera.updateProjectionMatrix();
    }
    this.camera.position.copy(this._defaultCamPos);
    this.controls.target.copy(this._defaultTarget);
    this.controls.update();
  }

  _getProjMesh(p) {
    let m = this.projMeshes.get(p.id);
    if (m) return m;
    let geo;
    let mat = this.projMat;
    if (p.ammoId === 'anvil') {
      geo = new THREE.BoxGeometry(0.95, 0.72, 0.62);
      mat = this.anvilMat;
    } else if (p.ammoId === 'boom') {
      geo = new THREE.CylinderGeometry(0.42, 0.42, 0.85, 12);
      mat = this.boomMat;
    } else if (p.ammoId === 'drill') {
      geo = new THREE.ConeGeometry(0.42, 1.05, 12);
      geo.rotateZ(-Math.PI / 2);
      mat = this.anvilMat;
    } else {
      geo = new THREE.SphereGeometry(p.radius, 14, 12);
    }
    m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    this.worldRoot.add(m);
    this.projMeshes.set(p.id, m);
    return m;
  }

  handleSimEvents(events) {
    for (const ev of events) {
      if (ev.type === 'fire') {
        this.effects.spawnDebris(ev.x, ev.y, ev.z, this.sceneTheme.colors.blast, 10, 6);
      } else if (ev.type === 'blast') {
        this.effects.spawnBlast(ev.x, ev.y, ev.z, ev.radius, this.sceneTheme.colors.blast);
      } else if (ev.type === 'voxelBreak' || (ev.type === 'voxelHit' && ev.destroyed)) {
        const col = this.sceneTheme.colors[ev.id] || this.sceneTheme.colors.brand;
        this.effects.spawnDebris(
          ev.x + 0.5,
          ev.y + 0.5,
          ev.z + 0.5,
          col,
          4,
          Math.min(11, ev.speed || 6)
        );
      } else if (ev.type === 'targetKill') {
        this.effects.spawnDebris(ev.x, ev.y, ev.z, this.sceneTheme.colors.targetRing, 14, 9);
        this.effects.spawnDebris(ev.x, ev.y, ev.z, this.sceneTheme.colors.targetCore, 8, 10);
      } else if (ev.type === 'special') {
        this.effects.spawnDebris(ev.x, ev.y, ev.z, this.sceneTheme.colors.accent, 10, 8);
      }
    }
  }

  raycastVoxel(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this._raycaster.setFromCamera(ndc, this.camera);
    const hits = this._raycaster.intersectObject(this.voxelMesh.mesh, false);
    if (hits.length > 0 && hits[0].instanceId !== undefined) {
      const hit = hits[0];
      const cell = this.voxelMesh.getVoxelAtInstance(hit.instanceId);
      if (cell && hit.face) {
        const n = hit.face.normal;
        return {
          hitCell: cell,
          placeCell: [
            cell[0] + Math.round(n.x),
            cell[1] + Math.round(n.y),
            cell[2] + Math.round(n.z),
          ],
        };
      }
    }
    // Fallback to ground plane y = 0
    const pt = new THREE.Vector3();
    if (this._raycaster.ray.intersectPlane(this._groundPlane, pt)) {
      const cell = [Math.floor(pt.x), 0, Math.floor(pt.z)];
      return { hitCell: cell, placeCell: cell };
    }
    return null;
  }

  render(sim, palette, dt, time) {
    if (this.contextLost) return;
    // 1. Apply living ThemeCAD palette to Three.js scene
    this.sceneTheme.apply(palette);
    this.projMat.color.copy(this.sceneTheme.colors.projectile);
    this.anvilMat.color.copy(this.sceneTheme.colors[VOXEL.STEEL]);
    this.boomMat.color.copy(this.sceneTheme.colors[VOXEL.TNT]);
    this.cursorMesh.material.color.copy(this.sceneTheme.colors.accent);

    // Periodically refresh voxel colors as ChromaticGraph glides (~10 Hz)
    const forceColor = time - this._lastPaletteTime > 0.1;
    if (forceColor) this._lastPaletteTime = time;

    // 2. Sync static voxel mesh, cannon, targets
    this.voxelMesh.sync(sim.world, this.sceneTheme, forceColor);
    this.cannonMesh.sync(sim, this.sceneTheme, !this.editorMode);
    this.targetPool.sync(sim.targets, this.sceneTheme, time);

    // 3. Sync dynamic falling voxel clusters
    let clCount = 0;
    for (const cl of sim.clusters) {
      if (!cl.alive) continue;
      this._euler.set(cl.rot.x, cl.rot.y, cl.rot.z);
      for (const c of cl.cells) {
        if (clCount >= MAX_CLUSTER_VOXELS) break;
        this._vec.set(c.dx, c.dy, c.dz).applyEuler(this._euler);
        this._dummy.position.set(
          cl.pos.x + this._vec.x,
          cl.pos.y + this._vec.y,
          cl.pos.z + this._vec.z
        );
        this._dummy.rotation.copy(this._euler);
        this._dummy.scale.set(1, 1, 1);
        this._dummy.updateMatrix();
        this.clusterMesh.setMatrixAt(clCount, this._dummy.matrix);
        this.clusterMesh.setColorAt(
          clCount,
          this.sceneTheme.colors[c.id] || this.sceneTheme.colors.brand
        );
        clCount++;
      }
    }
    this.clusterMesh.count = clCount;
    this.clusterMesh.instanceMatrix.needsUpdate = true;
    if (this.clusterMesh.instanceColor) this.clusterMesh.instanceColor.needsUpdate = true;

    // 4. Sync projectiles
    const activeProjIds = new Set();
    for (const p of sim.projectiles) {
      if (!p.alive) continue;
      activeProjIds.add(p.id);
      const m = this._getProjMesh(p);
      m.position.set(p.pos.x, p.pos.y, p.pos.z);
      if (p.ammoId === 'drill') {
        m.rotation.z = Math.atan2(p.vel.y, Math.max(0.1, p.vel.x));
      } else {
        m.rotation.x += dt * 4;
        m.rotation.z -= dt * 5;
      }
    }
    for (const [id, m] of this.projMeshes.entries()) {
      if (!activeProjIds.has(id)) {
        this.worldRoot.remove(m);
        this.projMeshes.delete(id);
      }
    }

    // 5. Update particle effects & optional follow-cam
    this.effects.update(dt);
    if (
      !this.xrActive &&
      this.followCam &&
      !this.editorMode &&
      !this.classicMode &&
      !this.effects.reducedMotion &&
      sim.projectiles.length > 0
    ) {
      const lead = sim.projectiles[0];
      const desired = new THREE.Vector3(lead.pos.x, Math.max(4, lead.pos.y), lead.pos.z);
      this.controls.target.lerp(desired, Math.min(1, dt * 4.2));
    }
    if (!this.xrActive && this.controls.enabled) {
      this.controls.update();
    }

    // Apply subtle screen shake (disabled in XR for comfort)
    const savedPos = this.camera.position.clone();
    if (!this.xrActive && this.effects.shake > 0.01 && !this.effects.reducedMotion) {
      const s = this.effects.shake * 0.45;
      this.camera.position.x += (Math.random() - 0.5) * s;
      this.camera.position.y += (Math.random() - 0.5) * s;
    }

    this.renderer.render(this.scene, this.camera);
    if (!this.xrActive) {
      this.camera.position.copy(savedPos);
    }
  }
}
