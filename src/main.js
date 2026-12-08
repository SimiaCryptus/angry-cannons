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
import { buildCampaignLevel, CAMPAIGN_SPECS } from './world/level-builder.js';
import { decodeLevelHash, exportLevel } from './world/level-loader.js';
import { HudController } from './ui/hud.js';
import { EditorController } from './ui/editor.js';
import { createUrlSettings, parsers } from './urlSettings.js';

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

// 4. Simulation, URL Settings & Level Lifecycle
const urlSettings = createUrlSettings({
  schema: {
    level: {
      key: 'level',
      default: 0,
      parse: parsers.int(0, CAMPAIGN_SPECS.length - 1, 0),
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
  },
});

let currentCampaignIdx = 0;
let currentLevel = null;
let sim = null;
let editorSnapshotLevel = null;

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

function loadLevel(level, frameCam = true) {
  currentLevel = level;
  if (level.campaign && Number.isInteger(level.campaign.index)) {
    currentCampaignIdx = level.campaign.index;
  }
  sim = new Simulation(level, 1337 + (level.biomeIndex || 0) * 31);
  chromaticGraph.setBiomeIndex(level.biomeIndex || 0);
  if (frameCam) renderer.frameLevel(level);
  hud?.syncLevelMeta(level);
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
    clearCustomLevelHash();
    urlSettings.write({ level: idx });
    loadLevel(buildCampaignLevel(idx), true);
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
    if (editor.open) return;
    const p = sim.fire();
    if (p) audio.sfx.playCannonFire(p.ammoId);
  },
  onSpecial: () => {
    if (editor.open) return;
    if (sim.triggerSpecial()) {
      audio.sfx.playSpecial();
    }
  },
  onReset: () => {
    audio.sfx.playUiClick();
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
  onNextLevel: () => {
    audio.sfx.playUiClick();
    const nextIdx = (currentCampaignIdx + 1) % CAMPAIGN_SPECS.length;
    clearCustomLevelHash();
    urlSettings.write({ level: nextIdx });
    loadLevel(buildCampaignLevel(nextIdx), true);
  },
});

audio.setOnPrefsChange((prefs) => {
  syncMuteButton(Boolean(prefs.muted));
});

hud.buildThemePicker(themes, themeSync.getTheme(), (id) => {
  audio.sfx.playUiClick();
  themeSync.select(id);
});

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

// 7. Keyboard Controls
window.addEventListener('keydown', (e) => {
  if (e.target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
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

  const c = sim.cannon;
  if (e.code === 'ArrowUp' || e.code === 'KeyW') sim.setAim(c.yaw, c.pitch + 2, c.power);
  else if (e.code === 'ArrowDown' || e.code === 'KeyS') sim.setAim(c.yaw, c.pitch - 2, c.power);
  else if (e.code === 'ArrowLeft' || e.code === 'KeyA') sim.setAim(c.yaw - 2, c.pitch, c.power);
  else if (e.code === 'ArrowRight' || e.code === 'KeyD') sim.setAim(c.yaw + 2, c.pitch, c.power);
  else if (e.code === 'KeyE') sim.setAim(c.yaw, c.pitch, c.power + 1);
  else if (e.code === 'KeyQ') sim.setAim(c.yaw, c.pitch, c.power - 1);
  else if (e.code === 'Space') {
    e.preventDefault();
    const hasSpecialAirborne = sim.projectiles.some((p) => p.alive && !p.specialUsed && p.def.special);
    if (hasSpecialAirborne) {
      if (sim.triggerSpecial()) audio.sfx.playSpecial();
    } else {
      const p = sim.fire();
      if (p) audio.sfx.playCannonFire(p.ammoId);
    }
  }
});

// 8. Boot Initial Settings & Level (check #level=... shared URL hash first!)
const initialSettings = urlSettings.read();
applyStressMode(initialSettings.stress, { syncUrl: false });
applyLockTheme(initialSettings.lockTheme, { syncUrl: false });

let initialLevel = null;
try {
  if (location.hash && location.hash.includes('level=')) {
    initialLevel = decodeLevelHash(location.hash);
    if (initialLevel) hud.toast(`Loaded shared level: ${initialLevel.name}`, 3500);
  }
} catch (err) {
  console.warn('Invalid shared level hash:', err);
}
loadLevel(initialLevel || buildCampaignLevel(initialSettings.level), true);
if (initialSettings.editor) {
  toggleEditor(true, { syncUrl: false });
}

urlSettings.onNavigate((next) => {
  applyStressMode(next.stress, { syncUrl: false });
  applyLockTheme(next.lockTheme, { syncUrl: false });
  if (!location.hash.includes('level=') && next.level !== currentCampaignIdx) {
    loadLevel(buildCampaignLevel(next.level), true);
  }
  toggleEditor(next.editor, { syncUrl: false });
});

// 9. Main Fixed-Timestep Loop
let lastTime = performance.now();
let accum = 0;

function tick(now) {
  requestAnimationFrame(tick);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  if (!editor.open) {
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
};

requestAnimationFrame(tick);
