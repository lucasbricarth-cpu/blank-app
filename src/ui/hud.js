import { HOTBAR, blocks } from '../world/blocks.js';

// Builds the hotbar DOM and exposes selection state.
export class Hud {
  constructor() {
    this.selected = 0;
    this.hotbarEl = document.getElementById('hotbar');
    this.fpsEl = document.getElementById('fps');
    this.coordsEl = document.getElementById('coords');
    this.clockEl = document.getElementById('clock');
    this.slots = [];

    HOTBAR.forEach((type, i) => {
      const slot = document.createElement('div');
      slot.className = 'slot';
      const swatch = document.createElement('div');
      swatch.className = 'swatch';
      swatch.style.background = blocks[type].color || '#999';
      const num = document.createElement('span');
      num.className = 'num';
      num.textContent = String(i + 1);
      slot.title = blocks[type].name;
      slot.appendChild(swatch);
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
