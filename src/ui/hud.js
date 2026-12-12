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
      difficultySelect: document.getElementById('difficulty-select'),
      welcomeDifficultySelect: document.getElementById('welcome-difficulty-select'),
      classicBadge: document.getElementById('hud-classic-badge'),
      score: document.getElementById('hud-score'),
      best: document.getElementById('hud-best'),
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
      pauseBtn: document.getElementById('btn-pause'),
      classicBtn: document.getElementById('btn-classic-mode'),
      camBtn: document.getElementById('btn-cam'),
      stressBtn: document.getElementById('btn-stress'),
      editorBtn: document.getElementById('btn-editor'),
      shareBtn: document.getElementById('btn-share'),
      muteBtn: document.getElementById('btn-mute'),
      synthBtn: document.getElementById('btn-synth'),
      helpBtn: document.getElementById('btn-help'),
      audioDrawer: document.getElementById('audio-drawer'),
      themeList: document.getElementById('theme-picker'),
      lockTheme: document.getElementById('lock-theme'),
      welcomeOverlay: document.getElementById('welcome-overlay'),
      welcomePlay: document.getElementById('btn-welcome-play'),
      welcomeHelp: document.getElementById('btn-welcome-help'),
      welcomeModeSig: document.getElementById('btn-mode-signature'),
      welcomeModeClassic: document.getElementById('btn-mode-classic'),
      welcomeModeDesc: document.getElementById('welcome-mode-desc'),
      welcomeBest: document.getElementById('welcome-best'),
      pauseOverlay: document.getElementById('pause-overlay'),
      pauseSummary: document.getElementById('pause-summary'),
      pauseResume: document.getElementById('btn-pause-resume'),
      pauseRestart: document.getElementById('btn-pause-restart'),
      pauseToggleClassic: document.getElementById('btn-pause-toggle-classic'),
      pauseHelp: document.getElementById('btn-pause-help'),
      pauseMenu: document.getElementById('btn-pause-menu'),
      helpOverlay: document.getElementById('help-overlay'),
      helpClose: document.getElementById('btn-help-close'),
      overlay: document.getElementById('result-overlay'),
      overlayTitle: document.getElementById('result-title'),
      overlayDesc: document.getElementById('result-desc'),
      overlayBest: document.getElementById('result-best'),
      overlayStars: document.getElementById('result-stars'),
      overlayNext: document.getElementById('btn-next-level'),
      overlayRetry: document.getElementById('btn-retry-level'),
      toast: document.getElementById('toast'),
      briefing: document.getElementById('level-briefing'),
    };

    this._toastTimer = null;
    this._resultHandled = false;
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
    const onDiffChange = (e) => {
      this.cb.onSelectDifficulty?.(e.target.value);
    };
    this.el.difficultySelect?.addEventListener('change', onDiffChange);
    this.el.welcomeDifficultySelect?.addEventListener('change', onDiffChange);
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
    this.el.pauseBtn?.addEventListener('click', () => this.cb.onTogglePause?.());
    this.el.classicBtn?.addEventListener('click', () => this.cb.onToggleClassic?.());
    this.el.camBtn?.addEventListener('click', () => this.cb.onResetCam());
    this.el.stressBtn?.addEventListener('click', () => this.cb.onToggleStress());
    this.el.editorBtn?.addEventListener('click', () => this.cb.onToggleEditor());
    this.el.shareBtn?.addEventListener('click', () => this.cb.onShare());
    this.el.muteBtn?.addEventListener('click', () => this.cb.onToggleMute());
    this.el.synthBtn?.addEventListener('click', () => {
      this.el.audioDrawer?.classList.toggle('open');
    });
    this.el.helpBtn?.addEventListener('click', () => this.cb.onToggleHelp?.());
    this.el.lockTheme?.addEventListener('change', (e) => {
      this.cb.onToggleLockTheme(e.target.checked);
    });

    // Welcome overlay controls
    this.el.welcomePlay?.addEventListener('click', () => this.cb.onStartPlay?.());
    this.el.welcomeHelp?.addEventListener('click', () => this.cb.onToggleHelp?.(true));
    this.el.welcomeModeSig?.addEventListener('click', () => this.cb.onSetClassic?.(false));
    this.el.welcomeModeClassic?.addEventListener('click', () => this.cb.onSetClassic?.(true));

    // Pause overlay controls
    this.el.pauseResume?.addEventListener('click', () => this.cb.onTogglePause?.(false));
    this.el.pauseRestart?.addEventListener('click', () => {
      this.cb.onTogglePause?.(false);
      this.cb.onReset();
    });
    this.el.pauseToggleClassic?.addEventListener('click', () => {
      this.cb.onToggleClassic?.();
      this.cb.onTogglePause?.(false);
    });
    this.el.pauseHelp?.addEventListener('click', () => this.cb.onToggleHelp?.(true));
    this.el.pauseMenu?.addEventListener('click', () => this.cb.onOpenWelcome?.());
    this.el.pauseOverlay?.addEventListener('click', (e) => {
      if (e.target === this.el.pauseOverlay) this.cb.onTogglePause?.(false);
    });

    // Help overlay controls
    this.el.helpClose?.addEventListener('click', () => this.cb.onToggleHelp?.(false));
    this.el.helpOverlay?.addEventListener('click', (e) => {
      if (e.target === this.el.helpOverlay) this.cb.onToggleHelp?.(false);
    });

    this.el.overlayNext?.addEventListener('click', () => this.cb.onNextLevel());
    this.el.overlayRetry?.addEventListener('click', () => this.cb.onReset());
  }

  populateDifficultyControls(difficultySync) {
    if (!difficultySync) return;
    if (this.el.difficultySelect) difficultySync.populateSelect(this.el.difficultySelect);
    if (this.el.welcomeDifficultySelect) {
      difficultySync.populateSelect(this.el.welcomeDifficultySelect);
    }
  }

  syncDifficulty(difficultyId) {
    if (this.el.difficultySelect && this.el.difficultySelect.value !== difficultyId) {
      this.el.difficultySelect.value = difficultyId;
    }
    if (
      this.el.welcomeDifficultySelect &&
      this.el.welcomeDifficultySelect.value !== difficultyId
    ) {
      this.el.welcomeDifficultySelect.value = difficultyId;
    }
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

  syncClassicMode(isClassic, bestInfo = null) {
    document.body.classList.toggle('classic-mode', isClassic);
    if (this.el.classicBadge) {
      this.el.classicBadge.hidden = !isClassic;
    }
    if (this.el.classicBtn) {
      this.el.classicBtn.dataset.classic = isClassic ? 'true' : 'false';
      this.el.classicBtn.setAttribute('aria-pressed', isClassic ? 'true' : 'false');
      this.el.classicBtn.classList.toggle('btn-accent', isClassic);
      this.el.classicBtn.textContent = isClassic ? 'Classic 2D' : '3D Mode';
    }
    if (this.el.welcomeModeSig && this.el.welcomeModeClassic) {
      this.el.welcomeModeSig.classList.toggle('active', !isClassic);
      this.el.welcomeModeSig.setAttribute('aria-pressed', !isClassic ? 'true' : 'false');
      this.el.welcomeModeClassic.classList.toggle('active', isClassic);
      this.el.welcomeModeClassic.setAttribute('aria-pressed', isClassic ? 'true' : 'false');
    }
    if (this.el.welcomeModeDesc) {
      this.el.welcomeModeDesc.textContent = isClassic
        ? 'Flat depth=1 side-view artillery, locked orthographic camera, and iron cannonballs only.'
        : '3D fortresses, lateral yaw aiming, and trick cannonballs (Split, Anvil, Drill, Boing).';
    }
    if (this.el.pauseToggleClassic) {
      this.el.pauseToggleClassic.textContent = isClassic
        ? 'Switch to Signature 3D'
        : 'Switch to Classic 2D';
    }
    this.syncBestScore(bestInfo, isClassic);
  }

  syncBestScore(bestInfo, isClassic = false) {
    const bestScore = bestInfo?.score || 0;
    if (this.el.best) {
      this.el.best.textContent = bestScore > 0 ? String(bestScore) : '—';
    }
    if (this.el.welcomeBest) {
      const label = isClassic ? 'Classic 2D' : 'Signature 3D';
      this.el.welcomeBest.textContent =
        bestScore > 0 ? `${label} Best: ${bestScore} (${'★'.repeat(bestInfo.stars || 0)})` : '';
    }
  }

  setWelcomeOpen(open) {
    if (!this.el.welcomeOverlay) return;
    this.el.welcomeOverlay.classList.toggle('open', open);
    if (open) {
      setTimeout(() => this.el.welcomePlay?.focus(), 0);
    }
  }

  setPauseOpen(open, summaryText = '') {
    if (!this.el.pauseOverlay) return;
    this.el.pauseOverlay.classList.toggle('open', open);
    if (this.el.pauseSummary && summaryText) {
      this.el.pauseSummary.textContent = summaryText;
    }
    if (open) {
      setTimeout(() => this.el.pauseResume?.focus(), 0);
    }
  }

  setHelpOpen(open) {
    if (!this.el.helpOverlay) return;
    this.el.helpOverlay.classList.toggle('open', open);
    if (open) {
      setTimeout(() => this.el.helpClose?.focus(), 0);
    }
  }

  isWelcomeOpen() {
    return Boolean(this.el.welcomeOverlay?.classList.contains('open'));
  }

  isPauseOpen() {
    return Boolean(this.el.pauseOverlay?.classList.contains('open'));
  }

  isHelpOpen() {
    return Boolean(this.el.helpOverlay?.classList.contains('open'));
  }

  isAudioDrawerOpen() {
    return Boolean(this.el.audioDrawer?.classList.contains('open'));
  }

  closeAudioDrawer() {
    this.el.audioDrawer?.classList.remove('open');
  }

  syncLevelMeta(level) {
    this._resultHandled = false;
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
      this.el.wind.textContent =
        Math.abs(wx) < 0.1 ? 'Calm' : `${wx > 0 ? '→' : '←'} ${Math.abs(wx).toFixed(1)}`;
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
    if (sim.status !== 'playing' && this.el.overlay && !this._resultHandled) {
      this._resultHandled = true;
      this.el.overlay.classList.add('open');
      if (sim.status === 'won') {
        const stars = sim.getStars();
        const bestRes = this.cb.onRecordWin ? this.cb.onRecordWin(sim.score, stars) : null;
        this.el.overlayTitle.textContent = bestRes?.isNewBest
          ? 'New Best! Range Cleared!'
          : 'Range Cleared!';
        this.el.overlayStars.textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
        this.el.overlayDesc.textContent = `Final Score: ${sim.score} (${sim.shotsFired} shot${sim.shotsFired === 1 ? '' : 's'} fired)`;
        if (this.el.overlayBest) {
          this.el.overlayBest.textContent = bestRes?.best?.score
            ? `${sim.classicMode ? 'Classic 2D' : 'Signature 3D'} Best: ${bestRes.best.score}`
            : '';
        }
        this.el.overlayNext.style.display = 'inline-flex';
        setTimeout(() => this.el.overlayNext?.focus(), 0);
      } else {
        this.el.overlayTitle.textContent = 'Out of Cannonballs!';
        this.el.overlayStars.textContent = '☆☆☆';
        this.el.overlayDesc.textContent = `${sim.getRemainingTargets()} bullseye target(s) still standing. Adjust your arc or try a different shot!`;
        if (this.el.overlayBest) this.el.overlayBest.textContent = '';
        this.el.overlayNext.style.display = 'none';
        setTimeout(() => this.el.overlayRetry?.focus(), 0);
      }
    }
  }
}
