import * as THREE from 'three';

// Pooled block-break particle burst (instanced cubes with per-instance color).

const MAX = 160;
const GRAVITY = 18;
const LIFE = 0.75;

export class Particles {
  constructor(scene) {
    const geo = new THREE.BoxGeometry(0.12, 0.12, 0.12);
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    this.mesh = new THREE.InstancedMesh(geo, mat, MAX);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(
      new Float32Array(MAX * 3),
      3
    );
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);

    this.pos = new Float32Array(MAX * 3);
    this.vel = new Float32Array(MAX * 3);
    this.life = new Float32Array(MAX); // 0 = dead
    this.next = 0;
    this._m = new THREE.Matrix4();
    this._hidden = new THREE.Matrix4().makeScale(0, 0, 0);
    this._c = new THREE.Color();
    for (let i = 0; i < MAX; i++) this.mesh.setMatrixAt(i, this._hidden);
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  // Burst at block centre (bx,by,bz) with the block's colour.
  burst(bx, by, bz, colorHex, count = 14) {
    this._c.set(colorHex);
    for (let k = 0; k < count; k++) {
      const i = this.next;
      this.next = (this.next + 1) % MAX;
      this.pos[i * 3] = bx + 0.5 + (Math.random() - 0.5) * 0.6;
      this.pos[i * 3 + 1] = by + 0.5 + (Math.random() - 0.5) * 0.6;
      this.pos[i * 3 + 2] = bz + 0.5 + (Math.random() - 0.5) * 0.6;
      this.vel[i * 3] = (Math.random() - 0.5) * 4.2;
      this.vel[i * 3 + 1] = 2 + Math.random() * 3.2;
      this.vel[i * 3 + 2] = (Math.random() - 0.5) * 4.2;
      this.life[i] = LIFE * (0.7 + Math.random() * 0.3);
      const shade = 0.75 + Math.random() * 0.35;
      this.mesh.instanceColor.setXYZ(
        i,
        Math.min(1, this._c.r * shade),
        Math.min(1, this._c.g * shade),
        Math.min(1, this._c.b * shade)
      );
    }
    this.mesh.instanceColor.needsUpdate = true;
  }

  update(dt) {
    let any = false;
    for (let i = 0; i < MAX; i++) {
      if (this.life[i] <= 0) continue;
      any = true;
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.mesh.setMatrixAt(i, this._hidden);
        continue;
      }
      this.vel[i * 3 + 1] -= GRAVITY * dt;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      const s = Math.min(1, this.life[i] / (LIFE * 0.5));
      this._m.makeScale(s, s, s);
      this._m.setPosition(
        this.pos[i * 3],
        this.pos[i * 3 + 1],
        this.pos[i * 3 + 2]
      );
      this.mesh.setMatrixAt(i, this._m);
    }
    if (any) this.mesh.instanceMatrix.needsUpdate = true;
  }
}
