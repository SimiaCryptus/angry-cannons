import { defineTartletPlayer } from '../../vendor/tartlet-player.mjs';
import { SfxEngine } from './sfxEngine.js';
import { createAudioSync } from './audioSync.js';

const PARAM_BATCH_INTERVAL = 0.2;
const PARAM_URGENT_DEBOUNCE = 0.06;

function quantize(val, step) {
  return Math.round(val / step) * step;
}

export class AudioManager {
  constructor(playerElement, { onPrefsChange = null } = {}) {
    defineTartletPlayer();
    this.player = playerElement;
    this.sfx = new SfxEngine(playerElement);
    this.unlocked = false;
    this.muted = false;
    this.musicEnabled = true;
    this.volume = 1;
    this._sourceLoaded = false;
    this._onPrefsChange = onPrefsChange;

    this._paramAccum = 0;
    this._urgentDirty = false;
    this._prevDiscreteKey = '';
    this._sentParams = {};
    this._paramFlushCount = 0;

    this._cutoff = 1300;
    this._energy = 0.42;
    this._space = 0.22;
    this._tension = 0.18;

    this.audioSync = createAudioSync({
      onApply: (prefs, meta) => this._applyPrefs(prefs, meta),
    });
  }

  setOnPrefsChange(callback) {
    this._onPrefsChange = callback;
    if (typeof callback === 'function') {
      callback(this.audioSync.get(), { source: 'sync' });
    }
  }

  _applyPrefs(prefs, meta) {
    this.muted = Boolean(prefs.muted);
    this.musicEnabled = !prefs.musicMuted;
    this.volume = prefs.volume ?? 1;

    this.sfx.setMuted(Boolean(prefs.muted || prefs.sfxMuted));
    this.sfx.setVolume(0.85 * this.volume);

    if (this.player) {
      const musicSilent = this.muted || !this.musicEnabled || this.volume <= 0.01;
      if (musicSilent) {
        if (this.player.playing) this.player.stop();
      } else if (this.unlocked && !this.player.playing) {
        this.player.play().catch(() => {});
      }
    }

    if (typeof this._onPrefsChange === 'function') {
      this._onPrefsChange(prefs, meta);
    }
  }

  async loadSoundtrack(url = './audio/soundtrack.tartlet') {
    if (this._sourceLoaded || !this.player) return;
    try {
      const resp = await fetch(url);
      if (!resp.ok) return;
      this.player.source = await resp.text();
      this._sourceLoaded = true;
      this._sentParams = {};
    } catch (err) {
      console.warn('Could not load Tartlet soundtrack:', err);
    }
  }

  async unlockAndStartMusic() {
    await this.sfx.unlock();
    this.unlocked = true;
    if (!this._sourceLoaded) {
      await this.loadSoundtrack();
    }
    if (
      !this.audioSync.isMusicMuted() &&
      this.audioSync.getVolume() > 0.01 &&
      this.player &&
      !this.player.playing
    ) {
      try {
        await this.player.play();
      } catch (err) {
        console.warn('Tartlet player play() deferred:', err);
      }
    }
  }

  toggleMute() {
    this.audioSync.toggleMute();
    return this.audioSync.isMuted();
  }

  setMuted(muted) {
    this.audioSync.set({ muted: Boolean(muted) });
  }

  update(dt, { combo = 0, tension = 0, inFlight = false, apex = 0, discreteKey = '' } = {}) {
    if (!this.unlocked || this.audioSync.isMusicMuted() || this.volume <= 0.01) return;

    const dk = `${inFlight ? 1 : 0}|${discreteKey}`;
    if (dk !== this._prevDiscreteKey) {
      this._prevDiscreteKey = dk;
      this._urgentDirty = true;
    }

    this._paramAccum += dt;
    const minInterval = this._urgentDirty ? PARAM_URGENT_DEBOUNCE : PARAM_BATCH_INTERVAL;
    if (this._paramAccum < minInterval || !this.player || !this.player.playing) return;
    this._paramAccum = 0;
    this._urgentDirty = false;

    const targetCutoff = Math.min(4400, 1150 + combo * 380 + (inFlight ? 500 : 0) + tension * 700);
    const targetEnergy = Math.min(0.92, 0.34 + combo * 0.1 + (inFlight ? 0.12 : 0) + tension * 0.2);
    const targetSpace = Math.min(0.7, 0.18 + apex * 0.35 + (inFlight ? 0.12 : 0));
    const targetTension = Math.max(0.1, Math.min(0.86, 0.12 + tension * 0.72));

    const k = 0.45;
    this._cutoff += (targetCutoff - this._cutoff) * k;
    this._energy += (targetEnergy - this._energy) * k;
    this._space += (targetSpace - this._space) * k;
    this._tension += (targetTension - this._tension) * k;

    const nextParams = {
      cutoff: quantize(this._cutoff, 50),
      energy: Number(quantize(this._energy, 0.02).toFixed(2)),
      space: Number(quantize(this._space, 0.02).toFixed(2)),
      tension: Number(quantize(this._tension, 0.02).toFixed(2)),
    };

    const delta = {};
    let changed = false;
    for (const key in nextParams) {
      if (this._sentParams[key] !== nextParams[key]) {
        delta[key] = nextParams[key];
        this._sentParams[key] = nextParams[key];
        changed = true;
      }
    }
    if (changed) {
      this._paramFlushCount += 1;
      this.player.setParams(delta);
    }
  }
}
