/**
 * Pluggable level generator framework & 12-level campaign progression
 * (modeled on marching-orders/src/world/level-builder.js).
 */
import { GENERATORS } from './generators/index.js';
import { normalizeLevel } from './level-loader.js';
import { clamp, clampInt } from '../core/rng.js';

export const CAMPAIGN_SPECS = Object.freeze([
  { id: 'fortress', name: '1. Timber Range', params: { seed: 101, difficulty: 1, sections: 1, berm: false } },
  { id: 'tower', name: '2. Jenga Outpost', params: { seed: 204, towers: 1, stories: 2, materialMix: 'timber' } },
  { id: 'fortress', name: '3. Sand Berm Bastion', params: { seed: 112, difficulty: 2, sections: 1, berm: true } },
  { id: 'bridge', name: '4. Timber Trestle', params: { seed: 308, spans: 2, deckHeight: 4, trussMaterial: 'wood' } },
  { id: 'tower', name: '5. Twin Concrete Stacks', params: { seed: 219, towers: 2, stories: 3, materialMix: 'mixed' } },
  { id: 'fortress', name: '6. Concrete Keep', params: { seed: 135, difficulty: 4, sections: 2, berm: true } },
  { id: 'bunker', name: '7. Dune Pillbox', params: { seed: 411, bunkers: 1, sandCover: true, steelArmor: false } },
  { id: 'bridge', name: '8. Steel Viaduct', params: { seed: 325, spans: 3, deckHeight: 5, trussMaterial: 'steel' } },
  { id: 'fortress', name: '9. Ironclad Citadel', params: { seed: 158, difficulty: 6, sections: 2, berm: true } },
  { id: 'bunker', name: '10. Armored Compound', params: { seed: 444, bunkers: 2, sandCover: true, steelArmor: true } },
  { id: 'tower', name: '11. Steel Skyline', params: { seed: 288, towers: 3, stories: 3, materialMix: 'steel' } },
  { id: 'fortress', name: '12. Grand Acme Fortress', params: { seed: 199, difficulty: 9, sections: 3, berm: true } },
]);

export function listGenerators() {
  return Object.values(GENERATORS);
}

export function getGenerator(id) {
  const gen = GENERATORS[id];
  if (!gen) throw new Error(`Unknown generator "${id}"`);
  return gen;
}

export function normalizeParams(gen, raw = {}) {
  const out = {};
  for (const p of gen.params) {
    const val = raw ? raw[p.key] : undefined;
    if (p.auto && (val === undefined || val === null || val === '')) {
      out[p.key] = null;
      continue;
    }
    if (p.type === 'int') {
      const n = val === undefined || val === null || val === '' ? p.default ?? p.min ?? 0 : Number(val);
      out[p.key] = clampInt(Number.isFinite(n) ? n : p.default ?? 0, p.min ?? -1e9, p.max ?? 1e9);
    } else if (p.type === 'number') {
      const n = val === undefined || val === null || val === '' ? p.default ?? p.min ?? 0 : Number(val);
      out[p.key] = clamp(Number.isFinite(n) ? n : p.default ?? 0, p.min ?? -1e9, p.max ?? 1e9);
    } else if (p.type === 'boolean') {
      if (val === undefined || val === null) out[p.key] = !!p.default;
      else if (typeof val === 'string') out[p.key] = val === 'true' || val === '1';
      else out[p.key] = !!val;
    } else if (p.type === 'select') {
      const allowed = p.options.map((o) => o.value);
      out[p.key] = allowed.includes(val) ? val : p.default ?? allowed[0];
    } else {
      out[p.key] = val === undefined || val === null ? String(p.default ?? '') : String(val);
    }
  }
  return out;
}

export function resolveParams(gen, raw = {}) {
  const stored = normalizeParams(gen, raw);
  const autoVals = typeof gen.autoParams === 'function' ? gen.autoParams(stored) : {};
  const resolved = { ...stored };
  for (const p of gen.params) {
    if (p.auto && resolved[p.key] === null) {
      const v = autoVals[p.key];
      if (p.type === 'int') resolved[p.key] = clampInt(v ?? p.default ?? p.min ?? 0, p.min ?? -1e9, p.max ?? 1e9);
      else if (p.type === 'number') resolved[p.key] = clamp(v ?? p.default ?? p.min ?? 0, p.min ?? -1e9, p.max ?? 1e9);
      else resolved[p.key] = v ?? p.default ?? '';
    }
  }
  return { stored, resolved };
}

export function buildLevel(genOrId, rawParams = {}) {
  const gen = typeof genOrId === 'string' ? getGenerator(genOrId) : genOrId;
  const { stored, resolved } = resolveParams(gen, rawParams);
  const rawLevel = gen.build(resolved, { generator: gen, stored });
  const level = normalizeLevel(rawLevel);
  level.generator = { id: gen.id, ...stored };
  return level;
}

export function buildCampaignLevel(index) {
  const i = Math.max(0, Math.min(CAMPAIGN_SPECS.length - 1, index | 0));
  const spec = CAMPAIGN_SPECS[i];
  const level = buildLevel(spec.id, spec.params);
  level.name = spec.name;
  level.biomeIndex = i;
  level.campaign = { index: i, length: CAMPAIGN_SPECS.length };
  return level;
}
