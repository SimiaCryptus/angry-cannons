/**
 * games/angry-cannons/catalog-display.js
 * Custom 3D catalog backdrop for Angry Cannons:
 * Parabolic cannonball arcs launching from the flanks into destructible
 * floating voxel towers that topple and rebuild.
 */

export function createCatalogDisplay({ THREE, group, accentColor }) {
  const Z_PLANE = -5.6;

  // Destructible voxel tower on the right flank
  const blockGeo = new THREE.BoxGeometry(0.58, 0.58, 0.58);
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0xd4a373,
    emissive: 0x4a2c11,
    emissiveIntensity: 0.35,
    roughness: 0.7,
  });
  const tntMat = new THREE.MeshStandardMaterial({
    color: 0xff4d4d,
    emissive: 0xff4d4d,
    emissiveIntensity: 0.65,
    roughness: 0.4,
  });

  const blocks = [];
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 3; col++) {
      const isTnt = row === 2 && col === 1;
      const m = new THREE.Mesh(blockGeo, isTnt ? tntMat : woodMat);
      const bx = 5.8 + (col - 1) * 0.66;
      const by = 0.6 + row * 0.64;
      m.position.set(bx, by, Z_PLANE);
      m.userData = {
        bx,
        by,
        vx: (col - 1) * 2.2 + (Math.random() - 0.5) * 1.5,
        vy: 1.5 + row * 0.7 + Math.random() * 1.5,
        vz: (Math.random() - 0.5) * 2.0,
        rx: (Math.random() - 0.5) * 6,
        ry: (Math.random() - 0.5) * 6,
      };
      group.add(m);
      blocks.push(m);
    }
  }

  // Cannonball + glowing trajectory dots
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 16, 16),
    new THREE.MeshStandardMaterial({
      color: 0x262c3a,
      emissive: accentColor,
      emissiveIntensity: 0.45,
      metalness: 0.7,
      roughness: 0.3,
    })
  );
  group.add(ball);

  const trailGeo = new THREE.SphereGeometry(0.11, 8, 8);
  const trailMat = new THREE.MeshBasicMaterial({
    color: accentColor,
    transparent: true,
    opacity: 0.6,
  });
  const trailDots = [];
  for (let i = 0; i < 14; i++) {
    const u = i / 13;
    const dot = new THREE.Mesh(trailGeo, trailMat);
    const x = -7.6 + u * 13.4;
    const y = 1.0 + Math.sin(u * Math.PI) * 5.2 + u * 1.2;
    dot.position.set(x, y, Z_PLANE);
    group.add(dot);
    trailDots.push(dot);
  }

  // Impact flash ring
  const blast = new THREE.Mesh(
    new THREE.RingGeometry(0.3, 0.55, 20),
    new THREE.MeshBasicMaterial({
      color: 0xffbe0b,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
    })
  );
  blast.position.set(5.8, 2.0, Z_PLANE + 0.2);
  group.add(blast);

  return {
    update(dt, t) {
      // 4.2s loop: 0..1.6s flight, 1.6..3.4s scatter, 3.4..4.2s reset
      const cycle = t % 4.2;
      if (cycle < 1.6) {
        const u = cycle / 1.6;
        ball.visible = true;
        ball.position.set(
          -7.6 + u * 13.4,
          1.0 + Math.sin(u * Math.PI) * 5.2 + u * 1.2,
          Z_PLANE
        );
        blast.material.opacity = 0;
        for (const b of blocks) {
          b.position.set(b.userData.bx, b.userData.by, Z_PLANE);
          b.rotation.set(0, 0, 0);
        }
      } else if (cycle < 3.5) {
        const e = cycle - 1.6;
        ball.visible = false;
        blast.scale.setScalar(1 + e * 5.5);
        blast.material.opacity = Math.max(0, 0.9 - e * 1.4);
        for (const b of blocks) {
          b.position.set(
            b.userData.bx + b.userData.vx * e,
            Math.max(-0.8, b.userData.by + b.userData.vy * e - 4.2 * e * e),
            Z_PLANE + b.userData.vz * e
          );
          b.rotation.set(b.userData.rx * e, b.userData.ry * e, 0);
        }
      } else {
        // Smoothly reassemble tower
        const r = (cycle - 3.5) / 0.7;
        const ease = 1 - (1 - r) * (1 - r);
        blast.material.opacity = 0;
        for (const b of blocks) {
          b.position.lerp(new THREE.Vector3(b.userData.bx, b.userData.by, Z_PLANE), ease);
          b.rotation.set(0, 0, 0);
        }
      }
    },
  };
}
