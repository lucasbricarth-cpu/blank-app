import './style.css';
import * as THREE from 'three';

import { World, RENDER_DISTANCE } from './world/world.js';
import {
  BLOCK,
  blocks,
  tileFor,
  hardnessOf,
  isReplaceable,
} from './world/blocks.js';
import { tileUV, createCrackTexture } from './world/textures.js';
import { Clouds } from './world/clouds.js';
import { Sky } from './world/sky.js';
import { Player } from './player/player.js';
import { Controls } from './player/controls.js';
import { raycastVoxel } from './player/raycast.js';
import { Hud } from './ui/hud.js';
import { Particles } from './effects/particles.js';
import { MobManager } from './entities/mobs.js';
import * as sound from './effects/sound.js';

const canvas = document.getElementById('game');
const overlay = document.getElementById('overlay');
const underwaterEl = document.getElementById('underwater');

// ---- Renderer ----
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const BASE_FOV = 72;
const camera = new THREE.PerspectiveCamera(
  BASE_FOV,
  window.innerWidth / window.innerHeight,
  0.1,
  1000
);
scene.add(camera); // needed so camera children (held block) render

// Fog hides chunk pop-in at the render edge; colour follows the sky cycle.
const RENDER_FAR = RENDER_DISTANCE * 16;
scene.fog = new THREE.Fog(0x87ceeb, RENDER_FAR * 0.45, RENDER_FAR);

// ---- Lights ----
const hemi = new THREE.HemisphereLight(0xbfd8ff, 0x4a5a3a, 0.55);
scene.add(hemi);
const ambient = new THREE.AmbientLight(0xffffff, 0.35);
scene.add(ambient);
const sun = new THREE.DirectionalLight(0xffffff, 0.85);
scene.add(sun);
scene.add(sun.target);

// ---- World, player, environment ----
const world = new World(scene);
const spawnX = 8;
const spawnZ = 8;
const spawnY = world.surfaceSpawnY(spawnX, spawnZ) + 1;
const player = new Player({ x: spawnX + 0.5, y: spawnY, z: spawnZ + 0.5 });
const controls = new Controls(camera, canvas, overlay);
const hud = new Hud(world);
const sky = new Sky(scene);
const clouds = new Clouds(scene, world.seed);
const particles = new Particles(scene);
const mobs = new MobManager(scene, world);

// Prime the chunks around spawn so the first frames are populated.
world.update(player.position);

// ---- Block highlight + mining crack overlay ----
const highlight = new THREE.LineSegments(
  new THREE.EdgesGeometry(new THREE.BoxGeometry(1.002, 1.002, 1.002)),
  new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.4 })
);
highlight.visible = false;
scene.add(highlight);

const crackTexture = createCrackTexture();
const crackMesh = new THREE.Mesh(
  new THREE.BoxGeometry(1.004, 1.004, 1.004),
  new THREE.MeshBasicMaterial({
    map: crackTexture,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  })
);
crackMesh.visible = false;
scene.add(crackMesh);

let currentTarget = null;
const camDir = new THREE.Vector3();

function updateTarget() {
  camera.getWorldDirection(camDir);
  currentTarget = raycastVoxel(world, camera.position, camDir, 6);
  if (currentTarget) {
    highlight.visible = true;
    highlight.position.set(
      currentTarget.x + 0.5,
      currentTarget.y + 0.5,
      currentTarget.z + 0.5
    );
  } else {
    highlight.visible = false;
  }
}

// ---- Held block (view model) ----
const heldGroup = new THREE.Group();
camera.add(heldGroup);
const HELD_POS = new THREE.Vector3(0.42, -0.38, -0.68);
heldGroup.position.copy(HELD_POS);
heldGroup.rotation.y = -0.35;
let heldMesh = null;
let swingT = 0;

function rebuildHeld() {
  if (heldMesh) {
    heldGroup.remove(heldMesh);
    heldMesh.geometry.dispose();
  }
  const type = hud.selectedBlock;
  const geo = new THREE.BoxGeometry(0.26, 0.26, 0.26);
  const uv = geo.attributes.uv;
  const faceNames = ['side', 'side', 'top', 'bottom', 'side', 'side'];
  // The atlas material uses vertexColors, so the geometry needs a color
  // attribute (face tints matching the chunk mesher's fake AO).
  const tints = [0.8, 0.8, 1.0, 0.5, 0.7, 0.6];
  const cols = new Float32Array(geo.attributes.position.count * 3);
  for (let f = 0; f < 6; f++) {
    const tile = tileFor(type, faceNames[f]);
    for (let vi = 0; vi < 4; vi++) {
      const i = f * 4 + vi;
      const [uu, vv] = tileUV(tile, uv.getX(i), uv.getY(i));
      uv.setXY(i, uu, vv);
      cols[i * 3] = cols[i * 3 + 1] = cols[i * 3 + 2] = tints[f];
    }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  heldMesh = new THREE.Mesh(geo, world.materials.opaque);
  heldGroup.add(heldMesh);
}
rebuildHeld();
const hudSelect = hud.select.bind(hud);
hud.select = (i) => {
  hudSelect(i);
  rebuildHeld();
};

// ---- Mining & placing ----
const mouse = { left: false, right: false };
let mining = null; // {x,y,z,progress,hardness}
let placeCooldown = 0;

function stopMining() {
  mining = null;
  crackMesh.visible = false;
}

function tryPlace() {
  if (!currentTarget) return;
  const t = currentTarget;
  let px;
  let py;
  let pz;
  if (isReplaceable(t.block)) {
    // Clicking tall grass / flowers replaces them directly.
    px = t.x;
    py = t.y;
    pz = t.z;
  } else {
    px = t.x + t.nx;
    py = t.y + t.ny;
    pz = t.z + t.nz;
  }
  const existing = world.getBlock(px, py, pz);
  if (isReplaceable(existing) && !player.intersectsVoxel(px, py, pz)) {
    world.setBlock(px, py, pz, hud.selectedBlock);
    sound.playPlace();
    swingT = 1;
  }
}

canvas.addEventListener('mousedown', (e) => {
  if (!controls.locked) return;
  sound.unlock();
  if (e.button === 0) {
    mouse.left = true;
    swingT = 1;
  } else if (e.button === 2) {
    mouse.right = true;
    tryPlace();
    placeCooldown = 0.28;
  }
});
document.addEventListener('mouseup', (e) => {
  if (e.button === 0) {
    mouse.left = false;
    stopMining();
  } else if (e.button === 2) {
    mouse.right = false;
  }
});

function updateMining(dt) {
  if (!mouse.left || !controls.locked || !currentTarget) {
    stopMining();
    return;
  }
  const t = currentTarget;
  const hardness = hardnessOf(t.block);
  if (!isFinite(hardness)) {
    stopMining(); // bedrock
    return;
  }
  if (!mining || mining.x !== t.x || mining.y !== t.y || mining.z !== t.z) {
    mining = { x: t.x, y: t.y, z: t.z, progress: 0, hardness };
  }
  mining.progress += dt;

  // Crack overlay.
  const frac = Math.min(1, mining.progress / mining.hardness);
  crackMesh.visible = frac > 0.03;
  crackMesh.position.set(t.x + 0.5, t.y + 0.5, t.z + 0.5);
  crackTexture.offset.x = (Math.min(3, Math.floor(frac * 4)) * 1) / 4;

  if (mining.progress >= mining.hardness) {
    const type = t.block;
    world.setBlock(t.x, t.y, t.z, BLOCK.AIR);
    particles.burst(t.x, t.y, t.z, blocks[type].color || '#999999');
    sound.playBreak();
    swingT = 1;
    stopMining();
    updateTarget(); // retarget immediately so held mining flows on
  }
}

// ---- Hotbar selection & fly toggle ----
let lastSpace = 0;
window.addEventListener('keydown', (e) => {
  // OS auto-repeat must not count as taps (holding Space = swim/jump).
  if (e.repeat || !controls.locked) return;
  if (e.code >= 'Digit1' && e.code <= 'Digit9') {
    hud.select(Number(e.code.slice(5)) - 1);
  } else if (e.code === 'Space') {
    const now = performance.now();
    if (now - lastSpace < 280) player.toggleFly();
    lastSpace = now;
  }
});
window.addEventListener(
  'wheel',
  (e) => {
    if (!controls.locked) return;
    hud.scroll(e.deltaY);
  },
  { passive: true }
);

document.getElementById('newworld').addEventListener('click', () => {
  World.resetSave();
  window.location.reload();
});

// ---- Day / night cycle ----
const DAY_LENGTH = 180; // seconds for a full cycle
let timeOfDay = 0.27; // start mid-morning
const skyDay = new THREE.Color(0x87ceeb);
const skyNight = new THREE.Color(0x0b1022);
const skyDusk = new THREE.Color(0xff9966);
const tmpSky = new THREE.Color();
const sunDir = new THREE.Vector3();
let nightFactor = 0;

function updateSky(dt) {
  timeOfDay = (timeOfDay + dt / DAY_LENGTH) % 1;
  const angle = timeOfDay * Math.PI * 2;
  const elev = Math.sin(angle); // -1 (midnight) .. 1 (noon)

  sunDir.set(Math.cos(angle) * 0.82, elev, 0.35).normalize();

  const px = player.position.x;
  const pz = player.position.z;
  sun.position.set(px + sunDir.x * 90, sunDir.y * 110 + 20, pz + sunDir.z * 90);
  sun.target.position.set(px, 0, pz);

  const day = Math.max(0, elev);
  nightFactor = Math.max(0, Math.min(1, -elev * 2.4));
  const dusk = Math.max(0, 1 - Math.abs(elev) * 3); // glow near horizon

  tmpSky.copy(skyNight).lerp(skyDay, day);
  tmpSky.lerp(skyDusk, dusk * 0.5);
  if (!player.headInWater) {
    scene.background = tmpSky;
    scene.fog.color.copy(tmpSky);
  }

  sun.intensity = 0.15 + day * 0.85;
  hemi.intensity = 0.2 + day * 0.5;
  ambient.intensity = 0.18 + day * 0.25;

  sky.update(sunDir, player.position, camera, nightFactor);
  clouds.update(dt, player.position, nightFactor);

  hud.setClock(elev > 0.05 ? '☀ dia' : elev < -0.05 ? '☾ noite' : '☼ crepúsculo');
}

// ---- Underwater effect ----
const FOG_NEAR = RENDER_FAR * 0.45;
let wasUnderwater = false;
function updateUnderwater() {
  const under = player.headInWater;
  if (under !== wasUnderwater) {
    wasUnderwater = under;
    underwaterEl.style.display = under ? 'block' : 'none';
    if (under) sound.playSplash();
  }
  if (under) {
    scene.fog.color.set(0x1d4b7a);
    scene.fog.near = 1;
    scene.fog.far = 22;
    // The clear colour is never fogged, and sky elements are fog-exempt —
    // swap them out so the murk actually reads as underwater.
    scene.background = scene.fog.color;
  } else {
    scene.fog.near = FOG_NEAR;
    scene.fog.far = RENDER_FAR;
  }
  clouds.mesh.visible = !under;
  sky.sun.visible = !under;
  sky.moon.visible = !under;
  sky.stars.visible = !under;
}

// ---- Resize ----
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---- Game loop ----
const clock = new THREE.Clock();
let fpsAccum = 0;
let fpsFrames = 0;
let elapsed = 0;

function animate() {
  requestAnimationFrame(animate);
  let dt = clock.getDelta();
  if (dt > 0.1) dt = 0.1; // clamp after tab-out / hitches
  elapsed += dt;

  player.update(dt, world, controls);
  world.update(player.position);
  updateSky(dt);
  updateTarget();
  updateMining(dt);
  updateUnderwater();

  // Held-right-button repeat placing.
  if (mouse.right && controls.locked) {
    placeCooldown -= dt;
    if (placeCooldown <= 0) {
      tryPlace();
      placeCooldown = 0.24;
    }
  }

  // Animated water: scroll the shared water texture.
  world.waterTexture.offset.x = (elapsed * 0.03) % 1;
  world.waterTexture.offset.y = (elapsed * 0.018) % 1;

  // Sprint FOV kick.
  const targetFov = player.sprinting && !player.flying ? BASE_FOV + 8 : BASE_FOV;
  if (Math.abs(camera.fov - targetFov) > 0.05) {
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 10);
    camera.updateProjectionMatrix();
  }

  // Held block: walk bob + swing animation.
  if (swingT > 0) swingT = Math.max(0, swingT - dt * 4.2);
  const s = Math.sin((1 - swingT) * Math.PI) * (swingT > 0 ? 1 : 0);
  heldGroup.rotation.x = -s * 0.9;
  heldGroup.position.set(
    HELD_POS.x,
    HELD_POS.y + Math.sin(player.bobPhase) * 0.012 - s * 0.06,
    HELD_POS.z - s * 0.12
  );

  particles.update(dt);
  mobs.update(dt, player.position);

  hud.setCoords(player.position.x, player.position.y, player.position.z);

  fpsAccum += dt;
  fpsFrames++;
  if (fpsAccum >= 0.5) {
    hud.setFps(Math.round(fpsFrames / fpsAccum));
    fpsAccum = 0;
    fpsFrames = 0;
  }

  renderer.render(scene, camera);
}
animate();

// Expose for debugging / smoke tests.
window.__voxelcraft = {
  world,
  player,
  controls,
  scene,
  renderer,
  camera,
  mobs,
  clouds,
  particles,
  hud,
};
