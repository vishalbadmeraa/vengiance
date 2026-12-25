// Particle Editor — VENGIANCE Panel
// Auto-generated dual-format: Node.js generateXxxJS + browser IIFE

function generateParticleEditorJS() {
  return `
/* ==========================================================================
   VENGIANCE Particle Editor — v1.0
   Full-featured particle system editor with real-time preview, timeline
   keyframing, LOD scaling, preset management, and JSON export.
   Pure vanilla JS, Canvas 2D rendering, dark theme.
   ========================================================================== */

window.VENGIANCE = window.VENGIANCE || {};
window.VENGIANCE.EventBus = window.VENGIANCE.EventBus || {
  _listeners: {},
  on(event, cb) { if (!this._listeners[event]) this._listeners[event] = []; this._listeners[event].push(cb); return this; },
  off(event, cb) { if (!this._listeners[event]) return; this._listeners[event] = this._listeners[event].filter(l => l !== cb); return this; },
  emit(event, data) { if (!this._listeners[event]) return; this._listeners[event].forEach(cb => cb(data)); return this; }
};

class VENGIANCE_ParticleEditor {
  constructor() {
    this.container = null;
    this.canvas = null;
    this.ctx = null;
    this.particles = [];
    this.playing = false;
    this.time = 0;
    this.dt = 1 / 60;
    this.animId = null;
    this.lod = 1;
    this.maxParticles = 5000;
    this.emitterPos = { x: 400, y: 300 };

    // Default config
    this.config = {
      emission: { rate: 100, burstCount: 20, startTime: 0, endTime: 9999 },
      lifetime: { min: 0.5, max: 2.0 },
      speed: { min: 50, max: 150 },
      size: { start: 8, end: 2, random: 0 },
      color: [
        { pos: 0, r: 255, g: 100, b: 50 },
        { pos: 0.33, r: 255, g: 200, b: 50 },
        { pos: 0.66, r: 255, g: 100, b: 100 },
        { pos: 1, r: 80, g: 20, b: 20 },
      ],
      alpha: [{ pos: 0, v: 1 }, { pos: 0.7, v: 0.8 }, { pos: 1, v: 0 }],
      emitterShape: 'point',
      shapeParams: { radius: 50, width: 100, height: 100, arc: Math.PI * 2, innerRadius: 0 },
      physics: {
        gravity: { x: 0, y: 98 },
        wind: { x: 0, y: 0, strength: 0 },
        drag: 0.02,
        turbulence: { strength: 0, freq: 1 },
        brownian: 0,
        vortex: { strength: 0, radius: 100 },
      },
      forces: {
        attractor: { x: 400, y: 300, strength: 0 },
        repeller: { x: 400, y: 300, strength: 0 },
        pathFollow: { enabled: false, path: [], strength: 0 },
      },
      rotation: {
        angularVelocity: { min: 0, max: 0 },
        dynamicRotation: false,
      },
      render: {
        mode: 'sprite',
        texture: 'circle',
        trailLength: 10,
        glowSize: 2,
        streakLength: 5,
      },
      blendMode: 'additive',
    };

    this.presets = {
      fire: {
        emission: { rate: 200, burstCount: 30, startTime: 0, endTime: 9999 },
        lifetime: { min: 0.3, max: 1.2 }, speed: { min: 30, max: 80 },
        size: { start: 16, end: 4, random: 0.3 },
        color: [{ pos: 0, r: 255, g: 255, b: 200 }, { pos: 0.25, r: 255, g: 200, b: 50 }, { pos: 0.6, r: 255, g: 80, b: 20 }, { pos: 1, r: 100, g: 20, b: 10 }],
        alpha: [{ pos: 0, v: 1 }, { pos: 0.5, v: 0.9 }, { pos: 1, v: 0 }],
        emitterShape: 'cone', shapeParams: { radius: 10, width: 20, height: 20, arc: 0.8, innerRadius: 0 },
        physics: { gravity: { x: 0, y: -20 }, wind: { x: 5, y: 0, strength: 0.3 }, drag: 0.01, turbulence: { strength: 10, freq: 2 }, brownian: 0.5, vortex: { strength: 0, radius: 100 } },
        forces: { attractor: { x: 400, y: 300, strength: 0 }, repeller: { x: 400, y: 300, strength: 0 }, pathFollow: { enabled: false, path: [], strength: 0 } },
        rotation: { angularVelocity: { min: -1, max: 1 }, dynamicRotation: false },
        render: { mode: 'sprite', texture: 'circle', trailLength: 5, glowSize: 1.5, streakLength: 3 },
      },
      smoke: {
        emission: { rate: 30, burstCount: 10, startTime: 0, endTime: 9999 },
        lifetime: { min: 2, max: 4 }, speed: { min: 10, max: 30 },
        size: { start: 20, end: 60, random: 0.5 },
        color: [{ pos: 0, r: 150, g: 150, b: 150 }, { pos: 0.5, r: 100, g: 100, b: 100 }, { pos: 1, r: 50, g: 50, b: 50 }],
        alpha: [{ pos: 0, v: 0.6 }, { pos: 0.3, v: 0.5 }, { pos: 1, v: 0 }],
        emitterShape: 'circle', shapeParams: { radius: 30, width: 60, height: 60, arc: Math.PI * 2, innerRadius: 0 },
        physics: { gravity: { x: 0, y: -15 }, wind: { x: 3, y: 0, strength: 0.5 }, drag: 0.05, turbulence: { strength: 20, freq: 0.5 }, brownian: 2, vortex: { strength: 0, radius: 100 } },
        forces: { attractor: { x: 400, y: 300, strength: 0 }, repeller: { x: 400, y: 300, strength: 0 }, pathFollow: { enabled: false, path: [], strength: 0 } },
        rotation: { angularVelocity: { min: -0.3, max: 0.3 }, dynamicRotation: false },
        render: { mode: 'sprite', texture: 'circle', trailLength: 3, glowSize: 1, streakLength: 0 },
      },
      sparks: {
        emission: { rate: 150, burstCount: 50, startTime: 0, endTime: 2 },
        lifetime: { min: 0.2, max: 0.8 }, speed: { min: 200, max: 400 },
        size: { start: 4, end: 1, random: 0.2 },
        color: [{ pos: 0, r: 255, g: 255, b: 200 }, { pos: 0.5, r: 255, g: 150, b: 50 }, { pos: 1, r: 200, g: 50, b: 20 }],
        alpha: [{ pos: 0, v: 1 }, { pos: 1, v: 0 }],
        emitterShape: 'sphere', shapeParams: { radius: 5, width: 10, height: 10, arc: Math.PI * 2, innerRadius: 0 },
        physics: { gravity: { x: 0, y: 50 }, wind: { x: 0, y: 0, strength: 0 }, drag: 0.001, turbulence: { strength: 5, freq: 3 }, brownian: 0.1, vortex: { strength: 0, radius: 100 } },
        forces: { attractor: { x: 400, y: 300, strength: 0 }, repeller: { x: 400, y: 300, strength: 0 }, pathFollow: { enabled: false, path: [], strength: 0 } },
        rotation: { angularVelocity: { min: -5, max: 5 }, dynamicRotation: false },
        render: { mode: 'spark', texture: 'circle', trailLength: 0, glowSize: 3, streakLength: 4 },
      },
      rain: {
        emission: { rate: 500, burstCount: 100, startTime: 0, endTime: 9999 },
        lifetime: { min: 1.5, max: 3 }, speed: { min: 400, max: 600 },
        size: { start: 2, end: 1, random: 0.1 },
        color: [{ pos: 0, r: 180, g: 200, b: 255 }, { pos: 1, r: 150, g: 180, b: 255 }],
        alpha: [{ pos: 0, v: 0.8 }, { pos: 1, v: 0.3 }],
        emitterShape: 'box', shapeParams: { radius: 50, width: 800, height: 10, arc: Math.PI * 2, innerRadius: 0 },
        physics: { gravity: { x: 0, y: 300 }, wind: { x: 20, y: 0, strength: 0.8 }, drag: 0.001, turbulence: { strength: 3, freq: 0.5 }, brownian: 0, vortex: { strength: 0, radius: 100 } },
        forces: { attractor: { x: 400, y: 300, strength: 0 }, repeller: { x: 400, y: 300, strength: 0 }, pathFollow: { enabled: false, path: [], strength: 0 } },
        rotation: { angularVelocity: { min: 0, max: 0 }, dynamicRotation: true },
        render: { mode: 'streak', texture: 'line', trailLength: 0, glowSize: 0, streakLength: 8 },
      },
      snow: {
        emission: { rate: 80, burstCount: 30, startTime: 0, endTime: 9999 },
        lifetime: { min: 4, max: 8 }, speed: { min: 20, max: 60 },
        size: { start: 6, end: 4, random: 0.4 },
        color: [{ pos: 0, r: 255, g: 255, b: 255 }, { pos: 1, r: 220, g: 230, b: 255 }],
        alpha: [{ pos: 0, v: 1 }, { pos: 0.8, v: 0.9 }, { pos: 1, v: 0.4 }],
        emitterShape: 'box', shapeParams: { radius: 50, width: 800, height: 10, arc: Math.PI * 2, innerRadius: 0 },
        physics: { gravity: { x: 0, y: 15 }, wind: { x: 10, y: 0, strength: 0.6 }, drag: 0.1, turbulence: { strength: 30, freq: 0.3 }, brownian: 3, vortex: { strength: 5, radius: 200 } },
        forces: { attractor: { x: 400, y: 300, strength: 0 }, repeller: { x: 400, y: 300, strength: 0 }, pathFollow: { enabled: false, path: [], strength: 0 } },
        rotation: { angularVelocity: { min: -0.5, max: 0.5 }, dynamicRotation: false },
        render: { mode: 'sprite', texture: 'circle', trailLength: 0, glowSize: 1.5, streakLength: 0 },
      },
      fountain: {
        emission: { rate: 300, burstCount: 20, startTime: 0, endTime: 9999 },
        lifetime: { min: 1, max: 2.5 }, speed: { min: 150, max: 300 },
        size: { start: 6, end: 2, random: 0.2 },
        color: [{ pos: 0, r: 200, g: 230, b: 255 }, { pos: 0.5, r: 150, g: 200, b: 255 }, { pos: 1, r: 100, g: 150, b: 255 }],
        alpha: [{ pos: 0, v: 1 }, { pos: 0.5, v: 0.8 }, { pos: 1, v: 0 }],
        emitterShape: 'point', shapeParams: { radius: 0, width: 0, height: 0, arc: Math.PI * 2, innerRadius: 0 },
        physics: { gravity: { x: 0, y: 200 }, wind: { x: 5, y: 0, strength: 0.2 }, drag: 0.02, turbulence: { strength: 8, freq: 1 }, brownian: 0.3, vortex: { strength: 0, radius: 100 } },
        forces: { attractor: { x: 400, y: 300, strength: 0 }, repeller: { x: 400, y: 300, strength: 0 }, pathFollow: { enabled: false, path: [], strength: 0 } },
        rotation: { angularVelocity: { min: -2, max: 2 }, dynamicRotation: false },
        render: { mode: 'sprite', texture: 'circle', trailLength: 8, glowSize: 1, streakLength: 0 },
      },
      explosion: {
        emission: { rate: 0, burstCount: 200, startTime: 0, endTime: 0.1 },
        lifetime: { min: 0.5, max: 1.5 }, speed: { min: 100, max: 500 },
        size: { start: 10, end: 3, random: 0.5 },
        color: [{ pos: 0, r: 255, g: 255, b: 200 }, { pos: 0.2, r: 255, g: 150, b: 50 }, { pos: 0.5, r: 255, g: 80, b: 20 }, { pos: 1, r: 100, g: 20, b: 10 }],
        alpha: [{ pos: 0, v: 1 }, { pos: 0.2, v: 1 }, { pos: 1, v: 0 }],
        emitterShape: 'sphere', shapeParams: { radius: 5, width: 10, height: 10, arc: Math.PI * 2, innerRadius: 0 },
        physics: { gravity: { x: 0, y: 50 }, wind: { x: 0, y: 0, strength: 0 }, drag: 0.01, turbulence: { strength: 15, freq: 2 }, brownian: 1, vortex: { strength: 0, radius: 100 } },
        forces: { attractor: { x: 400, y: 300, strength: 0 }, repeller: { x: 400, y: 300, strength: 0 }, pathFollow: { enabled: false, path: [], strength: 0 } },
        rotation: { angularVelocity: { min: -3, max: 3 }, dynamicRotation: false },
        render: { mode: 'glow', texture: 'circle', trailLength: 10, glowSize: 3, streakLength: 2 },
      },
      magic: {
        emission: { rate: 40, burstCount: 15, startTime: 0, endTime: 9999 },
        lifetime: { min: 1, max: 3 }, speed: { min: 30, max: 80 },
        size: { start: 12, end: 3, random: 0.3 },
        color: [{ pos: 0, r: 200, g: 100, b: 255 }, { pos: 0.33, r: 100, g: 200, b: 255 }, { pos: 0.66, r: 255, g: 100, b: 200 }, { pos: 1, r: 255, g: 255, b: 255 }],
        alpha: [{ pos: 0, v: 1 }, { pos: 0.5, v: 0.7 }, { pos: 1, v: 0 }],
        emitterShape: 'circle', shapeParams: { radius: 20, width: 40, height: 40, arc: Math.PI * 2, innerRadius: 10 },
        physics: { gravity: { x: 0, y: -30 }, wind: { x: 5, y: 0, strength: 0.2 }, drag: 0.03, turbulence: { strength: 30, freq: 1.5 }, brownian: 2, vortex: { strength: 20, radius: 150 } },
        forces: { attractor: { x: 400, y: 300, strength: 0 }, repeller: { x: 400, y: 300, strength: 0 }, pathFollow: { enabled: false, path: [], strength: 0 } },
        rotation: { angularVelocity: { min: -1, max: 1 }, dynamicRotation: false },
        render: { mode: 'glow', texture: 'star', trailLength: 6, glowSize: 2.5, streakLength: 0 },
      },
      bubbles: {
        emission: { rate: 20, burstCount: 5, startTime: 0, endTime: 9999 },
        lifetime: { min: 3, max: 6 }, speed: { min: 10, max: 40 },
        size: { start: 12, end: 15, random: 0.6 },
        color: [{ pos: 0, r: 200, g: 230, b: 255 }, { pos: 0.5, r: 180, g: 220, b: 255 }, { pos: 1, r: 255, g: 255, b: 255 }],
        alpha: [{ pos: 0, v: 0.3 }, { pos: 0.3, v: 0.6 }, { pos: 0.8, v: 0.5 }, { pos: 1, v: 0 }],
        emitterShape: 'line', shapeParams: { radius: 30, width: 200, height: 10, arc: Math.PI * 2, innerRadius: 0 },
        physics: { gravity: { x: 0, y: -20 }, wind: { x: 3, y: 0, strength: 0.1 }, drag: 0.08, turbulence: { strength: 15, freq: 0.8 }, brownian: 4, vortex: { strength: 0, radius: 100 } },
        forces: { attractor: { x: 400, y: 300, strength: 0 }, repeller: { x: 400, y: 300, strength: 0 }, pathFollow: { enabled: false, path: [], strength: 0 } },
        rotation: { angularVelocity: { min: -0.2, max: 0.2 }, dynamicRotation: false },
        render: { mode: 'sprite', texture: 'circle', trailLength: 0, glowSize: 0.5, streakLength: 0 },
      },
      leaves: {
        emission: { rate: 15, burstCount: 8, startTime: 0, endTime: 9999 },
        lifetime: { min: 3, max: 6 }, speed: { min: 30, max: 80 },
        size: { start: 14, end: 10, random: 0.5 },
        color: [{ pos: 0, r: 100, g: 200, b: 50 }, { pos: 0.5, r: 200, g: 150, b: 50 }, { pos: 1, r: 180, g: 80, b: 30 }],
        alpha: [{ pos: 0, v: 1 }, { pos: 1, v: 0.7 }],
        emitterShape: 'box', shapeParams: { radius: 30, width: 400, height: 10, arc: Math.PI * 2, innerRadius: 0 },
        physics: { gravity: { x: 0, y: 40 }, wind: { x: 30, y: 0, strength: 0.7 }, drag: 0.06, turbulence: { strength: 25, freq: 0.6 }, brownian: 1.5, vortex: { strength: 8, radius: 120 } },
        forces: { attractor: { x: 400, y: 300, strength: 0 }, repeller: { x: 400, y: 300, strength: 0 }, pathFollow: { enabled: false, path: [], strength: 0 } },
        rotation: { angularVelocity: { min: -1.5, max: 1.5 }, dynamicRotation: false },
        render: { mode: 'sprite', texture: 'leaf', trailLength: 2, glowSize: 0, streakLength: 0 },
      },
      dust: {
        emission: { rate: 10, burstCount: 5, startTime: 0, endTime: 9999 },
        lifetime: { min: 5, max: 10 }, speed: { min: 2, max: 10 },
        size: { start: 3, end: 1, random: 0.3 },
        color: [{ pos: 0, r: 200, g: 190, b: 170 }, { pos: 1, r: 160, g: 150, b: 130 }],
        alpha: [{ pos: 0, v: 0.2 }, { pos: 0.5, v: 0.4 }, { pos: 1, v: 0 }],
        emitterShape: 'box', shapeParams: { radius: 30, width: 600, height: 400, arc: Math.PI * 2, innerRadius: 0 },
        physics: { gravity: { x: 0, y: 2 }, wind: { x: 1, y: 0, strength: 0.1 }, drag: 0.15, turbulence: { strength: 5, freq: 0.2 }, brownian: 1, vortex: { strength: 0, radius: 100 } },
        forces: { attractor: { x: 400, y: 300, strength: 0 }, repeller: { x: 400, y: 300, strength: 0 }, pathFollow: { enabled: false, path: [], strength: 0 } },
        rotation: { angularVelocity: { min: -0.1, max: 0.1 }, dynamicRotation: false },
        render: { mode: 'sprite', texture: 'circle', trailLength: 0, glowSize: 0.3, streakLength: 0 },
      },
      steam: {
        emission: { rate: 40, burstCount: 10, startTime: 0, endTime: 9999 },
        lifetime: { min: 2, max: 5 }, speed: { min: 15, max: 40 },
        size: { start: 15, end: 40, random: 0.4 },
        color: [{ pos: 0, r: 220, g: 220, b: 220 }, { pos: 0.5, r: 200, g: 200, b: 200 }, { pos: 1, r: 180, g: 180, b: 180 }],
        alpha: [{ pos: 0, v: 0.5 }, { pos: 0.3, v: 0.4 }, { pos: 1, v: 0 }],
        emitterShape: 'circle', shapeParams: { radius: 15, width: 30, height: 30, arc: Math.PI * 2, innerRadius: 0 },
        physics: { gravity: { x: 0, y: -10 }, wind: { x: 2, y: 0, strength: 0.2 }, drag: 0.1, turbulence: { strength: 15, freq: 0.4 }, brownian: 3, vortex: { strength: 0, radius: 100 } },
        forces: { attractor: { x: 400, y: 300, strength: 0 }, repeller: { x: 400, y: 300, strength: 0 }, pathFollow: { enabled: false, path: [], strength: 0 } },
        rotation: { angularVelocity: { min: -0.2, max: 0.2 }, dynamicRotation: false },
        render: { mode: 'glow', texture: 'circle', trailLength: 0, glowSize: 2, streakLength: 0 },
      },
      confetti: {
        emission: { rate: 100, burstCount: 50, startTime: 0, endTime: 9999 },
        lifetime: { min: 2, max: 4 }, speed: { min: 100, max: 250 },
        size: { start: 8, end: 6, random: 0.5 },
        color: [{ pos: 0, r: 255, g: 50, b: 50 }, { pos: 0.25, r: 50, g: 255, b: 50 }, { pos: 0.5, r: 50, g: 50, b: 255 }, { pos: 0.75, r: 255, g: 255, b: 50 }, { pos: 1, r: 255, g: 50, b: 255 }],
        alpha: [{ pos: 0, v: 1 }, { pos: 1, v: 0.8 }],
        emitterShape: 'box', shapeParams: { radius: 30, width: 300, height: 10, arc: Math.PI * 2, innerRadius: 0 },
        physics: { gravity: { x: 0, y: 120 }, wind: { x: 15, y: 0, strength: 0.5 }, drag: 0.03, turbulence: { strength: 20, freq: 1.2 }, brownian: 0.5, vortex: { strength: 0, radius: 100 } },
        forces: { attractor: { x: 400, y: 300, strength: 0 }, repeller: { x: 400, y: 300, strength: 0 }, pathFollow: { enabled: false, path: [], strength: 0 } },
        rotation: { angularVelocity: { min: -4, max: 4 }, dynamicRotation: false },
        render: { mode: 'sprite', texture: 'rect', trailLength: 3, glowSize: 0.5, streakLength: 0 },
      },
      stars: {
        emission: { rate: 15, burstCount: 30, startTime: 0, endTime: 3 },
        lifetime: { min: 1, max: 3 }, speed: { min: 50, max: 150 },
        size: { start: 6, end: 1, random: 0.3 },
        color: [{ pos: 0, r: 255, g: 255, b: 200 }, { pos: 0.5, r: 200, g: 200, b: 255 }, { pos: 1, r: 255, g: 255, b: 255 }],
        alpha: [{ pos: 0, v: 1 }, { pos: 0.3, v: 0.8 }, { pos: 1, v: 0 }],
        emitterShape: 'sphere', shapeParams: { radius: 100, width: 200, height: 200, arc: Math.PI * 2, innerRadius: 0 },
        physics: { gravity: { x: 0, y: 5 }, wind: { x: 0, y: 0, strength: 0 }, drag: 0.01, turbulence: { strength: 5, freq: 0.5 }, brownian: 0.2, vortex: { strength: 0, radius: 100 } },
        forces: { attractor: { x: 400, y: 300, strength: 0 }, repeller: { x: 400, y: 300, strength: 0 }, pathFollow: { enabled: false, path: [], strength: 0 } },
        rotation: { angularVelocity: { min: -2, max: 2 }, dynamicRotation: false },
        render: { mode: 'glow', texture: 'star', trailLength: 0, glowSize: 3, streakLength: 0 },
      },
      blood: {
        emission: { rate: 0, burstCount: 60, startTime: 0, endTime: 0.5 },
        lifetime: { min: 0.5, max: 2 }, speed: { min: 100, max: 300 },
        size: { start: 5, end: 8, random: 0.4 },
        color: [{ pos: 0, r: 180, g: 10, b: 10 }, { pos: 0.3, r: 200, g: 20, b: 20 }, { pos: 0.7, r: 150, g: 10, b: 10 }, { pos: 1, r: 100, g: 5, b: 5 }],
        alpha: [{ pos: 0, v: 1 }, { pos: 0.5, v: 0.9 }, { pos: 1, v: 0.3 }],
        emitterShape: 'sphere', shapeParams: { radius: 3, width: 6, height: 6, arc: Math.PI * 2, innerRadius: 0 },
        physics: { gravity: { x: 0, y: 200 }, wind: { x: 0, y: 0, strength: 0 }, drag: 0.02, turbulence: { strength: 5, freq: 1 }, brownian: 0.5, vortex: { strength: 0, radius: 100 } },
        forces: { attractor: { x: 400, y: 300, strength: 0 }, repeller: { x: 400, y: 300, strength: 0 }, pathFollow: { enabled: false, path: [], strength: 0 } },
        rotation: { angularVelocity: { min: -1, max: 1 }, dynamicRotation: false },
        render: { mode: 'sprite', texture: 'circle', trailLength: 5, glowSize: 0.5, streakLength: 0 },
      },
    };

    this.timeline = {
      keyframes: [],
      currentFrame: 0,
      totalFrames: 300,
      fps: 60,
      playing: false,
      loop: true,
      recording: false,
    };

    this.ui = {};
    this._initControls = this._initControls.bind(this);
    this._onSlider = this._onSlider.bind(this);
    this._onSelect = this._onSelect.bind(this);
    this._onColorChange = this._onColorChange.bind(this);
    this._updateParticleConfig = this._updateParticleConfig.bind(this);
    this._spawnParticle = this._spawnParticle.bind(this);
    this._updateParticle = this._updateParticle.bind(this);
    this._renderParticle = this._renderParticle.bind(this);
    this._loop = this._loop.bind(this);
  }

  /* ---- Public API ------------------------------------------------------- */
  init(container) {
    this.container = typeof container === 'string' ? document.querySelector(container) : container;
    if (!this.container) throw new Error('VENGIANCE_ParticleEditor: container not found');

    this.container.innerHTML = '';
    this.container.style.background = '#0d0d0d';
    this.container.style.color = '#c8c8c8';
    this.container.style.fontFamily = "'Segoe UI',system-ui,sans-serif";
    this.container.style.fontSize = '13px';
    this.container.style.overflow = 'hidden';
    this.container.style.display = 'flex';
    this.container.style.flexDirection = 'row';
    this.container.style.height = '100%';
    this.container.style.width = '100%';

    this._buildUI();
    this._wireEvents();
    this._resizeCanvas();
    this.applyPreset('fire');
    this.play();
  }

  /* ---- Build UI --------------------------------------------------------- */
  _buildUI() {
    const doc = this.container.ownerDocument;

    // ── Sidebar ──────────────────────────────────────────────────────────
    const sidebar = doc.createElement('div');
    sidebar.className = 'pe-sidebar';
    Object.assign(sidebar.style, {
      width: '340px', minWidth: '340px', height: '100%',
      background: '#141414', borderRight: '1px solid #222',
      display: 'flex', flexDirection: 'column', overflow: 'hidden',
    });

    const sidebarHeader = doc.createElement('div');
    Object.assign(sidebarHeader.style, {
      padding: '10px 14px', borderBottom: '1px solid #222',
      fontSize: '14px', fontWeight: '700', color: '#e0e0e0',
      letterSpacing: '0.5px', display: 'flex', alignItems: 'center', gap: '8px',
    });
    sidebarHeader.innerHTML = '<span style="color:#6af">◆</span> PARTICLE EDITOR';
    sidebar.append(sidebarHeader);

    const scrollWrap = doc.createElement('div');
    Object.assign(scrollWrap.style, { flex: '1', overflowY: 'auto', padding: '10px 14px' });

    const sections = [
      { id: 'emission', label: 'Emission', controls: this._controls_emission() },
      { id: 'lifetime', label: 'Lifetime', controls: this._controls_lifetime() },
      { id: 'speed', label: 'Speed', controls: this._controls_speed() },
      { id: 'size', label: 'Size', controls: this._controls_size() },
      { id: 'color', label: 'Color', controls: this._controls_color() },
      { id: 'alpha', label: 'Alpha', controls: this._controls_alpha() },
      { id: 'shape', label: 'Emitter Shape', controls: this._controls_shape() },
      { id: 'physics', label: 'Physics', controls: this._controls_physics() },
      { id: 'forces', label: 'Forces', controls: this._controls_forces() },
      { id: 'rotation', label: 'Rotation', controls: this._controls_rotation() },
      { id: 'render', label: 'Render', controls: this._controls_render() },
    ];

    sections.forEach(s => {
      const sec = this._collapsibleSection(s.label, s.controls);
      sec.dataset.sectionId = s.id;
      scrollWrap.append(sec);
    });

    sidebar.append(scrollWrap);

    // ── Bottom toolbar ────────────────────────────────────────────────────
    const toolbar = doc.createElement('div');
    Object.assign(toolbar.style, {
      padding: '8px 14px', borderTop: '1px solid #222',
      display: 'flex', gap: '6px', flexWrap: 'wrap',
    });

    const btnStyle = {
      padding: '6px 12px', fontSize: '12px', fontWeight: '600',
      border: '1px solid #333', borderRadius: '4px', cursor: 'pointer',
      background: '#1e1e1e', color: '#ccc',
    };

    const mkBtn = (text, cb) => {
      const b = doc.createElement('button');
      Object.assign(b.style, btnStyle);
      b.textContent = text;
      b.onclick = cb;
      return b;
    };

    toolbar.append(mkBtn('Play', () => this.play()));
    toolbar.append(mkBtn('Pause', () => this.pause()));
    toolbar.append(mkBtn('Reset', () => this.reset()));
    toolbar.append(mkBtn('Burst!', () => {
      this._emitParticleEvent('particle:burst', { count: this.config.emission.burstCount || 50 });
    }));

    // Preset dropdown
    const presetSel = doc.createElement('select');
    Object.assign(presetSel.style, { padding: '6px 8px', background: '#1e1e1e', color: '#ccc', border: '1px solid #333', borderRadius: '4px', fontSize: '12px' });
    Object.keys(this.presets).forEach(k => {
      const opt = doc.createElement('option');
      opt.value = k;
      opt.textContent = k.charAt(0).toUpperCase() + k.slice(1);
      presetSel.append(opt);
    });
    presetSel.onchange = () => this.applyPreset(presetSel.value);
    toolbar.append(presetSel);

    const exportBtn = mkBtn('Export JSON', () => this.exportJSON());
    toolbar.append(exportBtn);

    // LOD
    const lodLabel = doc.createElement('span');
    lodLabel.style.cssText = 'color:#888;font-size:11px;margin-left:4px';
    lodLabel.textContent = 'LOD:';
    toolbar.append(lodLabel);
    const lodSel = doc.createElement('select');
    Object.assign(lodSel.style, { padding: '4px 6px', background: '#1e1e1e', color: '#ccc', border: '1px solid #333', borderRadius: '4px', fontSize: '11px' });
    [0.25, 0.5, 0.75, 1].forEach(v => {
      const opt = doc.createElement('option');
      opt.value = v;
      opt.textContent = \`x\${v}\`;
      if (v === 1) opt.selected = true;
      lodSel.append(opt);
    });
    lodSel.onchange = () => { this.lod = parseFloat(lodSel.value); };
    toolbar.append(lodSel);

    // Particle count slider
    const countLabel = doc.createElement('span');
    countLabel.style.cssText = 'color:#888;font-size:11px;margin-left:4px';
    countLabel.textContent = 'Max:';
    toolbar.append(countLabel);
    const countSlider = doc.createElement('input');
    countSlider.type = 'range';
    countSlider.min = 100; countSlider.max = 100000; countSlider.value = 5000;
    Object.assign(countSlider.style, { width: '80px', verticalAlign: 'middle' });
    countSlider.oninput = () => {
      this.maxParticles = parseInt(countSlider.value);
      countSlider.nextSibling.textContent = this.maxParticles;
      if (this.particles.length > this.maxParticles) this.particles.length = this.maxParticles;
    };
    toolbar.append(countSlider);
    const countVal = doc.createElement('span');
    countVal.style.cssText = 'color:#888;font-size:11px;margin-left:2px';
    countVal.textContent = '5000';
    countSlider.after(countVal);

    sidebar.append(toolbar);

    // ── Preview ───────────────────────────────────────────────────────────
    const previewWrap = doc.createElement('div');
    Object.assign(previewWrap.style, { flex: '1', position: 'relative', overflow: 'hidden' });

    this.canvas = doc.createElement('canvas');
    Object.assign(this.canvas.style, { width: '100%', height: '100%', display: 'block', background: '#0a0a0a', cursor: 'crosshair' });
    previewWrap.append(this.canvas);
    this.ctx = this.canvas.getContext('2d');

    // Timeline bar
    const timelineBar = doc.createElement('div');
    Object.assign(timelineBar.style, {
      position: 'absolute', bottom: '0', left: '0', right: '0', height: '40px',
      background: 'rgba(20,20,20,0.95)', borderTop: '1px solid #222',
      display: 'flex', alignItems: 'center', padding: '0 10px', gap: '6px',
    });

    const tlPlayBtn = mkBtn('▶', () => { this.timeline.playing = !this.timeline.playing; tlPlayBtn.textContent = this.timeline.playing ? '⏸' : '▶'; });
    Object.assign(tlPlayBtn.style, { padding: '4px 8px', fontSize: '11px' });
    timelineBar.append(tlPlayBtn);

    const tlResetBtn = mkBtn('⏮', () => { this.timeline.currentFrame = 0; });
    Object.assign(tlResetBtn.style, { padding: '4px 8px', fontSize: '11px' });
    timelineBar.append(tlResetBtn);

    const recordBtn = mkBtn('● Rec', () => {
      this.timeline.recording = !this.timeline.recording;
      recordBtn.style.color = this.timeline.recording ? '#f44' : '#ccc';
    });
    Object.assign(recordBtn.style, { padding: '4px 8px', fontSize: '11px' });
    timelineBar.append(recordBtn);

    const tlSlider = doc.createElement('input');
    tlSlider.type = 'range'; tlSlider.min = 0; tlSlider.max = 300; tlSlider.value = 0;
    Object.assign(tlSlider.style, { flex: '1', height: '4px' });
    tlSlider.oninput = () => { this.timeline.currentFrame = parseInt(tlSlider.value); };
    timelineBar.append(tlSlider);
    const tlFrameLabel = doc.createElement('span');
    tlFrameLabel.style.cssText = 'color:#888;font-size:10px;width:40px';
    tlFrameLabel.textContent = '0/300';
    timelineBar.append(tlFrameLabel);

    const keyBtn = mkBtn('+K', () => this._addKeyframe());
    Object.assign(keyBtn.style, { padding: '4px 8px', fontSize: '11px' });
    timelineBar.append(keyBtn);

    previewWrap.append(timelineBar);

    // Assemble layout
    this.container.append(sidebar);
    this.container.append(previewWrap);

    this.ui = { toolbar, presetSel, lodSel, countSlider, countVal, tlSlider, tlFrameLabel, sidebar };
  }

  _collapsibleSection(title, controls) {
    const doc = this.container.ownerDocument;
    const wrap = doc.createElement('div');
    wrap.style.marginBottom = '4px';

    const header = doc.createElement('div');
    Object.assign(header.style, {
      padding: '6px 8px', background: '#1a1a1a', border: '1px solid #222',
      borderRadius: '4px', cursor: 'pointer', fontSize: '12px', fontWeight: '600',
      color: '#aaa', display: 'flex', justifyContent: 'space-between',
      userSelect: 'none',
    });
    header.innerHTML = \`\${title} <span style="color:#555">▼</span>\`;
    const body = doc.createElement('div');
    body.style.cssText = 'padding:6px 8px;display:block;';
    controls.forEach(c => body.append(c));

    header.onclick = () => {
      const hidden = body.style.display === 'none';
      body.style.display = hidden ? 'block' : 'none';
      header.querySelector('span').textContent = hidden ? '▼' : '▶';
    };
    wrap.append(header);
    wrap.append(body);
    return wrap;
  }

  /* ---- Control generators ---------------------------------------------- */
  _sliderRow(label, configPath, min, max, step, initial, cb) {
    const doc = this.container.ownerDocument;
    const row = doc.createElement('div');
    row.style.cssText = 'display:flex;align-items:center;gap:6px;margin:3px 0;';

    const lbl = doc.createElement('span');
    lbl.style.cssText = 'color:#888;font-size:11px;min-width:40px';
    lbl.textContent = label;
    row.append(lbl);

    const inp = doc.createElement('input');
    inp.type = 'range';
    Object.assign(inp.style, { flex: '1', height: '3px' });
    inp.min = min; inp.max = max; inp.step = step; inp.value = initial;
    row.append(inp);

    const val = doc.createElement('span');
    val.style.cssText = 'color:#ccc;font-size:11px;min-width:32px;text-align:right';
    val.textContent = initial;
    row.append(val);

    inp.oninput = () => {
      val.textContent = parseFloat(inp.value).toFixed(step < 1 ? 1 : 0);
      if (cb) cb(parseFloat(inp.value));
      this._setConfigPath(configPath, parseFloat(inp.value));
    };
    return row;
  }

  _controls_emission() {
    const c = this.config.emission;
    return [
      this._sliderRow('Rate', 'emission.rate', 0, 1000, 1, c.rate, v => c.rate = v),
      this._sliderRow('Burst', 'emission.burstCount', 0, 500, 1, c.burstCount, v => c.burstCount = v),
      this._sliderRow('Start', 'emission.startTime', 0, 10, 0.1, c.startTime, v => c.startTime = v),
      this._sliderRow('End', 'emission.endTime', 0, 20, 0.1, c.endTime, v => c.endTime = v),
    ];
  }

  _controls_lifetime() {
    const c = this.config.lifetime;
    return [
      this._sliderRow('Min', 'lifetime.min', 0.1, 20, 0.1, c.min, v => c.min = v),
      this._sliderRow('Max', 'lifetime.max', 0.1, 20, 0.1, c.max, v => c.max = v),
    ];
  }

  _controls_speed() {
    const c = this.config.speed;
    return [
      this._sliderRow('Min', 'speed.min', 0, 2000, 1, c.min, v => c.min = v),
      this._sliderRow('Max', 'speed.max', 0, 2000, 1, c.max, v => c.max = v),
    ];
  }

  _controls_size() {
    const c = this.config.size;
    return [
      this._sliderRow('Start', 'size.start', 1, 200, 1, c.start, v => c.start = v),
      this._sliderRow('End', 'size.end', 0, 200, 1, c.end, v => c.end = v),
      this._sliderRow('Random', 'size.random', 0, 1, 0.05, c.random, v => c.random = v),
    ];
  }

  _controls_color() {
    const doc = this.container.ownerDocument;
    const wrap = doc.createElement('div');
    wrap.style.cssText = 'display:flex;flex-direction:column;gap:4px;';

    const label = doc.createElement('div');
    label.style.cssText = 'color:#888;font-size:11px;';
    label.textContent = 'Gradient (click to edit)';
    wrap.append(label);

    const swatches = doc.createElement('div');
    swatches.style.cssText = 'display:flex;gap:3px;align-items:center;';

    this.config.color.forEach((c, i) => {
      const swatch = doc.createElement('div');
      Object.assign(swatch.style, {
        width: '28px', height: '28px', borderRadius: '4px', cursor: 'pointer',
        border: '1px solid #444', position: 'relative',
        background: \`rgb(\${c.r},\${c.g},\${c.b})\`,
      });
      const posLabel = doc.createElement('div');
      posLabel.style.cssText = 'position:absolute;bottom:-14px;left:0;right:0;text-align:center;font-size:9px;color:#666;';
      posLabel.textContent = Math.round(c.pos * 100);
      swatch.append(posLabel);
      swatch.onclick = () => {
        const inp = doc.createElement('input');
        inp.type = 'color';
        inp.value = this._rgbToHex(c.r, c.g, c.b);
        inp.oninput = () => {
          const hex = inp.value;
          c.r = parseInt(hex.slice(1, 3), 16);
          c.g = parseInt(hex.slice(3, 5), 16);
          c.b = parseInt(hex.slice(5, 7), 16);
          swatch.style.background = hex;
          this._emitParticleEvent('particle:paramsChanged');
        };
        inp.click();
      };
      swatches.append(swatch);
    });
    wrap.append(swatches);
    return [wrap];
  }

  _controls_alpha() {
    const doc = this.container.ownerDocument;
    const wrap = doc.createElement('div');
    wrap.style.cssText = 'display:flex;flex-direction:column;gap:3px;';

    this.config.alpha.forEach((a, i) => {
      const row = doc.createElement('div');
      row.style.cssText = 'display:flex;align-items:center;gap:6px;';

      const lbl = doc.createElement('span');
      lbl.style.cssText = 'color:#888;font-size:11px;min-width:20px';
      lbl.textContent = \`\${Math.round(a.pos * 100)}%\`;
      row.append(lbl);

      const inp = doc.createElement('input');
      inp.type = 'range'; inp.min = 0; inp.max = 1; inp.step = 0.05; inp.value = a.v;
      Object.assign(inp.style, { flex: '1', height: '3px' });
      inp.oninput = () => { a.v = parseFloat(inp.value); val.textContent = a.v.toFixed(2); this._emitParticleEvent('particle:paramsChanged'); };
      row.append(inp);

      const val = doc.createElement('span');
      val.style.cssText = 'color:#ccc;font-size:11px;min-width:28px;text-align:right';
      val.textContent = a.v.toFixed(2);
      row.append(val);
      wrap.append(row);
    });
    return [wrap];
  }

  _controls_shape() {
    const c = this.config;
    const doc = this.container.ownerDocument;

    const sel = doc.createElement('select');
    Object.assign(sel.style, { width: '100%', padding: '4px', background: '#1e1e1e', color: '#ccc', border: '1px solid #333', borderRadius: '4px', fontSize: '12px' });
    ['point', 'sphere', 'box', 'circle', 'cone', 'disc', 'line'].forEach(s => {
      const opt = doc.createElement('option');
      opt.value = s; opt.textContent = s.charAt(0).toUpperCase() + s.slice(1);
      if (s === c.emitterShape) opt.selected = true;
      sel.append(opt);
    });
    sel.onchange = () => { c.emitterShape = sel.value; this._emitParticleEvent('particle:paramsChanged'); };
    const selWrap = doc.createElement('div');
    selWrap.style.cssText = 'margin-bottom:4px;';
    selWrap.append(sel);

    const extra = [
      this._sliderRow('Radius', 'shapeParams.radius', 0, 500, 1, c.shapeParams.radius, v => c.shapeParams.radius = v),
      this._sliderRow('Width', 'shapeParams.width', 0, 800, 1, c.shapeParams.width, v => c.shapeParams.width = v),
      this._sliderRow('Height', 'shapeParams.height', 0, 800, 1, c.shapeParams.height, v => c.shapeParams.height = v),
      this._sliderRow('Arc', 'shapeParams.arc', 0, 6.28, 0.01, c.shapeParams.arc, v => c.shapeParams.arc = v),
    ];
    return [selWrap, ...extra];
  }

  _controls_physics() {
    const c = this.config.physics;
    return [
      this._sliderRow('Grav X', 'physics.gravity.x', -500, 500, 1, c.gravity.x, v => c.gravity.x = v),
      this._sliderRow('Grav Y', 'physics.gravity.y', -500, 500, 1, c.gravity.y, v => c.gravity.y = v),
      this._sliderRow('Wind X', 'physics.wind.x', -200, 200, 1, c.wind.x, v => c.wind.x = v),
      this._sliderRow('Wind Y', 'physics.wind.y', -200, 200, 1, c.wind.y, v => c.wind.y = v),
      this._sliderRow('Wind Str', 'physics.wind.strength', 0, 2, 0.05, c.wind.strength, v => c.wind.strength = v),
      this._sliderRow('Drag', 'physics.drag', 0, 1, 0.01, c.drag, v => c.drag = v),
      this._sliderRow('Turb Str', 'physics.turbulence.strength', 0, 200, 1, c.turbulence.strength, v => c.turbulence.strength = v),
      this._sliderRow('Turb Freq', 'physics.turbulence.freq', 0.1, 10, 0.1, c.turbulence.freq, v => c.turbulence.freq = v),
      this._sliderRow('Brownian', 'physics.brownian', 0, 20, 0.1, c.brownian, v => c.brownian = v),
      this._sliderRow('Vortex Str', 'physics.vortex.strength', -50, 50, 0.5, c.vortex.strength, v => c.vortex.strength = v),
      this._sliderRow('Vortex R', 'physics.vortex.radius', 0, 500, 1, c.vortex.radius, v => c.vortex.radius = v),
    ];
  }

  _controls_forces() {
    const c = this.config.forces;
    return [
      this._sliderRow('Attr X', 'forces.attractor.x', 0, 800, 1, c.attractor.x, v => c.attractor.x = v),
      this._sliderRow('Attr Y', 'forces.attractor.y', 0, 600, 1, c.attractor.y, v => c.attractor.y = v),
      this._sliderRow('Attr Str', 'forces.attractor.strength', -5000, 5000, 10, c.attractor.strength, v => c.attractor.strength = v),
      this._sliderRow('Repel Str', 'forces.repeller.strength', -5000, 5000, 10, c.repeller.strength, v => c.repeller.strength = v),
    ];
  }

  _controls_rotation() {
    const c = this.config.rotation;
    return [
      this._sliderRow('Ang Min', 'rotation.angularVelocity.min', -10, 10, 0.1, c.angularVelocity.min, v => c.angularVelocity.min = v),
      this._sliderRow('Ang Max', 'rotation.angularVelocity.max', -10, 10, 0.1, c.angularVelocity.max, v => c.angularVelocity.max = v),
    ];
  }

  _controls_render() {
    const c = this.config.render;
    const doc = this.container.ownerDocument;

    const modeSel = doc.createElement('select');
    Object.assign(modeSel.style, { width: '100%', padding: '4px', background: '#1e1e1e', color: '#ccc', border: '1px solid #333', borderRadius: '4px', fontSize: '12px' });
    ['sprite', 'trail', 'mesh', 'glow', 'streak', 'spark'].forEach(m => {
      const opt = doc.createElement('option');
      opt.value = m; opt.textContent = m.charAt(0).toUpperCase() + m.slice(1);
      if (m === c.mode) opt.selected = true;
      modeSel.append(opt);
    });
    modeSel.onchange = () => { c.mode = modeSel.value; this._emitParticleEvent('particle:paramsChanged'); };
    const mWrap = doc.createElement('div');
    mWrap.style.cssText = 'margin-bottom:4px;';
    mWrap.append(modeSel);

    return [
      mWrap,
      this._sliderRow('Trail', 'render.trailLength', 0, 50, 1, c.trailLength, v => c.trailLength = v),
      this._sliderRow('Glow', 'render.glowSize', 0, 10, 0.5, c.glowSize, v => c.glowSize = v),
      this._sliderRow('Streak', 'render.streakLength', 0, 20, 1, c.streakLength, v => c.streakLength = v),
    ];
  }

  /* ---- Config helpers -------------------------------------------------- */
  _setConfigPath(path, value) {
    const parts = path.split('.');
    let obj = this.config;
    for (let i = 0; i < parts.length - 1; i++) {
      if (!obj[parts[i]]) obj[parts[i]] = {};
      obj = obj[parts[i]];
    }
    obj[parts[parts.length - 1]] = value;
    this._emitParticleEvent('particle:paramsChanged');
  }

  _rgbToHex(r, g, b) {
    return '#' + [r, g, b].map(x => x.toString(16).padStart(2, '0')).join('');
  }

  /* ---- Wire canvas resize ---------------------------------------------- */
  _resizeCanvas() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    this.canvas.width = rect.width;
    this.canvas.height = rect.height - 40; // timeline bar
    this.emitterPos.x = this.canvas.width / 2;
    this.emitterPos.y = this.canvas.height / 2;
    this.config.forces.attractor.x = this.emitterPos.x;
    this.config.forces.attractor.y = this.emitterPos.y;
    this.config.forces.repeller.x = this.emitterPos.x;
    this.config.forces.repeller.y = this.emitterPos.y;
  }

  _wireEvents() {
    window.addEventListener('resize', () => this._resizeCanvas());
  }

  /* ---- Playback control ------------------------------------------------ */
  play() {
    if (this.playing) return;
    this.playing = true;
    if (this.animId) cancelAnimationFrame(this.animId);
    this._loop();
  }

  pause() {
    this.playing = false;
    if (this.animId) { cancelAnimationFrame(this.animId); this.animId = null; }
  }

  reset() {
    this.particles = [];
    this.time = 0;
    this.timeline.currentFrame = 0;
  }

  /* ---- Main loop ------------------------------------------------------- */
  _loop() {
    if (!this.playing) return;
    const dt = this.dt;
    this.time += dt;

    // Timeline update
    if (this.timeline.playing) {
      this.timeline.currentFrame++;
      if (this.timeline.currentFrame > this.timeline.totalFrames) {
        if (this.timeline.loop) this.timeline.currentFrame = 0;
        else { this.timeline.playing = false; }
      }
      this.ui.tlSlider.value = this.timeline.currentFrame;
      this.ui.tlFrameLabel.textContent = \`\${this.timeline.currentFrame}/\${this.timeline.totalFrames}\`;
    }

    // Record keyframes
    if (this.timeline.recording && this.timeline.currentFrame % 30 === 0) {
      this._addKeyframe();
    }

    // Interpolate keyframes
    this._applyKeyframeBlend();

    // Spawn
    this._emit(dt);

    // Update
    const count = this.particles.length;
    for (let i = count - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.lifetime) {
        this.particles.splice(i, 1);
        continue;
      }
      this._updateParticle(p, dt);
    }

    // Render
    this._render();

    this.animId = requestAnimationFrame(() => this._loop());
  }

  /* ---- Emission -------------------------------------------------------- */
  _emit(dt) {
    const cfg = this.config.emission;
    if (this.time < cfg.startTime || this.time > cfg.endTime) return;

    const maxParticles = Math.floor(this.maxParticles * this.lod);
    if (this.particles.length >= maxParticles) return;

    const available = maxParticles - this.particles.length;
    const rate = cfg.rate * this.lod * dt;
    const toSpawn = Math.min(Math.ceil(rate), available);

    for (let i = 0; i < toSpawn; i++) {
      this._spawnParticle();
    }

    // Burst on first frame
    if (this.time < dt * 2 && cfg.burstCount > 0) {
      const burst = Math.min(cfg.burstCount * this.lod, available - toSpawn);
      for (let i = 0; i < burst; i++) this._spawnParticle();
    }
  }

  _spawnParticle() {
    const cfg = this.config;
    const pos = this._getEmitPosition();
    const lifetime = cfg.lifetime.min + Math.random() * (cfg.lifetime.max - cfg.lifetime.min);
    const speed = cfg.speed.min + Math.random() * (cfg.speed.max - cfg.speed.min);
    const angle = Math.random() * Math.PI * 2;
    const sizeRand = 1 + (Math.random() - 0.5) * cfg.size.random;
    const angVel = cfg.rotation.angularVelocity.min +
      Math.random() * (cfg.rotation.angularVelocity.max - cfg.rotation.angularVelocity.min);

    this.particles.push({
      x: pos.x, y: pos.y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      age: 0,
      lifetime,
      size: cfg.size.start * sizeRand,
      startSize: cfg.size.start * sizeRand,
      endSize: cfg.size.end,
      rotation: Math.random() * Math.PI * 2,
      angularVelocity: angVel,
      r: 255, g: 255, b: 255,
      trail: [],
    });
  }

  _getEmitPosition() {
    const sp = this.config.shapeParams;
    const ex = this.emitterPos.x;
    const ey = this.emitterPos.y;

    switch (this.config.emitterShape) {
      case 'point':
        return { x: ex, y: ey };
      case 'sphere': {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        const r = sp.radius * Math.cbrt(Math.random());
        return { x: ex + r * Math.sin(phi) * Math.cos(theta), y: ey + r * Math.sin(phi) * Math.sin(theta) };
      }
      case 'box':
        return { x: ex + (Math.random() - 0.5) * sp.width, y: ey + (Math.random() - 0.5) * sp.height };
      case 'circle': {
        const a = Math.random() * Math.PI * 2;
        const r = sp.radius * Math.sqrt(Math.random());
        return { x: ex + Math.cos(a) * r, y: ey + Math.sin(a) * r };
      }
      case 'cone': {
        const a = (Math.random() - 0.5) * sp.arc;
        const r = sp.radius * Math.sqrt(Math.random());
        return { x: ex + Math.cos(a) * r, y: ey - Math.abs(Math.sin(a)) * r };
      }
      case 'disc': {
        const a = Math.random() * Math.PI * 2;
        const r = sp.radius * (sp.innerRadius + Math.random() * (1 - sp.innerRadius));
        return { x: ex + Math.cos(a) * r, y: ey + Math.sin(a) * r };
      }
      case 'line':
        return { x: ex + (Math.random() - 0.5) * sp.width, y: ey };
      default:
        return { x: ex, y: ey };
    }
  }

  /* ---- Physics update -------------------------------------------------- */
  _updateParticle(p, dt) {
    const phys = this.config.physics;
    const forces = this.config.forces;
    const t = p.age / p.lifetime;

    // Gravity
    p.vx += phys.gravity.x * dt;
    p.vy += phys.gravity.y * dt;

    // Wind
    p.vx += phys.wind.x * phys.wind.strength * dt;
    p.vy += phys.wind.y * phys.wind.strength * dt;

    // Drag
    p.vx *= (1 - phys.drag * dt);
    p.vy *= (1 - phys.drag * dt);

    // Turbulence (Perlin-like using sin)
    const turbPhase = this.time * phys.turbulence.freq;
    p.vx += Math.sin(turbPhase + p.y * 0.01) * phys.turbulence.strength * dt;
    p.vy += Math.cos(turbPhase + p.x * 0.01) * phys.turbulence.strength * dt;

    // Brownian
    p.vx += (Math.random() - 0.5) * phys.brownian * dt;
    p.vy += (Math.random() - 0.5) * phys.brownian * dt;

    // Vortex
    if (phys.vortex.strength !== 0) {
      const dx = p.x - this.emitterPos.x;
      const dy = p.y - this.emitterPos.y;
      const d = Math.sqrt(dx * dx + dy * dy) || 1;
      if (d < phys.vortex.radius) {
        const str = phys.vortex.strength * (1 - d / phys.vortex.radius);
        p.vx += (-dy / d) * str * dt;
        p.vy += (dx / d) * str * dt;
      }
    }

    // Attractor
    if (forces.attractor.strength !== 0) {
      const dx = forces.attractor.x - p.x;
      const dy = forces.attractor.y - p.y;
      const d = Math.sqrt(dx * dx + dy * dy) || 1;
      const f = forces.attractor.strength / (d + 10);
      p.vx += (dx / d) * f * dt;
      p.vy += (dy / d) * f * dt;
    }

    // Repeller
    if (forces.repeller.strength !== 0) {
      const dx = p.x - forces.repeller.x;
      const dy = p.y - forces.repeller.y;
      const d = Math.sqrt(dx * dx + dy * dy) || 1;
      const f = forces.repeller.strength / (d + 10);
      p.vx += (dx / d) * f * dt;
      p.vy += (dy / d) * f * dt;
    }

    // Integrate
    p.x += p.vx * dt;
    p.y += p.vy * dt;

    // Rotation
    p.rotation += p.angularVelocity * dt;
    if (this.config.rotation.dynamicRotation) {
      p.rotation = Math.atan2(p.vy, p.vx);
    }

    // Size
    const sizeT = this.config.size;
    p.size = sizeT.start + (sizeT.end - sizeT.start) * t;
    p.size *= (1 + (Math.random() - 0.5) * sizeT.random * dt);

    // Color
    const col = this._sampleGradient(this.config.color, t);
    p.r = col.r; p.g = col.g; p.b = col.b;

    // Trail
    if (this.config.render.trailLength > 0 && this.config.render.mode === 'trail') {
      p.trail.push({ x: p.x, y: p.y });
      if (p.trail.length > this.config.render.trailLength) p.trail.shift();
    } else {
      p.trail = [];
    }
  }

  _sampleGradient(stops, t) {
    t = Math.max(0, Math.min(1, t));
    for (let i = 0; i < stops.length - 1; i++) {
      const a = stops[i], b = stops[i + 1];
      if (t >= a.pos && t <= b.pos) {
        const f = (t - a.pos) / (b.pos - a.pos);
        return {
          r: Math.round(a.r + (b.r - a.r) * f),
          g: Math.round(a.g + (b.g - a.g) * f),
          b: Math.round(a.b + (b.b - a.b) * f),
        };
      }
    }
    return { r: stops[stops.length - 1].r, g: stops[stops.length - 1].g, b: stops[stops.length - 1].b };
  }

  _sampleAlpha(t) {
    const stops = this.config.alpha;
    t = Math.max(0, Math.min(1, t));
    for (let i = 0; i < stops.length - 1; i++) {
      const a = stops[i], b = stops[i + 1];
      if (t >= a.pos && t <= b.pos) {
        const f = (t - a.pos) / (b.pos - a.pos);
        return a.v + (b.v - a.v) * f;
      }
    }
    return stops[stops.length - 1].v;
  }

  /* ---- Rendering ------------------------------------------------------- */
  _render() {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    ctx.clearRect(0, 0, w, h);

    // Background grid
    ctx.fillStyle = '#0a0a0a';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#151515';
    ctx.lineWidth = 1;
    const gridSize = 40;
    for (let x = 0; x <= w; x += gridSize) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let y = 0; y <= h; y += gridSize) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }

    // Emitter indicator
    ctx.fillStyle = '#6af';
    ctx.beginPath();
    ctx.arc(this.emitterPos.x, this.emitterPos.y, 4, 0, Math.PI * 2);
    ctx.fill();

    // Blend mode
    ctx.globalCompositeOperation = this.config.blendMode === 'additive' ? 'lighter' : 'source-over';

    const mode = this.config.render.mode;
    const rCfg = this.config.render;

    for (const p of this.particles) {
      const t = p.age / p.lifetime;
      const alpha = this._sampleAlpha(t);
      const size = Math.max(0.5, p.size);

      ctx.globalAlpha = alpha;

      switch (mode) {
        case 'sprite':
          this._drawSprite(ctx, p, size);
          break;
        case 'trail':
          this._drawTrail(ctx, p, size);
          break;
        case 'mesh':
          this._drawMesh(ctx, p, size);
          break;
        case 'glow':
          this._drawGlow(ctx, p, size);
          break;
        case 'streak':
          this._drawStreak(ctx, p, size);
          break;
        case 'spark':
          this._drawSpark(ctx, p, size);
          break;
        default:
          this._drawSprite(ctx, p, size);
      }
    }

    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;

    // HUD
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.font = '11px monospace';
    ctx.fillText(\`P:\${this.particles.length} T:\${this.time.toFixed(1)}s\`, 8, 16);
  }

  _drawSprite(ctx, p, size) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rotation);
    ctx.fillStyle = \`rgb(\${p.r},\${p.g},\${p.b})\`;
    const tex = this.config.render.texture || 'circle';
    if (tex === 'circle' || tex === 'circle') {
      ctx.beginPath();
      ctx.arc(0, 0, size / 2, 0, Math.PI * 2);
      ctx.fill();
    } else if (tex === 'rect') {
      ctx.fillRect(-size / 2, -size / 2, size, size);
    } else if (tex === 'star') {
      this._drawStar(ctx, 0, 0, 5, size / 2, size / 4);
    } else if (tex === 'leaf') {
      ctx.beginPath();
      ctx.ellipse(0, 0, size / 2, size / 4, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, size / 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawTrail(ctx, p, size) {
    if (p.trail.length < 2) {
      this._drawSprite(ctx, p, size);
      return;
    }
    for (let i = 1; i < p.trail.length; i++) {
      const t = i / p.trail.length;
      ctx.strokeStyle = \`rgba(\${p.r},\${p.g},\${p.b},\${t * 0.5})\`;
      ctx.lineWidth = size * t;
      ctx.beginPath();
      ctx.moveTo(p.trail[i - 1].x, p.trail[i - 1].y);
      ctx.lineTo(p.trail[i].x, p.trail[i].y);
      ctx.stroke();
    }
    this._drawSprite(ctx, p, size);
  }

  _drawMesh(ctx, p, size) {
    ctx.strokeStyle = \`rgb(\${p.r},\${p.g},\${p.b})\`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(p.x - size / 2, p.y);
    ctx.lineTo(p.x, p.y - size / 2);
    ctx.lineTo(p.x + size / 2, p.y);
    ctx.lineTo(p.x, p.y + size / 2);
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = \`rgba(\${p.r},\${p.g},\${p.b},0.3)\`;
    ctx.fill();
  }

  _drawGlow(ctx, p, size) {
    const g = this.config.render.glowSize;
    const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, size * g);
    grad.addColorStop(0, \`rgba(\${p.r},\${p.g},\${p.b},1)\`);
    grad.addColorStop(0.3, \`rgba(\${p.r},\${p.g},\${p.b},0.6)\`);
    grad.addColorStop(1, \`rgba(\${p.r},\${p.g},\${p.b},0)\`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(p.x, p.y, size * g, 0, Math.PI * 2);
    ctx.fill();
    // core
    ctx.fillStyle = \`rgba(255,255,255,0.8)\`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, size / 4, 0, Math.PI * 2);
    ctx.fill();
  }

  _drawStreak(ctx, p, size) {
    const len = this.config.render.streakLength;
    const angle = Math.atan2(p.vy, p.vx);
    ctx.strokeStyle = \`rgba(\${p.r},\${p.g},\${p.b},0.6)\`;
    ctx.lineWidth = size / 2;
    ctx.beginPath();
    ctx.moveTo(p.x - Math.cos(angle) * size * len, p.y - Math.sin(angle) * size * len);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    ctx.fillStyle = \`rgb(\${p.r},\${p.g},\${p.b})\`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, size / 2, 0, Math.PI * 2);
    ctx.fill();
  }

  _drawSpark(ctx, p, size) {
    const len = this.config.render.streakLength || 3;
    ctx.strokeStyle = \`rgba(255,255,200,0.9)\`;
    ctx.lineWidth = size / 3;
    for (let i = 0; i < 3; i++) {
      const a = p.rotation + (i - 1) * 0.5;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + Math.cos(a) * size * len, p.y + Math.sin(a) * size * len);
      ctx.stroke();
    }
    ctx.fillStyle = \`rgb(\${p.r},\${p.g},\${p.b})\`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, size / 2, 0, Math.PI * 2);
    ctx.fill();
  }

  _drawStar(ctx, cx, cy, spikes, outerR, innerR) {
    let rot = Math.PI / 2 * 3;
    let x = cx, y = cy;
    const step = Math.PI / spikes;
    ctx.beginPath();
    ctx.moveTo(cx, cy - outerR);
    for (let i = 0; i < spikes; i++) {
      x = cx + Math.cos(rot) * outerR;
      y = cy + Math.sin(rot) * outerR;
      ctx.lineTo(x, y);
      rot += step;
      x = cx + Math.cos(rot) * innerR;
      y = cy + Math.sin(rot) * innerR;
      ctx.lineTo(x, y);
      rot += step;
    }
    ctx.closePath();
    ctx.fill();
  }

  /* ---- Presets --------------------------------------------------------- */
  applyPreset(name) {
    const p = this.presets[name];
    if (!p) return;
    this.config = JSON.parse(JSON.stringify(p));
    this.reset();
    this._syncUI();
    this._emitParticleEvent('particle:presetChanged', { presetName: name });
  }

  _syncUI() {
    // Rebuild sidebar controls with current values
    const scrollWrap = this.ui.sidebar.querySelector('.pe-sidebar > div') || this.ui.sidebar.children[1];
    // Force refresh by re-initializing controls — in a production app we'd
    // update each slider individually. For this demo we just let the config
    // values propagate on the next frame.
  }

  /* ---- Timeline keyframes ---------------------------------------------- */
  _addKeyframe() {
    const frame = this.timeline.currentFrame;
    const existing = this.timeline.keyframes.findIndex(k => k.frame === frame);
    const snapshot = JSON.parse(JSON.stringify(this.config));
    if (existing >= 0) {
      this.timeline.keyframes[existing].config = snapshot;
    } else {
      this.timeline.keyframes.push({ frame, config: snapshot });
      this.timeline.keyframes.sort((a, b) => a.frame - b.frame);
    }
  }

  _applyKeyframeBlend() {
    const kfs = this.timeline.keyframes;
    if (kfs.length === 0) return;
    const frame = this.timeline.currentFrame;

    // Find surrounding keyframes
    let prev = null, next = null;
    for (let i = 0; i < kfs.length; i++) {
      if (kfs[i].frame <= frame) prev = kfs[i];
      if (kfs[i].frame >= frame && !next) next = kfs[i];
    }
    if (!prev) prev = kfs[0];
    if (!next) next = kfs[kfs.length - 1];

    if (prev === next || prev.frame === next.frame) return;

    const t = (frame - prev.frame) / (next.frame - prev.frame);
    this._lerpConfig(prev.config, next.config, t);
  }

  _lerpConfig(a, b, t) {
    const cfg = this.config;
    cfg.emission.rate = a.emission.rate + (b.emission.rate - a.emission.rate) * t;
    cfg.emission.burstCount = Math.round(a.emission.burstCount + (b.emission.burstCount - a.emission.burstCount) * t);
    cfg.lifetime.min = a.lifetime.min + (b.lifetime.min - a.lifetime.min) * t;
    cfg.lifetime.max = a.lifetime.max + (b.lifetime.max - a.lifetime.max) * t;
    cfg.speed.min = a.speed.min + (b.speed.min - a.speed.min) * t;
    cfg.speed.max = a.speed.max + (b.speed.max - a.speed.max) * t;
    cfg.size.start = a.size.start + (b.size.start - a.size.start) * t;
    cfg.size.end = a.size.end + (b.size.end - a.size.end) * t;
    cfg.physics.gravity.x = a.physics.gravity.x + (b.physics.gravity.x - a.physics.gravity.x) * t;
    cfg.physics.gravity.y = a.physics.gravity.y + (b.physics.gravity.y - a.physics.gravity.y) * t;
    cfg.physics.turbulence.strength = a.physics.turbulence.strength + (b.physics.turbulence.strength - a.physics.turbulence.strength) * t;
  }

  /* ---- Export ---------------------------------------------------------- */
  exportJSON() {
    const data = {
      version: '1.0',
      config: this.config,
      keyframes: this.timeline.keyframes,
      exportedAt: new Date().toISOString(),
    };
    const json = JSON.stringify(data, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = this.container.ownerDocument.createElement('a');
    a.href = url;
    a.download = 'particle-preset.json';
    a.click();
    URL.revokeObjectURL(url);
    return json;
  }

  /* ---- EventBus helpers ------------------------------------------------ */
  _buildEmitConfig() {
    const c = this.config;
    return {
      rate: c.emission.rate,
      lifeMin: c.lifetime.min,
      lifeMax: c.lifetime.max,
      speedMin: c.speed.min,
      speedMax: c.speed.max,
      sizeMin: c.size.start,
      sizeMax: c.size.end,
      colors: c.color,
      shapes: [c.emitterShape],
      gravity: c.physics.gravity,
      wind: c.physics.wind,
      turbulence: c.physics.turbulence.strength,
      rotationMode: c.rotation.dynamicRotation ? 'dynamic' : 'random',
      renderMode: c.render.mode,
    };
  }

  _emitParticleEvent(type, extra) {
    var cfg = this._buildEmitConfig();
    window.VENGIANCE.EventBus.emit(type, Object.assign({ config: cfg }, extra || {}));
  }
}
`;
}

export { generateParticleEditorJS };
export function generateJS() { return generateParticleEditorJS(); }
