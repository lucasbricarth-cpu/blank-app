import { isFluid } from '../world/blocks.js';

// Amanatides & Woo voxel traversal. Returns the first non-air, non-fluid
// voxel hit within maxDist (solid blocks AND cross plants — both breakable),
// plus the face normal we entered through (for placement), or null.
export function raycastVoxel(world, origin, dir, maxDist = 6) {
  let x = Math.floor(origin.x);
  let y = Math.floor(origin.y);
  let z = Math.floor(origin.z);

  const stepX = Math.sign(dir.x);
  const stepY = Math.sign(dir.y);
  const stepZ = Math.sign(dir.z);

  const tDeltaX = dir.x !== 0 ? Math.abs(1 / dir.x) : Infinity;
  const tDeltaY = dir.y !== 0 ? Math.abs(1 / dir.y) : Infinity;
  const tDeltaZ = dir.z !== 0 ? Math.abs(1 / dir.z) : Infinity;

  const fracX = origin.x - Math.floor(origin.x);
  const fracY = origin.y - Math.floor(origin.y);
  const fracZ = origin.z - Math.floor(origin.z);

  let tMaxX =
    dir.x > 0 ? (1 - fracX) * tDeltaX : dir.x < 0 ? fracX * tDeltaX : Infinity;
  let tMaxY =
    dir.y > 0 ? (1 - fracY) * tDeltaY : dir.y < 0 ? fracY * tDeltaY : Infinity;
  let tMaxZ =
    dir.z > 0 ? (1 - fracZ) * tDeltaZ : dir.z < 0 ? fracZ * tDeltaZ : Infinity;

  let nx = 0;
  let ny = 0;
  let nz = 0;
  let t = 0;

  while (t <= maxDist) {
    const b = world.getBlock(x, y, z);
    if (b !== 0 && !isFluid(b)) {
      return { x, y, z, nx, ny, nz, block: b };
    }
    if (tMaxX <= tMaxY && tMaxX <= tMaxZ) {
      x += stepX;
      t = tMaxX;
      tMaxX += tDeltaX;
      nx = -stepX;
      ny = 0;
      nz = 0;
    } else if (tMaxY <= tMaxZ) {
      y += stepY;
      t = tMaxY;
      tMaxY += tDeltaY;
      nx = 0;
      ny = -stepY;
      nz = 0;
    } else {
      z += stepZ;
      t = tMaxZ;
      tMaxZ += tDeltaZ;
      nx = 0;
      ny = 0;
      nz = -stepZ;
    }
  }
  return null;
}
