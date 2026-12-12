/**
 * Expressive Looney-Tunes cartoon cannon + parabolic aim preview arc.
 */
import * as THREE from 'three';

export class CannonMesh {
  constructor(scene) {
    this.root = new THREE.Group();

    // Wooden carriage + chunky wheels
    this.carriageMat = new THREE.MeshStandardMaterial({ roughness: 0.72, metalness: 0.05 });
    this.barrelMat = new THREE.MeshStandardMaterial({ roughness: 0.32, metalness: 0.65 });
    this.trimMat = new THREE.MeshStandardMaterial({ roughness: 0.28, metalness: 0.75 });

    const base = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.45, 1.15), this.carriageMat);
    base.position.set(0, 0.35, 0);
    base.castShadow = true;
    this.root.add(base);

    const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.22, 14);
    wheelGeo.rotateX(Math.PI / 2);
    for (const [wx, wz] of [
      [-0.45, 0.62],
      [0.45, 0.62],
      [-0.45, -0.62],
      [0.45, -0.62],
    ]) {
      const wheel = new THREE.Mesh(wheelGeo, this.trimMat);
      wheel.position.set(wx, 0.38, wz);
      wheel.castShadow = true;
      this.root.add(wheel);
    }

    // Articulated yaw + pitch pivot for the barrel
    this.yawGroup = new THREE.Group();
    this.yawGroup.position.set(0, 0.75, 0);
    this.root.add(this.yawGroup);

    this.pitchGroup = new THREE.Group();
    this.yawGroup.add(this.pitchGroup);

    // Tapered cartoon barrel pointing along +X
    const barrelGeo = new THREE.CylinderGeometry(0.32, 0.46, 1.85, 16);
    barrelGeo.rotateZ(-Math.PI / 2);
    this.barrel = new THREE.Mesh(barrelGeo, this.barrelMat);
    this.barrel.position.set(0.55, 0, 0);
    this.barrel.castShadow = true;
    this.pitchGroup.add(this.barrel);

    // Flared muzzle lip ring
    const lipGeo = new THREE.TorusGeometry(0.35, 0.09, 10, 18);
    lipGeo.rotateY(Math.PI / 2);
    const lip = new THREE.Mesh(lipGeo, this.trimMat);
    lip.position.set(1.42, 0, 0);
    this.pitchGroup.add(lip);

    // Rear breach knob
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), this.trimMat);
    knob.position.set(-0.45, 0, 0);
    this.pitchGroup.add(knob);

    scene.add(this.root);

    // Parabolic aim trajectory dots (up to 40 for Grade 3 full-arc preview)
    this.arcDots = [];
    const dotGeo = new THREE.SphereGeometry(0.16, 8, 8);
    this.dotMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85 });
    for (let i = 0; i < 40; i++) {
      const dot = new THREE.Mesh(dotGeo, this.dotMat);
      dot.visible = false;
      scene.add(dot);
      this.arcDots.push(dot);
    }
  }

  sync(sim, sceneTheme, showArc = true) {
    if (!sim || !sceneTheme) return;
    const c = sim.cannon;
    this.root.position.set(c.pos.x, c.pos.y - 0.5, c.pos.z);

    // Three.js Y-rotation: positive yaw tilts toward +Z => rotation.y = -yawRad
    this.yawGroup.rotation.y = (-c.yaw * Math.PI) / 180;
    this.pitchGroup.rotation.z = (c.pitch * Math.PI) / 180;

    // Cartoon squash-and-stretch recoil
    const r = c.recoil || 0;
    this.barrel.position.x = 0.55 - r * 0.42;
    this.barrel.scale.set(1 - r * 0.18, 1 + r * 0.22, 1 + r * 0.22);

    this.carriageMat.color.copy(sceneTheme.colors[3] || sceneTheme.colors.brand);
    this.barrelMat.color.copy(sceneTheme.colors[5] || sceneTheme.colors.cannon);
    this.trimMat.color.copy(sceneTheme.colors.cannon);
    this.dotMat.color.copy(sceneTheme.colors.projectile);

    const steps = sim.difficulty?.trajectorySteps ?? 22;
    const pts =
      showArc && sim.status === 'playing' && sim.ammoQueue.length > 0 && steps > 0
        ? sim.getTrajectoryPreview(steps, 0.065)
        : [];
    for (let i = 0; i < this.arcDots.length; i++) {
      const dot = this.arcDots[i];
      if (i < pts.length) {
        dot.visible = true;
        dot.position.set(pts[i].x, pts[i].y, pts[i].z);
        const s = 1 - (i / pts.length) * 0.55;
        dot.scale.setScalar(s);
      } else {
        dot.visible = false;
      }
    }
  }
}
