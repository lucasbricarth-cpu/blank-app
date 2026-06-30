# 🟫 Voxelcraft

A browser-based, **playable Minecraft-style voxel sandbox** built from scratch
with [Three.js](https://threejs.org/) and [Vite](https://vitejs.dev/). Walk
around an infinite, procedurally-generated world, mine and place blocks, watch
the sun rise and set — all running entirely in the browser with no backend.

![stack](https://img.shields.io/badge/stack-Three.js%20%2B%20Vite-blue)

## Features

- **Infinite procedural terrain** — chunked world generated with seeded Perlin
  noise (continents, hills, beaches, oceans, caves).
- **9 block types** with procedurally-drawn textures: grass, dirt, stone, sand,
  wood, leaves, water, bedrock (and air).
- **First-person controls** with pointer-lock mouse look, gravity, AABB voxel
  collision, jumping, sprinting and a fly mode.
- **Mine & build** — break and place blocks with a precise voxel raycaster and a
  block highlight outline.
- **8-slot hotbar** selectable with number keys or the scroll wheel.
- **Trees & caves** carved into the landscape during generation.
- **Day/night cycle** with a moving sun, shifting sky colour and lighting.
- **Auto-save** — your edits and world seed persist in the browser's
  `localStorage`. Hit **New World** to reroll the seed.
- **Performance**: hidden-face culling, per-chunk meshing with a per-frame build
  budget, frustum culling and distance fog.

## Controls

| Input | Action |
| --- | --- |
| `W` `A` `S` `D` | Move |
| Mouse | Look around |
| `Space` | Jump (double-tap to toggle fly) |
| `Shift` | Sprint / descend while flying |
| Left click | Break block |
| Right click | Place selected block |
| `1`–`8` / scroll | Select hotbar block |
| `Esc` | Release mouse |

Click the screen to capture the mouse and start playing.

## Run it locally

Requires Node.js 18+.

```bash
npm install
npm run dev      # http://localhost:5173
```

Production build:

```bash
npm run build    # outputs to dist/
npm run preview  # serve the build at http://localhost:4173
```

## Project structure

```
index.html              # canvas + HUD markup
src/
  main.js               # entry: renderer, scene, lights, day/night, game loop
  style.css             # HUD / overlay styling
  world/
    blocks.js           # block & tile registry
    noise.js            # seeded Perlin noise + fBm
    textures.js         # procedural texture atlas (canvas)
    chunk.js            # chunk storage + hidden-face meshing
    world.js            # chunk manager, terrain gen, save/load
  player/
    player.js           # physics, collision, movement
    controls.js         # pointer-lock look + keyboard state
    raycast.js          # voxel DDA raycaster (block targeting)
  ui/
    hud.js              # hotbar, FPS, coords, clock
```

## Scope notes

This is an MVP voxel sandbox — it covers movement, world generation and
building, not the full Minecraft feature set. Intentionally **out of scope**:
crafting/smelting, mobs & combat, inventory management, redstone, multiplayer
and dimensions. The architecture (block registry + chunk meshing + world
manager) is structured so these could be layered on later.
