/**
 * 3D Voxel Worldbuilder & Programmatic Generator UI (mirrors marching-orders designer).
 * Supports painting materials, placing targets, undo/redo, live stress preview,
 * auto-rendered generator parameter forms, JSON import/export, and #level= URL sharing.
 */
import { VOXEL } from '../world/voxel.js';
import { MATERIALS } from '../core/materials.js';
import { listGenerators, getGenerator, buildLevel, resolveParams } from '../world/level-builder.js';
import {
  exportLevel,
  encodeLevelHash,
  normalizeLevel,
  stringifyLevel,
} from '../world/level-loader.js';
import { computeStructuralStress } from '../core/structural.js';

const SAVED_KEY = 'angry-cannons:custom-levels:v1';

export class EditorController {
  constructor(callbacks) {
    this.cb = callbacks;
    this.open = false;
    this.tool = 'paint'; // 'paint' | 'erase' | 'target' | 'cannon'
    this.materialId = VOXEL.WOOD;
    this.targetKind = 'stand';
    this.mirrorZ = false;
    this.undoStack = [];
    this.redoStack = [];

    this.panel = document.getElementById('editor-panel');
    this.genSelect = document.getElementById('gen-select');
    this.genDesc = document.getElementById('gen-desc');
    this.genForm = document.getElementById('gen-form');
    this.savedList = document.getElementById('saved-levels-list');
    this.levelNameInput = document.getElementById('editor-level-name');

    this._initGenerators();
    this._bindEvents();
    this.renderSavedList();
  }

  _initGenerators() {
    if (!this.genSelect) return;
    this.genSelect.innerHTML = '';
    for (const gen of listGenerators()) {
      const opt = document.createElement('option');
      opt.value = gen.id;
      opt.textContent = gen.label;
      this.genSelect.appendChild(opt);
    }
    this._renderGeneratorForm(this.genSelect.value);
  }

  _renderGeneratorForm(genId, existingValues = null) {
    const gen = getGenerator(genId);
    if (this.genDesc) this.genDesc.textContent = gen.description;
    if (!this.genForm) return;
    this.genForm.innerHTML = '';

    const { resolved } = resolveParams(gen, existingValues || {});
    for (const p of gen.params) {
      const row = document.createElement('label');
      row.className = 'gen-field';
      const span = document.createElement('span');
      span.textContent = p.auto ? `${p.label} (auto)` : p.label;
      row.appendChild(span);

      let input;
      if (p.type === 'boolean') {
        input = document.createElement('input');
        input.type = 'checkbox';
        input.checked = Boolean(resolved[p.key]);
      } else if (p.type === 'select') {
        input = document.createElement('select');
        for (const opt of p.options) {
          const o = document.createElement('option');
          o.value = opt.value;
          o.textContent = opt.label || opt.value;
          input.appendChild(o);
        }
        input.value = String(resolved[p.key]);
      } else {
        input = document.createElement('input');
        input.type = p.type === 'int' || p.type === 'number' ? 'number' : 'text';
        if (p.min !== undefined) input.min = String(p.min);
        if (p.max !== undefined) input.max = String(p.max);
        if (p.step !== undefined) input.step = String(p.step);
        input.value = String(resolved[p.key] ?? '');
      }
      input.dataset.paramKey = p.key;
      input.dataset.paramType = p.type;
      row.appendChild(input);
      this.genForm.appendChild(row);
    }
  }

  _readGeneratorParams() {
    const out = {};
    if (!this.genForm) return out;
    for (const inp of this.genForm.querySelectorAll('[data-param-key]')) {
      const k = inp.dataset.paramKey;
      const t = inp.dataset.paramType;
      if (t === 'boolean') out[k] = inp.checked;
      else if (t === 'int' || t === 'number') out[k] = inp.value === '' ? null : Number(inp.value);
      else out[k] = inp.value;
    }
    return out;
  }

  _bindEvents() {
    // Tab switching
    for (const tabBtn of document.querySelectorAll('.editor-tab-btn')) {
      tabBtn.addEventListener('click', () => {
        const target = tabBtn.dataset.tab;
        for (const b of document.querySelectorAll('.editor-tab-btn')) {
          b.classList.toggle('active', b === tabBtn);
        }
        for (const pane of document.querySelectorAll('.editor-tab-pane')) {
          pane.classList.toggle('active', pane.id === target);
        }
      });
    }

    // Material buttons
    for (const btn of document.querySelectorAll('[data-mat-id]')) {
      btn.addEventListener('click', () => {
        const id = Number(btn.dataset.matId);
        this.materialId = id;
        this.tool = id === VOXEL.AIR ? 'erase' : 'paint';
        this._highlightToolButtons();
      });
    }

    document.getElementById('tool-target')?.addEventListener('click', () => {
      this.tool = 'target';
      this._highlightToolButtons();
    });
    document.getElementById('tool-cannon')?.addEventListener('click', () => {
      this.tool = 'cannon';
      this._highlightToolButtons();
    });
    document.getElementById('editor-mirror')?.addEventListener('change', (e) => {
      this.mirrorZ = e.target.checked;
    });
    document.getElementById('btn-undo')?.addEventListener('click', () => this.undo());
    document.getElementById('btn-redo')?.addEventListener('click', () => this.redo());
    document
      .getElementById('btn-playtest')
      ?.addEventListener('click', () => this.cb.onToggleEditor());

    // Generator tab
    this.genSelect?.addEventListener('change', () => {
      this._renderGeneratorForm(this.genSelect.value);
    });
    document.getElementById('btn-rand-seed')?.addEventListener('click', () => {
      const seedInp = this.genForm?.querySelector('[data-param-key="seed"]');
      if (seedInp) seedInp.value = String(Math.floor(1 + Math.random() * 99999));
      this._generateAndLoad();
    });
    document
      .getElementById('btn-generate')
      ?.addEventListener('click', () => this._generateAndLoad());

    // Share / Save / Export / Import
    document.getElementById('btn-copy-link')?.addEventListener('click', () => this.copyShareLink());
    document
      .getElementById('btn-save-local')
      ?.addEventListener('click', () => this.saveLocalLevel());
    document
      .getElementById('btn-export-json')
      ?.addEventListener('click', () => this.exportJsonFile());
    document.getElementById('btn-import-json')?.addEventListener('click', () => {
      document.getElementById('import-json-input')?.click();
    });
    document.getElementById('import-json-input')?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const lvl = normalizeLevel(JSON.parse(String(reader.result)));
          this.cb.onLoadLevel(lvl);
          this.cb.onToast(`Imported "${lvl.name}"`);
        } catch (err) {
          this.cb.onToast(`Import failed: ${err.message}`);
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    });
  }

  _highlightToolButtons() {
    for (const btn of document.querySelectorAll('[data-mat-id]')) {
      const id = Number(btn.dataset.matId);
      const isActive =
        (this.tool === 'paint' && id === this.materialId) ||
        (this.tool === 'erase' && id === VOXEL.AIR);
      btn.classList.toggle('active', isActive);
    }
    document.getElementById('tool-target')?.classList.toggle('active', this.tool === 'target');
    document.getElementById('tool-cannon')?.classList.toggle('active', this.tool === 'cannon');
  }

  _generateAndLoad() {
    try {
      const genId = this.genSelect.value;
      const params = this._readGeneratorParams();
      const lvl = buildLevel(genId, params);
      this.cb.onLoadLevel(lvl);
      this.cb.onToast(`Generated ${lvl.name}`);
    } catch (err) {
      this.cb.onToast(`Generator error: ${err.message}`);
    }
  }

  setOpen(open, currentLevel) {
    this.open = Boolean(open);
    this.panel?.classList.toggle('open', this.open);
    if (this.open && currentLevel) {
      if (this.levelNameInput) this.levelNameInput.value = currentLevel.name || 'Custom Range';
      if (currentLevel.generator && currentLevel.generator.id && this.genSelect) {
        this.genSelect.value = currentLevel.generator.id;
        this._renderGeneratorForm(currentLevel.generator.id, currentLevel.generator);
      }
      this.undoStack.length = 0;
      this.redoStack.length = 0;
      this._highlightToolButtons();
    }
  }

  pushUndo(sim) {
    this.undoStack.push({
      data: new Uint8Array(sim.world.data),
      targets: sim.level.targets.map((t) => ({ pos: [...t.pos], kind: t.kind })),
      cannonPos: [...sim.level.cannon.pos],
    });
    if (this.undoStack.length > 40) this.undoStack.shift();
    this.redoStack.length = 0;
  }

  _restoreSnapshot(snap) {
    const sim = this.cb.getSim();
    sim.world.data.set(snap.data);
    for (let i = 0; i < sim.world.data.length; i++) {
      sim.world.hp[i] = MATERIALS[sim.world.data[i]]?.maxHp || 0;
      sim.world.strain[i] = 0;
    }
    sim.world.version++;
    sim.level.targets = snap.targets.map((t) => ({ pos: [...t.pos], kind: t.kind }));
    sim.level.cannon.pos = [...snap.cannonPos];
    computeStructuralStress(sim.world);
    this.cb.onEditorMutated();
  }

  undo() {
    if (this.undoStack.length === 0) return;
    const sim = this.cb.getSim();
    this.redoStack.push({
      data: new Uint8Array(sim.world.data),
      targets: sim.level.targets.map((t) => ({ pos: [...t.pos], kind: t.kind })),
      cannonPos: [...sim.level.cannon.pos],
    });
    this._restoreSnapshot(this.undoStack.pop());
  }

  redo() {
    if (this.redoStack.length === 0) return;
    const sim = this.cb.getSim();
    this.undoStack.push({
      data: new Uint8Array(sim.world.data),
      targets: sim.level.targets.map((t) => ({ pos: [...t.pos], kind: t.kind })),
      cannonPos: [...sim.level.cannon.pos],
    });
    this._restoreSnapshot(this.redoStack.pop());
  }

  applyClick(hitInfo, isRightClick = false) {
    if (!hitInfo) return;
    const sim = this.cb.getSim();
    const world = sim.world;
    this.pushUndo(sim);

    const effectiveTool = isRightClick ? 'erase' : this.tool;
    const cell = effectiveTool === 'erase' ? hitInfo.hitCell : hitInfo.placeCell;
    const [x, y, z] = cell;
    if (!world.inBounds(x, y, z)) return;

    if (effectiveTool === 'paint') {
      world.set(x, y, z, this.materialId);
      if (this.mirrorZ) {
        const mz = world.d - 1 - z;
        if (world.inBounds(x, y, mz)) world.set(x, y, mz, this.materialId);
      }
    } else if (effectiveTool === 'erase') {
      // Also remove any target at this cell
      const before = sim.level.targets.length;
      sim.level.targets = sim.level.targets.filter(
        (t) => !(t.pos[0] === x && t.pos[1] === y && t.pos[2] === z)
      );
      if (sim.level.targets.length === before) {
        world.clear(x, y, z);
        if (this.mirrorZ) {
          const mz = world.d - 1 - z;
          if (world.inBounds(x, y, mz)) world.clear(x, y, mz);
        }
      }
    } else if (effectiveTool === 'target') {
      const exists = sim.level.targets.some(
        (t) => t.pos[0] === x && t.pos[1] === y && t.pos[2] === z
      );
      if (!exists) {
        sim.level.targets.push({ pos: [x, y, z], kind: this.targetKind });
      }
    } else if (effectiveTool === 'cannon') {
      sim.level.cannon.pos = [x, y, z];
    }

    computeStructuralStress(world);
    this.cb.onEditorMutated();
  }

  buildExportableLevel() {
    const sim = this.cb.getSim();
    const lvl = exportLevel(sim.level, sim.world);
    if (this.levelNameInput && this.levelNameInput.value.trim()) {
      lvl.name = this.levelNameInput.value.trim();
    }
    return lvl;
  }

  async copyShareLink() {
    const lvl = this.buildExportableLevel();
    const hash = encodeLevelHash(lvl);
    const url = `${location.origin}${location.pathname}${location.search}#${hash}`;
    try {
      await navigator.clipboard.writeText(url);
      this.cb.onToast(`Share link copied (${url.length} chars)!`);
    } catch {
      location.hash = hash;
      this.cb.onToast('Updated URL hash — copy the address bar to share!');
    }
  }

  exportJsonFile() {
    const lvl = this.buildExportableLevel();
    const blob = new Blob([stringifyLevel(lvl)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${lvl.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'custom-range'}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    this.cb.onToast(`Exported ${a.download}`);
  }

  saveLocalLevel() {
    const lvl = this.buildExportableLevel();
    let list = [];
    try {
      list = JSON.parse(localStorage.getItem(SAVED_KEY) || '[]');
    } catch {
      list = [];
    }
    const idx = list.findIndex((item) => item.name === lvl.name);
    if (idx >= 0) list[idx] = lvl;
    else list.unshift(lvl);
    localStorage.setItem(SAVED_KEY, JSON.stringify(list.slice(0, 16)));
    this.renderSavedList();
    this.cb.onToast(`Saved "${lvl.name}" locally`);
  }

  renderSavedList() {
    if (!this.savedList) return;
    let list = [];
    try {
      list = JSON.parse(localStorage.getItem(SAVED_KEY) || '[]');
    } catch {
      list = [];
    }
    this.savedList.innerHTML = '';
    if (list.length === 0) {
      const p = document.createElement('p');
      p.className = 'muted-note';
      p.textContent = 'No saved custom levels yet.';
      this.savedList.appendChild(p);
      return;
    }
    for (const lvl of list) {
      const row = document.createElement('div');
      row.className = 'saved-row';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn-secondary';
      btn.textContent = lvl.name;
      btn.addEventListener('click', () => {
        this.cb.onLoadLevel(normalizeLevel(lvl));
        this.cb.onToast(`Loaded "${lvl.name}"`);
      });
      row.appendChild(btn);
      this.savedList.appendChild(row);
    }
  }
}
