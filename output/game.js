export {};

export const GAME_ENGINE_VERSION = '1.0.0';

export class GameLoop {
  constructor(callback, fps = 60) {
    this.callback = callback;
    this.fps = fps;
    this.running = false;
    this._lastTime = 0;
    this._timerId = null;
  }

  start() {
    if (this.running) return;
    this.running = true;
    this._lastTime = performance.now();
    const step = 1000 / this.fps;
    const loop = () => {
      if (!this.running) return;
      const now = performance.now();
      const dt = (now - this._lastTime) / 1000;
      this._lastTime = now;
      if (this.callback) this.callback(dt);
      this._timerId = setTimeout(loop, Math.max(0, step - (performance.now() - now)));
    };
    loop();
  }

  stop() {
    this.running = false;
    if (this._timerId) {
      clearTimeout(this._timerId);
      this._timerId = null;
    }
  }

  setFps(fps) {
    this.fps = fps;
  }
}

export class InputManager {
  constructor() {
    this.keys = new Set();
    this.keysJustPressed = new Set();
    this.keysJustReleased = new Set();
    this.mouse = { x: 0, y: 0, dx: 0, dy: 0, buttons: new Set() };
    this._boundKeyDown = this._onKeyDown.bind(this);
    this._boundKeyUp = this._onKeyUp.bind(this);
    this._boundMouseMove = this._onMouseMove.bind(this);
    this._boundMouseDown = this._onMouseDown.bind(this);
    this._boundMouseUp = this._onMouseUp.bind(this);
  }

  attach() {
    if (typeof window === 'undefined') return;
    window.addEventListener('keydown', this._boundKeyDown);
    window.addEventListener('keyup', this._boundKeyUp);
    window.addEventListener('mousemove', this._boundMouseMove);
    window.addEventListener('mousedown', this._boundMouseDown);
    window.addEventListener('mouseup', this._boundMouseUp);
  }

  detach() {
    if (typeof window === 'undefined') return;
    window.removeEventListener('keydown', this._boundKeyDown);
    window.removeEventListener('keyup', this._boundKeyUp);
    window.removeEventListener('mousemove', this._boundMouseMove);
    window.removeEventListener('mousedown', this._boundMouseDown);
    window.removeEventListener('mouseup', this._boundMouseUp);
  }

  _onKeyDown(e) {
    if (!this.keys.has(e.code)) this.keysJustPressed.add(e.code);
    this.keys.add(e.code);
  }

  _onKeyUp(e) {
    this.keys.delete(e.code);
    this.keysJustReleased.add(e.code);
  }

  _onMouseMove(e) {
    this.mouse.dx = e.movementX || 0;
    this.mouse.dy = e.movementY || 0;
    this.mouse.x = e.clientX;
    this.mouse.y = e.clientY;
  }

  _onMouseDown(e) {
    this.mouse.buttons.add(e.button);
  }

  _onMouseUp(e) {
    this.mouse.buttons.delete(e.button);
  }

  isKeyDown(code) {
    return this.keys.has(code);
  }

  isKeyPressed(code) {
    return this.keysJustPressed.has(code);
  }

  isKeyReleased(code) {
    return this.keysJustReleased.has(code);
  }

  isMouseDown(button = 0) {
    return this.mouse.buttons.has(button);
  }

  endFrame() {
    this.keysJustPressed.clear();
    this.keysJustReleased.clear();
    this.mouse.dx = 0;
    this.mouse.dy = 0;
  }
}
