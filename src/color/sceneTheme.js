/**
 * Pushes live interpolated ThemeCAD OKLab colors into Three.js sky, lights, fog, and materials.
 */
import * as THREE from 'three';
import { oklabToLinearSrgb, oklabToCss, lerpOklch } from './oklab.js';
import { VOXEL } from '../world/voxel.js';

export function oklabToThreeColor(oklab, target = new THREE.Color()) {
  const [r, g, b] = oklabToLinearSrgb(oklab);
  return target.setRGB(r, g, b, THREE.LinearSRGBColorSpace);
}

export class SceneTheme {
  constructor(scene, hemiLight, dirLight) {
    this.scene = scene;
    this.hemiLight = hemiLight;
    this.dirLight = dirLight;
    this._skyCanvas = document.createElement('canvas');
    this._skyCanvas.width = 4;
    this._skyCanvas.height = 128;
    this._skyCtx = this._skyCanvas.getContext('2d');
    this._skyTex = new THREE.CanvasTexture(this._skyCanvas);
    this._skyTex.colorSpace = THREE.SRGBColorSpace;
    this.scene.background = this._skyTex;

    this.colors = {
      [VOXEL.EARTH]: new THREE.Color(),
      [VOXEL.SAND]: new THREE.Color(),
      [VOXEL.WOOD]: new THREE.Color(),
      [VOXEL.CONCRETE]: new THREE.Color(),
      [VOXEL.STEEL]: new THREE.Color(),
      [VOXEL.TNT]: new THREE.Color(),
      cannon: new THREE.Color(),
      brand: new THREE.Color(),
      accent: new THREE.Color(),
      targetRing: new THREE.Color(),
      targetCore: new THREE.Color(),
      projectile: new THREE.Color(),
      blast: new THREE.Color(),
      stressLow: new THREE.Color(),
      stressHigh: new THREE.Color(),
      skyHorizon: new THREE.Color(),
      ground: new THREE.Color(),
    };
    this._lastSkyKey = '';
  }

  apply(palette) {
    if (!palette) return;
    oklabToThreeColor(palette.matEarth, this.colors[VOXEL.EARTH]);
    oklabToThreeColor(palette.matSand, this.colors[VOXEL.SAND]);
    oklabToThreeColor(palette.matWood, this.colors[VOXEL.WOOD]);
    oklabToThreeColor(palette.matConcrete, this.colors[VOXEL.CONCRETE]);
    oklabToThreeColor(palette.matSteel, this.colors[VOXEL.STEEL]);
    oklabToThreeColor(palette.matTnt, this.colors[VOXEL.TNT]);
    oklabToThreeColor(palette.cannon, this.colors.cannon);
    oklabToThreeColor(palette.brand, this.colors.brand);
    oklabToThreeColor(palette.accent, this.colors.accent);
    oklabToThreeColor(palette.targetRing, this.colors.targetRing);
    oklabToThreeColor(palette.targetCore, this.colors.targetCore);
    oklabToThreeColor(palette.projectile, this.colors.projectile);
    oklabToThreeColor(palette.blast, this.colors.blast);
    oklabToThreeColor(palette.stressLow, this.colors.stressLow);
    oklabToThreeColor(palette.stressHigh, this.colors.stressHigh);
    oklabToThreeColor(palette.skyHorizon, this.colors.skyHorizon);
    oklabToThreeColor(palette.ground, this.colors.ground);

    if (this.scene.fog) {
      this.scene.fog.color.copy(this.colors.skyHorizon);
    }
    if (this.hemiLight) {
      oklabToThreeColor(palette.skyHorizon, this.hemiLight.color);
      oklabToThreeColor(palette.ground, this.hemiLight.groundColor);
    }
    if (this.dirLight) {
      const sunTint = lerpOklch(palette.skyHorizon, { L: 0.98, a: 0.01, b: 0.03 }, 0.72);
      oklabToThreeColor(sunTint, this.dirLight.color);
    }

    // Update sky gradient texture when visibly changed
    const topCss = oklabToCss(palette.skyTop);
    const midCss = oklabToCss(palette.skyHorizon);
    const gndCss = oklabToCss(palette.ground);
    const key = `${topCss}|${midCss}|${gndCss}`;
    if (key !== this._lastSkyKey) {
      this._lastSkyKey = key;
      const g = this._skyCtx.createLinearGradient(0, 0, 0, 128);
      g.addColorStop(0.0, topCss);
      g.addColorStop(0.62, midCss);
      g.addColorStop(1.0, gndCss);
      this._skyCtx.fillStyle = g;
      this._skyCtx.fillRect(0, 0, 4, 128);
      this._skyTex.needsUpdate = true;
    }
  }
}
