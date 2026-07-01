import * as THREE from 'three';
import { BLOCK, isSolid } from '../world/blocks.js';
import { WORLD_HEIGHT } from '../world/chunk.js';

// Passive voxel animals: pig, sheep, cow, chicken. Simple wander AI with
// ground snapping, obstacle turning and swinging-leg walk animation.

const MAX_MOBS = 12;
const SPAWN_INTERVAL = 2.2; // seconds between spawn attempts
const DESPAWN_DIST = 96;

const TYPES = {
  pig: {
    weight: 0.3,
    speed: 1.5,
    scale: 1,
    build(mats) {
      const g = new THREE.Group();
      const body = box(mats.main, 0.95, 0.6, 1.35, 0, 0.72, 0);
      const head = box(mats.main, 0.62, 0.58, 0.5, 0, 0.78, 0.85);
      const snout = box(mats.accent, 0.3, 0.2, 0.1, 0, 0.7, 1.14);
      eyes(g, mats.dark, 0.18, 0.9, 1.1);
      g.add(body, head, snout);
      return { group: g, legSize: [0.26, 0.42, 0.26], legY: 0.42, legPos: legs4(0.3, 0.45) };
    },
    colors: { main: 0xefa2a2, accent: 0xd9848a, dark: 0x2a2a2a, leg: 0xe29191 },
  },
  sheep: {
    weight: 0.3,
    speed: 1.3,
    scale: 1,
    build(mats) {
      const g = new THREE.Group();
      const wool = box(mats.main, 1.05, 0.75, 1.4, 0, 0.85, 0);
      const head = box(mats.accent, 0.5, 0.5, 0.45, 0, 1.02, 0.86);
      eyes(g, mats.dark, 0.14, 1.12, 1.06);
      g.add(wool, head);
      return { group: g, legSize: [0.24, 0.48, 0.24], legY: 0.48, legPos: legs4(0.32, 0.48) };
    },
    colors: { main: 0xe9e9e9, accent: 0xcbb59a, dark: 0x222222, leg: 0xbfb2a2 },
  },
  cow: {
    weight: 0.15,
    speed: 1.2,
    scale: 1.1,
    build(mats) {
      const g = new THREE.Group();
      const body = box(mats.main, 1.05, 0.7, 1.5, 0, 0.85, 0);
      const patch = box(mats.accent, 1.07, 0.3, 0.6, 0, 0.78, -0.25);
      const head = box(mats.main, 0.6, 0.55, 0.5, 0, 1.02, 0.95);
      const muzzle = box(mats.accent, 0.44, 0.24, 0.1, 0, 0.9, 1.22);
      eyes(g, mats.dark, 0.18, 1.14, 1.2);
      g.add(body, patch, head, muzzle);
      return { group: g, legSize: [0.28, 0.5, 0.28], legY: 0.5, legPos: legs4(0.33, 0.52) };
    },
    colors: { main: 0x6b4a35, accent: 0xe8e2d8, dark: 0x1e1e1e, leg: 0x5c4030 },
  },
  chicken: {
    weight: 0.25,
    speed: 1.9,
    scale: 0.62,
    build(mats) {
      const g = new THREE.Group();
      const body = box(mats.main, 0.62, 0.6, 0.85, 0, 0.85, 0);
      const head = box(mats.main, 0.4, 0.5, 0.35, 0, 1.35, 0.42);
      const beak = box(mats.accent, 0.2, 0.14, 0.14, 0, 1.36, 0.66);
      const wattle = box(mats.wattle, 0.14, 0.16, 0.1, 0, 1.2, 0.62);
      eyes(g, mats.dark, 0.13, 1.44, 0.58);
      g.add(body, head, beak, wattle);
      return { group: g, legSize: [0.1, 0.55, 0.12], legY: 0.55, legPos: legs2(0.16) };
    },
    colors: { main: 0xf4f4f4, accent: 0xe3a92c, dark: 0x1e1e1e, leg: 0xe3a92c, wattle: 0xc23a2e },
  },
};

function box(mat, w, h, d, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
}

function eyes(group, mat, dx, y, z) {
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.05), mat);
    e.position.set(s * dx, y, z);
    group.add(e);
  }
}

function legs4(dx, dz) {
  return [
    [-dx, dz],
    [dx, dz],
    [-dx, -dz],
    [dx, -dz],
  ];
}

function legs2(dx) {
  return [
    [-dx, 0],
    [dx, 0],
  ];
}

class Mob {
  constructor(typeName, x, y, z) {
    this.typeName = typeName;
    const spec = TYPES[typeName];
    this.spec = spec;

    const mats = {};
    for (const k in spec.colors) {
      mats[k] = new THREE.MeshLambertMaterial({ color: spec.colors[k] });
    }
    const { group, legSize, legY, legPos } = spec.build(mats);
    this.group = group;

    // Legs pivot at the hip so they swing.
    this.legs = [];
    for (const [lx, lz] of legPos) {
      const pivot = new THREE.Group();
      pivot.position.set(lx, legY, lz);
      const leg = new THREE.Mesh(
        new THREE.BoxGeometry(legSize[0], legSize[1], legSize[2]),
        mats.leg
      );
      leg.position.y = -legSize[1] / 2;
      pivot.add(leg);
      group.add(pivot);
      this.legs.push(pivot);
    }
    group.scale.setScalar(spec.scale);

    this.x = x;
    this.y = y;
    this.z = z;
    this.vy = 0;
    this.yaw = Math.random() * Math.PI * 2;
    this.state = 'idle';
    this.timer = 1 + Math.random() * 2;
    this.phase = Math.random() * 10;
    group.position.set(x, y, z);
  }

  // Find ground level (top of solid, air above) near a column, or null.
  static groundAt(world, x, z, fromY) {
    const fx = Math.floor(x);
    const fz = Math.floor(z);
    const start = Math.min(WORLD_HEIGHT - 2, Math.floor(fromY) + 2);
    for (let y = start; y >= Math.max(1, Math.floor(fromY) - 4); y--) {
      const b = world.getBlock(fx, y, fz);
      if (isSolid(b)) {
        const above = world.getBlock(fx, y + 1, fz);
        if (!isSolid(above) && above !== BLOCK.WATER) return y + 1;
        return null; // buried
      }
      if (b === BLOCK.WATER) return null; // avoid water
    }
    return null;
  }

  update(dt, world) {
    // Skip if the mob's chunk isn't loaded (bedrock check = loaded).
    if (!world.isChunkLoaded(Math.floor(this.x), Math.floor(this.z))) return;

    this.timer -= dt;
    if (this.timer <= 0) {
      if (this.state === 'idle') {
        this.state = 'walk';
        this.yaw = Math.random() * Math.PI * 2;
        this.timer = 2 + Math.random() * 3;
      } else {
        this.state = 'idle';
        this.timer = 1 + Math.random() * 3;
      }
    }

    let moving = false;
    if (this.state === 'walk') {
      const speed = this.spec.speed;
      const dx = Math.sin(this.yaw) * speed * dt;
      const dz = Math.cos(this.yaw) * speed * dt;
      const gy = Mob.groundAt(world, this.x + dx, this.z + dz, this.y);
      if (gy === null || Math.abs(gy - this.y) > 1.3) {
        // Blocked or cliff/water ahead — turn around-ish.
        this.yaw += Math.PI * (0.6 + Math.random() * 0.8);
      } else {
        this.x += dx;
        this.z += dz;
        // Smooth step up/down.
        this.y += (gy - this.y) * Math.min(1, dt * 10);
        moving = true;
      }
    } else {
      // Settle onto the ground while idling (in case terrain changed).
      const gy = Mob.groundAt(world, this.x, this.z, this.y);
      if (gy !== null) this.y += (gy - this.y) * Math.min(1, dt * 6);
    }

    // Gravity fallback: if no ground is within groundAt's scan window
    // (e.g. the floor was mined away), fall until it comes back in range.
    const bx = Math.floor(this.x);
    const bz = Math.floor(this.z);
    if (
      !isSolid(world.getBlock(bx, Math.floor(this.y + 0.01) - 1, bz)) &&
      Mob.groundAt(world, this.x, this.z, this.y) === null
    ) {
      this.vy -= 24 * dt;
      this.y = Math.max(1, this.y + this.vy * dt);
    } else {
      this.vy = 0;
    }

    // Animate.
    if (moving) {
      this.phase += dt * this.spec.speed * 5.5;
      const swing = Math.sin(this.phase) * 0.65;
      for (let i = 0; i < this.legs.length; i++) {
        this.legs[i].rotation.x = i % 2 === 0 ? swing : -swing;
      }
    } else {
      for (const leg of this.legs) leg.rotation.x *= 1 - Math.min(1, dt * 8);
    }

    this.group.position.set(this.x, this.y, this.z);
    this.group.rotation.y = this.yaw;
  }

  dispose(scene) {
    scene.remove(this.group);
    this.group.traverse((o) => {
      if (o.isMesh) {
        o.geometry.dispose();
        o.material.dispose();
      }
    });
  }
}

export class MobManager {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;
    this.mobs = [];
    this.spawnTimer = 1;
  }

  get count() {
    return this.mobs.length;
  }

  _pickType() {
    let r = Math.random();
    for (const name in TYPES) {
      r -= TYPES[name].weight;
      if (r <= 0) return name;
    }
    return 'pig';
  }

  trySpawn(playerPos) {
    if (this.mobs.length >= MAX_MOBS) return null;
    const angle = Math.random() * Math.PI * 2;
    const dist = 20 + Math.random() * 34; // stays inside loaded chunks
    const x = playerPos.x + Math.cos(angle) * dist;
    const z = playerPos.z + Math.sin(angle) * dist;
    const fx = Math.floor(x);
    const fz = Math.floor(z);
    if (!this.world.isChunkLoaded(fx, fz)) return null;
    const gy = this.world.surfaceSpawnY(fx, fz);
    // Reject water columns (surfaceSpawnY returns the sea floor there).
    if (this.world.getBlock(fx, gy, fz) !== BLOCK.AIR) return null;
    const below = this.world.getBlock(fx, gy - 1, fz);
    if (
      below !== BLOCK.GRASS &&
      below !== BLOCK.SNOW_GRASS &&
      below !== BLOCK.SAND
    ) {
      return null;
    }
    const mob = new Mob(this._pickType(), fx + 0.5, gy, fz + 0.5);
    this.mobs.push(mob);
    this.scene.add(mob.group);
    return mob;
  }

  update(dt, playerPos) {
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnTimer = SPAWN_INTERVAL;
      this.trySpawn(playerPos);
    }

    for (let i = this.mobs.length - 1; i >= 0; i--) {
      const mob = this.mobs[i];
      const d = Math.hypot(mob.x - playerPos.x, mob.z - playerPos.z);
      if (d > DESPAWN_DIST || !this.world.isChunkLoaded(Math.floor(mob.x), Math.floor(mob.z))) {
        mob.dispose(this.scene);
        this.mobs.splice(i, 1);
        continue;
      }
      mob.update(dt, this.world);
    }
  }
}
