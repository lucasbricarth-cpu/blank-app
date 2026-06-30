import * as THREE from 'three';

// Procedurally drawn texture atlas — no image assets required.
// Layout: TILES x TILES grid of TILE_PX-sized tiles.

export const TILES = 4; // 4x4 grid = 16 tile slots (we use 10)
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

function rgb(r, g, b) {
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

// Draws one tile using a per-pixel callback returning [r,g,b] or [r,g,b,a].
function drawTile(ctx, col, row, fn) {
  const ox = col * TILE_PX;
  const oy = row * TILE_PX;
  for (let y = 0; y < TILE_PX; y++) {
    for (let x = 0; x < TILE_PX; x++) {
      const c = fn(x, y);
      if (c[3] === 0) continue; // leave transparent
      ctx.fillStyle =
        c.length > 3 ? `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${c[3]})` : rgb(c[0], c[1], c[2]);
      ctx.fillRect(ox + x, oy + y, 1, 1);
    }
  }
}

// Cheap deterministic per-pixel noise.
function n(x, y) {
  const v = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return v - Math.floor(v); // 0..1
}

export function createAtlasTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_PX;
  canvas.height = ATLAS_PX;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, ATLAS_PX, ATLAS_PX);

  // Remember: texture.flipY is false, and side faces map block-bottom -> tile
  // top (low canvas y) and block-top -> tile bottom (high canvas y).

  // 0: grass top
  drawTile(ctx, 0, 0, (x, y) => {
    const d = (n(x, y) - 0.5) * 26;
    return [96 + d, 150 + d, 64 + d * 0.6];
  });
  // 1: grass side (dirt with a green lip along the bottom = block top)
  drawTile(ctx, 1, 0, (x, y) => {
    const lip = 11 + Math.floor(n(x, 0) * 2); // jagged grass line
    if (y >= lip) {
      const d = (n(x, y) - 0.5) * 24;
      return [92 + d, 148 + d, 60 + d * 0.6];
    }
    const d = (n(x, y) - 0.5) * 22;
    return [138 + d, 90 + d, 59 + d];
  });
  // 2: dirt
  drawTile(ctx, 2, 0, (x, y) => {
    const d = (n(x, y) - 0.5) * 26;
    return [138 + d, 90 + d, 59 + d];
  });
  // 3: stone
  drawTile(ctx, 3, 0, (x, y) => {
    const d = (n(x * 1.3, y * 1.3) - 0.5) * 34;
    return [136 + d, 136 + d, 138 + d];
  });
  // 4: sand
  drawTile(ctx, 0, 1, (x, y) => {
    const d = (n(x, y) - 0.5) * 18;
    return [221 + d, 210 + d, 154 + d];
  });
  // 5: wood top (rings)
  drawTile(ctx, 1, 1, (x, y) => {
    const dx = x - 7.5;
    const dy = y - 7.5;
    const r = Math.sqrt(dx * dx + dy * dy);
    const ring = (Math.sin(r * 2.2) + 1) * 0.5;
    const base = 150 - ring * 36;
    return [base, base * 0.74, base * 0.46];
  });
  // 6: wood side (vertical bark)
  drawTile(ctx, 2, 1, (x, y) => {
    const bark = (Math.sin(x * 1.7) + 1) * 0.5;
    const d = (n(x, y) - 0.5) * 14;
    const base = 110 - bark * 26 + d;
    return [base, base * 0.72, base * 0.42];
  });
  // 7: leaves (with transparent gaps)
  drawTile(ctx, 3, 1, (x, y) => {
    if (n(x * 3.1, y * 2.7) < 0.22) return [0, 0, 0, 0]; // gap
    const d = (n(x, y) - 0.5) * 40;
    return [50 + d, 120 + d, 44 + d];
  });
  // 8: water
  drawTile(ctx, 0, 2, (x, y) => {
    const d = (n(x * 0.8, y * 0.8) - 0.5) * 22;
    return [44 + d, 110 + d, 170 + d];
  });
  // 9: bedrock
  drawTile(ctx, 1, 2, (x, y) => {
    const d = n(x * 2.1, y * 2.1) > 0.5 ? 40 : 18;
    return [d + 30, d + 30, d + 32];
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
