# 🟫 Voxelcraft

A browser-based, **playable Minecraft-style voxel sandbox** built from scratch
with [Three.js](https://threejs.org/) and [Vite](https://vitejs.dev/). Explore
an infinite procedurally-generated world with biomes, animals, caves and a full
day/night cycle — mine, build and swim, all running entirely in the browser
with no backend.

![stack](https://img.shields.io/badge/stack-Three.js%20%2B%20Vite-blue)

## Features

### World
- **Infinite procedural terrain** — chunked world generated with seeded Perlin
  noise (continents, hills, beaches, oceans).
- **5 biomes**: plains (flowers & tall grass), forest (dense oaks), desert
  (dunes & cacti), snowy (snow-covered ground & conifers) and ocean.
- **Cave systems** — winding "spaghetti" tunnels + noise caverns, with **coal
  and iron ore veins** and gravel pockets in the stone layer.
- **19 block types** with procedurally-drawn pixel textures (no image assets):
  grass, dirt, stone, sand, wood, planks, leaves, water, bedrock, snow, cactus,
  ores, gravel, flowers, tall grass and more.
- **Day/night cycle** with a visible sun & moon, stars at night, drifting
  Minecraft-style clouds and shifting sky/fog colours.
- **Animated water** with a scrolling wave texture and a lowered surface, plus
  underwater fog and tint when you dive.

### Animals
- **Pigs, sheep, cows and chickens** wander the world with walking-leg
  animations, ground snapping and simple obstacle-avoiding AI.

### Gameplay
- **First-person controls** with pointer-lock mouse look, gravity, AABB voxel
  collision, jumping, sprinting (with FOV kick), head-bob and a fly mode.
- **Swimming** — buoyancy, slow water movement, paddle up with Space.
- **Minecraft-style mining** — hold to dig with per-block hardness, staged
  crack overlay, block-coloured particle bursts and procedural sounds
  (WebAudio, no audio assets). Bedrock is unbreakable.
- **Building** — place blocks with right click (hold to repeat); tall grass and
  flowers are replaced just like in Minecraft.
- **Held block in hand** with swing animation and walk bobbing.
- **9-slot hotbar** with real texture thumbnails, selectable with number keys
  or the scroll wheel.
- **Auto-save** — your edits and world seed persist in the browser's
  `localStorage`. Hit **Novo Mundo** to reroll the seed.
- **Performance**: hidden-face culling, per-chunk meshing with a per-frame
  build budget, instanced clouds/particles, frustum culling and distance fog.

## Controls

| Input | Action |
| --- | --- |
| `W` `A` `S` `D` | Move |
| Mouse | Look around |
| `Space` | Jump / swim up (double-tap to toggle fly) |
| `Shift` | Sprint / descend while flying |
| Hold left click | Mine block |
| Right click | Place selected block (hold to repeat) |
| `1`–`9` / scroll | Select hotbar block |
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
index.html              # canvas + HUD markup (pt-BR overlay)
src/
  main.js               # entry: renderer, lights, day/night, mining, held item, loop
  style.css             # HUD / overlay styling
  world/
    blocks.js           # block registry (hardness, tiles, cross plants)
    noise.js            # seeded Perlin noise + fBm
    textures.js         # procedural atlas + water/crack textures (canvas)
    chunk.js            # chunk storage + meshing (cubes, water surface, crosses)
    world.js            # chunk manager, biomes, terrain/caves/ores, save/load
    clouds.js           # instanced drifting cloud layer
    sky.js              # sun, moon and star dome
  player/
    player.js           # physics: walk/sprint/jump/fly/swim, head-bob
    controls.js         # pointer-lock look + keyboard state
    raycast.js          # voxel DDA raycaster (block targeting)
  entities/
    mobs.js             # pigs/sheep/cows/chickens: wander AI + leg animation
  effects/
    particles.js        # instanced block-break particle bursts
    sound.js            # procedural WebAudio sfx (break/place/step/splash)
  ui/
    hud.js              # hotbar (atlas thumbnails), FPS, coords, clock
```

## Scope notes

This is a rich MVP voxel sandbox — it covers exploration, world generation,
building and ambience, not the full Minecraft feature set. Intentionally
**out of scope**: crafting/smelting, combat & hostile mobs, survival
inventory, redstone, multiplayer and dimensions. The architecture (block
registry + chunk meshing + world manager + entity manager) is structured so
these could be layered on later.
