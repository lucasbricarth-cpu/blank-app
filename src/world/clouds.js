import * as THREE from 'three';

// Minecraft-style flat cloud slabs drifting slowly over the world.
// Pattern is deterministic in "cloud space"; drift shifts the whole layer.

const CELL = 12; // world units per cloud cell
const RADIUS = 14; // cells rendered in each direction
const HEIGHT = 78;
const SPEED = 1.6; // blocks per second
const THRESHOLD = 0.64;
const MAX_INSTANCES = (RADIUS * 2 + 1) * (RADIUS * 2 + 1);

function hash2(x, z) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export class Clouds {
  constructor(scene, seed = 0) {
    this.seed = seed | 0;
    this.drift = 0;
    this.material = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.75,
      fog: false,
      depthWrite: false,
    });
    const geo = new THREE.BoxGeometry(CELL, 3, CELL);
    this.mesh = new THREE.InstancedMesh(geo, this.material, MAX_INSTANCES);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    scene.add(this.mesh);
    this._m = new THREE.Matrix4();
    this._hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  }

  update(dt, playerPos, nightFactor) {
    this.drift += dt * SPEED;
    // Player position in cloud space (pattern coordinates).
    const pcsx = Math.floor((playerPos.x - this.drift) / CELL);
    const pcsz = Math.floor(playerPos.z / CELL);

    let i = 0;
    for (let dz = -RADIUS; dz <= RADIUS; dz++) {
      for (let dx = -RADIUS; dx <= RADIUS; dx++) {
        const csx = pcsx + dx;
        const csz = pcsz + dz;
        // Clumped pattern: base noise + neighbour reinforcement.
        const v =
          hash2(csx ^ this.seed, csz) * 0.6 +
          hash2((csx >> 1) ^ this.seed, csz >> 1) * 0.4;
        if (v > THRESHOLD) {
          this._m.makeTranslation(
            csx * CELL + this.drift + CELL / 2,
            HEIGHT,
            csz * CELL + CELL / 2
          );
          this.mesh.setMatrixAt(i, this._m);
        } else {
          this.mesh.setMatrixAt(i, this._hidden);
        }
        i++;
      }
    }
    this.mesh.instanceMatrix.needsUpdate = true;

    // Clouds darken at night.
    const c = 1 - nightFactor * 0.72;
    this.material.color.setRGB(c, c, c + nightFactor * 0.03);
  }
}
