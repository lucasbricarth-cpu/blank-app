import { HOTBAR, blocks, tileFor } from '../world/blocks.js';

// Hotbar with real texture thumbnails drawn from the atlas canvas,
// plus FPS / coordinates / clock readouts.
export class Hud {
  constructor(world) {
    this.selected = 0;
    this.hotbarEl = document.getElementById('hotbar');
    this.fpsEl = document.getElementById('fps');
    this.coordsEl = document.getElementById('coords');
    this.clockEl = document.getElementById('clock');
    this.slots = [];

    const atlas = world.atlasCanvas;
    const px = world.atlasTilePx;
    const tilesPerRow = world.atlasTiles;

    HOTBAR.forEach((type, i) => {
      const slot = document.createElement('div');
      slot.className = 'slot';

      const canvas = document.createElement('canvas');
      canvas.width = 32;
      canvas.height = 32;
      canvas.className = 'swatch';
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      const tile = tileFor(type, 'side');
      const sx = (tile % tilesPerRow) * px;
      const sy = Math.floor(tile / tilesPerRow) * px;
      // Atlas rows render upside-down on faces (flipY=false); flip to match.
      ctx.save();
      ctx.translate(0, 32);
      ctx.scale(1, -1);
      ctx.drawImage(atlas, sx, sy, px, px, 0, 0, 32, 32);
      ctx.restore();

      const num = document.createElement('span');
      num.className = 'num';
      num.textContent = String(i + 1);
      slot.title = blocks[type].name;
      slot.appendChild(canvas);
      slot.appendChild(num);
      this.hotbarEl.appendChild(slot);
      this.slots.push(slot);
    });

    this._refresh();
  }

  get selectedBlock() {
    return HOTBAR[this.selected];
  }

  select(i) {
    this.selected = ((i % HOTBAR.length) + HOTBAR.length) % HOTBAR.length;
    this._refresh();
  }

  scroll(delta) {
    this.select(this.selected + (delta > 0 ? 1 : -1));
  }

  _refresh() {
    this.slots.forEach((s, i) =>
      s.classList.toggle('selected', i === this.selected)
    );
  }

  setFps(fps) {
    this.fpsEl.textContent = `${fps} fps`;
  }

  setCoords(x, y, z) {
    this.coordsEl.textContent = `x:${Math.floor(x)} y:${Math.floor(
      y
    )} z:${Math.floor(z)}`;
  }

  setClock(label) {
    this.clockEl.textContent = label;
  }
}
