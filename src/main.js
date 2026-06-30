import './style.css';
import * as THREE from 'three';

import { World, SEA_LEVEL } from './world/world.js';
import { BLOCK } from './world/blocks.js';
import { Player } from './player/player.js';
import { Controls } from './player/controls.js';
import { raycastVoxel } from './player/raycast.js';
import { Hud } from './ui/hud.js';

const canvas = document.getElementById('game');
const overlay = document.getElementById('overlay');

// ---- Renderer ----
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(
  72,
  window.innerWidth / window.innerHeight,
  0.1,
  1000
);

// Fog hides chunk pop-in at the render edge; colour is updated by the sky cycle.
const RENDER_FAR = 4 * 16; // matches world render distance
scene.fog = new THREE.Fog(0x87ceeb, RENDER_FAR * 0.5, RENDER_FAR);

// ---- Lights ----
const hemi = new THREE.HemisphereLight(0xbfd8ff, 0x4a5a3a, 0.55);
scene.add(hemi);
const ambient = new THREE.AmbientLight(0xffffff, 0.35);
scene.add(ambient);
const sun = new THREE.DirectionalLight(0xffffff, 0.85);
scene.add(sun);
scene.add(sun.target);

// ---- World + player ----
const world = new World(scene);
const spawnX = 8;
const spawnZ = 8;
const spawnY = world.surfaceSpawnY(spawnX, spawnZ) + 1;
const player = new Player({ x: spawnX + 0.5, y: spawnY, z: spawnZ + 0.5 });
const controls = new Controls(camera, canvas, overlay);
const hud = new Hud();

// Prime the chunks around spawn so the first frames are populated.
world.update(player.position);

// ---- Block highlight ----
const highlight = new THREE.LineSegments(
  new THREE.EdgesGeometry(new THREE.BoxGeometry(1.002, 1.002, 1.002)),
  new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.4 })
);
highlight.visible = false;
scene.add(highlight);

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

// ---- Interaction ----
canvas.addEventListener('mousedown', (e) => {
  if (!controls.locked || !currentTarget) return;
  if (e.button === 0) {
    // Break
    world.setBlock(currentTarget.x, currentTarget.y, currentTarget.z, BLOCK.AIR);
  } else if (e.button === 2) {
    // Place against the hit face
    const px = currentTarget.x + currentTarget.nx;
    const py = currentTarget.y + currentTarget.ny;
    const pz = currentTarget.z + currentTarget.nz;
    const existing = world.getBlock(px, py, pz);
    const replaceable = existing === BLOCK.AIR || existing === BLOCK.WATER;
    if (replaceable && !player.intersectsVoxel(px, py, pz)) {
      world.setBlock(px, py, pz, hud.selectedBlock);
    }
  }
});

// Hotbar selection: number keys, scroll, fly toggle (double-tap space).
let lastSpace = 0;
window.addEventListener('keydown', (e) => {
  if (e.code >= 'Digit1' && e.code <= 'Digit8') {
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
const DAY_LENGTH = 140; // seconds for a full cycle
let timeOfDay = 0.28; // start mid-morning
const skyDay = new THREE.Color(0x87ceeb);
const skyNight = new THREE.Color(0x0b1022);
const skyDusk = new THREE.Color(0xff9966);
const tmpSky = new THREE.Color();

function updateSky(dt) {
  timeOfDay = (timeOfDay + dt / DAY_LENGTH) % 1;
  const angle = timeOfDay * Math.PI * 2;
  const elev = Math.sin(angle); // -1 (midnight) .. 1 (noon)

  // Sun orbit around the player.
  const px = player.position.x;
  const pz = player.position.z;
  sun.position.set(
    px + Math.cos(angle) * 80,
    py(elev),
    pz + Math.sin(angle) * 30 + 20
  );
  sun.target.position.set(px, 0, pz);

  const day = Math.max(0, elev);
  const dusk = Math.max(0, 1 - Math.abs(elev) * 3); // glow near horizon

  tmpSky.copy(skyNight).lerp(skyDay, day);
  tmpSky.lerp(skyDusk, dusk * 0.5);
  scene.background = tmpSky;
  scene.fog.color.copy(tmpSky);

  sun.intensity = 0.15 + day * 0.85;
  hemi.intensity = 0.2 + day * 0.5;
  ambient.intensity = 0.18 + day * 0.25;

  hud.setClock(elev > 0.05 ? '☀ day' : elev < -0.05 ? '☾ night' : '☼ dusk');
}
function py(elev) {
  return 40 + elev * 90;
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

function animate() {
  requestAnimationFrame(animate);
  let dt = clock.getDelta();
  if (dt > 0.1) dt = 0.1; // clamp after tab-out / hitches

  player.update(dt, world, controls);
  world.update(player.position);
  updateSky(dt);
  updateTarget();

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
window.__voxelcraft = { world, player, controls, scene, renderer, camera };
