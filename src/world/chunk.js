import * as THREE from 'three';
import { BLOCK, tileFor, isTransparent, isFluid } from './blocks.js';
import { tileUV } from './textures.js';

export const CHUNK_SIZE = 16;
export const WORLD_HEIGHT = 64;
const AREA = CHUNK_SIZE * CHUNK_SIZE;

export function blockIndex(lx, ly, lz) {
  return ly * AREA + lz * CHUNK_SIZE + lx;
}

// Cube face definitions. Corner winding is CCW as seen from outside so the
// default FrontSide material shows them. `tint` fakes ambient occlusion
// (top brightest, bottom darkest) for that blocky look.
const FACES = [
  {
    name: 'side',
    dir: [1, 0, 0],
    tint: 0.8,
    corners: [
      [1, 0, 0],
      [1, 1, 0],
      [1, 1, 1],
      [1, 0, 1],
    ],
    uv: [
      [0, 0],
      [0, 1],
      [1, 1],
      [1, 0],
    ],
  },
  {
    name: 'side',
    dir: [-1, 0, 0],
    tint: 0.8,
    corners: [
      [0, 0, 1],
      [0, 1, 1],
      [0, 1, 0],
      [0, 0, 0],
    ],
    uv: [
      [0, 0],
      [0, 1],
      [1, 1],
      [1, 0],
    ],
  },
  {
    name: 'top',
    dir: [0, 1, 0],
    tint: 1.0,
    corners: [
      [0, 1, 1],
      [1, 1, 1],
      [1, 1, 0],
      [0, 1, 0],
    ],
    uv: [
      [0, 1],
      [1, 1],
      [1, 0],
      [0, 0],
    ],
  },
  {
    name: 'bottom',
    dir: [0, -1, 0],
    tint: 0.5,
    corners: [
      [0, 0, 0],
      [1, 0, 0],
      [1, 0, 1],
      [0, 0, 1],
    ],
    uv: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
  },
  {
    name: 'side',
    dir: [0, 0, 1],
    tint: 0.7,
    corners: [
      [1, 0, 1],
      [1, 1, 1],
      [0, 1, 1],
      [0, 0, 1],
    ],
    uv: [
      [0, 0],
      [0, 1],
      [1, 1],
      [1, 0],
    ],
  },
  {
    name: 'side',
    dir: [0, 0, -1],
    tint: 0.6,
    corners: [
      [0, 0, 0],
      [0, 1, 0],
      [1, 1, 0],
      [1, 0, 0],
    ],
    uv: [
      [0, 0],
      [0, 1],
      [1, 1],
      [1, 0],
    ],
  },
];

export class Chunk {
  constructor(cx, cz) {
    this.cx = cx;
    this.cz = cz;
    this.data = new Uint8Array(WORLD_HEIGHT * AREA);
    this.generated = false;
    this.dirty = true;
    this.mesh = null;
    this.waterMesh = null;
  }

  get(lx, ly, lz) {
    return this.data[blockIndex(lx, ly, lz)];
  }

  set(lx, ly, lz, type) {
    this.data[blockIndex(lx, ly, lz)] = type;
  }

  // Should the face of `self` against neighbour `nt` be drawn?
  static faceVisible(self, nt) {
    if (nt === BLOCK.AIR) return true;
    if (!isTransparent(nt)) return false;
    // Neighbour is transparent: draw unless it is the same transparent block
    // (avoids internal faces between e.g. two leaves / two water blocks).
    return nt !== self;
  }

  build(world, materials) {
    const ox = this.cx * CHUNK_SIZE;
    const oz = this.cz * CHUNK_SIZE;

    const op = { pos: [], norm: [], col: [], uv: [], idx: [], count: 0 };
    const wa = { pos: [], norm: [], col: [], uv: [], idx: [], count: 0 };

    const addFace = (sink, face, lx, ly, lz, type) => {
      const tile = tileFor(type, face.name);
      const t = face.tint;
      for (let i = 0; i < 4; i++) {
        const c = face.corners[i];
        sink.pos.push(lx + c[0], ly + c[1], lz + c[2]);
        sink.norm.push(face.dir[0], face.dir[1], face.dir[2]);
        sink.col.push(t, t, t);
        const [uu, vv] = tileUV(tile, face.uv[i][0], face.uv[i][1]);
        sink.uv.push(uu, vv);
      }
      const b = sink.count;
      sink.idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
      sink.count += 4;
    };

    for (let ly = 0; ly < WORLD_HEIGHT; ly++) {
      for (let lz = 0; lz < CHUNK_SIZE; lz++) {
        for (let lx = 0; lx < CHUNK_SIZE; lx++) {
          const type = this.data[blockIndex(lx, ly, lz)];
          if (type === BLOCK.AIR) continue;
          const fluid = isFluid(type);
          const wx = ox + lx;
          const wz = oz + lz;
          for (const face of FACES) {
            const nt = world.getBlock(
              wx + face.dir[0],
              ly + face.dir[1],
              wz + face.dir[2]
            );
            if (fluid) {
              // Water only draws against air (top surface + exposed sides).
              if (nt === BLOCK.AIR) addFace(wa, face, lx, ly, lz, type);
            } else if (Chunk.faceVisible(type, nt)) {
              addFace(op, face, lx, ly, lz, type);
            }
          }
        }
      }
    }

    this.mesh = this._commit(this.mesh, op, materials.opaque, ox, oz);
    this.waterMesh = this._commit(this.waterMesh, wa, materials.water, ox, oz);
    this.dirty = false;

    const added = [];
    if (this.mesh) added.push(this.mesh);
    if (this.waterMesh) added.push(this.waterMesh);
    return added;
  }

  _commit(existing, sink, material, ox, oz) {
    if (existing) {
      existing.geometry.dispose();
      existing.parent && existing.parent.remove(existing);
    }
    if (sink.count === 0) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(sink.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(sink.norm, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(sink.col, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(sink.uv, 2));
    geo.setIndex(sink.idx);
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(ox, 0, oz);
    mesh.frustumCulled = true;
    return mesh;
  }

  dispose() {
    if (this.mesh) {
      this.mesh.geometry.dispose();
      this.mesh.parent && this.mesh.parent.remove(this.mesh);
      this.mesh = null;
    }
    if (this.waterMesh) {
      this.waterMesh.geometry.dispose();
      this.waterMesh.parent && this.waterMesh.parent.remove(this.waterMesh);
      this.waterMesh = null;
    }
  }
}
