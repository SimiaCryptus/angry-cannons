/**
 * Practice archery bullseye target meshes (standing, hanging, armored).
 */
import * as THREE from 'three';

export class TargetMeshPool {
  constructor(scene) {
    this.scene = scene;
    this.meshes = new Map();

    this.ringMat = new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.08 });
    this.whiteMat = new THREE.MeshStandardMaterial({
      color: 0xf7f7f7,
      roughness: 0.5,
      metalness: 0.05,
    });
    this.coreMat = new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.2 });
    this.standMat = new THREE.MeshStandardMaterial({ roughness: 0.75, metalness: 0.05 });
    this.armorMat = new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.72 });
  }

  _buildTargetGroup(kind) {
    const g = new THREE.Group();

    // Concentric bullseye disc facing cannon (-X)
    const outer = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.16, 18), this.ringMat);
    outer.rotation.z = Math.PI / 2;
    outer.castShadow = true;
    g.add(outer);

    const mid = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.18, 18), this.whiteMat);
    mid.rotation.z = Math.PI / 2;
    g.add(mid);

    const bull = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.2, 16), this.coreMat);
    bull.rotation.z = Math.PI / 2;
    g.add(bull);

    if (kind === 'hanging') {
      const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.65, 8), this.standMat);
      rope.position.set(0, 0.62, 0);
      g.add(rope);
    } else {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.6, 0.42), this.standMat);
      leg.position.set(0.14, -0.35, 0);
      g.add(leg);
    }

    if (kind === 'armored') {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.08, 10, 20), this.armorMat);
      rim.rotation.y = Math.PI / 2;
      g.add(rim);
    }

    return g;
  }

  sync(targets, sceneTheme, time) {
    if (!sceneTheme) return;
    this.ringMat.color.copy(sceneTheme.colors.targetRing);
    this.coreMat.color.copy(sceneTheme.colors.targetCore);
    this.standMat.color.copy(sceneTheme.colors[3] || sceneTheme.colors.brand);
    this.armorMat.color.copy(sceneTheme.colors[5] || sceneTheme.colors.accent);

    const activeIds = new Set();
    for (const t of targets) {
      if (!t.alive) continue;
      activeIds.add(t.id);
      let mesh = this.meshes.get(t.id);
      if (!mesh) {
        mesh = this._buildTargetGroup(t.kind);
        this.scene.add(mesh);
        this.meshes.set(t.id, mesh);
      }
      mesh.position.set(t.pos.x, t.pos.y, t.pos.z);
      const wob = t.wobble * 0.35 * Math.sin(time * 28);
      const sway = t.kind === 'hanging' ? Math.sin(time * 2.2 + t.id) * 0.08 : 0;
      mesh.rotation.set(sway, wob * 0.5, wob);
    }

    for (const [id, mesh] of this.meshes.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(mesh);
        this.meshes.delete(id);
      }
    }
  }

  clear() {
    for (const mesh of this.meshes.values()) {
      this.scene.remove(mesh);
    }
    this.meshes.clear();
  }
}
