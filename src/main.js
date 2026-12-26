/**
 * Angry Cannons — Main Browser Entry Point
 * Wires ThemeCAD Tier 2 ChromaticGraph + Cognotik ThemeSync, Tartlet AudioManager,
 * Three.js Renderer, Headless Structural Voxel Simulation, HUD, and 3D Worldbuilder.
 */
import { themes, applyTheme } from '../themes.js';
import { themePaths } from '../theme-paths.js';
import { createThemeSync } from './color/themeSync.js';
import { ChromaticGraph } from './color/chromaticGraph.js';
import { AudioManager } from './audio/audioManager.js';
import { Renderer } from './render/renderer.js';
import { Simulation, FIXED_DT } from './core/simulation.js';
import { buildCampaignLevel, toClassicLevel, CAMPAIGN_SPECS } from './world/level-builder.js';
import { decodeLevelHash, exportLevel } from './world/level-loader.js';
import { HudController } from './ui/hud.js';
import { EditorController } from './ui/editor.js';
import { createUrlSettings, parsers } from './urlSettings.js';
import { createDifficultySync, DEFAULT_DIFFICULTY, normalizeDifficulty } from './difficultySync.js';
import { getDifficultyConfig } from './difficultyConfig.js';

const canvas = document.getElementById('game-canvas');
const tartletPlayer = document.getElementById('tartlet-player');

// 1. Chromatic Graph + Site-Wide Theme Sync
const chromaticGraph = new ChromaticGraph(themes, themePaths);
let hud = null;

const themeSync = createThemeSync({
  gameId: 'angry-cannons',
  themes,
  onApply: (themeId) => {
    applyTheme(themeId);
    chromaticGraph.setBaseTheme(themeId);
    hud?.setActiveThemeChip(themeId);
  },
});

// 2. Tartlet Adaptive Audio (strictly gesture-unlocked)
const audio = new AudioManager(tartletPlayer);
audio.loadSoundtrack('./audio/soundtrack.tartlet');

function unlockAudioOnGesture() {
  audio.unlockAndStartMusic();
  window.removeEventListener('pointerdown', unlockAudioOnGesture);
  window.removeEventListener('keydown', unlockAudioOnGesture);
}
window.addEventListener('pointerdown', unlockAudioOnGesture, { once: true });
window.addEventListener('keydown', unlockAudioOnGesture, { once: true });

// 3. Three.js Renderer
const renderer = new Renderer(canvas);
window.addEventListener('resize', () => renderer.resize());
const stageWrap = document.getElementById('stage-wrap');
if (typeof ResizeObserver !== 'undefined' && stageWrap) {
  new ResizeObserver(() => renderer.resize()).observe(stageWrap);
}

// 4. Simulation, URL Settings, High Scores & Level Lifecycle
const BEST_SCORE_KEYS = {
  signature: 'cognotik:angry-cannons:best:signature',
  classic: 'cognotik:angry-cannons:best:classic',
};

function readBestMap(isClassic) {
  try {
    const raw = localStorage.getItem(
      isClassic ? BEST_SCORE_KEYS.classic : BEST_SCORE_KEYS.signature
    );
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function getBestForLevel(levelKey, isClassic) {
  const map = readBestMap(isClassic);
  return map[String(levelKey)] || null;
}

function recordBestForLevel(levelKey, isClassic, score, stars) {
  const map = readBestMap(isClassic);
  const k = String(levelKey);
  const prev = map[k];
  const isNewBest = !prev || score > (prev.score || 0);
  const best = isNewBest
    ? { score, stars: Math.max(stars, prev?.stars || 0) }
    : { score: prev.score, stars: Math.max(stars, prev.stars || 0) };
  map[k] = best;
  try {
    localStorage.setItem(
      isClassic ? BEST_SCORE_KEYS.classic : BEST_SCORE_KEYS.signature,
      JSON.stringify(map)
    );
  } catch {
    /* ignore storage quota errors */
  }
  return { best, isNewBest };
}

const urlSettings = createUrlSettings({
  schema: {
    level: {
      key: 'level',
      default: 0,
      parse: parsers.int(0, CAMPAIGN_SPECS.length - 1, 0),
    },
    classic: {
      key: 'classic',
      default: false,
      parse: parsers.bool,
      serialize: (v) => (v ? '1' : null),
    },
    stress: {
      key: 'stress',
      default: false,
      parse: parsers.bool,
      serialize: (v) => (v ? '1' : null),
    },
    lockTheme: {
      key: 'lockTheme',
      default: false,
      parse: parsers.bool,
      serialize: (v) => (v ? '1' : null),
    },
    editor: {
      key: 'editor',
      default: false,
      parse: parsers.bool,
      serialize: (v) => (v ? '1' : null),
    },
    difficulty: {
      key: 'difficulty',
      default: DEFAULT_DIFFICULTY,
      parse: (raw) => normalizeDifficulty(raw),
      serialize: (v) => (v === DEFAULT_DIFFICULTY ? null : v),
    },
  },
});

let currentCampaignIdx = 0;
let classicMode = false;
let paused = false;
let currentLevel = null;
let sim = null;
let editorSnapshotLevel = null;
let currentDifficultyConfig = getDifficultyConfig(DEFAULT_DIFFICULTY);

const difficultySync = createDifficultySync({
  onApply(info, { source }) {
    currentDifficultyConfig = getDifficultyConfig(info.id);
    hud?.syncDifficulty(info.id);

    if (source === 'game' || source === 'bar' || source === 'storage') {
      urlSettings.write({ difficulty: info.id });
    }

    if (!sim || !currentLevel) return;

    if (!editor.open && (sim.shotsFired === 0 || hud?.isWelcomeOpen())) {
      loadLevel(currentLevel, false);
      if ((source === 'game' || source === 'bar') && !hud?.isWelcomeOpen()) {
        hud?.toast(`Difficulty: ${info.label}`, 1800);
      }
    } else if (sim.status === 'playing') {
      sim.setDifficulty(currentDifficultyConfig);
      if (source === 'game' || source === 'bar' || source === 'storage') {
        hud?.toast(`Difficulty: ${info.label} (full ammo/wind on reset)`, 2600);
      }
    }
  },
});

function clearCustomLevelHash() {
  if (location.hash && location.hash.includes('level=')) {
    try {
      history.replaceState(null, '', `${location.pathname}${location.search}`);
    } catch {
      /* ignore restricted history API */
    }
  }
}

function applyStressMode(enabled, { syncUrl = true, showToast = false } = {}) {
  const next = Boolean(enabled);
  renderer.voxelMesh.stressMode = next;
  renderer.voxelMesh.lastVersion = -1;
  hud?.el.stressBtn?.classList.toggle('btn-accent', next);
  hud?.el.stressBtn?.setAttribute('aria-pressed', next ? 'true' : 'false');
  if (syncUrl) urlSettings.write({ stress: next });
  if (showToast) hud?.toast(next ? 'Stress Heatmap: ON' : 'Stress Heatmap: OFF', 1600);
}

function applyLockTheme(locked, { syncUrl = true } = {}) {
  const next = Boolean(locked);
  chromaticGraph.setLocked(next);
  if (hud?.el.lockTheme) hud.el.lockTheme.checked = next;
  if (syncUrl) urlSettings.write({ lockTheme: next });
}

function syncMuteButton(muted) {
  if (!hud?.el.muteBtn) return;
  hud.el.muteBtn.textContent = muted ? 'Sound: Off' : 'Sound: On';
  hud.el.muteBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
}

function getCurrentLevelBestKey() {
  return currentLevel?.campaign
    ? `c${currentLevel.campaign.index}`
    : currentLevel?.name || 'custom';
}

function setPaused(nextPaused) {
  const next = Boolean(nextPaused);
  if (next && (hud?.isWelcomeOpen() || editor.open || sim?.status !== 'playing')) return;
  paused = next;
  if (paused) {
    audio.sfx.stopWhistle();
    const modeLabel = classicMode ? 'Classic 2D Artillery' : 'Signature 3D Voxel';
    hud?.setPauseOpen(true, `${modeLabel} · ${currentLevel?.name || 'Range'}`);
  } else {
    hud?.setPauseOpen(false);
  }
}

function applyClassicMode(enabled, { syncUrl = true, reload = true, showToast = false } = {}) {
  const next = Boolean(enabled);
  const changed = next !== classicMode;
  classicMode = next;
  if (syncUrl) urlSettings.write({ classic: classicMode });
  if (reload && changed) {
    if (editor.open) toggleEditor(false, { syncUrl });
    if (currentLevel?.campaign) {
      loadLevel(buildCampaignLevel(currentCampaignIdx, { classic: classicMode }), true);
    } else if (currentLevel) {
      loadLevel(
        classicMode
          ? toClassicLevel(currentLevel)
          : buildCampaignLevel(currentCampaignIdx, { classic: false }),
        true
      );
    }
  }
  hud?.syncClassicMode(classicMode, getBestForLevel(getCurrentLevelBestKey(), classicMode));
  if (showToast && changed) {
    hud?.toast(classicMode ? 'Classic 2D Side-View Mode' : 'Signature 3D Mode', 1800);
  }
}

function loadLevel(level, frameCam = true) {
  currentLevel = level;
  if (level.campaign && Number.isInteger(level.campaign.index)) {
    currentCampaignIdx = level.campaign.index;
  }
  sim = new Simulation(level, 1337 + (level.biomeIndex || 0) * 31, currentDifficultyConfig);
  chromaticGraph.setBiomeIndex(level.biomeIndex || 0);
  if (frameCam) renderer.frameLevel(level);
  hud?.syncLevelMeta(level);
  hud?.syncClassicMode(classicMode, getBestForLevel(getCurrentLevelBestKey(), classicMode));
  hud?.syncSim(sim);
  audio.sfx.stopWhistle();
}

// 5. Editor & HUD Controllers
const editor = new EditorController({
  getSim: () => sim,
  onLoadLevel: (lvl) => {
    loadLevel(lvl, true);
    if (editor.open) {
      editorSnapshotLevel = exportLevel(sim.level, sim.world);
    }
  },
  onEditorMutated: () => {
    // Rebuild targets/cannon live from mutated level while preserving voxel edits
    const edited = exportLevel(sim.level, sim.world);
    loadLevel(edited, false);
  },
  onToggleEditor: () => toggleEditor(),
  onToast: (msg) => hud.toast(msg),
});

hud = new HudController({
  onSelectCampaign: (idx) => {
    audio.sfx.playUiClick();
    if (editor.open) toggleEditor(false);
    setPaused(false);
    clearCustomLevelHash();
    urlSettings.write({ level: idx });
    loadLevel(buildCampaignLevel(idx, { classic: classicMode }), true);
  },
  onSelectDifficulty: (nextId) => {
    audio.sfx.playUiClick();
    difficultySync.set(nextId);
  },
  onAimChange: (yaw, pitch, power) => {
    sim.setAim(yaw, pitch, power);
  },
  onSelectAmmo: (idx) => {
    audio.sfx.playUiClick();
    sim.selectAmmo(idx);
    hud.syncSim(sim);
  },
  onFire: () => {
    if (editor.open || paused || hud.isWelcomeOpen()) return;
    const p = sim.fire();
    if (p) audio.sfx.playCannonFire(p.ammoId);
  },
  onSpecial: () => {
    if (editor.open || paused || hud.isWelcomeOpen()) return;
    if (sim.triggerSpecial()) {
      audio.sfx.playSpecial();
    }
  },
  onReset: () => {
    audio.sfx.playUiClick();
    setPaused(false);
    loadLevel(currentLevel, false);
  },
  onResetCam: () => {
    audio.sfx.playUiClick();
    renderer.resetCamera();
  },
  onToggleStress: () => {
    audio.sfx.playUiClick();
    applyStressMode(!renderer.voxelMesh.stressMode, { syncUrl: true, showToast: true });
  },
  onToggleEditor: () => toggleEditor(),
  onShare: () => editor.copyShareLink(),
  onToggleMute: () => {
    audio.toggleMute();
  },
  onToggleLockTheme: (locked) => {
    applyLockTheme(locked, { syncUrl: true });
  },
  onTogglePause: (forceState = null) => {
    audio.sfx.playUiClick();
    const next = forceState !== null ? forceState : !paused;
    setPaused(next);
  },
  onToggleClassic: () => {
    audio.sfx.playUiClick();
    applyClassicMode(!classicMode, { syncUrl: true, reload: true, showToast: true });
  },
  onSetClassic: (enabled) => {
    audio.sfx.playUiClick();
    applyClassicMode(enabled, { syncUrl: true, reload: true, showToast: false });
  },
  onStartPlay: () => {
    unlockAudioOnGesture();
    audio.sfx.playUiClick();
    hud.setWelcomeOpen(false);
    setPaused(false);
  },
  onOpenWelcome: () => {
    audio.sfx.playUiClick();
    setPaused(false);
    hud.setWelcomeOpen(true);
    hud.syncClassicMode(classicMode, getBestForLevel(getCurrentLevelBestKey(), classicMode));
  },
  onToggleHelp: (forceState = null) => {
    audio.sfx.playUiClick();
    const next = forceState !== null ? forceState : !hud.isHelpOpen();
    hud.setHelpOpen(next);
  },
  onRecordWin: (score, stars) => {
    const res = recordBestForLevel(getCurrentLevelBestKey(), classicMode, score, stars);
    hud.syncBestScore(res.best, classicMode);
    return res;
  },
  onNextLevel: () => {
    audio.sfx.playUiClick();
    const nextIdx = (currentCampaignIdx + 1) % CAMPAIGN_SPECS.length;
    clearCustomLevelHash();
    urlSettings.write({ level: nextIdx });
    loadLevel(buildCampaignLevel(nextIdx, { classic: classicMode }), true);
  },
});

audio.setOnPrefsChange((prefs) => {
  syncMuteButton(Boolean(prefs.muted));
});

hud.buildThemePicker(themes, themeSync.getTheme(), (id) => {
  audio.sfx.playUiClick();
  themeSync.select(id);
});
hud.populateDifficultyControls(difficultySync);

function toggleEditor(forceState = null, { syncUrl = true } = {}) {
  const next = forceState !== null ? forceState : !editor.open;
  if (next === editor.open) return;
  if (next) {
    // Entering editor: reset to clean pre-shot snapshot so player edits intact world
    if (editorSnapshotLevel) {
      loadLevel(editorSnapshotLevel, false);
    } else {
      loadLevel(currentLevel, false);
    }
    renderer.editorMode = true;
    editor.setOpen(true, currentLevel);
    hud.el.editorBtn?.classList.add('btn-accent');
  } else {
    // Leaving editor to playtest: snapshot the edited world
    editorSnapshotLevel = exportLevel(sim.level, sim.world);
    currentLevel = editorSnapshotLevel;
    renderer.editorMode = false;
    renderer.cursorMesh.visible = false;
    editor.setOpen(false, currentLevel);
    hud.el.editorBtn?.classList.remove('btn-accent');
    loadLevel(currentLevel, false);
  }
  if (syncUrl) urlSettings.write({ editor: editor.open });
}

// 6. Editor 3D Viewport Pointer Interaction
let pointerDownPos = null;
canvas.addEventListener('pointerdown', (e) => {
  pointerDownPos = { x: e.clientX, y: e.clientY, button: e.button };
});
canvas.addEventListener('pointermove', (e) => {
  if (!editor.open) return;
  const hit = renderer.raycastVoxel(e.clientX, e.clientY);
  if (hit) {
    const cell = editor.tool === 'erase' ? hit.hitCell : hit.placeCell;
    renderer.cursorMesh.visible = true;
    renderer.cursorMesh.position.set(cell[0] + 0.5, cell[1] + 0.5, cell[2] + 0.5);
  } else {
    renderer.cursorMesh.visible = false;
  }
});
canvas.addEventListener('pointerup', (e) => {
  if (!editor.open || !pointerDownPos) return;
  const moved = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
  const btn = pointerDownPos.button;
  pointerDownPos = null;
  if (moved > 6) return; // was an orbit drag
  const hit = renderer.raycastVoxel(e.clientX, e.clientY);
  if (hit) editor.applyClick(hit, btn === 2);
});
canvas.addEventListener('contextmenu', (e) => {
  if (editor.open) e.preventDefault();
});

// 7. Keyboard Controls & Visibility Auto-Pause
document.addEventListener('visibilitychange', () => {
  if (
    document.hidden &&
    !paused &&
    !hud.isWelcomeOpen() &&
    !editor.open &&
    sim?.status === 'playing'
  ) {
    setPaused(true);
  }
});

window.addEventListener('keydown', (e) => {
  const target = e.target;
  const isEditable =
    target &&
    (['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName) || target.isContentEditable);

  // Escape always closes the topmost open modal/drawer or toggles Pause
  if (e.key === 'Escape') {
    if (isEditable) {
      target.blur?.();
      return;
    }
    if (hud.isHelpOpen()) {
      hud.setHelpOpen(false);
    } else if (hud.isPauseOpen()) {
      setPaused(false);
    } else if (editor.open) {
      toggleEditor(false);
    } else if (hud.isAudioDrawerOpen()) {
      hud.closeAudioDrawer();
    } else if (!hud.isWelcomeOpen() && sim?.status === 'playing') {
      setPaused(true);
    }
    return;
  }

  // Never swallow browser shortcuts (Ctrl/Cmd/Alt) or fire inside inputs
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (isEditable) return;

  // Help & shortcuts modal (? or F1)
  if (e.key === '?' || e.key === 'F1') {
    e.preventDefault();
    hud.setHelpOpen(!hud.isHelpOpen());
    return;
  }

  // If Help modal is open, ignore gameplay keys
  if (hud.isHelpOpen()) return;

  // Welcome overlay: Enter/Space starts play if no other button is focused
  if (hud.isWelcomeOpen()) {
    if (e.key === 'Enter' || e.code === 'Space') {
      if (target && target.tagName === 'BUTTON') return;
      e.preventDefault();
      unlockAudioOnGesture();
      hud.setWelcomeOpen(false);
    }
    return;
  }

  // Pause toggle (P)
  if (e.code === 'KeyP' && !editor.open && sim?.status === 'playing') {
    setPaused(!paused);
    return;
  }

  if (paused) return;

  if (e.code === 'KeyB') {
    toggleEditor();
    return;
  }
  if (e.code === 'KeyM') {
    audio.toggleMute();
    return;
  }
  if (e.code === 'KeyR' && !editor.open) {
    loadLevel(currentLevel, false);
    return;
  }
  if (editor.open) return;

  // Quick-select ammo slots (1-9)
  if (e.key >= '1' && e.key <= '9') {
    const slot = Number(e.key) - 1;
    if (slot < sim.ammoQueue.length) {
      sim.selectAmmo(slot);
      hud.syncSim(sim);
    }
    return;
  }

  const c = sim.cannon;
  if (e.code === 'ArrowUp' || e.code === 'KeyW') {
    e.preventDefault();
    sim.setAim(c.yaw, c.pitch + 2, c.power);
  } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
    e.preventDefault();
    sim.setAim(c.yaw, c.pitch - 2, c.power);
  } else if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
    e.preventDefault();
    if (classicMode) sim.setAim(0, c.pitch, c.power - 1);
    else sim.setAim(c.yaw - 2, c.pitch, c.power);
  } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
    e.preventDefault();
    if (classicMode) sim.setAim(0, c.pitch, c.power + 1);
    else sim.setAim(c.yaw + 2, c.pitch, c.power);
  } else if (e.code === 'KeyE') {
    sim.setAim(c.yaw, c.pitch, c.power + 1);
  } else if (e.code === 'KeyQ') {
    sim.setAim(c.yaw, c.pitch, c.power - 1);
  } else if (e.code === 'Space') {
    e.preventDefault();
    const hasSpecialAirborne =
      !classicMode && sim.projectiles.some((p) => p.alive && !p.specialUsed && p.def.special);
    if (hasSpecialAirborne) {
      if (sim.triggerSpecial()) audio.sfx.playSpecial();
    } else {
      const p = sim.fire();
      if (p) audio.sfx.playCannonFire(p.ammoId);
    }
  }
});

// 8. Boot Initial Settings & Level (check #level=... shared URL hash first!)
const rawSearchParams = new URLSearchParams(location.search);
const initialSettings = urlSettings.read();
const modeAliasClassic = rawSearchParams.get('mode') === 'classic';
classicMode = Boolean(initialSettings.classic || modeAliasClassic);
if (modeAliasClassic && !initialSettings.classic) {
  urlSettings.write({ classic: true });
}

applyStressMode(initialSettings.stress, { syncUrl: false });
applyLockTheme(initialSettings.lockTheme, { syncUrl: false });

let initialLevel = null;
try {
  if (location.hash && location.hash.includes('level=')) {
    initialLevel = decodeLevelHash(location.hash);
    if (initialLevel) {
      if (initialLevel.classic || initialLevel.size?.[2] === 1) classicMode = true;
      hud.toast(`Loaded shared level: ${initialLevel.name}`, 3500);
    }
  }
} catch (err) {
  console.warn('Invalid shared level hash:', err);
}
loadLevel(
  initialLevel || buildCampaignLevel(initialSettings.level, { classic: classicMode }),
  true
);
if (initialSettings.editor) {
  toggleEditor(true, { syncUrl: false });
}

// Show canonical Welcome Overlay unless bypassed by deep-link params
const bypassWelcome =
  rawSearchParams.get('autostart') === '1' ||
  rawSearchParams.has('room') ||
  Boolean(initialLevel) ||
  initialSettings.editor;
if (!bypassWelcome) {
  hud.setWelcomeOpen(true);
}

urlSettings.onNavigate((next) => {
  applyStressMode(next.stress, { syncUrl: false });
  applyLockTheme(next.lockTheme, { syncUrl: false });
  const navClassic = Boolean(
    next.classic || new URLSearchParams(location.search).get('mode') === 'classic'
  );
  if (navClassic !== classicMode) {
    applyClassicMode(navClassic, { syncUrl: false, reload: true });
  } else if (!location.hash.includes('level=') && next.level !== currentCampaignIdx) {
    loadLevel(buildCampaignLevel(next.level, { classic: classicMode }), true);
  }
  if (next.difficulty !== difficultySync.get()) {
    difficultySync.set(next.difficulty);
  }
  toggleEditor(next.editor, { syncUrl: false });
});

// 9. Main Fixed-Timestep Loop
let lastTime = performance.now();
let accum = 0;

function tick(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  if (!editor.open && !paused) {
    accum += dt;
    while (accum >= FIXED_DT) {
      const events = sim.step(FIXED_DT);
      accum -= FIXED_DT;

      if (events.length > 0) {
        renderer.handleSimEvents(events);
        for (const ev of events) {
          const xNorm = (ev.x || 20) / Math.max(1, sim.world.w);
          if (ev.type === 'blast') {
            chromaticGraph.triggerBlast(Math.min(1, ev.radius / 3.5));
            audio.sfx.playBlast(xNorm, ev.radius);
          } else if (ev.type === 'voxelHit' || ev.type === 'voxelBreak') {
            audio.sfx.playVoxelImpact(ev.id, xNorm, ev.speed || 10, sim.combo);
          } else if (ev.type === 'collapse') {
            audio.sfx.playCollapse(ev.mass, xNorm);
          } else if (ev.type === 'targetKill') {
            chromaticGraph.triggerBlast(0.65);
            audio.sfx.playTargetPop(sim.combo, xNorm);
          } else if (ev.type === 'levelWon') {
            audio.sfx.playLevelWin();
          } else if (ev.type === 'levelLost') {
            audio.sfx.playLevelFail();
          }
        }
      }
    }

    // Sustained Looney-Tunes projectile whistle
    if (sim.projectiles.length > 0) {
      const lead = sim.projectiles[0];
      audio.sfx.updateWhistle(lead.vel.y, lead.pos.x / Math.max(1, sim.world.w));
    } else {
      audio.sfx.stopWhistle();
    }
  } else {
    audio.sfx.stopWhistle();
  }

  const tension = sim.getTension();
  const inFlight = sim.projectiles.length > 0;
  const apex = inFlight ? Math.max(0, Math.min(1, sim.projectiles[0].pos.y / 18)) : 0;

  const palette = chromaticGraph.update(dt, { combo: sim.combo, tension });
  audio.update(dt, {
    combo: sim.combo,
    tension,
    inFlight,
    apex,
    discreteKey: `${sim.status}|${currentLevel?.name || ''}`,
  });

  if (xrSession) xrSession.update(dt);
  renderer.render(sim, palette, dt, now / 1000);
  hud.syncSim(sim);
}

// 10. Read-only debug / demo handle
window.__angryCannons = {
  getSim: () => sim,
  renderer,
  editor,
  hud,
  audio,
  chromaticGraph,
  difficultySync,
  getDifficultyConfig: () => currentDifficultyConfig,
};

// Standardized read-only playtest observation adapter (visible state only; no cheating)
window.__cognotikPlaytest = Object.freeze({
  version: 1,
  gameId: 'angry-cannons',
  getConfig() {
    const diffId = currentDifficultyConfig?.id || difficultySync.get();
    const params = new URLSearchParams();
    if (diffId && diffId !== DEFAULT_DIFFICULTY) params.set('difficulty', diffId);
    if (classicMode) params.set('classic', '1');
    if (currentCampaignIdx) params.set('level', String(currentCampaignIdx));
    const seed = new URLSearchParams(window.location.search).get('seed');
    if (seed) params.set('seed', seed);
    const qs = params.toString();
    const cfg = currentDifficultyConfig || {};
    return {
      difficultyId: diffId,
      levelOrMode: classicMode ? `classic-L${currentCampaignIdx}` : `L${currentCampaignIdx}`,
      seed: seed || undefined,
      params: {
        trajectorySteps: cfg.trajectorySteps,
        ammoDelta: cfg.ammoDelta,
        damageScale: cfg.damageScale,
        blastRadiusScale: cfg.blastRadiusScale,
        targetHpScale: cfg.targetHpScale,
        windScale: cfg.windScale,
        scoreMultiplier: cfg.scoreMultiplier,
      },
      shareUrl: qs ? `../../index.html?${qs}` : '../../index.html',
    };
  },
  getPhase() {
    if (hud?.isWelcomeOpen()) return 'title';
    if (paused) return 'paused';
    if (!sim) return 'title';
    if (sim.status === 'won') return 'won';
    if (sim.status === 'lost') return 'lost';
    return 'playing';
  },
  getMetrics() {
    if (!sim) {
      return { score: 0, elapsedMs: 0, lives: 0, moves: 0, progress: 0, mistakes: 0 };
    }
    const totalTargets = sim.targets.length;
    const remaining = sim.getRemainingTargets();
    const killed = Math.max(0, totalTargets - remaining);
    const progress = totalTargets > 0 ? killed / totalTargets : 0;
    return {
      score: sim.score,
      elapsedMs: Math.round((sim.elapsed || 0) * 1000),
      lives: sim.ammoQueue.length,
      moves: sim.shotsFired,
      progress: Math.max(0, Math.min(1, progress)),
      mistakes: Math.max(0, sim.shotsFired - killed),
      custom: {
        level: currentCampaignIdx,
        targetsRemaining: remaining,
        ammoLeft: sim.ammoQueue.length,
        combo: sim.combo,
      },
    };
  },
  getVisibleState() {
    const rect = canvas.getBoundingClientRect();
    if (!sim) {
      return {
        canvasRect: { x: rect.left, y: rect.top, width: rect.width, height: rect.height },
        cannon: null,
        wind: [0, 0],
        targets: [],
        ammoLeft: 0,
        inFlight: false,
        trajectorySteps: currentDifficultyConfig?.trajectorySteps ?? 22,
      };
    }
    return {
      canvasRect: { x: rect.left, y: rect.top, width: rect.width, height: rect.height },
      worldSize: { w: sim.world.w, h: sim.world.h, d: sim.world.d },
      cannon: {
        x: sim.cannon.pos.x,
        y: sim.cannon.pos.y,
        z: sim.cannon.pos.z,
        yaw: sim.cannon.yaw,
        pitch: sim.cannon.pitch,
        power: sim.cannon.power,
        maxPower: sim.cannon.maxPower,
      },
      wind: [sim.wind?.[0] || 0, sim.wind?.[1] || 0],
      targets: sim.targets
        .filter((t) => t.alive)
        .map((t) => ({ x: t.pos.x, y: t.pos.y, z: t.pos.z, hp: t.hp, maxHp: t.maxHp })),
      activeAmmo: sim.getActiveAmmo(),
      ammoLeft: sim.ammoQueue.length,
      inFlight: sim.projectiles.length > 0 || sim.clusters.length > 0,
      trajectorySteps: currentDifficultyConfig?.trajectorySteps ?? 22,
    };
  },
});

let xrSession = null;

async function enterAngryCannonsXR(ctx = {}) {
  const { CognotikXR } = await import('cognotik-xr');
  paused = false;
  if (editor.open) toggleEditor(false, { syncUrl: false });
  const prevCam = renderer.camera;
  renderer.camera = renderer.perspCamera;
  renderer.xrActive = true;

  xrSession = await CognotikXR.start({
    renderer: renderer.renderer,
    scene: renderer.scene,
    camera: renderer.perspCamera,
    controls: renderer.controls,
    contentRoot: renderer.worldRoot,
    tabletopSizeMeters: 0.92,
    simulator: Boolean(ctx.simulator),
    onSelect: () => {
      const p = sim.fire();
      if (p) audio.sfx.playCannonFire?.(sim.cannon?.power ?? 0.7);
    },
    hud: {
      controls: [
        {
          id: 'fire',
          label: 'Fire!',
          onClick: () => {
            const p = sim.fire();
            if (p) audio.sfx.playCannonFire?.(sim.cannon?.power ?? 0.7);
          },
        },
        {
          id: 'reset',
          label: 'Reset',
          onClick: () => loadLevel(currentLevel, false),
        },
        {
          id: 'next',
          label: 'Next Stage',
          onClick: () => {
            currentCampaignIdx = (currentCampaignIdx + 1) % 8;
            loadLevel(buildCampaignLevel(currentCampaignIdx, { classic: classicMode }), true);
          },
        },
      ],
    },
    onSessionEnd: () => {
      renderer.xrActive = false;
      renderer.camera = prevCam;
      xrSession = null;
    },
  });
  return xrSession;
}

if (window.CognotikGameBar && typeof window.CognotikGameBar.registerXR === 'function') {
  window.CognotikGameBar.registerXR({
    enter: enterAngryCannonsXR,
    exit: () => xrSession && xrSession.end(),
  });
}
document.addEventListener('cognotik:xrrequest', (ev) => {
  enterAngryCannonsXR((ev && ev.detail) || {}).catch((err) =>
    console.warn('[angry-cannons XR]', err)
  );
});

renderer.renderer.setAnimationLoop(tick);
