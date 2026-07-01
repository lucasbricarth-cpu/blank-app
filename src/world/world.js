import * as THREE from 'three';
import { Noise } from './noise.js';
import {
  Chunk,
  CHUNK_SIZE,
  WORLD_HEIGHT,
  blockIndex,
} from './chunk.js';
import { BLOCK, isSolid, isCross } from './blocks.js';
import { createAtlas, createWaterTexture } from './textures.js';

export const SEA_LEVEL = 26;
export const RENDER_DISTANCE = 5; // chunks in each direction
const UNLOAD_DISTANCE = RENDER_DISTANCE + 1;
const BUILD_BUDGET = 3; // chunk meshes built per frame
const GEN_BUDGET = 3; // chunks generated per frame beyond the physics ring
const OVERRIDES_KEY = 'voxelcraft.overrides';
const SEED_KEY = 'voxelcraft.seed';
const GEN_VERSION_KEY = 'voxelcraft.genver';
const GEN_VERSION = '2'; // bump when worldgen changes shape old saves rely on

export const BIOME = {
  OCEAN: 'ocean',
  PLAINS: 'plains',
  FOREST: 'forest',
  DESERT: 'desert',
  SNOW: 'snow',
};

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
    this.tempNoise = new Noise((this.seed ^ 0x51ab3c4d) >>> 0);
    this.moistNoise = new Noise((this.seed ^ 0x00c0ffee) >>> 0);
    // Saved edits from an older generator version sit at coordinates that no
    // longer match the terrain — drop them rather than strand them mid-air.
    if (localStorage.getItem(GEN_VERSION_KEY) !== GEN_VERSION) {
      localStorage.removeItem(OVERRIDES_KEY);
      localStorage.setItem(GEN_VERSION_KEY, GEN_VERSION);
    }
    this._loadOverrides();

    const atlas = createAtlas();
    this.atlasCanvas = atlas.canvas;
    this.atlasTilePx = atlas.tilePx;
    this.atlasTiles = atlas.tiles;
    this.waterTexture = createWaterTexture();

    this.materials = {
      opaque: new THREE.MeshLambertMaterial({
        map: atlas.texture,
        vertexColors: true,
        alphaTest: 0.5,
        side: THREE.FrontSide,
      }),
      water: new THREE.MeshLambertMaterial({
        map: this.waterTexture,
        vertexColors: true,
        transparent: true,
        opacity: 0.75,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
      foliage: new THREE.MeshLambertMaterial({
        map: atlas.texture,
        vertexColors: true,
        alphaTest: 0.5,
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

  // ---- Biomes / terrain shape ----
  // Climate + height for a column, computed once (fbm noise is the hot path).
  _column(wx, wz) {
    const t = this.tempNoise.fbm2(wx * 0.0032, wz * 0.0032, 3);
    const m = this.moistNoise.fbm2(wx * 0.0032, wz * 0.0032, 3);
    const desert = t > 0.3 && m < 0.08;
    const continent = this.noise.fbm2(wx * 0.0055, wz * 0.0055, 4);
    let hills = this.noise.fbm2(wx * 0.021, wz * 0.021, 4);
    if (desert) hills *= 0.4; // deserts are flatter dune fields
    let h = Math.floor(SEA_LEVEL + 4 + continent * 20 + hills * 7);
    if (h < 2) h = 2;
    if (h > WORLD_HEIGHT - 8) h = WORLD_HEIGHT - 8;
    let biome;
    if (h <= SEA_LEVEL) biome = BIOME.OCEAN;
    else if (desert) biome = BIOME.DESERT;
    else if (t < -0.32) biome = BIOME.SNOW;
    else if (m > 0.12) biome = BIOME.FOREST;
    else biome = BIOME.PLAINS;
    return { h, biome };
  }

  biomeAt(wx, wz) {
    return this._column(wx, wz).biome;
  }

  surfaceHeight(wx, wz) {
    return this._column(wx, wz).h;
  }

  _generate(chunk) {
    const ox = chunk.cx * CHUNK_SIZE;
    const oz = chunk.cz * CHUNK_SIZE;
    const data = chunk.data;
    const heights = new Int16Array(CHUNK_SIZE * CHUNK_SIZE);
    const biomes = new Array(CHUNK_SIZE * CHUNK_SIZE);

    for (let lz = 0; lz < CHUNK_SIZE; lz++) {
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const wx = ox + lx;
        const wz = oz + lz;
        const { h, biome } = this._column(wx, wz);
        const ci = lz * CHUNK_SIZE + lx;
        heights[ci] = h;
        biomes[ci] = biome;

        const beach = h <= SEA_LEVEL + 1;
        const sandy = beach || biome === BIOME.DESERT;

        for (let y = 0; y <= h; y++) {
          let block;
          if (y === 0) {
            block = BLOCK.BEDROCK;
          } else if (y === h) {
            block = sandy
              ? BLOCK.SAND
              : biome === BIOME.SNOW
                ? BLOCK.SNOW_GRASS
                : BLOCK.GRASS;
          } else if (y >= h - 3) {
            block = sandy ? BLOCK.SAND : BLOCK.DIRT;
          } else {
            block = BLOCK.STONE;
            // Gravel patches inside stone.
            if (
              this.caveNoise.perlin3(wx * 0.055, y * 0.055, wz * 0.055) > 0.58
            ) {
              block = BLOCK.GRAVEL;
            }
            // Ore veins.
            const r = this.noise.hash2(wx * 3 + y * 7919, wz * 5 + y * 104729);
            if (r < 0.011 && y < h - 4) block = BLOCK.COAL_ORE;
            else if (r >= 0.011 && r < 0.017 && y < Math.min(h - 6, 24))
              block = BLOCK.IRON_ORE;
          }

          // Carve caves (skip ocean columns so the sea floor stays sealed).
          // Noise is sampled lazily — most blocks bail after one perlin3.
          if (
            y > 2 &&
            y <= h &&
            h > SEA_LEVEL &&
            block !== BLOCK.BEDROCK
          ) {
            const blob = this.caveNoise.perlin3(wx * 0.09, y * 0.13, wz * 0.09);
            let carve = blob > 0.64;
            if (!carve) {
              const s1 = this.caveNoise.perlin3(
                wx * 0.045,
                y * 0.075,
                wz * 0.045
              );
              if (Math.abs(s1) < 0.075) {
                const s2 = this.caveNoise.perlin3(
                  (wx + 911) * 0.045,
                  (y + 37) * 0.075,
                  (wz + 533) * 0.045
                );
                carve = Math.abs(s2) < 0.075;
              }
            }
            if (carve) block = BLOCK.AIR;
          }

          data[blockIndex(lx, y, lz)] = block;
        }

        // Water fills empty space up to sea level.
        for (let y = h + 1; y <= SEA_LEVEL; y++) {
          data[blockIndex(lx, y, lz)] = BLOCK.WATER;
        }
      }
    }

    // Features — only where they fit inside this chunk so we never need to
    // write into neighbouring chunks.
    for (let lz = 2; lz < CHUNK_SIZE - 2; lz++) {
      for (let lx = 2; lx < CHUNK_SIZE - 2; lx++) {
        const ci = lz * CHUNK_SIZE + lx;
        const h = heights[ci];
        const biome = biomes[ci];
        if (h <= SEA_LEVEL + 1) continue;
        const wx = ox + lx;
        const wz = oz + lz;
        const r = this.noise.hash2(wx * 31 + 7, wz * 17 + 3);
        const top = data[blockIndex(lx, h, lz)];

        if (biome === BIOME.DESERT) {
          if (r < 0.008 && top === BLOCK.SAND) {
            this._placeCactus(data, lx, h + 1, lz, wx, wz);
          }
          continue;
        }

        const treeChance =
          biome === BIOME.FOREST ? 0.045 : biome === BIOME.SNOW ? 0.012 : 0.007;
        if (
          r < treeChance &&
          (top === BLOCK.GRASS || top === BLOCK.SNOW_GRASS)
        ) {
          this._placeTree(data, lx, h + 1, lz, biome === BIOME.SNOW);
        }
      }
    }

    // Small flora (flowers / tall grass) on any remaining grass.
    for (let lz = 0; lz < CHUNK_SIZE; lz++) {
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const ci = lz * CHUNK_SIZE + lx;
        const h = heights[ci];
        const biome = biomes[ci];
        if (h + 1 >= WORLD_HEIGHT || h <= SEA_LEVEL + 1) continue;
        if (biome !== BIOME.PLAINS && biome !== BIOME.FOREST) continue;
        if (data[blockIndex(lx, h, lz)] !== BLOCK.GRASS) continue;
        if (data[blockIndex(lx, h + 1, lz)] !== BLOCK.AIR) continue;
        const wx = ox + lx;
        const wz = oz + lz;
        const f = this.noise.hash2(wx * 131 + 11, wz * 57 + 29);
        const dense = biome === BIOME.PLAINS ? 1 : 0.5;
        if (f < 0.05 * dense) {
          data[blockIndex(lx, h + 1, lz)] = BLOCK.TALL_GRASS;
        } else if (f < 0.062 * dense) {
          data[blockIndex(lx, h + 1, lz)] =
            f * 1000 - Math.floor(f * 1000) > 0.5
              ? BLOCK.FLOWER_RED
              : BLOCK.FLOWER_YELLOW;
        }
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

  _placeTree(data, lx, baseY, lz, conifer) {
    const trunk =
      (conifer ? 5 : 4) +
      Math.floor(this.noise.hash2(lx * 13, lz * 7) * 3);
    const topY = Math.min(baseY + trunk, WORLD_HEIGHT - 2);

    if (conifer) {
      // Conical spruce: shrinking leaf rings up the trunk.
      let r = 2;
      for (let y = baseY + 2; y <= topY + 1; y++) {
        if (y >= WORLD_HEIGHT) break;
        const rr = y > topY ? 0 : y > topY - 2 ? 1 : r;
        for (let dx = -rr; dx <= rr; dx++) {
          for (let dz = -rr; dz <= rr; dz++) {
            if (Math.abs(dx) === rr && Math.abs(dz) === rr && rr > 1) continue;
            const x = lx + dx;
            const z = lz + dz;
            if (x < 0 || x >= CHUNK_SIZE || z < 0 || z >= CHUNK_SIZE) continue;
            const i = blockIndex(x, y, z);
            if (data[i] === BLOCK.AIR) data[i] = BLOCK.LEAVES;
          }
        }
        if ((y - baseY) % 2 === 0 && r > 1) r--;
      }
    } else {
      // Round oak canopy.
      for (let dy = -2; dy <= 1; dy++) {
        const y = topY + dy;
        if (y < 0 || y >= WORLD_HEIGHT) continue;
        const r = dy >= 1 ? 1 : 2;
        for (let dx = -r; dx <= r; dx++) {
          for (let dz = -r; dz <= r; dz++) {
            if (dx === 0 && dz === 0 && dy < 1) continue;
            if (Math.abs(dx) === r && Math.abs(dz) === r && dy <= 0) continue;
            const x = lx + dx;
            const z = lz + dz;
            if (x < 0 || x >= CHUNK_SIZE || z < 0 || z >= CHUNK_SIZE) continue;
            const i = blockIndex(x, y, z);
            if (data[i] === BLOCK.AIR) data[i] = BLOCK.LEAVES;
          }
        }
      }
    }
    // Trunk
    for (let y = baseY; y < topY; y++) {
      if (y >= 0 && y < WORLD_HEIGHT) data[blockIndex(lx, y, lz)] = BLOCK.WOOD;
    }
  }

  _placeCactus(data, lx, baseY, lz, wx, wz) {
    const height = 2 + Math.floor(this.noise.hash2(wx * 3, wz * 11) * 2.5);
    for (let i = 0; i < height; i++) {
      const y = baseY + i;
      if (y >= WORLD_HEIGHT) break;
      const idx = blockIndex(lx, y, lz);
      if (data[idx] !== BLOCK.AIR) break;
      data[idx] = BLOCK.CACTUS;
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

  isChunkLoaded(x, z) {
    const cx = Math.floor(x / CHUNK_SIZE);
    const cz = Math.floor(z / CHUNK_SIZE);
    const c = this.chunks.get(key(cx, cz));
    return !!(c && c.generated);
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

    // Cross plants can't float: breaking their support pops them too.
    if (!isSolid(type) && isCross(this.getBlock(x, y + 1, z))) {
      this.setBlock(x, y + 1, z, BLOCK.AIR, record);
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
      if (b !== BLOCK.AIR && b !== BLOCK.WATER && isSolid(b)) return y + 1;
    }
    return SEA_LEVEL + 1;
  }

  // ---- Per-frame update: load/unload + mesh near the player ----
  update(playerPos) {
    const pcx = Math.floor(playerPos.x / CHUNK_SIZE);
    const pcz = Math.floor(playerPos.z / CHUNK_SIZE);

    // The 3x3 ring around the player is generated synchronously — physics
    // must always see real blocks under the player's feet.
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        this.ensureChunk(pcx + dx, pcz + dz);
      }
    }

    // The rest of the render window is generated on a per-frame budget,
    // nearest first, so crossing a chunk border never stalls a frame.
    const missing = [];
    for (let dz = -RENDER_DISTANCE; dz <= RENDER_DISTANCE; dz++) {
      for (let dx = -RENDER_DISTANCE; dx <= RENDER_DISTANCE; dx++) {
        if (!this.chunks.has(key(pcx + dx, pcz + dz))) {
          missing.push([pcx + dx, pcz + dz, Math.max(Math.abs(dx), Math.abs(dz))]);
        }
      }
    }
    if (missing.length) {
      missing.sort((a, b) => a[2] - b[2]);
      const n = Math.min(GEN_BUDGET, missing.length);
      for (let i = 0; i < n; i++) {
        this.ensureChunk(missing[i][0], missing[i][1]);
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
