/**
 * Tier 2 Living Chromatic Graph for Angry Cannons.
 * Smoothly interpolates between same-polarity ThemeCAD vertices in OKLab/OKLCH
 * in response to level biome, destruction combos, blast impulses, and last-shot tension.
 */
import { parseOklchToOklab, lerpOklch, tweakOklab, oklabToCss } from './oklab.js';

const DARK_RING = ['mainMenu', 'hydroZone', 'jungleBiome', 'synthwave', 'acmeCarnival'];
const LIGHT_RING = ['newGame', 'questLog', 'canyonPop', 'powerUp'];

const CSS_SYNC_TOKENS = [
  ['canvas', '--color-canvas'],
  ['surface1', '--color-surface-1'],
  ['surface2', '--color-surface-2'],
  ['text', '--color-text'],
  ['textMuted', '--color-text-muted'],
  ['border', '--color-border'],
  ['brand', '--color-brand'],
  ['brandHover', '--color-brand-hover'],
  ['accent', '--color-accent'],
  ['onAccent', '--color-on-accent'],
  ['onBrand', '--color-on-brand'],
  ['link', '--color-link'],
  ['success', '--color-success'],
  ['warning', '--color-warning'],
  ['danger', '--color-danger'],
];

const TOKEN_NAMES = [
  'canvas',
  'surface1',
  'surface2',
  'text',
  'textMuted',
  'border',
  'brand',
  'brandHover',
  'accent',
  'onAccent',
  'onBrand',
  'link',
  'success',
  'warning',
  'danger',
  'skyTop',
  'skyHorizon',
  'ground',
  'matEarth',
  'matSand',
  'matWood',
  'matConcrete',
  'matSteel',
  'matTnt',
  'cannon',
  'targetRing',
  'targetCore',
  'projectile',
  'blast',
  'stressLow',
  'stressHigh',
];

function camelToKebab(str) {
  return str
    .replace(/([A-Z])/g, '-$1')
    .replace(/(\d+)/g, '-$1')
    .toLowerCase();
}

export class ChromaticGraph {
  constructor(themesList, themePaths = null) {
    this.palettes = new Map();
    this.schemes = new Map();
    for (const t of themesList) {
      const map = {};
      for (const name of TOKEN_NAMES) {
        const cssVar = `--color-${camelToKebab(name)}`;
        map[name] = parseOklchToOklab(t.tokens[cssVar] || 'oklch(50% 0 0)');
      }
      this.palettes.set(t.id, map);
      this.schemes.set(t.id, t.colorScheme || (LIGHT_RING.includes(t.id) ? 'light' : 'dark'));
    }
    this.themePaths = themePaths || {};
    this.baseThemeId = 'mainMenu';
    this.locked = false;
    this.reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    this.biomeIndex = 0;
    this.phase = 0;
    this.combo = 0;
    this.tension = 0;
    this.blastPulse = 0;
    this.current = this._clonePalette(
      this.palettes.get('mainMenu') || [...this.palettes.values()][0]
    );
    this._lastCssSync = 0;
  }

  _clonePalette(p) {
    const out = {};
    for (const k of TOKEN_NAMES) {
      const c = p[k] || { L: 0.5, a: 0, b: 0 };
      out[k] = { L: c.L, a: c.a, b: c.b };
    }
    return out;
  }

  setBaseTheme(id) {
    if (!this.palettes.has(id)) return;
    this.baseThemeId = id;
    if (this.locked || id === 'hardcoreMode') {
      this.current = this._clonePalette(this.palettes.get(id));
      this.clearRootOverrides();
    }
  }

  setLocked(locked) {
    this.locked = !!locked;
    if (this.locked) {
      const p = this.palettes.get(this.baseThemeId);
      if (p) this.current = this._clonePalette(p);
      this.clearRootOverrides();
    }
  }

  setBiomeIndex(idx) {
    this.biomeIndex = Math.max(0, idx | 0);
  }

  triggerBlast(intensity = 1) {
    this.blastPulse = Math.min(1, this.blastPulse + intensity * 0.75);
  }

  clearRootOverrides() {
    if (typeof document === 'undefined') return;
    const style = document.documentElement.style;
    for (const [, cssVar] of CSS_SYNC_TOKENS) {
      style.removeProperty(cssVar);
    }
  }

  _sampleEdge(idA, idB, u) {
    const k = idA < idB ? `${idA}|${idB}` : `${idB}|${idA}`;
    const frames = this.themePaths[k];
    if (frames && frames.length >= 2) {
      const t = idA < idB ? u : 1 - u;
      let i = 0;
      while (i < frames.length - 2 && frames[i + 1].u < t) i++;
      const f0 = frames[i];
      const f1 = frames[i + 1];
      const span = Math.max(1e-5, f1.u - f0.u);
      const local = Math.max(0, Math.min(1, (t - f0.u) / span));
      const out = {};
      for (const name of TOKEN_NAMES) {
        const a = f0.tokens[name];
        const b = f1.tokens[name];
        if (a && b) {
          out[name] = lerpOklch(
            { L: a[0], a: a[1], b: a[2] },
            { L: b[0], a: b[1], b: b[2] },
            local
          );
        } else {
          out[name] = lerpOklch(this.palettes.get(idA)[name], this.palettes.get(idB)[name], u);
        }
      }
      return out;
    }
    const pA = this.palettes.get(idA);
    const pB = this.palettes.get(idB);
    const out = {};
    for (const name of TOKEN_NAMES) {
      out[name] = lerpOklch(pA[name], pB[name], u);
    }
    return out;
  }

  update(dt, telemetry = {}) {
    const targetCombo = Math.max(0, Math.min(1, (telemetry.combo || 0) / 5));
    const targetTension = Math.max(0, Math.min(1, telemetry.tension || 0));
    this.combo += (targetCombo - this.combo) * Math.min(1, dt * 4);
    this.tension += (targetTension - this.tension) * Math.min(1, dt * 3);
    this.blastPulse = Math.max(0, this.blastPulse - dt * 2.4);

    if (this.locked || this.reducedMotion || this.baseThemeId === 'hardcoreMode') {
      const p = this.palettes.get(this.baseThemeId);
      if (p) this.current = this._clonePalette(p);
      return this.current;
    }

    this.phase += dt * (0.045 + this.combo * 0.12);
    const isLight = this.schemes.get(this.baseThemeId) === 'light';
    const ring = isLight ? LIGHT_RING : DARK_RING;
    const baseIdx = Math.max(0, ring.indexOf(this.baseThemeId));
    const nextIdx = (baseIdx + 1 + (this.biomeIndex % Math.max(1, ring.length - 1))) % ring.length;
    const targetId =
      ring[nextIdx] === this.baseThemeId ? ring[(baseIdx + 1) % ring.length] : ring[nextIdx];

    // Smooth drift + combo boost along edge
    const u = Math.max(
      0,
      Math.min(1, 0.5 - 0.5 * Math.cos(this.phase * Math.PI) * 0.65 + this.combo * 0.35)
    );
    const blended = this._sampleEdge(this.baseThemeId, targetId, u);

    // Apply gameplay-reactive accents (blast pulse & last-shot tension)
    const pulse = this.blastPulse;
    const tens = this.tension;
    if (pulse > 0.01 || tens > 0.01) {
      const blastCol = blended.blast;
      const dangerCol = blended.danger;
      blended.skyHorizon = lerpOklch(blended.skyHorizon, blastCol, pulse * 0.42);
      blended.skyHorizon = lerpOklch(blended.skyHorizon, dangerCol, tens * 0.25);
      blended.accent = tweakOklab(
        blended.accent,
        pulse * 0.05,
        1 + pulse * 0.12 + this.combo * 0.1,
        0
      );
      blended.border = lerpOklch(blended.border, dangerCol, tens * 0.45);
    }

    this.current = blended;

    // Sync CSS custom properties at ~20 Hz so HUD & <cognotik-game-bar> stay alive
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    if (typeof document !== 'undefined' && now - this._lastCssSync >= 50) {
      this._lastCssSync = now;
      const style = document.documentElement.style;
      for (const [key, cssVar] of CSS_SYNC_TOKENS) {
        style.setProperty(cssVar, oklabToCss(this.current[key]));
      }
    }
    return this.current;
  }
}
