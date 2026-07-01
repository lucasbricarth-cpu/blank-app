import * as THREE from 'three';

// Procedurally drawn textures — no image assets required.
// Atlas layout: TILES x TILES grid of TILE_PX-sized tiles.

export const TILES = 8; // 8x8 grid = 64 tile slots
const TILE_PX = 16;
const ATLAS_PX = TILES * TILE_PX;

// Map a tile index + local uv (0..1) to atlas uv, inset by half a texel so
// nearest-filtering never samples a neighbouring tile.
const HALF_TEXEL = 0.5 / ATLAS_PX;
export function tileUV(index, u, v) {
  const s = 1 / TILES;
  const col = index % TILES;
  const row = Math.floor(index / TILES);
  const uu = col * s + HALF_TEXEL + u * (s - 2 * HALF_TEXEL);
  const vv = row * s + HALF_TEXEL + v * (s - 2 * HALF_TEXEL);
  return [uu, vv];
}

// Draws one tile using a per-pixel callback returning [r,g,b] or [r,g,b,a].
function drawTile(ctx, index, fn) {
  const ox = (index % TILES) * TILE_PX;
  const oy = Math.floor(index / TILES) * TILE_PX;
  for (let y = 0; y < TILE_PX; y++) {
    for (let x = 0; x < TILE_PX; x++) {
      const c = fn(x, y);
      if (!c || c[3] === 0) continue; // leave transparent
      ctx.fillStyle =
        c.length > 3
          ? `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${c[3]})`
          : `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
      ctx.fillRect(ox + x, oy + y, 1, 1);
    }
  }
}

// Cheap deterministic per-pixel noise, 0..1.
function n(x, y) {
  const v = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return v - Math.floor(v);
}
// Blockier cluster noise (cell-quantized).
function cell(x, y, s) {
  return n(Math.floor(x / s) * 7.13, Math.floor(y / s) * 3.71);
}

export function createAtlas() {
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_PX;
  canvas.height = ATLAS_PX;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, ATLAS_PX, ATLAS_PX);

  // Convention: texture.flipY is false; side faces map block-bottom -> tile
  // top (low canvas y) and block-top -> tile bottom (high canvas y).

  // 0: grass top — mottled two-tone green
  drawTile(ctx, 0, (x, y) => {
    const d = (n(x, y) - 0.5) * 20;
    const patch = cell(x, y, 3) > 0.62 ? 12 : 0;
    return [88 + d + patch, 148 + d + patch, 58 + d * 0.6 + patch * 0.5];
  });
  // 1: grass side — dirt with jagged green lip at the bottom (= block top)
  drawTile(ctx, 1, (x, y) => {
    const lip = 11 + Math.floor(n(x, 0) * 3);
    if (y >= lip) {
      const d = (n(x, y) - 0.5) * 20;
      return [84 + d, 142 + d, 54 + d * 0.6];
    }
    if (y === lip - 1 && n(x, 7) > 0.4) return [96, 72, 46]; // shaded under-lip
    const d = (n(x, y) - 0.5) * 22;
    const spot = cell(x, y, 3) > 0.72 ? -18 : 0;
    return [136 + d + spot, 92 + d + spot, 58 + d + spot * 0.6];
  });
  // 2: dirt — brown speckle with darker pebbles
  drawTile(ctx, 2, (x, y) => {
    const d = (n(x, y) - 0.5) * 24;
    const spot = cell(x + 5, y + 9, 3) > 0.7 ? -20 : 0;
    return [136 + d + spot, 92 + d + spot, 58 + d + spot * 0.6];
  });
  // 3: stone — grey patches + subtle dark cracks
  drawTile(ctx, 3, (x, y) => {
    const patch = (cell(x, y, 4) - 0.5) * 26;
    const d = (n(x * 1.3, y * 1.3) - 0.5) * 14;
    const crack =
      n(Math.floor((x + y * 1.7) / 3) * 3.7, Math.floor(y / 5) * 5.1) > 0.86
        ? -30
        : 0;
    const g = 132 + patch + d + crack;
    return [g, g, g + 3];
  });
  // 4: sand — pale ripple bands
  drawTile(ctx, 4, (x, y) => {
    const d = (n(x, y) - 0.5) * 14;
    const ripple = Math.sin((y + Math.sin(x * 0.8) * 1.5) * 1.4) * 6;
    return [220 + d + ripple, 208 + d + ripple, 152 + d + ripple * 0.7];
  });
  // 5: wood top — growth rings
  drawTile(ctx, 5, (x, y) => {
    const dx = x - 7.5;
    const dy = y - 7.5;
    const r = Math.sqrt(dx * dx + dy * dy);
    const ring = (Math.sin(r * 2.4) + 1) * 0.5;
    const base = 154 - ring * 40 + (n(x, y) - 0.5) * 10;
    return [base, base * 0.72, base * 0.44];
  });
  // 6: wood side — vertical bark with darker streaks
  drawTile(ctx, 6, (x, y) => {
    const bark = (Math.sin(x * 1.9 + Math.sin(y * 0.4)) + 1) * 0.5;
    const streak = cell(x, y + 40, 2) > 0.8 ? -22 : 0;
    const d = (n(x, y) - 0.5) * 12;
    const base = 112 - bark * 30 + streak + d;
    return [base, base * 0.7, base * 0.42];
  });
  // 7: leaves — layered greens with transparent gaps
  drawTile(ctx, 7, (x, y) => {
    if (n(x * 3.1, y * 2.7) < 0.18) return [0, 0, 0, 0];
    const d = (n(x, y) - 0.5) * 34;
    const deep = cell(x, y, 3) > 0.6 ? -18 : 0;
    return [48 + d + deep, 118 + d + deep, 42 + d + deep * 0.5];
  });
  // 8: bedrock — harsh dark blotches
  drawTile(ctx, 8, (x, y) => {
    const d = cell(x, y, 2) > 0.5 ? 42 : 16;
    const f = (n(x, y) - 0.5) * 10;
    return [d + 26 + f, d + 26 + f, d + 29 + f];
  });
  // 9: snow — bluish-white sparkle
  drawTile(ctx, 9, (x, y) => {
    const d = (n(x, y) - 0.5) * 12;
    const sparkle = n(x * 5, y * 5) > 0.93 ? 12 : 0;
    return [232 + d + sparkle, 238 + d + sparkle, 245 + d * 0.6 + sparkle];
  });
  // 10: snowy grass side — dirt with white lip at the bottom (= block top)
  drawTile(ctx, 10, (x, y) => {
    const lip = 11 + Math.floor(n(x, 3) * 3);
    if (y >= lip) {
      const d = (n(x, y) - 0.5) * 10;
      return [230 + d, 236 + d, 243 + d];
    }
    const d = (n(x, y) - 0.5) * 22;
    return [130 + d, 88 + d, 56 + d];
  });
  // 11: planks — horizontal boards with seams
  drawTile(ctx, 11, (x, y) => {
    const board = Math.floor(y / 4);
    const seam = y % 4 === 3 ? -34 : 0;
    const nail = (x === 2 || x === 13) && y % 4 === 1 ? -24 : 0;
    const grain = (n(x * 0.7, board * 13.7) - 0.5) * 16;
    const base = 168 + grain + seam + nail;
    return [base, base * 0.78, base * 0.47];
  });
  // 12: cactus side — ribbed green with pale spines
  drawTile(ctx, 12, (x, y) => {
    const rib = (Math.sin(x * 2.2) + 1) * 0.5;
    const spine = x % 4 === 1 && y % 4 === 2 ? 60 : 0;
    const d = (n(x, y) - 0.5) * 10;
    return [40 + rib * 20 + d + spine, 112 + rib * 24 + d + spine, 44 + d + spine * 0.6];
  });
  // 13: cactus top — green with lighter core
  drawTile(ctx, 13, (x, y) => {
    const dx = Math.abs(x - 7.5);
    const dy = Math.abs(y - 7.5);
    const core = Math.max(dx, dy) < 4 ? 22 : 0;
    const d = (n(x, y) - 0.5) * 10;
    return [46 + d + core, 118 + d + core, 48 + d + core * 0.6];
  });
  // 14: coal ore — stone with black clusters
  drawTile(ctx, 14, (x, y) => {
    const patch = (cell(x, y, 4) - 0.5) * 22;
    const g = 130 + patch + (n(x, y) - 0.5) * 12;
    if (cell(x + 31, y + 17, 3) > 0.72) {
      const k = 28 + (n(x, y) - 0.5) * 14;
      return [k, k, k + 2];
    }
    return [g, g, g + 3];
  });
  // 15: iron ore — stone with tan nuggets
  drawTile(ctx, 15, (x, y) => {
    const patch = (cell(x, y, 4) - 0.5) * 22;
    const g = 130 + patch + (n(x, y) - 0.5) * 12;
    if (cell(x + 11, y + 47, 3) > 0.74) {
      const d = (n(x, y) - 0.5) * 18;
      return [216 + d, 168 + d, 130 + d];
    }
    return [g, g, g + 3];
  });
  // 16: gravel — grey-brown pebble blobs
  drawTile(ctx, 16, (x, y) => {
    const p = cell(x, y, 3);
    const base = p > 0.66 ? 96 : p < 0.3 ? 148 : 124;
    const d = (n(x, y) - 0.5) * 16;
    return [base + d, base - 6 + d, base - 14 + d];
  });
  // 17: poppy — red bloom on a green stem (transparent bg)
  drawTile(ctx, 17, (x, y) => {
    const cx = 7.5;
    // bloom (canvas bottom = top of the cross quad)
    const by = 11.5;
    const dx = x - cx;
    const dy = y - by;
    if (dx * dx + dy * dy < 7) {
      if (dx * dx + dy * dy < 1.6) return [40, 10, 10]; // dark centre
      return [196 + (n(x, y) - 0.5) * 40, 42, 34];
    }
    if (Math.abs(x - cx + Math.sin(y * 0.9)) < 0.9 && y >= 1 && y < 10)
      return [52, 118, 44]; // stem
    if (y >= 3 && y < 6 && Math.abs(dx) < 3 && n(x, y) > 0.6)
      return [58, 128, 48]; // leaf
    return [0, 0, 0, 0];
  });
  // 18: dandelion — yellow bloom
  drawTile(ctx, 18, (x, y) => {
    const cx = 8.5;
    const by = 11;
    const dx = x - cx;
    const dy = y - by;
    if (dx * dx + dy * dy < 6) {
      if (dx * dx + dy * dy < 1.2) return [228, 176, 34];
      return [232 + (n(x, y) - 0.5) * 30, 198, 44];
    }
    if (Math.abs(x - cx + Math.sin(y * 1.2)) < 0.9 && y >= 1 && y < 10)
      return [52, 118, 44];
    return [0, 0, 0, 0];
  });
  // 19: tall grass — diagonal blades (transparent bg)
  drawTile(ctx, 19, (x, y) => {
    for (let b = 0; b < 5; b++) {
      const bx = 2 + b * 3 + Math.sin(y * 0.5 + b * 2.1) * 1.2;
      if (Math.abs(x - bx) < 0.8 && y < 13 - Math.abs(b - 2) * 2 + n(b, 0) * 3) {
        const d = (n(x, y) - 0.5) * 30;
        return [82 + d, 142 + d, 58 + d * 0.6];
      }
    }
    return [0, 0, 0, 0];
  });

  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.flipY = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return { texture, canvas, tilePx: TILE_PX, tiles: TILES };
}

// Standalone tileable water texture (animated by scrolling its offset).
export function createWaterTexture() {
  const S = 32;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      // Tileable waves: sums of sines with integer frequencies.
      const w =
        Math.sin((x / S) * Math.PI * 2 * 3 + (y / S) * Math.PI * 2) +
        Math.sin((y / S) * Math.PI * 2 * 2 - (x / S) * Math.PI * 2 * 2) * 0.7;
      const l = w * 9;
      const spec = w > 1.35 ? 26 : 0;
      ctx.fillStyle = `rgb(${38 + l + spec},${104 + l + spec},${170 + l * 1.2 + spec})`;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.flipY = false;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

// 4-stage crack overlay strip (frames side by side; select via offset.x).
export function createCrackTexture() {
  const F = 4;
  const S = 16;
  const canvas = document.createElement('canvas');
  canvas.width = S * F;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, S * F, S);
  for (let f = 0; f < F; f++) {
    const ox = f * S;
    const cracks = 3 + f * 3;
    for (let c = 0; c < cracks; c++) {
      let x = 8 + Math.floor((n(c * 3 + f, 1) - 0.5) * 6);
      let y = 8 + Math.floor((n(c * 7, f * 5 + 2) - 0.5) * 6);
      const len = 3 + Math.floor(n(c, f) * (4 + f * 2));
      for (let i = 0; i < len; i++) {
        ctx.fillStyle = `rgba(20,16,12,${0.55 + f * 0.1})`;
        ctx.fillRect(ox + ((x + S) % S), (y + S) % S, 1, 1);
        x += Math.round((n(c + i, f * 3) - 0.5) * 2.4);
        y += Math.round((n(c * 5, i + f) - 0.5) * 2.4);
      }
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.flipY = false;
  texture.repeat.set(1 / F, 1);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}
