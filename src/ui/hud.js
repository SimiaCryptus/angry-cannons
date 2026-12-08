/**
 * HUD controller for Angry Cannons:
 * Score, combo badge, target counter, ammo selector, aim sliders, theme switcher,
 * Lock Theme toggle, campaign selector, and Win/Loss overlays.
 */
import { AMMO_TYPES } from '../core/ammo.js';
import { CAMPAIGN_SPECS } from '../world/level-builder.js';

export class HudController {
  constructor(callbacks) {
    this.cb = callbacks;
    this.el = {
      levelSelect: document.getElementById('level-select'),
      score: document.getElementById('hud-score'),
      combo: document.getElementById('hud-combo'),
      targets: document.getElementById('hud-targets'),
      wind: document.getElementById('hud-wind'),
      ammoBar: document.getElementById('ammo-bar'),
      pitchSlider: document.getElementById('aim-pitch'),
      yawSlider: document.getElementById('aim-yaw'),
      powerSlider: document.getElementById('aim-power'),
      pitchVal: document.getElementById('val-pitch'),
      yawVal: document.getElementById('val-yaw'),
      powerVal: document.getElementById('val-power'),
      fireBtn: document.getElementById('btn-fire'),
      specialBtn: document.getElementById('btn-special'),
      resetBtn: document.getElementById('btn-reset'),
      camBtn: document.getElementById('btn-cam'),
      stressBtn: document.getElementById('btn-stress'),
      editorBtn: document.getElementById('btn-editor'),
      shareBtn: document.getElementById('btn-share'),
      muteBtn: document.getElementById('btn-mute'),
      synthBtn: document.getElementById('btn-synth'),
      audioDrawer: document.getElementById('audio-drawer'),
      themeList: document.getElementById('theme-picker'),
      lockTheme: document.getElementById('lock-theme'),
      overlay: document.getElementById('result-overlay'),
      overlayTitle: document.getElementById('result-title'),
      overlayDesc: document.getElementById('result-desc'),
      overlayStars: document.getElementById('result-stars'),
      overlayNext: document.getElementById('btn-next-level'),
      overlayRetry: document.getElementById('btn-retry-level'),
      toast: document.getElementById('toast'),
      briefing: document.getElementById('level-briefing'),
    };

    this._toastTimer = null;
    this._populateCampaign();
    this._bindEvents();
  }

  _populateCampaign() {
    if (!this.el.levelSelect) return;
    this.el.levelSelect.innerHTML = '';
    for (let i = 0; i < CAMPAIGN_SPECS.length; i++) {
      const opt = document.createElement('option');
      opt.value = String(i);
      opt.textContent = CAMPAIGN_SPECS[i].name;
      this.el.levelSelect.appendChild(opt);
    }
  }

  buildThemePicker(themes, activeId, onSelect) {
    if (!this.el.themeList) return;
    this.el.themeList.innerHTML = '';
    for (const t of themes) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'theme-chip' + (t.id === activeId ? ' active' : '');
      btn.dataset.themeId = t.id;
      btn.title = t.label || t.id;
      const canvasCol = t.tokens['--color-canvas'] || 'var(--color-canvas)';
      const brandCol = t.tokens['--color-brand'] || 'var(--color-brand)';
      const accentCol = t.tokens['--color-accent'] || 'var(--color-accent)';
      btn.innerHTML = `<span class="swatch-dots"><i style="background:${canvasCol}"></i><i style="background:${brandCol}"></i><i style="background:${accentCol}"></i></span><span class="swatch-label">${t.id}</span>`;
      btn.addEventListener('click', () => onSelect(t.id));
      this.el.themeList.appendChild(btn);
    }
  }

  setActiveThemeChip(id) {
    if (!this.el.themeList) return;
    for (const btn of this.el.themeList.querySelectorAll('.theme-chip')) {
      btn.classList.toggle('active', btn.dataset.themeId === id);
    }
  }

  _bindEvents() {
    this.el.levelSelect?.addEventListener('change', (e) => {
      this.cb.onSelectCampaign(Number(e.target.value));
    });
    const emitAim = () => {
      this.cb.onAimChange(
        Number(this.el.yawSlider.value),
        Number(this.el.pitchSlider.value),
        Number(this.el.powerSlider.value)
      );
    };
    this.el.pitchSlider?.addEventListener('input', emitAim);
    this.el.yawSlider?.addEventListener('input', emitAim);
    this.el.powerSlider?.addEventListener('input', emitAim);

    this.el.fireBtn?.addEventListener('click', () => this.cb.onFire());
    this.el.specialBtn?.addEventListener('click', () => this.cb.onSpecial());
    this.el.resetBtn?.addEventListener('click', () => this.cb.onReset());
    this.el.camBtn?.addEventListener('click', () => this.cb.onResetCam());
    this.el.stressBtn?.addEventListener('click', () => this.cb.onToggleStress());
    this.el.editorBtn?.addEventListener('click', () => this.cb.onToggleEditor());
    this.el.shareBtn?.addEventListener('click', () => this.cb.onShare());
    this.el.muteBtn?.addEventListener('click', () => this.cb.onToggleMute());
    this.el.synthBtn?.addEventListener('click', () => {
      this.el.audioDrawer?.classList.toggle('open');
    });
    this.el.lockTheme?.addEventListener('change', (e) => {
      this.cb.onToggleLockTheme(e.target.checked);
    });
    this.el.overlayNext?.addEventListener('click', () => this.cb.onNextLevel());
    this.el.overlayRetry?.addEventListener('click', () => this.cb.onReset());
  }

  toast(msg, duration = 2600) {
    if (!this.el.toast) return;
    this.el.toast.textContent = msg;
    this.el.toast.classList.add('show');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      this.el.toast.classList.remove('show');
    }, duration);
  }

  syncLevelMeta(level) {
    if (this.el.briefing) {
      this.el.briefing.textContent = level.description || level.name;
    }
    if (level.campaign && this.el.levelSelect) {
      this.el.levelSelect.value = String(level.campaign.index);
    }
    if (this.el.overlay) this.el.overlay.classList.remove('open');
  }

  syncSim(sim) {
    if (this.el.score) this.el.score.textContent = String(sim.score);
    if (this.el.combo) {
      const m = 1 + Math.min(4, Math.floor(sim.combo));
      this.el.combo.textContent = m > 1 ? `×${m} COMBO` : '';
      this.el.combo.classList.toggle('visible', m > 1);
    }
    if (this.el.targets) {
      this.el.targets.textContent = `${sim.getRemainingTargets()} / ${sim.targets.length}`;
    }
    if (this.el.wind) {
      const wx = sim.wind[0] || 0;
      this.el.wind.textContent = Math.abs(wx) < 0.1 ? 'Calm' : `${wx > 0 ? '→' : '←'} ${Math.abs(wx).toFixed(1)}`;
    }

    // Sync sliders with cannon state
    if (this.el.pitchSlider) {
      this.el.pitchSlider.value = String(Math.round(sim.cannon.pitch));
      this.el.pitchVal.textContent = `${Math.round(sim.cannon.pitch)}°`;
    }
    if (this.el.yawSlider) {
      this.el.yawSlider.value = String(Math.round(sim.cannon.yaw));
      this.el.yawVal.textContent = `${Math.round(sim.cannon.yaw)}°`;
    }
    if (this.el.powerSlider) {
      this.el.powerSlider.max = String(Math.round(sim.cannon.maxPower));
      this.el.powerSlider.value = String(Math.round(sim.cannon.power));
      this.el.powerVal.textContent = `${Math.round(sim.cannon.power)}`;
    }

    // Special button enabled when a projectile with unused special is in flight
    const canSpecial = sim.projectiles.some((p) => p.alive && !p.specialUsed && p.def.special);
    if (this.el.specialBtn) {
      this.el.specialBtn.disabled = !canSpecial;
      this.el.specialBtn.classList.toggle('pulse', canSpecial);
    }
    if (this.el.fireBtn) {
      this.el.fireBtn.disabled = sim.status !== 'playing' || sim.ammoQueue.length === 0;
    }

    // Ammo queue chips
    if (this.el.ammoBar) {
      const key = `${sim.ammoQueue.join(',')}|${sim.selectedAmmoIndex}`;
      if (this.el.ammoBar.dataset.key !== key) {
        this.el.ammoBar.dataset.key = key;
        this.el.ammoBar.innerHTML = '';
        sim.ammoQueue.forEach((ammoId, idx) => {
          const def = AMMO_TYPES[ammoId] || AMMO_TYPES.iron;
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'ammo-chip' + (idx === sim.selectedAmmoIndex ? ' active' : '');
          btn.title = `${def.label}: ${def.description}`;
          btn.textContent = def.short;
          btn.addEventListener('click', () => this.cb.onSelectAmmo(idx));
          this.el.ammoBar.appendChild(btn);
        });
      }
    }

    // Win / Loss overlay
    if (sim.status !== 'playing' && this.el.overlay && !this.el.overlay.classList.contains('open')) {
      this.el.overlay.classList.add('open');
      if (sim.status === 'won') {
        const stars = sim.getStars();
        this.el.overlayTitle.textContent = 'Range Cleared!';
        this.el.overlayStars.textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
        this.el.overlayDesc.textContent = `Final Score: ${sim.score} (${sim.shotsFired} shot${sim.shotsFired === 1 ? '' : 's'} fired)`;
        this.el.overlayNext.style.display = 'inline-flex';
      } else {
        this.el.overlayTitle.textContent = 'Out of Cannonballs!';
        this.el.overlayStars.textContent = '☆☆☆';
        this.el.overlayDesc.textContent = `${sim.getRemainingTargets()} bullseye target(s) still standing. Adjust your arc or try a different shell!`;
        this.el.overlayNext.style.display = 'none';
      }
    }
  }
}
