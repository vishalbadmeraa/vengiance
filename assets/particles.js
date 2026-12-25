import { createPerlin } from '../core/noise.js';

const PERLIN = createPerlin(Math.random() * 99999);
const R = (mn, mx) => mn + Math.random() * (mx - mn);

const T = {
  fireflies: { s: [0.2, 0.8], z: [0.03, 0.08], l: [3, 8], c: [0.8, 1, 0.3], g: 0, w: 0.3 },
  dust: { s: [0.1, 0.4], z: [0.01, 0.04], l: [5, 15], c: [0.8, 0.75, 0.7], g: -0.1, w: 0.9 },
  leaves: { s: [0.3, 0.7], z: [0.05, 0.12], l: [4, 10], c: [0.3, 0.6, 0.15], g: 0.3, w: 0.7 },
  snow: { s: [0.2, 0.5], z: [0.02, 0.06], l: [6, 12], c: [1, 1, 1], g: 0.15, w: 0.5 },
  rain: { s: [4, 8], z: [0.01, 0.02], l: [1, 2.5], c: [0.6, 0.7, 1], g: 1, w: 0.2 },
  petals: { s: [0.15, 0.4], z: [0.04, 0.1], l: [5, 12], c: [1, 0.7, 0.8], g: 0.2, w: 0.8 },
  embers: { s: [0.5, 1.5], z: [0.02, 0.05], l: [2, 5], c: [1, 0.6, 0.1], g: -0.4, w: 0.2 },
  sparkles: { s: [1, 3], z: [0.01, 0.03], l: [0.3, 1.5], c: [1, 0.95, 0.7], g: 0, w: 0.1 },
  pollen: { s: [0.1, 0.3], z: [0.005, 0.015], l: [8, 20], c: [0.95, 0.9, 0.6], g: -0.05, w: 1 },
  smoke: { s: [0.3, 0.8], z: [0.05, 0.15], l: [3, 7], c: [0.4, 0.35, 0.3], g: -0.25, w: 0.4 }
};

export class ParticleSystem {
  constructor(params = {}) {
    this.count = params.count || 200;
    this.spawnRate = params.spawnRate || 10;
    this.lifetime = params.lifetime || 5;
    this.speed = params.speed || 1;
    this.size = params.size || 0.05;
    this.color = params.color || [1, 1, 1];
    this.gravity = params.gravity != null ? params.gravity : 0.3;
    this.turbulence = params.turbulence || 0.3;
    this.type = params.type || 'dust';
    this.tp = T[this.type] || T.dust;
    this.particles = [];
    this.emitterPos = null;
    this.emitterRate = 0;
    this.emitterAccum = 0;
    this.accum = 0;
    this.time = 0;
    for (let i = 0; i < Math.min(this.count, 50); i++) this._spawn();
  }

  _rc(base) {
    return [base[0] + R(-0.15, 0.15), base[1] + R(-0.15, 0.15), base[2] + R(-0.15, 0.15)];
  }

  _spawn(pos, vel) {
    const tp = this.tp;
    this.particles.push({
      position: pos || [R(-5, 5), R(-2, 5), R(-5, 5)],
      velocity: vel || [R(-1, 1) * tp.s[0], R(-1, 1) * tp.s[0], R(-1, 1) * tp.s[0]],
      color: this._rc(tp.c),
      size: R(tp.z[0], tp.z[1]),
      alpha: 1, age: 0, lifetime: R(tp.l[0], tp.l[1]),
      rotation: R(0, Math.PI * 2), rotSpeed: R(-3, 3)
    });
  }

  update(dt, wind = [0, 0, 0], sb = null) {
    this.time += dt;
    this.accum += dt * this.spawnRate;
    while (this.accum >= 1) { this._spawn(); this.accum--; }
    if (this.emitterPos && this.emitterRate > 0) {
      this.emitterAccum += dt * this.emitterRate;
      while (this.emitterAccum >= 1) { this._spawn(this.emitterPos, [R(-0.5, 0.5), R(-0.5, 0.5), R(-0.5, 0.5)]); this.emitterAccum--; }
    }
    const g = this.tp.g != null ? this.tp.g : this.gravity;
    const w = this.tp.w != null ? this.tp.w : 0.5;
    const t = this.turbulence;
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      const n = PERLIN.noise(p.position[0] * 0.3 + this.time * 0.2, p.position[1] * 0.3, p.position[2] * 0.3 + this.time * 0.1);
      const n2 = PERLIN.noise(p.position[2] * 0.3 + this.time * 0.15, p.position[0] * 0.3, this.time * 0.1);
      if (this.type === 'fireflies') {
        p.velocity[0] += (n - 0.5) * t * dt * 3;
        p.velocity[1] += (n2 - 0.5) * t * dt * 2;
        p.velocity[2] += (n - 0.5) * t * dt * 3;
        const ms = R(0.3, 0.8);
        for (let a = 0; a < 3; a++) p.velocity[a] = Math.max(-ms, Math.min(ms, p.velocity[a]));
      } else if (this.type === 'leaves' || this.type === 'petals') {
        p.rotation += p.rotSpeed * dt;
        p.velocity[0] += wind[0] * w * dt + (n - 0.5) * t * dt;
        p.velocity[1] -= g * dt * 0.3;
        p.velocity[2] += wind[2] * w * dt + (n2 - 0.5) * t * dt;
      } else if (this.type === 'snow') {
        p.velocity[0] += wind[0] * w * dt * 0.3 + (n - 0.5) * t * dt * 0.5;
        p.velocity[1] -= g * dt * 0.4;
        p.velocity[2] += wind[2] * w * dt * 0.3 + (n2 - 0.5) * t * dt * 0.5;
      } else if (this.type === 'rain') {
        p.velocity[0] += wind[0] * w * dt;
        p.velocity[1] -= g * dt * 2;
        p.velocity[2] += wind[2] * w * dt;
      } else if (this.type === 'embers') {
        p.velocity[1] += g * dt * 0.5;
        p.velocity[0] += (n - 0.5) * t * dt * 2;
        p.velocity[2] += (n2 - 0.5) * t * dt * 2;
        const f = p.age / p.lifetime;
        p.color = [1 - f * 0.6, 0.6 - f * 0.4, 0.1 - f * 0.1];
        for (let a = 0; a < 3; a++) p.color[a] = Math.max(0, p.color[a]);
        p.size *= 1 + dt * 0.3;
      } else if (this.type === 'smoke') {
        p.velocity[1] += g * dt * 0.3;
        p.velocity[0] += (n - 0.5) * t * dt * 1.5;
        p.velocity[2] += (n2 - 0.5) * t * dt * 1.5;
        p.size *= 1 + dt * 0.2;
        const f = p.age / p.lifetime;
        p.alpha = 1 - f;
        p.color = [0.4 + f * 0.1, 0.35 + f * 0.05, 0.3 + f * 0.05];
      } else if (this.type === 'sparkles') {
        for (let a = 0; a < 3; a++) p.velocity[a] *= 0.97;
        p.alpha = 1 - p.age / p.lifetime;
        p.size *= 0.99;
      } else if (this.type === 'pollen') {
        p.velocity[0] += wind[0] * w * dt * 0.8 + (n - 0.5) * t * dt * 0.3;
        p.velocity[1] += (n2 - 0.5) * t * dt * 0.2;
        p.velocity[2] += wind[2] * w * dt * 0.8 + (n - 0.5) * t * dt * 0.3;
      } else {
        p.velocity[0] += wind[0] * w * dt + (n - 0.5) * t * dt;
        p.velocity[1] -= g * dt + (n2 - 0.5) * t * dt * 0.5;
        p.velocity[2] += wind[2] * w * dt + (n - 0.5) * t * dt;
      }
      for (let a = 0; a < 3; a++) p.position[a] += p.velocity[a] * dt;
      if (sb && this.type === 'snow' && p.position[1] < sb[1][1]) {
        p.position[1] = sb[1][1]; p.velocity[0] *= 0.5; p.velocity[2] *= 0.5; p.velocity[1] = 0;
      }
      if (sb && (this.type === 'rain' || this.type === 'snow') && p.position[1] < (sb[1] ? sb[1][1] : -5)) {
        p.position[1] = (sb[0] ? sb[0][1] : 8) + R(0, 2);
        p.position[0] = R(sb[0][0], sb[1][0]);
        p.position[2] = R(sb[0][2], sb[1][2]);
        p.age = 0;
      }
      if ((this.type === 'smoke' || this.type === 'embers') && (p.size > 0.3 || p.age >= p.lifetime)) { this.particles.splice(i, 1); continue; }
      if (p.age >= p.lifetime) { this.particles.splice(i, 1); if (this.type !== 'sparkles') this._spawn(); }
    }
  }

  getParticles() {
    const out = [];
    for (const p of this.particles) {
      let a = p.alpha;
      if (this.type === 'fireflies') a = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(p.age * 3 + p.position[0] * 2));
      else if (this.type === 'sparkles') a = Math.max(0, 1 - p.age / p.lifetime);
      else { const fi = Math.min(1, p.age / 0.5); const fo = Math.max(0, 1 - (p.age - p.lifetime + 1)); a *= Math.min(fi, fo); }
      out.push({ position: p.position, color: p.color, size: p.size, alpha: a, velocity: p.velocity, rotation: p.rotation || 0 });
    }
    return out;
  }

  emit(position, count = 1, velocity = null) {
    const v = velocity || [R(-1, 1), R(-1, 1), R(-1, 1)];
    for (let i = 0; i < count; i++) this._spawn(position, v);
  }

  setEmitter(position, rate) {
    this.emitterPos = position;
    this.emitterRate = rate;
  }
}

export function particleSDF(particles, pos, maxDist = 0.5) {
  let minDist = Infinity;
  const px = pos[0], py = pos[1], pz = pos[2];
  const md2 = maxDist * maxDist;
  for (let i = 0; i < particles.length; i++) {
    const q = particles[i];
    const d2 = (q.position[0] - px) ** 2 + (q.position[1] - py) ** 2 + (q.position[2] - pz) ** 2;
    if (d2 > md2) continue;
    const d = Math.sqrt(d2) - q.size;
    if (d < minDist) minDist = d;
  }
  return minDist === Infinity ? maxDist : minDist;
}
