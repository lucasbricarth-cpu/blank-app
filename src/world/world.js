import * as THREE from 'three';
import { Noise } from './noise.js';
import {
  Chunk,
  CHUNK_SIZE,
  WORLD_HEIGHT,
  blockIndex,
} from './chunk.js';
import { BLOCK, isSolid } from './blocks.js';
import { createAtlasTexture } from './textures.js';

export const SEA_LEVEL = 26;
const RENDER_DISTANCE = 4; // chunks in each direction
const UNLOAD_DISTANCE = RENDER_DISTANCE + 1;
const BUILD_BUDGET = 3; // chunk meshes built per frame
const OVERRIDES_KEY = 'voxelcraft.overrides';
const SEED_KEY = 'voxelcraft.seed';

function key(cx, cz) {
  return cx + ',' + cz;
}

export class World {
  constructor(scene) {
    this.scene = scene;
    this.chunks = new Map();
    this.overrides = new Map(); // "x,y,z" -> blockType (player edits)
    this._saveTimer = null;

    this.seed = this._loadSeed();
    this.noise = new Noise(this.seed);
    this.caveNoise = new Noise((this.seed ^ 0x9e3779b9) >>> 0);
    this._loadOverrides();

    const atlas = createAtlasTexture();
    this.materials = {
      opaque: new THREE.MeshLambertMaterial({
        map: atlas,
        vertexColors: true,
        alphaTest: 0.5,
        side: THREE.FrontSide,
      }),
      water: new THREE.MeshLambertMaterial({
        map: atlas,
        vertexColors: true,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    };
  }

  // ---- Persistence ----
  _loadSeed() {
    const stored = localStorage.getItem(SEED_KEY);
    if (stored !== null) return Number(stored) >>> 0;
    const s = (Math.random() * 0xffffffff) >>> 0;
    localStorage.setItem(SEED_KEY, String(s));
    return s;
  }

  _loadOverrides() {
    try {
      const raw = localStorage.getItem(OVERRIDES_KEY);
      if (raw) {
        const obj = JSON.parse(raw);
        for (const k in obj) this.overrides.set(k, obj[k]);
      }
    } catch (e) {
      /* ignore corrupt save */
    }
  }

  _scheduleSave() {
    if (this._saveTimer) return;
    this._saveTimer = setTimeout(() => {
      this._saveTimer = null;
      const obj = {};
      this.overrides.forEach((v, k) => (obj[k] = v));
      try {
        localStorage.setItem(OVERRIDES_KEY, JSON.stringify(obj));
      } catch (e) {
        /* storage full — ignore */
      }
    }, 600);
  }

  static resetSave() {
    localStorage.removeItem(OVERRIDES_KEY);
    localStorage.removeItem(SEED_KEY);
  }

  // ---- Terrain generation ----
  surfaceHeight(wx, wz) {
    const continent = this.noise.fbm2(wx * 0.0055, wz * 0.0055, 4);
    const hills = this.noise.fbm2(wx * 0.021, wz * 0.021, 4);
    let h = SEA_LEVEL + 4 + continent * 20 + hills * 7;
    h = Math.floor(h);
    if (h < 2) h = 2;
    if (h > WORLD_HEIGHT - 6) h = WORLD_HEIGHT - 6;
    return h;
  }

  _generate(chunk) {
    const ox = chunk.cx * CHUNK_SIZE;
    const oz = chunk.cz * CHUNK_SIZE;
    const data = chunk.data;
    const heights = new Int16Array(CHUNK_SIZE * CHUNK_SIZE);

    for (let lz = 0; lz < CHUNK_SIZE; lz++) {
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const wx = ox + lx;
        const wz = oz + lz;
        const h = this.surfaceHeight(wx, wz);
        heights[lz * CHUNK_SIZE + lx] = h;
        const beach = h <= SEA_LEVEL + 1;

        for (let y = 0; y <= h; y++) {
          let block;
          if (y === 0) {
            block = BLOCK.BEDROCK;
          } else if (y === h) {
            block = beach ? BLOCK.SAND : BLOCK.GRASS;
          } else if (y >= h - 3) {
            block = beach ? BLOCK.SAND : BLOCK.DIRT;
          } else {
            block = BLOCK.STONE;
            // Carve caves out of stone.
            if (y > 3 && y < h - 1) {
              const c = this.caveNoise.perlin3(
                wx * 0.09,
                y * 0.13,
                wz * 0.09
              );
              if (c > 0.62) block = BLOCK.AIR;
            }
          }
          data[blockIndex(lx, y, lz)] = block;
        }

        // Water fills empty space up to sea level.
        for (let y = h + 1; y <= SEA_LEVEL; y++) {
          data[blockIndex(lx, y, lz)] = BLOCK.WATER;
        }
      }
    }

    // Trees — only where the whole canopy fits inside this chunk so we never
    // need to write into neighbouring chunks.
    for (let lz = 2; lz < CHUNK_SIZE - 2; lz++) {
      for (let lx = 2; lx < CHUNK_SIZE - 2; lx++) {
        const h = heights[lz * CHUNK_SIZE + lx];
        if (h <= SEA_LEVEL + 1) continue; // no trees on beaches/underwater
        const wx = ox + lx;
        const wz = oz + lz;
        if (this.noise.hash2(wx * 31 + 7, wz * 17 + 3) > 0.02) continue;
        if (data[blockIndex(lx, h, lz)] !== BLOCK.GRASS) continue;
        this._placeTree(data, lx, h + 1, lz);
      }
    }

    // Apply player edits saved for this chunk.
    this.overrides.forEach((type, k) => {
      const [x, y, z] = k.split(',').map(Number);
      if (
        x >= ox &&
        x < ox + CHUNK_SIZE &&
        z >= oz &&
        z < oz + CHUNK_SIZE &&
        y >= 0 &&
        y < WORLD_HEIGHT
      ) {
        data[blockIndex(x - ox, y, z - oz)] = type;
      }
    });

    chunk.generated = true;
    chunk.dirty = true;
  }

  _placeTree(data, lx, baseY, lz) {
    const trunk = 4 + Math.floor(this.noise.hash2(lx * 13, lz * 7) * 3);
    const topY = baseY + trunk;
    // Leaves
    for (let dy = -2; dy <= 1; dy++) {
      const y = topY + dy;
      if (y < 0 || y >= WORLD_HEIGHT) continue;
      const r = dy >= 1 ? 1 : 2;
      for (let dx = -r; dx <= r; dx++) {
        for (let dz = -r; dz <= r; dz++) {
          if (dx === 0 && dz === 0 && dy < 1) continue; // leave room for trunk
          if (Math.abs(dx) === r && Math.abs(dz) === r && dy <= 0) continue; // round corners
          const x = lx + dx;
          const z = lz + dz;
          if (x < 0 || x >= CHUNK_SIZE || z < 0 || z >= CHUNK_SIZE) continue;
          const i = blockIndex(x, y, z);
          if (data[i] === BLOCK.AIR) data[i] = BLOCK.LEAVES;
        }
      }
    }
    // Trunk
    for (let y = baseY; y < topY; y++) {
      if (y >= 0 && y < WORLD_HEIGHT) data[blockIndex(lx, y, lz)] = BLOCK.WOOD;
    }
  }

  // ---- Block access ----
  ensureChunk(cx, cz) {
    const k = key(cx, cz);
    let chunk = this.chunks.get(k);
    if (!chunk) {
      chunk = new Chunk(cx, cz);
      this.chunks.set(k, chunk);
      this._generate(chunk);
      // Existing neighbours must re-mesh so the shared seam is hidden.
      this._markNeighbourDirty(cx, cz);
    }
    return chunk;
  }

  _markNeighbourDirty(cx, cz) {
    const neighbours = [
      [cx + 1, cz],
      [cx - 1, cz],
      [cx, cz + 1],
      [cx, cz - 1],
    ];
    for (const [nx, nz] of neighbours) {
      const n = this.chunks.get(key(nx, nz));
      if (n && n.generated) n.dirty = true;
    }
  }

  getBlock(x, y, z) {
    if (y < 0 || y >= WORLD_HEIGHT) return BLOCK.AIR;
    const cx = Math.floor(x / CHUNK_SIZE);
    const cz = Math.floor(z / CHUNK_SIZE);
    const chunk = this.chunks.get(key(cx, cz));
    if (!chunk || !chunk.generated) return BLOCK.AIR;
    const lx = x - cx * CHUNK_SIZE;
    const lz = z - cz * CHUNK_SIZE;
    return chunk.data[blockIndex(lx, y, lz)];
  }

  setBlock(x, y, z, type, record = true) {
    if (y < 0 || y >= WORLD_HEIGHT) return;
    const cx = Math.floor(x / CHUNK_SIZE);
    const cz = Math.floor(z / CHUNK_SIZE);
    const chunk = this.chunks.get(key(cx, cz));
    if (!chunk || !chunk.generated) return;
    const lx = x - cx * CHUNK_SIZE;
    const lz = z - cz * CHUNK_SIZE;
    chunk.data[blockIndex(lx, y, lz)] = type;
    chunk.dirty = true;

    // Re-mesh neighbour chunk if the edit was on a boundary.
    if (lx === 0) this._dirty(cx - 1, cz);
    if (lx === CHUNK_SIZE - 1) this._dirty(cx + 1, cz);
    if (lz === 0) this._dirty(cx, cz - 1);
    if (lz === CHUNK_SIZE - 1) this._dirty(cx, cz + 1);

    if (record) {
      this.overrides.set(x + ',' + y + ',' + z, type);
      this._scheduleSave();
    }
  }

  _dirty(cx, cz) {
    const c = this.chunks.get(key(cx, cz));
    if (c && c.generated) c.dirty = true;
  }

  // Top-most non-air, non-water surface + 1 (a safe spawn foot height).
  surfaceSpawnY(x, z) {
    const cx = Math.floor(x / CHUNK_SIZE);
    const cz = Math.floor(z / CHUNK_SIZE);
    this.ensureChunk(cx, cz);
    for (let y = WORLD_HEIGHT - 1; y >= 0; y--) {
      const b = this.getBlock(x, y, z);
      if (b !== BLOCK.AIR && b !== BLOCK.WATER) return y + 1;
    }
    return SEA_LEVEL + 1;
  }

  // ---- Per-frame update: load/unload + mesh near the player ----
  update(playerPos) {
    const pcx = Math.floor(playerPos.x / CHUNK_SIZE);
    const pcz = Math.floor(playerPos.z / CHUNK_SIZE);

    // Ensure data exists for everything in range (synchronous so physics &
    // neighbour meshing always see real blocks).
    for (let dz = -RENDER_DISTANCE; dz <= RENDER_DISTANCE; dz++) {
      for (let dx = -RENDER_DISTANCE; dx <= RENDER_DISTANCE; dx++) {
        this.ensureChunk(pcx + dx, pcz + dz);
      }
    }

    // Unload distant chunks.
    for (const [k, chunk] of this.chunks) {
      if (
        Math.abs(chunk.cx - pcx) > UNLOAD_DISTANCE ||
        Math.abs(chunk.cz - pcz) > UNLOAD_DISTANCE
      ) {
        chunk.dispose();
        this.chunks.delete(k);
      }
    }

    // Build a budget of dirty meshes, nearest first.
    const pending = [];
    for (const chunk of this.chunks.values()) {
      if (chunk.generated && chunk.dirty) {
        const d = Math.max(
          Math.abs(chunk.cx - pcx),
          Math.abs(chunk.cz - pcz)
        );
        if (d <= RENDER_DISTANCE) pending.push({ chunk, d });
      }
    }
    pending.sort((a, b) => a.d - b.d);
    let built = 0;
    for (const { chunk } of pending) {
      if (built >= BUILD_BUDGET) break;
      const meshes = chunk.build(this, this.materials);
      for (const m of meshes) this.scene.add(m);
      built++;
    }
  }
}

export { CHUNK_SIZE, WORLD_HEIGHT };
export { isSolid };
