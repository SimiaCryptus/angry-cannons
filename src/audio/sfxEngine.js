/**
 * Zero-asset procedural Tartlet SFX engine for Angry Cannons.
 * Provides material-specific impacts (sand/wood/concrete/steel), sustained falling whistle,
 * structural collapse rumbles, scale-quantized bullseye chimes, and cached fanfares.
 */
import {
  check,
  compile,
  locator,
  rat,
  eq,
  sub,
  toNumber,
  AudioEngine,
} from '../../vendor/tartlet-player.mjs';
import { VOXEL } from '../world/voxel.js';

const OPTS = { documentId: 'angry-cannons-sfx', blobIndex: '0' };
const SCALE_NOTES = [50, 53, 55, 57, 60, 62, 65, 67, 69, 72, 74, 77, 79, 81];

const CATEGORY_COOLDOWNS_MS = {
  voxel: 30,
  blast: 60,
  target: 25,
  collapse: 90,
  ui: 45,
};

const VOICE_WINDOW_MS = 250;
const MAX_VOICES_PER_WINDOW = 10;

export class SfxEngine {
  constructor(player = null) {
    this.player = player;
    this.engine = null;
    this.muted = false;
    this.volume = 0.85;
    this._cache = new Map();
    this._lastCategoryMs = new Map();
    this._voiceTimestamps = [];
    this._sustainedVoices = new Set();
  }

  async unlock() {
    if (!this.engine) {
      this.engine = await AudioEngine.create();
    }
    if (this.engine?.ctx && this.engine.ctx.state === 'suspended') {
      await this.engine.ctx.resume();
    }
    return this.engine;
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.muted) this.stopAllSustainedVoices();
  }

  setVolume(volume) {
    const v = Number(volume);
    this.volume = Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.85;
    if (this.volume <= 0.01) this.stopAllSustainedVoices();
  }

  _nowMs() {
    return typeof performance !== 'undefined' ? performance.now() : Date.now();
  }

  _pruneVoiceWindow(nowMs) {
    const cutoff = nowMs - VOICE_WINDOW_MS;
    while (this._voiceTimestamps.length > 0 && this._voiceTimestamps[0] < cutoff) {
      this._voiceTimestamps.shift();
    }
  }

  _canPlay(category, priority = false) {
    const nowMs = this._nowMs();
    const cd = CATEGORY_COOLDOWNS_MS[category] ?? 0;
    if (cd > 0) {
      const prev = this._lastCategoryMs.get(category) ?? -Infinity;
      if (nowMs - prev < cd) return false;
    }
    this._pruneVoiceWindow(nowMs);
    if (!priority && this._voiceTimestamps.length >= MAX_VOICES_PER_WINDOW) return false;
    if (cd > 0) this._lastCategoryMs.set(category, nowMs);
    return true;
  }

  _triggerVoice(controls, dur = 0.16, delayOffset = 0, priority = false) {
    if (this.muted || !this.engine || this.volume <= 0.01) return;
    const nowMs = this._nowMs();
    this._pruneVoiceWindow(nowMs);
    if (!priority && this._voiceTimestamps.length >= MAX_VOICES_PER_WINDOW) return;
    this._voiceTimestamps.push(nowMs);
    const now = this.engine.ctx.currentTime + 0.006 + delayOffset;
    const gain = Math.min(0.65, (controls.gain ?? 0.25) * this.volume);
    const normalized = { ...controls, gain };
    if (typeof normalized.note === 'number') {
      normalized.note = { kind: 'midi', value: normalized.note };
    }
    this.engine.play(normalized, now, dur);
  }

  _playPattern(source, gainScale = 1) {
    if (this.muted || !this.engine || this.volume <= 0.01) return;
    let compiled = this._cache.get(source);
    if (!compiled) {
      const r = check(source, OPTS);
      if (!r.program) return;
      const program = compile(r.program, { locate: locator(source), ...OPTS });
      const cps = toNumber(r.program.settings.cps);
      compiled = { program, cps };
      this._cache.set(source, compiled);
    }
    const now = this.engine.ctx.currentTime + 0.01;
    const { program, cps } = compiled;
    const events = program.query({ begin: rat(0), end: rat(1) }, { provenance: false }).events;
    for (const ev of events) {
      if (!ev.whole || !eq(ev.whole.begin, ev.part.begin)) continue;
      const at = now + toNumber(ev.whole.begin) / cps;
      const dur = toNumber(sub(ev.whole.end, ev.whole.begin)) / cps;
      const val = {
        ...ev.value,
        gain: Math.min(0.65, (ev.value.gain ?? 0.28) * this.volume * gainScale),
      };
      this.engine.play(val, at, dur);
    }
  }

  playCannonFire(ammoId = 'iron') {
    const baseMidi = ammoId === 'anvil' ? 31 : ammoId === 'boing' ? 45 : 36;
    this._triggerVoice(
      {
        note: baseMidi,
        s: 'sine',
        fm: 1.6,
        fmh: 1.5,
        lpf: 650,
        attack: 0.003,
        decay: 0.22,
        sustain: 0.02,
        release: 0.14,
        pan: 0.2,
        gain: 0.52,
      },
      0.24,
      0,
      true
    );
    this._triggerVoice(
      {
        s: 'noise',
        lpf: 1200,
        attack: 0.002,
        decay: 0.16,
        sustain: 0,
        release: 0.1,
        pan: 0.22,
        gain: 0.34,
      },
      0.18,
      0.01,
      true
    );
  }

  playVoxelImpact(materialId, xNorm = 0.5, speed = 10, combo = 0) {
    if (!this._canPlay('voxel')) return;
    const pan = 0.12 + Math.max(0, Math.min(1, xNorm)) * 0.76;
    const gain = Math.min(0.42, 0.16 + Math.min(1, speed / 20) * 0.22);

    if (materialId === VOXEL.SAND) {
      this._triggerVoice(
        {
          s: 'noise',
          lpf: 950,
          hpf: 260,
          attack: 0.004,
          decay: 0.09,
          sustain: 0,
          pan,
          gain: gain * 0.7,
        },
        0.1
      );
    } else if (materialId === VOXEL.WOOD) {
      const midi = SCALE_NOTES[Math.min(SCALE_NOTES.length - 1, 3 + Math.floor(combo))];
      this._triggerVoice(
        {
          note: midi,
          s: 'triangle',
          peak: 6,
          peakfreq: 850,
          peakq: 3,
          decay: 0.08,
          sustain: 0,
          pan,
          gain,
        },
        0.09
      );
    } else if (materialId === VOXEL.STEEL) {
      const midi = SCALE_NOTES[Math.min(SCALE_NOTES.length - 1, 7 + Math.floor(combo))];
      this._triggerVoice(
        {
          note: midi,
          s: 'sine',
          fm: 2.8,
          fmh: 3.7,
          lpf: 3600,
          decay: 0.18,
          sustain: 0.02,
          pan,
          gain: gain * 0.9,
        },
        0.2
      );
    } else {
      // Concrete / earth low crunch
      this._triggerVoice(
        { note: 38, s: 'sawtooth', lpf: 520, decay: 0.12, sustain: 0, pan, gain: gain * 0.95 },
        0.13
      );
    }
  }

  playBlast(xNorm = 0.5, radius = 2.5) {
    if (!this._canPlay('blast', true)) return;
    const pan = 0.12 + Math.max(0, Math.min(1, xNorm)) * 0.76;
    this._triggerVoice(
      {
        note: 32,
        s: 'sine',
        fm: 2.2,
        fmh: 0.7,
        lpf: 420,
        decay: 0.34,
        sustain: 0,
        pan,
        gain: 0.55,
      },
      0.38,
      0,
      true
    );
    this._triggerVoice(
      {
        s: 'noise',
        lpf: Math.min(2200, 700 + radius * 280),
        decay: 0.28,
        sustain: 0,
        pan,
        gain: 0.4,
      },
      0.32,
      0.01,
      true
    );
  }

  playCollapse(mass = 8, xNorm = 0.5) {
    if (!this._canPlay('collapse')) return;
    const pan = 0.15 + Math.max(0, Math.min(1, xNorm)) * 0.7;
    this._triggerVoice(
      {
        note: 36,
        s: 'sawtooth',
        lpf: Math.min(900, 320 + mass * 16),
        decay: 0.24,
        sustain: 0.04,
        pan,
        gain: Math.min(0.4, 0.18 + mass * 0.012),
      },
      0.28
    );
  }

  playTargetPop(combo = 1, xNorm = 0.5) {
    if (!this._canPlay('target', true)) return;
    const idx = Math.min(SCALE_NOTES.length - 1, 5 + Math.floor(combo));
    const midi = SCALE_NOTES[idx];
    const pan = 0.12 + Math.max(0, Math.min(1, xNorm)) * 0.76;
    this._triggerVoice(
      {
        note: midi,
        s: 'triangle',
        fm: 1.2,
        fmh: 2,
        lpf: 3400,
        attack: 0.003,
        decay: 0.18,
        sustain: 0.05,
        release: 0.18,
        pan,
        room: 0.3,
        gain: 0.42,
      },
      0.26,
      0,
      true
    );
  }

  playSpecial() {
    this._playPattern(
      'setcpm(210/4); $: note("d5 a5 d6").s("triangle").timbre("glass").decay(0.12).release(0.18).room(0.35).gain(0.28);'
    );
  }

  playLevelWin() {
    this._playPattern(
      'setcpm(185/4); $: note("d4 f4 a4 d5 f5 a5").s("triangle").timbre("glass").lpf(3600).release(0.32).room(0.45).gain(0.3);'
    );
  }

  playLevelFail() {
    this._playPattern(
      'setcpm(110/4); $: note("a3 f3 d3 a2").s("sawtooth").lpf(850).release(0.32).room(0.45).gain(0.3);'
    );
  }

  playUiClick() {
    if (!this._canPlay('ui')) return;
    this._triggerVoice({ s: 'click', hpf: 2400, decay: 0.03, sustain: 0, gain: 0.25 }, 0.04);
  }

  // Sustained Looney-Tunes falling/rising whistle while projectile is airborne
  updateWhistle(vy, xNorm = 0.5) {
    if (this.muted || !this.player || this.volume <= 0.01) {
      this.stopSustainedVoice('whistle');
      return;
    }
    const midi = Math.max(58, Math.min(88, 72 + vy * 0.7));
    const pan = 0.15 + Math.max(0, Math.min(1, xNorm)) * 0.7;
    this.updateSustainedVoice(
      'whistle',
      {
        note: { kind: 'midi', value: midi },
        s: 'sine',
        lpf: 2400,
        pan,
        gain: 0.11,
      },
      0.06
    );
  }

  stopWhistle() {
    this.stopSustainedVoice('whistle');
  }

  updateSustainedVoice(id, controls, glideSec = 0.08) {
    if (this.muted || !this.player || this.volume <= 0.01) {
      this.stopSustainedVoice(id);
      return;
    }
    const scaled = { ...controls, gain: Math.min(0.35, (controls.gain ?? 0.15) * this.volume) };
    if (!this._sustainedVoices.has(id)) {
      if (typeof this.player.noteOn === 'function') {
        this._sustainedVoices.add(id);
        this.player.noteOn(id, scaled).catch(() => {
          this._sustainedVoices.delete(id);
        });
      }
    } else if (typeof this.player.updateVoice === 'function') {
      this.player.updateVoice(id, scaled, glideSec);
    }
  }

  stopSustainedVoice(id) {
    if (this._sustainedVoices.has(id) && this.player && typeof this.player.noteOff === 'function') {
      this.player.noteOff(id);
    }
    this._sustainedVoices.delete(id);
  }

  stopAllSustainedVoices() {
    for (const id of Array.from(this._sustainedVoices)) {
      this.stopSustainedVoice(id);
    }
  }
}
