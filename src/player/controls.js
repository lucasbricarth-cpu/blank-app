// First-person look + keyboard state via the Pointer Lock API.

const PITCH_LIMIT = Math.PI / 2 - 0.01;

export class Controls {
  constructor(camera, domElement, overlay) {
    this.camera = camera;
    this.dom = domElement;
    this.overlay = overlay;
    this.yaw = 0;
    this.pitch = 0;
    this.sensitivity = 0.0022;
    this.locked = false;
    this.keys = Object.create(null);

    camera.rotation.order = 'YXZ';

    this._onMouseMove = this._onMouseMove.bind(this);
    this._onKeyDown = this._onKeyDown.bind(this);
    this._onKeyUp = this._onKeyUp.bind(this);
    this._onLockChange = this._onLockChange.bind(this);

    document.addEventListener('mousemove', this._onMouseMove);
    document.addEventListener('keydown', this._onKeyDown);
    document.addEventListener('keyup', this._onKeyUp);
    document.addEventListener('pointerlockchange', this._onLockChange);

    overlay.addEventListener('click', () => this.lock());
    domElement.addEventListener('click', () => {
      if (!this.locked) this.lock();
    });
    domElement.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  lock() {
    this.dom.requestPointerLock();
  }

  _onLockChange() {
    this.locked = document.pointerLockElement === this.dom;
    this.overlay.style.display = this.locked ? 'none' : 'flex';
    if (!this.locked) this.keys = Object.create(null); // drop stuck keys
  }

  _onMouseMove(e) {
    if (!this.locked) return;
    this.yaw -= e.movementX * this.sensitivity;
    this.pitch -= e.movementY * this.sensitivity;
    if (this.pitch > PITCH_LIMIT) this.pitch = PITCH_LIMIT;
    if (this.pitch < -PITCH_LIMIT) this.pitch = -PITCH_LIMIT;
    this.camera.rotation.x = this.pitch;
    this.camera.rotation.y = this.yaw;
  }

  _onKeyDown(e) {
    this.keys[e.code] = true;
    // Stop the page from scrolling on space, etc., while playing.
    if (this.locked && (e.code === 'Space' || e.code.startsWith('Arrow'))) {
      e.preventDefault();
    }
  }

  _onKeyUp(e) {
    this.keys[e.code] = false;
  }

  dispose() {
    document.removeEventListener('mousemove', this._onMouseMove);
    document.removeEventListener('keydown', this._onKeyDown);
    document.removeEventListener('keyup', this._onKeyUp);
    document.removeEventListener('pointerlockchange', this._onLockChange);
  }
}
