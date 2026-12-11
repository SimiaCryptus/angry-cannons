/**
 * Level normalization, world building, export, and zero-backend URL hash sharing.
 */
import { World } from './world.js';
import { VOXEL_BY_NAME } from './voxel.js';
import { AMMO_TYPES } from '../core/ammo.js';
import { TARGET_KINDS } from '../core/target.js';

export function normalizeLevel(raw) {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Level must be a JSON object');
  }
  const size = raw.size;
  if (
    !Array.isArray(size) ||
    size.length !== 3 ||
    !Number.isInteger(size[0]) ||
    size[0] < 4 ||
    size[0] > 128 ||
    !Number.isInteger(size[1]) ||
    size[1] < 4 ||
    size[1] > 128 ||
    !Number.isInteger(size[2]) ||
    size[2] < 1 ||
    size[2] > 128
  ) {
    throw new Error('"size" must be [width, height, depth] integers (w,h in 4..128, d in 1..128)');
  }
  const [w, h, d] = size;

  const cannonRaw = raw.cannon || {};
  const cpos =
    Array.isArray(cannonRaw.pos) && cannonRaw.pos.length === 3
      ? cannonRaw.pos
      : [4, 3, Math.floor(d / 2)];
  const cannonZ =
    d <= 2
      ? Math.max(0, Math.min(d - 1, Math.round(cpos[2])))
      : Math.max(1, Math.min(d - 2, Math.round(cpos[2])));
  const cannon = {
    pos: [
      Math.max(1, Math.min(w - 2, Math.round(cpos[0]))),
      Math.max(1, Math.min(h - 2, Math.round(cpos[1]))),
      cannonZ,
    ],
    yaw: Number.isFinite(cannonRaw.yaw) ? cannonRaw.yaw : 0,
    pitch: Number.isFinite(cannonRaw.pitch) ? cannonRaw.pitch : 32,
    power: Number.isFinite(cannonRaw.power) ? cannonRaw.power : 24,
    maxPower: Number.isFinite(cannonRaw.maxPower) ? cannonRaw.maxPower : 38,
  };

  const targets = [];
  if (Array.isArray(raw.targets)) {
    for (const t of raw.targets) {
      if (!t || !Array.isArray(t.pos) || t.pos.length !== 3) continue;
      const x = Math.round(t.pos[0]);
      const y = Math.round(t.pos[1]);
      const z = Math.round(t.pos[2]);
      if (x < 0 || x >= w || y < 0 || y >= h || z < 0 || z >= d) continue;
      const kind = TARGET_KINDS[t.kind] ? t.kind : 'stand';
      targets.push({ pos: [x, y, z], kind });
    }
  }

  let ammo = [];
  if (Array.isArray(raw.ammo)) {
    for (const a of raw.ammo) {
      if (typeof a === 'string' && AMMO_TYPES[a]) ammo.push(a);
    }
  }
  if (ammo.length === 0) ammo = ['iron', 'iron', 'boom', 'anvil'];

  const windRaw = Array.isArray(raw.wind) && raw.wind.length === 2 ? raw.wind : [0, 0];
  const wind = [
    Number.isFinite(windRaw[0]) ? Math.max(-8, Math.min(8, windRaw[0])) : 0,
    Number.isFinite(windRaw[1]) ? Math.max(-8, Math.min(8, windRaw[1])) : 0,
  ];

  const fills = [];
  if (raw.fills !== undefined) {
    if (!Array.isArray(raw.fills)) throw new Error('"fills" must be an array');
    for (const f of raw.fills) {
      if (!f || typeof f.type !== 'string' || !Array.isArray(f.from) || !Array.isArray(f.to))
        continue;
      if (VOXEL_BY_NAME[f.type] === undefined) {
        throw new Error(`Unknown voxel type "${f.type}" in level "${raw.name || 'Untitled'}"`);
      }
      fills.push({
        type: f.type,
        from: [f.from[0] | 0, f.from[1] | 0, f.from[2] | 0],
        to: [f.to[0] | 0, f.to[1] | 0, f.to[2] | 0],
      });
    }
  }

  let voxels = null;
  if (raw.voxels !== undefined && raw.voxels !== null) {
    if (!raw.voxels.rle || !Array.isArray(raw.voxels.rle)) {
      throw new Error('"voxels.rle" must be an array of [type, count] pairs');
    }
    voxels = { rle: raw.voxels.rle.map((r) => [r[0] | 0, r[1] | 0]) };
  }

  const stars =
    Array.isArray(raw.stars) && raw.stars.length === 3
      ? raw.stars.map((s) => Math.max(100, Math.round(s)))
      : [
          Math.max(1000, targets.length * 1000),
          Math.max(2200, targets.length * 1500 + 1000),
          Math.max(3800, targets.length * 2000 + 2500),
        ];

  const level = {
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : 'Untitled Range',
    description: typeof raw.description === 'string' ? raw.description : '',
    biomeIndex: Number.isInteger(raw.biomeIndex) ? raw.biomeIndex : 0,
    size: [w, h, d],
    cannon,
    targets,
    ammo,
    wind,
    stars,
    fills,
  };
  if (voxels) level.voxels = voxels;
  if (raw.classic || d === 1) level.classic = true;
  if (raw.generator && typeof raw.generator === 'object') level.generator = { ...raw.generator };
  if (raw.campaign && typeof raw.campaign === 'object') level.campaign = { ...raw.campaign };
  return level;
}

export function buildWorld(level) {
  const world = new World(level.size[0], level.size[1], level.size[2]);
  if (level.voxels && level.voxels.rle) {
    world.applyRle(level.voxels.rle);
  }
  if (level.fills) {
    for (const f of level.fills) {
      world.fillBox(f.from, f.to, f.type);
    }
  }
  return world;
}

export function exportLevel(level, world) {
  const out = {
    name: level.name,
    description: level.description,
    biomeIndex: level.biomeIndex || 0,
    size: [world.w, world.h, world.d],
    cannon: { ...level.cannon, pos: [...level.cannon.pos] },
    targets: level.targets.map((t) => ({ pos: [...t.pos], kind: t.kind })),
    ammo: [...level.ammo],
    wind: [...level.wind],
    stars: [...level.stars],
    voxels: { rle: world.encodeRle() },
  };
  if (level.classic || world.d === 1) out.classic = true;
  if (level.generator) out.generator = { ...level.generator };
  return out;
}

export function stringifyLevel(level) {
  return JSON.stringify(level, null, 2);
}

function toBase64Url(str) {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(str, 'utf8').toString('base64url');
  }
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64) {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(b64, 'base64url').toString('utf8');
  }
  const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4));
  const norm = b64.replace(/-/g, '+').replace(/_/g, '/') + pad;
  const bin = atob(norm);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

export function encodeLevelHash(level) {
  const compact = JSON.stringify(level);
  return `level=${toBase64Url(compact)}`;
}

export function decodeLevelHash(hashStr) {
  const clean = (hashStr || '').replace(/^#/, '');
  const m = clean.match(/(?:^|&)level=([A-Za-z0-9_-]+)/);
  if (!m) return null;
  const json = fromBase64Url(m[1]);
  return normalizeLevel(JSON.parse(json));
}
