// Block type registry. Each block has rendering + physics properties and a
// mapping from cube face -> texture tile index in the atlas (see textures.js).
//
// NOTE: existing ids (0-8) must never be renumbered — saved worlds store them.

export const BLOCK = {
  AIR: 0,
  GRASS: 1,
  DIRT: 2,
  STONE: 3,
  SAND: 4,
  WOOD: 5,
  LEAVES: 6,
  WATER: 7,
  BEDROCK: 8,
  PLANKS: 9,
  SNOW_GRASS: 10,
  SNOW: 11,
  CACTUS: 12,
  COAL_ORE: 13,
  IRON_ORE: 14,
  GRAVEL: 15,
  FLOWER_RED: 16,
  FLOWER_YELLOW: 17,
  TALL_GRASS: 18,
};

// Tile indices into the 8x8 texture atlas.
export const TILE = {
  GRASS_TOP: 0,
  GRASS_SIDE: 1,
  DIRT: 2,
  STONE: 3,
  SAND: 4,
  WOOD_TOP: 5,
  WOOD_SIDE: 6,
  LEAVES: 7,
  BEDROCK: 8,
  SNOW: 9,
  SNOW_SIDE: 10,
  PLANKS: 11,
  CACTUS_SIDE: 12,
  CACTUS_TOP: 13,
  COAL_ORE: 14,
  IRON_ORE: 15,
  GRAVEL: 16,
  FLOWER_RED: 17,
  FLOWER_YELLOW: 18,
  TALL_GRASS: 19,
};

// hardness = seconds of mining to break (Infinity = unbreakable).
export const blocks = {
  [BLOCK.AIR]: { name: 'Air', solid: false, transparent: true, render: false },
  [BLOCK.GRASS]: {
    name: 'Grass',
    solid: true,
    transparent: false,
    hardness: 0.55,
    tiles: { top: TILE.GRASS_TOP, bottom: TILE.DIRT, side: TILE.GRASS_SIDE },
    color: '#6aa84f',
  },
  [BLOCK.DIRT]: {
    name: 'Dirt',
    solid: true,
    transparent: false,
    hardness: 0.5,
    tiles: { all: TILE.DIRT },
    color: '#8a5a3b',
  },
  [BLOCK.STONE]: {
    name: 'Stone',
    solid: true,
    transparent: false,
    hardness: 1.6,
    tiles: { all: TILE.STONE },
    color: '#888888',
  },
  [BLOCK.SAND]: {
    name: 'Sand',
    solid: true,
    transparent: false,
    hardness: 0.45,
    tiles: { all: TILE.SAND },
    color: '#ddd29a',
  },
  [BLOCK.WOOD]: {
    name: 'Wood',
    solid: true,
    transparent: false,
    hardness: 0.9,
    tiles: { top: TILE.WOOD_TOP, bottom: TILE.WOOD_TOP, side: TILE.WOOD_SIDE },
    color: '#6e4f2e',
  },
  [BLOCK.LEAVES]: {
    name: 'Leaves',
    solid: true,
    transparent: true,
    hardness: 0.25,
    tiles: { all: TILE.LEAVES },
    color: '#3c8c2e',
  },
  [BLOCK.WATER]: {
    name: 'Water',
    solid: false,
    transparent: true,
    fluid: true,
    tiles: { all: TILE.STONE }, // unused: water has its own texture
    color: '#3a6ea5',
  },
  [BLOCK.BEDROCK]: {
    name: 'Bedrock',
    solid: true,
    transparent: false,
    hardness: Infinity,
    tiles: { all: TILE.BEDROCK },
    color: '#3a3a3a',
  },
  [BLOCK.PLANKS]: {
    name: 'Planks',
    solid: true,
    transparent: false,
    hardness: 0.9,
    tiles: { all: TILE.PLANKS },
    color: '#a3824c',
  },
  [BLOCK.SNOW_GRASS]: {
    name: 'Snowy Grass',
    solid: true,
    transparent: false,
    hardness: 0.55,
    tiles: { top: TILE.SNOW, bottom: TILE.DIRT, side: TILE.SNOW_SIDE },
    color: '#e8eef2',
  },
  [BLOCK.SNOW]: {
    name: 'Snow',
    solid: true,
    transparent: false,
    hardness: 0.3,
    tiles: { all: TILE.SNOW },
    color: '#f2f6f9',
  },
  [BLOCK.CACTUS]: {
    name: 'Cactus',
    solid: true,
    transparent: false,
    hardness: 0.45,
    tiles: { top: TILE.CACTUS_TOP, bottom: TILE.CACTUS_TOP, side: TILE.CACTUS_SIDE },
    color: '#2e7a33',
  },
  [BLOCK.COAL_ORE]: {
    name: 'Coal Ore',
    solid: true,
    transparent: false,
    hardness: 1.9,
    tiles: { all: TILE.COAL_ORE },
    color: '#5a5a5a',
  },
  [BLOCK.IRON_ORE]: {
    name: 'Iron Ore',
    solid: true,
    transparent: false,
    hardness: 2.2,
    tiles: { all: TILE.IRON_ORE },
    color: '#9a8570',
  },
  [BLOCK.GRAVEL]: {
    name: 'Gravel',
    solid: true,
    transparent: false,
    hardness: 0.5,
    tiles: { all: TILE.GRAVEL },
    color: '#7d7469',
  },
  [BLOCK.FLOWER_RED]: {
    name: 'Poppy',
    solid: false,
    transparent: true,
    cross: true,
    replaceable: true,
    hardness: 0.05,
    tiles: { all: TILE.FLOWER_RED },
    color: '#c33b2f',
  },
  [BLOCK.FLOWER_YELLOW]: {
    name: 'Dandelion',
    solid: false,
    transparent: true,
    cross: true,
    replaceable: true,
    hardness: 0.05,
    tiles: { all: TILE.FLOWER_YELLOW },
    color: '#e5c11f',
  },
  [BLOCK.TALL_GRASS]: {
    name: 'Tall Grass',
    solid: false,
    transparent: true,
    cross: true,
    replaceable: true,
    hardness: 0.05,
    tiles: { all: TILE.TALL_GRASS },
    color: '#5e9c3f',
  },
};

// Blocks available in the hotbar, in order (keys 1-9).
export const HOTBAR = [
  BLOCK.GRASS,
  BLOCK.DIRT,
  BLOCK.STONE,
  BLOCK.SAND,
  BLOCK.WOOD,
  BLOCK.PLANKS,
  BLOCK.LEAVES,
  BLOCK.SNOW,
  BLOCK.CACTUS,
];

export function tileFor(type, faceName) {
  const t = blocks[type].tiles;
  if (t.all !== undefined) return t.all;
  if (faceName === 'top') return t.top;
  if (faceName === 'bottom') return t.bottom;
  return t.side;
}

export function isSolid(type) {
  const b = blocks[type];
  return !!(b && b.solid);
}

export function isTransparent(type) {
  const b = blocks[type];
  return b ? b.transparent : true;
}

export function isFluid(type) {
  const b = blocks[type];
  return !!(b && b.fluid);
}

export function isCross(type) {
  const b = blocks[type];
  return !!(b && b.cross);
}

export function isReplaceable(type) {
  if (type === BLOCK.AIR || type === BLOCK.WATER) return true;
  const b = blocks[type];
  return !!(b && b.replaceable);
}

export function hardnessOf(type) {
  const b = blocks[type];
  return b && b.hardness !== undefined ? b.hardness : 1;
}
