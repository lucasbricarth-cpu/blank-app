import * as THREE from 'three';
import { isSolid, isFluid } from '../world/blocks.js';
import { WORLD_HEIGHT } from '../world/chunk.js';

const WIDTH = 0.6;
const HALF = WIDTH / 2;
const HEIGHT = 1.8;
const EYE = 1.62;

const GRAVITY = 28;
const JUMP_SPEED = 8.6;
const WALK_SPEED = 4.8;
const SPRINT_SPEED = 7.5;
const FLY_SPEED = 11;
const MAX_FALL = 45;

const SWIM_SPEED = 3.1;
const SWIM_UP = 4.4;
const WATER_GRAVITY = GRAVITY * 0.18;
const MAX_SINK = 4.5;

const BOB_AMP = 0.055;

export class Player {
  constructor(spawn) {
    this.position = new THREE.Vector3(spawn.x, spawn.y, spawn.z); // feet center
    this.velocity = new THREE.Vector3();
    this.onGround = false;
    this.flying = false;
    this.inWater = false;
    this.headInWater = false;
    this.moving = false;
    this.sprinting = false;
    this.bobPhase = 0;
    this._forward = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._up = new THREE.Vector3(0, 1, 0);
  }

  get eyePosition() {
    return new THREE.Vector3(
      this.position.x,
      this.position.y + EYE,
      this.position.z
    );
  }

  _collides(world, x, y, z) {
    const minX = Math.floor(x - HALF);
    const maxX = Math.floor(x + HALF);
    const minY = Math.floor(y);
    const maxY = Math.floor(y + HEIGHT);
    const minZ = Math.floor(z - HALF);
    const maxZ = Math.floor(z + HALF);
    for (let vy = minY; vy <= maxY; vy++) {
      if (vy < 0 || vy >= WORLD_HEIGHT) continue;
      for (let vz = minZ; vz <= maxZ; vz++) {
        for (let vx = minX; vx <= maxX; vx++) {
          if (isSolid(world.getBlock(vx, vy, vz))) return true;
        }
      }
    }
    return false;
  }

  // Move along a single axis in small steps, reverting on collision.
  // Returns true if a collision stopped the motion.
  _moveAxis(world, axis, dist) {
    if (dist === 0) return false;
    const steps = Math.ceil(Math.abs(dist) / 0.2);
    const inc = dist / steps;
    for (let i = 0; i < steps; i++) {
      const prev = this.position[axis];
      this.position[axis] += inc;
      if (
        this._collides(
          world,
          this.position.x,
          this.position.y,
          this.position.z
        )
      ) {
        this.position[axis] = prev;
        return true;
      }
    }
    return false;
  }

  update(dt, world, controls) {
    // Water state (feet / eyes).
    const fx = Math.floor(this.position.x);
    const fz = Math.floor(this.position.z);
    this.inWater =
      isFluid(world.getBlock(fx, Math.floor(this.position.y + 0.3), fz)) ||
      isFluid(world.getBlock(fx, Math.floor(this.position.y + 1.1), fz));
    // The rendered water surface sits at 0.875 of the top water voxel, so an
    // eye in that voxel but above the plane is NOT underwater (stops the
    // underwater tint flickering while swimming at the surface).
    const eyeY = this.position.y + EYE;
    const eyeVoxY = Math.floor(eyeY);
    let head = isFluid(world.getBlock(fx, eyeVoxY, fz));
    if (
      head &&
      !isFluid(world.getBlock(fx, eyeVoxY + 1, fz)) &&
      eyeY - eyeVoxY > 0.875
    ) {
      head = false;
    }
    this.headInWater = head;

    // Movement basis from camera yaw (flattened to horizontal plane).
    controls.camera.getWorldDirection(this._forward);
    this._forward.y = 0;
    if (this._forward.lengthSq() < 1e-6) this._forward.set(0, 0, -1);
    this._forward.normalize();
    this._right.crossVectors(this._forward, this._up).normalize();

    const k = controls.keys;
    let mx = 0;
    let mz = 0;
    if (k['KeyW']) mz += 1;
    if (k['KeyS']) mz -= 1;
    if (k['KeyD']) mx += 1;
    if (k['KeyA']) mx -= 1;

    const wish = new THREE.Vector3();
    wish.addScaledVector(this._forward, mz);
    wish.addScaledVector(this._right, mx);
    if (wish.lengthSq() > 0) wish.normalize();
    this.moving = wish.lengthSq() > 0;

    const sprinting = k['ShiftLeft'] || k['ShiftRight'];
    this.sprinting = sprinting && this.moving;

    if (this.flying) {
      const speed = FLY_SPEED;
      this.velocity.x = wish.x * speed;
      this.velocity.z = wish.z * speed;
      let vy = 0;
      if (k['Space']) vy += 1;
      if (sprinting) vy -= 1;
      this.velocity.y = vy * speed;
    } else if (this.inWater) {
      // Swimming: buoyant, slow, space paddles up.
      const speed = sprinting ? SWIM_SPEED * 1.4 : SWIM_SPEED;
      this.velocity.x = wish.x * speed;
      this.velocity.z = wish.z * speed;
      this.velocity.y -= WATER_GRAVITY * dt;
      if (this.velocity.y < -MAX_SINK) this.velocity.y = -MAX_SINK;
      if (k['Space']) this.velocity.y = SWIM_UP;
    } else {
      const speed = sprinting ? SPRINT_SPEED : WALK_SPEED;
      this.velocity.x = wish.x * speed;
      this.velocity.z = wish.z * speed;
      this.velocity.y -= GRAVITY * dt;
      if (this.velocity.y < -MAX_FALL) this.velocity.y = -MAX_FALL;
      if (k['Space'] && this.onGround) {
        this.velocity.y = JUMP_SPEED;
        this.onGround = false;
      }
    }

    // Resolve movement axis by axis.
    this._moveAxis(world, 'x', this.velocity.x * dt);
    this._moveAxis(world, 'z', this.velocity.z * dt);
    const hitY = this._moveAxis(world, 'y', this.velocity.y * dt);
    if (hitY) {
      if (this.velocity.y < 0) this.onGround = true;
      this.velocity.y = 0;
    } else if (!this.flying) {
      this.onGround = false;
    }

    // Safety net: never let the player fall out of the world.
    if (this.position.y < -10) {
      this.position.set(
        this.position.x,
        world.surfaceSpawnY(
          Math.floor(this.position.x),
          Math.floor(this.position.z)
        ) + 1,
        this.position.z
      );
      this.velocity.set(0, 0, 0);
    }

    // Head bob while walking on the ground.
    if (this.moving && this.onGround && !this.flying && !this.inWater) {
      const horiz = Math.hypot(this.velocity.x, this.velocity.z);
      this.bobPhase += dt * horiz * 1.8;
    }
    const bob =
      this.moving && this.onGround && !this.flying && !this.inWater
        ? Math.sin(this.bobPhase) * BOB_AMP
        : 0;

    // Camera follows the eyes.
    const eye = this.eyePosition;
    controls.camera.position.set(eye.x, eye.y + bob, eye.z);
  }

  toggleFly() {
    this.flying = !this.flying;
    this.velocity.set(0, 0, 0);
  }

  // Does this player's AABB overlap voxel (vx,vy,vz)?
  intersectsVoxel(vx, vy, vz) {
    const minX = this.position.x - HALF;
    const maxX = this.position.x + HALF;
    const minY = this.position.y;
    const maxY = this.position.y + HEIGHT;
    const minZ = this.position.z - HALF;
    const maxZ = this.position.z + HALF;
    return (
      vx + 1 > minX &&
      vx < maxX &&
      vy + 1 > minY &&
      vy < maxY &&
      vz + 1 > minZ &&
      vz < maxZ
    );
  }
}
