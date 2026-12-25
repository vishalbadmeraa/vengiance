import { createPerlin } from '../core/noise.js';

export class WindSimulation {
  constructor(params = {}) {
    this.strength = params.strength ?? 0.8;
    this.direction = params.direction ?? 0;
    this.turbulence = params.turbulence ?? 0.4;
    this.gustiness = params.gustiness ?? 0.3;
    this.time = 0;
    this.gustCurrent = 0;
    this.noise = createPerlin(Math.random() * 2147483647);
    this._seed = Math.random() * 100;
  }

  update(dt) {
    this.time += dt;
    const g = this.noise.fbm(this.time * 0.25 + this._seed, 0, 0, 2);
    this.gustCurrent += ((g + 1) * 0.5 - this.gustCurrent) * (1 - Math.exp(-dt * 1.5));
  }

  getDisplacement(position, height, phase) {
    if (this.strength === 0) return [0, 0, 0];
    const h2 = height * height;
    const wave = Math.sin(this.time * Math.PI + position[0] * 0.4 + position[2] * 0.3 + phase);
    const turb = this.noise.fbm(position[0] * 0.6, this.time * 3.5 + this._seed, position[2] * 0.6, 2) * this.turbulence;
    const gust = this.gustCurrent * this.gustiness;
    const amp = h2 * (this.strength + gust);
    const dir = this.direction + Math.sin(this.time * 0.05 + this._seed) * 0.15;
    const sx = wave + turb;
    const dx = Math.cos(dir) * sx * amp;
    const dz = Math.sin(dir) * sx * amp;
    const dy = this.noise.fbm(position[0] * 0.7, this.time * 4.5, position[2] * 0.7, 2) * this.turbulence * 0.2 * amp;
    return [dx, dy, dz];
  }

  getStrength() {
    return this.strength + this.gustCurrent * this.gustiness;
  }
}

export function windBend(height, windStrength, time, phase) {
  return Math.sin(time * Math.PI + phase) * windStrength * height * height;
}
