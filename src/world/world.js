/**
 * Flat typed-array 3D voxel grid for Angry Cannons.
 * Coordinates: x in [0, w-1], y in [0, h-1] (up), z in [0, d-1].
 */
import { VOXEL, VOXEL_BY_NAME, isSolid } from './voxel.js';
import { getMaterial } from '../core/materials.js';

export class World {
  constructor(w, h, d) {
    this.w = w | 0;
    this.h = h | 0;
    this.d = d | 0;
    const len = this.w * this.h * this.d;
    this.data = new Uint8Array(len);
    this.hp = new Uint16Array(len);
    this.strain = new Uint8Array(len);
    this.version = 1;
    this.dirtyStructural = false;
  }

  inBounds(x, y, z) {
    return x >= 0 && x < this.w && y >= 0 && y < this.h && z >= 0 && z < this.d;
  }

  idx(x, y, z) {
    return (y * this.d + z) * this.w + x;
  }

  get(x, y, z) {
    if (!this.inBounds(x, y, z)) return VOXEL.AIR;
    return this.data[this.idx(x, y, z)];
  }

  getHp(x, y, z) {
    if (!this.inBounds(x, y, z)) return 0;
    return this.hp[this.idx(x, y, z)];
  }

  getStrain(x, y, z) {
    if (!this.inBounds(x, y, z)) return 0;
    return this.strain[this.idx(x, y, z)];
  }

  set(x, y, z, id, customHp = null) {
    if (!this.inBounds(x, y, z)) return false;
    const i = this.idx(x, y, z);
    const mat = getMaterial(id);
    const prev = this.data[i];
    this.data[i] = id;
    this.hp[i] =
      id === VOXEL.AIR
        ? 0
        : customHp !== null && customHp !== undefined
          ? Math.max(1, customHp | 0)
          : mat.maxHp;
    this.strain[i] = 0;
    if (prev !== id) {
      this.version++;
      this.dirtyStructural = true;
    }
    return true;
  }

  clear(x, y, z) {
    return this.set(x, y, z, VOXEL.AIR);
  }

  damage(x, y, z, amount) {
    if (!this.inBounds(x, y, z) || amount <= 0) return { destroyed: false, id: VOXEL.AIR };
    const i = this.idx(x, y, z);
    const id = this.data[i];
    if (id === VOXEL.AIR) return { destroyed: false, id: VOXEL.AIR };
    const nextHp = this.hp[i] - Math.ceil(amount);
    if (nextHp <= 0) {
      this.data[i] = VOXEL.AIR;
      this.hp[i] = 0;
      this.strain[i] = 0;
      this.version++;
      this.dirtyStructural = true;
      return { destroyed: true, id };
    }
    this.hp[i] = nextHp;
    const mat = getMaterial(id);
    const dmgRatio = 1 - nextHp / Math.max(1, mat.maxHp);
    const minStrain = Math.round(dmgRatio * 180);
    if (this.strain[i] < minStrain) this.strain[i] = minStrain;
    this.version++;
    this.dirtyStructural = true;
    return { destroyed: false, id, hp: nextHp };
  }

  fillBox(from, to, typeOrId) {
    const id = typeof typeOrId === 'string' ? VOXEL_BY_NAME[typeOrId] : typeOrId;
    if (id === undefined) throw new Error(`Unknown voxel type "${typeOrId}"`);
    const x0 = Math.max(0, Math.min(from[0], to[0]) | 0);
    const x1 = Math.min(this.w - 1, Math.max(from[0], to[0]) | 0);
    const y0 = Math.max(0, Math.min(from[1], to[1]) | 0);
    const y1 = Math.min(this.h - 1, Math.max(from[1], to[1]) | 0);
    const z0 = Math.max(0, Math.min(from[2], to[2]) | 0);
    const z1 = Math.min(this.d - 1, Math.max(from[2], to[2]) | 0);
    const mat = getMaterial(id);
    for (let y = y0; y <= y1; y++) {
      for (let z = z0; z <= z1; z++) {
        let i = this.idx(x0, y, z);
        for (let x = x0; x <= x1; x++, i++) {
          this.data[i] = id;
          this.hp[i] = id === VOXEL.AIR ? 0 : mat.maxHp;
          this.strain[i] = 0;
        }
      }
    }
    this.version++;
    this.dirtyStructural = true;
  }

  isSolid(x, y, z) {
    return isSolid(this.get(x, y, z));
  }

  countSolid() {
    let n = 0;
    for (let i = 0; i < this.data.length; i++) {
      if (this.data[i] !== VOXEL.AIR) n++;
    }
    return n;
  }

  clone() {
    const copy = new World(this.w, this.h, this.d);
    copy.data.set(this.data);
    copy.hp.set(this.hp);
    copy.strain.set(this.strain);
    copy.version = this.version;
    copy.dirtyStructural = this.dirtyStructural;
    return copy;
  }

  encodeRle() {
    const runs = [];
    const data = this.data;
    if (data.length === 0) return runs;
    let cur = data[0];
    let count = 1;
    for (let i = 1; i < data.length; i++) {
      if (data[i] === cur) {
        count++;
      } else {
        runs.push([cur, count]);
        cur = data[i];
        count = 1;
      }
    }
    runs.push([cur, count]);
    return runs;
  }

  applyRle(rle) {
    let cursor = 0;
    const maxLen = this.data.length;
    for (const run of rle) {
      if (!Array.isArray(run) || run.length !== 2) {
        throw new Error('Malformed run in "voxels.rle"');
      }
      const id = run[0] | 0;
      const count = run[1] | 0;
      if (id < 0 || id > VOXEL.TNT) {
        throw new Error(`Unknown voxel type id ${id} in "voxels.rle"`);
      }
      const mat = getMaterial(id);
      const end = Math.min(maxLen, cursor + Math.max(0, count));
      for (; cursor < end; cursor++) {
        this.data[cursor] = id;
        this.hp[cursor] = id === VOXEL.AIR ? 0 : mat.maxHp;
        this.strain[cursor] = 0;
      }
    }
    this.version++;
    this.dirtyStructural = true;
  }
}
