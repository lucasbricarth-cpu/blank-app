// Block type registry. Each block has rendering + physics properties and a
// mapping from cube face -> texture tile index in the atlas (see textures.js).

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
};

// Tile indices into the texture atlas.
export const TILE = {
  GRASS_TOP: 0,
  GRASS_SIDE: 1,
  DIRT: 2,
  STONE: 3,
  SAND: 4,
  WOOD_TOP: 5,
  WOOD_SIDE: 6,
  LEAVES: 7,
  WATER: 8,
  BEDROCK: 9,
};

export const blocks = {
  [BLOCK.AIR]: { name: 'Air', solid: false, transparent: true, render: false },
  [BLOCK.GRASS]: {
    name: 'Grass',
    solid: true,
    transparent: false,
    tiles: { top: TILE.GRASS_TOP, bottom: TILE.DIRT, side: TILE.GRASS_SIDE },
    color: '#6aa84f',
  },
  [BLOCK.DIRT]: {
    name: 'Dirt',
    solid: true,
    transparent: false,
    tiles: { all: TILE.DIRT },
    color: '#8a5a3b',
  },
  [BLOCK.STONE]: {
    name: 'Stone',
    solid: true,
    transparent: false,
    tiles: { all: TILE.STONE },
    color: '#888888',
  },
  [BLOCK.SAND]: {
    name: 'Sand',
    solid: true,
    transparent: false,
    tiles: { all: TILE.SAND },
    color: '#ddd29a',
  },
  [BLOCK.WOOD]: {
    name: 'Wood',
    solid: true,
    transparent: false,
    tiles: { top: TILE.WOOD_TOP, bottom: TILE.WOOD_TOP, side: TILE.WOOD_SIDE },
    color: '#6e4f2e',
  },
  [BLOCK.LEAVES]: {
    name: 'Leaves',
    solid: true,
    transparent: true,
    tiles: { all: TILE.LEAVES },
    color: '#3c8c2e',
  },
  [BLOCK.WATER]: {
    name: 'Water',
    solid: false,
    transparent: true,
    fluid: true,
    tiles: { all: TILE.WATER },
    color: '#3a6ea5',
  },
  [BLOCK.BEDROCK]: {
    name: 'Bedrock',
    solid: true,
    transparent: false,
    tiles: { all: TILE.BEDROCK },
    color: '#3a3a3a',
  },
};

// Blocks available in the hotbar, in order.
export const HOTBAR = [
  BLOCK.GRASS,
  BLOCK.DIRT,
  BLOCK.STONE,
  BLOCK.SAND,
  BLOCK.WOOD,
  BLOCK.LEAVES,
  BLOCK.WATER,
  BLOCK.BEDROCK,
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
