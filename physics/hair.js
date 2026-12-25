import { Vec3, Random } from '../core/math.js';
import { createPerlin } from '../core/noise.js';

const V = {
  add: (a, b) => new Vec3(a.x + b.x, a.y + b.y, a.z + b.z),
  sub: (a, b) => new Vec3(a.x - b.x, a.y - b.y, a.z - b.z),
  scale: (v, s) => new Vec3(v.x * s, v.y * s, v.z * s),
  dot: (a, b) => a.x * b.x + a.y * b.y + a.z * b.z,
  cross: (a, b) => new Vec3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x),
  len: (v) => Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z),
  lenSq: (v) => v.x * v.x + v.y * v.y + v.z * v.z,
  norm: (v) => { const l = Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z); return l > 1e-8 ? new Vec3(v.x / l, v.y / l, v.z / l) : new Vec3(0, 1, 0); },
  dist: (a, b) => { const dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z; return Math.sqrt(dx * dx + dy * dy + dz * dz); },
  distSq: (a, b) => { const dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z; return dx * dx + dy * dy + dz * dz; },
  lerp: (a, b, t) => new Vec3(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t),
  clone: (v) => new Vec3(v.x, v.y, v.z)
};

function _clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }
function _sq(x) { return x * x; }

class StrandVertex {
  constructor(pos) {
    this.position = pos.clone();
    this.prevPosition = pos.clone();
    this.velocity = new Vec3();
    this.invMass = 1;
  }
}

class Strand {
  constructor(rootPos, rootNormal, params) {
    this.rootPos = rootPos.clone();
    this.rootNormal = rootNormal.clone();
    this.length = params.length || 0.2;
    this.segments = params.segments || 10;
    this.thickness = params.thickness || 0.001;
    this.curlStrength = params.curlStrength || 0;
    this.curlFrequency = params.curlFrequency || 4;
    this.clumpIndex = params.clumpIndex || 0;
    this.clumpWeight = params.clumpWeight || 0;
    this.colorRoot = params.colorRoot ? { r: params.colorRoot.r, g: params.colorRoot.g, b: params.colorRoot.b } : { r: 0.3, g: 0.2, b: 0.15 };
    this.colorTip = params.colorTip ? { r: params.colorTip.r, g: params.colorTip.g, b: params.colorTip.b } : { r: 0.5, g: 0.4, b: 0.3 };
    this.frizzOffset = params.frizzOffset || 0;
    this.noisePhase = params.noisePhase || 0;
    this.segmentLength = this.length / this.segments;
    this.phase = Math.random() * Math.PI * 2;
    this.vertices = [];
    this.restLengths = [];
    this.restAngles = [];
    this._build(params.curlShape || 'straight', params.noise);
  }

  _build(curlShape, noise) {
    for (let i = 0; i <= this.segments; i++) {
      const t = i / this.segments;
      const dir = this.rootNormal.clone();
      let offset = new Vec3();
      if (curlShape === 'wavy') {
        const wave = Math.sin(t * this.curlFrequency * Math.PI * 2 + this.noisePhase) * this.curlStrength * t;
        const wave2 = Math.cos(t * this.curlFrequency * Math.PI * 2.3 + this.noisePhase * 1.7) * this.curlStrength * t * 0.6;
        offset = new Vec3(wave, 0, wave2);
      } else if (curlShape === 'curly') {
        const spiralR = this.curlStrength * t;
        const spiralAngle = t * this.curlFrequency * Math.PI * 2 + this.noisePhase;
        offset = new Vec3(Math.cos(spiralAngle) * spiralR, 0, Math.sin(spiralAngle) * spiralR);
      } else if (curlShape === 'kinky') {
        const zb = Math.sin(t * this.curlFrequency * 12 + this.noisePhase) * this.curlStrength * t * 0.5;
        const xb = Math.cos(t * this.curlFrequency * 8 + this.noisePhase * 0.7) * this.curlStrength * t * 0.5;
        const zig = (Math.floor(t * this.curlFrequency * 4) % 2 === 0) ? 1 : -1;
        offset = new Vec3(xb + zig * this.curlStrength * 0.3 * t, zb * 0.5, zb);
      }
      if (noise) {
        const n = noise.noise(t * 10 + this.noisePhase, this.frizzOffset, 0) * 0.002;
        offset.x += n; offset.z += n * 0.7;
      }
      const pos = V.add(this.rootPos, V.add(V.scale(dir, t * this.length), offset));
      this.vertices.push(new StrandVertex(pos));
      if (i > 0) {
        this.restLengths.push(V.dist(this.vertices[i - 1].position, this.vertices[i].position));
      }
    }
    for (let i = 1; i < this.segments; i++) {
      const v0 = this.vertices[i - 1].position;
      const v1 = this.vertices[i].position;
      const v2 = this.vertices[i + 1].position;
      const e0 = V.norm(V.sub(v1, v0));
      const e1 = V.norm(V.sub(v2, v1));
      this.restAngles.push(Math.acos(_clamp(V.dot(e0, e1), -1, 1)));
    }
  }

  getTipPosition() {
    return this.vertices[this.vertices.length - 1].position;
  }

  getRestAngle(i) {
    if (i < 0 || i >= this.restAngles.length) return 0;
    return this.restAngles[i];
  }
}

export class VENGIANCE_Hair {
  constructor(params = {}) {
    this.strands = [];
    this.seed = params.seed || Math.random() * 2147483647;
    this.rng = new Random(this.seed);
    this.noise = createPerlin(Math.floor(this.rng.next() * 2147483647));
    this.frizzNoise = createPerlin(Math.floor(this.rng.next() * 2147483647));

    this.strandCount = _clamp(params.strandCount || 5000, 1000, 100000);
    this.strandSegments = params.strandSegments || 10;
    this.strandLength = params.strandLength || 0.2;
    this.strandThickness = params.strandThickness || 0.001;

    this.gravity = params.gravity !== undefined ? params.gravity : new Vec3(0, -1.5, 0);
    this.damping = params.damping || 0.98;
    this.windStrength = params.windStrength || 0.3;
    this.windDirection = params.windDirection || new Vec3(1, 0.1, 0.5);
    this.windTurbulence = params.windTurbulence || 0.2;
    this.windTime = 0;

    this.stretchStiffness = params.stretchStiffness || 0.8;
    this.stretchAllowance = _clamp(params.stretchAllowance || 0.03, 0.01, 0.05);
    this.bendingStiffness = params.bendingStiffness || 0.5;

    this.frizzStrength = params.frizzStrength || 0.002;
    this.clumpStrength = params.clumpStrength || 0.3;
    this.clumpRadius = params.clumpRadius || 0.008;

    this.curlShape = params.curlShape || 'straight';
    this.curlStrength = params.curlStrength || 0;
    this.curlFrequency = params.curlFrequency || 4;

    this.colorRoot = params.colorRoot || { r: 0.3, g: 0.2, b: 0.15 };
    this.colorTip = params.colorTip || { r: 0.5, g: 0.4, b: 0.3 };
    this.colorVariation = params.colorVariation || 0.1;

    this.colliders = [];
    this.useSelfCollision = params.useSelfCollision || false;
    this.selfCollisionRadius = params.selfCollisionRadius || 0.0005;

    this.meshPositions = params.meshPositions || [];
    this.meshIndices = params.meshIndices || [];
    this.collisionMargin = params.collisionMargin || 0.002;

    this.lodDistances = params.lodDistances || [5, 15, 30];
    this.lodReductions = params.lodReductions || [1, 0.5, 0.25];
    this.lodCameraPosition = new Vec3();

    this._time = 0;
    this._clumpCenters = [];
    this._bvhNodes = [];

    this._initStrands();
  }

  _initStrands() {
    this.strands = [];
    if (this.meshPositions.length > 0 && this.meshIndices.length > 0) {
      this._growOnMesh();
    } else {
      this._growOnScalp();
    }
    this._buildClumps();
  }

  _growOnScalp() {
    const scalpRadius = 0.09;
    const scalpCenter = new Vec3(0, 1.65, 0);
    const samples = this._poissonDiscSampleSphere(scalpRadius, this.strandCount);
    for (let i = 0; i < samples.length && this.strands.length < this.strandCount; i++) {
      const s = samples[i];
      const pos = V.add(scalpCenter, V.scale(s, scalpRadius));
      const normal = V.norm(s);
      if (s.y < -0.15) continue;
      if (this.strands.length % 1000 === 0 && this.strands.length > 0) {
        this.rng.next();
      }
      const strand = this._createStrandAt(pos, normal);
      this.strands.push(strand);
    }
  }

  _growOnMesh() {
    const pos = this.meshPositions;
    const idx = this.meshIndices;
    const surfaceArea = this._computeMeshArea(pos, idx);
    const targetDensity = this.strandCount / surfaceArea;
    const samples = this._poissonDiscSampleMesh(pos, idx, targetDensity);
    for (let i = 0; i < samples.length && this.strands.length < this.strandCount; i++) {
      const s = samples[i];
      const normal = this._meshNormal(s.bary, s.triangle, pos, idx);
      const worldPos = this._barycentricPosition(s.bary, s.triangle, pos, idx);
      const outward = V.add(worldPos, V.scale(normal, 0.002));
      const strand = this._createStrandAt(outward, normal);
      this.strands.push(strand);
    }
  }

  _computeMeshArea(positions, indices) {
    let area = 0;
    for (let i = 0; i < indices.length; i += 3) {
      const a = V.sub(new Vec3(positions[indices[i] * 3], positions[indices[i] * 3 + 1], positions[indices[i] * 3 + 2]),
                      new Vec3(positions[indices[i + 1] * 3], positions[indices[i + 1] * 3 + 1], positions[indices[i + 1] * 3 + 2]));
      const b = V.sub(new Vec3(positions[indices[i] * 3], positions[indices[i] * 3 + 1], positions[indices[i] * 3 + 2]),
                      new Vec3(positions[indices[i + 2] * 3], positions[indices[i + 2] * 3 + 1], positions[indices[i + 2] * 3 + 2]));
      area += V.len(V.cross(a, b)) * 0.5;
    }
    return area;
  }

  _poissonDiscSampleMesh(positions, indices, density) {
    const cellSize = 1 / Math.sqrt(density) * 1.5;
    const grid = new Map();
    const samples = [];
    const radius = cellSize * 0.8;
    const faceCount = indices.length / 3;
    const faceAreas = new Float64Array(faceCount);
    let totalArea = 0;
    for (let i = 0; i < faceCount; i++) {
      const i3 = i * 3;
      const a = new Vec3(positions[indices[i3] * 3], positions[indices[i3] * 3 + 1], positions[indices[i3] * 3 + 2]);
      const b = new Vec3(positions[indices[i3 + 1] * 3], positions[indices[i3 + 1] * 3 + 1], positions[indices[i3 + 1] * 3 + 2]);
      const c = new Vec3(positions[indices[i3 + 2] * 3], positions[indices[i3 + 2] * 3 + 1], positions[indices[i3 + 2] * 3 + 2]);
      const ab = V.sub(b, a), ac = V.sub(c, a);
      faceAreas[i] = V.len(V.cross(ab, ac)) * 0.5;
      totalArea += faceAreas[i];
    }
    for (let i = 0; i < faceCount; i++) {
      faceAreas[i] /= totalArea;
    }
    const pdf = faceAreas;
    const targetCount = Math.min(this.strandCount, Math.floor(totalArea * density));
    let attempts = 0;
    while (samples.length < targetCount && attempts < targetCount * 10) {
      attempts++;
      let r = this.rng.next();
      let triIdx = 0;
      let cum = 0;
      for (let j = 0; j < faceCount; j++) {
        cum += pdf[j];
        if (r <= cum) { triIdx = j; break; }
        triIdx = faceCount - 1;
      }
      const i3 = triIdx * 3;
      const a = new Vec3(positions[indices[i3] * 3], positions[indices[i3] * 3 + 1], positions[indices[i3] * 3 + 2]);
      const b = new Vec3(positions[indices[i3 + 1] * 3], positions[indices[i3 + 1] * 3 + 1], positions[indices[i3 + 1] * 3 + 2]);
      const c = new Vec3(positions[indices[i3 + 2] * 3], positions[indices[i3 + 2] * 3 + 1], positions[indices[i3 + 2] * 3 + 2]);
      const r1 = Math.sqrt(this.rng.next()), r2 = this.rng.next();
      const bary = new Vec3(1 - r1, r1 * (1 - r2), r1 * r2);
      const p = V.add(a, V.add(V.scale(V.sub(b, a), bary.y), V.scale(V.sub(c, a), bary.z)));
      const gx = Math.floor(p.x / cellSize), gy = Math.floor(p.y / cellSize), gz = Math.floor(p.z / cellSize);
      const key = `${gx}:${gy}:${gz}`;
      if (grid.has(key)) continue;
      let tooClose = false;
      for (const [k, _] of grid) {
        const parts = k.split(':').map(Number);
        if (Math.abs(parts[0] - gx) > 1 || Math.abs(parts[1] - gy) > 1 || Math.abs(parts[2] - gz) > 1) continue;
        tooClose = true;
        break;
      }
      if (tooClose) continue;
      grid.set(key, true);
      samples.push({ bary, triangle: triIdx });
    }
    return samples;
  }

  _poissonDiscSampleSphere(radius, count) {
    const samples = [];
    const cellSize = radius * 2 / Math.cbrt(count);
    const grid = new Map();
    let attempts = 0;
    while (samples.length < count && attempts < count * 20) {
      attempts++;
      const theta = this.rng.next() * Math.PI * 2;
      const phi = Math.acos(2 * this.rng.next() - 1);
      const r = radius * Math.cbrt(this.rng.next());
      const p = new Vec3(Math.sin(phi) * Math.cos(theta) * r, Math.cos(phi) * r, Math.sin(phi) * Math.sin(theta) * r);
      if (p.y < -radius * 0.3) continue;
      const gx = Math.floor(p.x / cellSize), gy = Math.floor(p.y / cellSize), gz = Math.floor(p.z / cellSize);
      const key = `${gx}:${gy}:${gz}`;
      if (grid.has(key)) continue;
      let tooClose = false;
      for (let j = Math.max(0, samples.length - 50); j < samples.length; j++) {
        if (V.dist(samples[j], p) < cellSize * 0.7) { tooClose = true; break; }
      }
      if (tooClose) continue;
      grid.set(key, true);
      samples.push(p);
    }
    return samples;
  }

  _meshNormal(bary, triIdx, positions, indices) {
    const i3 = triIdx * 3;
    const a = new Vec3(positions[indices[i3] * 3], positions[indices[i3] * 3 + 1], positions[indices[i3] * 3 + 2]);
    const b = new Vec3(positions[indices[i3 + 1] * 3], positions[indices[i3 + 1] * 3 + 1], positions[indices[i3 + 1] * 3 + 2]);
    const c = new Vec3(positions[indices[i3 + 2] * 3], positions[indices[i3 + 2] * 3 + 1], positions[indices[i3 + 2] * 3 + 2]);
    const n = V.norm(V.cross(V.sub(b, a), V.sub(c, a)));
    return n.y < 0 ? V.scale(n, -1) : n;
  }

  _barycentricPosition(bary, triIdx, positions, indices) {
    const i3 = triIdx * 3;
    const a = new Vec3(positions[indices[i3] * 3], positions[indices[i3] * 3 + 1], positions[indices[i3] * 3 + 2]);
    const b = new Vec3(positions[indices[i3 + 1] * 3], positions[indices[i3 + 1] * 3 + 1], positions[indices[i3 + 1] * 3 + 2]);
    const c = new Vec3(positions[indices[i3 + 2] * 3], positions[indices[i3 + 2] * 3 + 1], positions[indices[i3 + 2] * 3 + 2]);
    return V.add(a, V.add(V.scale(V.sub(b, a), bary.y), V.scale(V.sub(c, a), bary.z)));
  }

  _createStrandAt(pos, normal) {
    const clumpIdx = Math.floor(this.rng.next() * Math.max(1, this._clumpCenters.length || this.strandCount * 0.05));
    const t = this.rng.next();
    const colorR = { r: this.colorRoot.r + (this.rng.next() - 0.5) * this.colorVariation,
                     g: this.colorRoot.g + (this.rng.next() - 0.5) * this.colorVariation,
                     b: this.colorRoot.b + (this.rng.next() - 0.5) * this.colorVariation };
    const colorT = { r: this.colorTip.r + (this.rng.next() - 0.5) * this.colorVariation,
                     g: this.colorTip.g + (this.rng.next() - 0.5) * this.colorVariation,
                     b: this.colorTip.b + (this.rng.next() - 0.5) * this.colorVariation };
    const thickness = this.strandThickness * (0.5 + this.rng.next() * 1.0);
    const length = this.strandLength * (0.7 + this.rng.next() * 0.6);
    const curlS = this.curlStrength * (0.5 + this.rng.next() * 1.0);
    const curlFreq = this.curlFrequency * (0.8 + this.rng.next() * 0.4);
    return new Strand(pos, normal, {
      length,
      segments: this.strandSegments,
      thickness,
      curlStrength: curlS,
      curlFrequency: curlFreq,
      curlShape: this.curlShape,
      clumpIndex: clumpIdx,
      clumpWeight: 0,
      colorRoot: colorR,
      colorTip: colorT,
      frizzOffset: this.rng.next() * 100,
      noisePhase: this.rng.next() * Math.PI * 2,
      noise: this.frizzNoise
    });
  }

  _buildClumps() {
    const clumpCount = Math.max(1, Math.floor(this.strands.length * 0.05));
    this._clumpCenters = [];
    for (let i = 0; i < clumpCount; i++) {
      const idx = Math.floor(this.rng.next() * this.strands.length);
      const strand = this.strands[idx];
      if (strand) {
        this._clumpCenters.push(strand.rootPos.clone());
      }
    }
    for (const strand of this.strands) {
      let minDist = Infinity;
      let clumpIdx = 0;
      for (let j = 0; j < this._clumpCenters.length; j++) {
        const d = V.dist(strand.rootPos, this._clumpCenters[j]);
        if (d < minDist) { minDist = d; clumpIdx = j; }
      }
      strand.clumpIndex = clumpIdx;
      strand.clumpWeight = Math.exp(-minDist * minDist / (_sq(this.clumpRadius) * 10));
    }
  }

  addCollider(type, params = {}) {
    this.colliders.push({ type, params });
  }

  clearColliders() {
    this.colliders.length = 0;
  }

  setCameraPosition(pos) {
    if (pos) this.lodCameraPosition.copy(pos);
  }

  simulate(dt) {
    this._time += dt;
    this.windTime += dt;

    const lodFactor = this._computeLOD();
    const activeCount = Math.floor(this.strands.length * lodFactor);
    const stepSize = Math.max(1, Math.floor(this.strands.length / Math.max(1, activeCount)));
    const windDir = V.norm(this.windDirection);

    const subSteps = 4;
    const subDt = dt / subSteps;

    for (let step = 0; step < subSteps; step++) {
      for (let s = 0; s < this.strands.length; s += stepSize) {
        const strand = this.strands[s];
        this._applyExternalForces(strand, subDt, windDir);
      }

      for (let s = 0; s < this.strands.length; s += stepSize) {
        const strand = this.strands[s];
        this._applyStretchConstraints(strand);
        this._applyBendingConstraints(strand);
      }

      for (let s = 0; s < this.strands.length; s += stepSize) {
        const strand = this.strands[s];
        this._applyCollisions(strand);
        this._applyFrizz(strand);
        this._applyClumping(strand);
      }

      if (this.useSelfCollision) {
        this._selfCollision(stepSize);
      }
    }

    for (let s = 0; s < this.strands.length; s += stepSize) {
      const strand = this.strands[s];
      for (let i = 0; i < strand.vertices.length; i++) {
        const v = strand.vertices[i];
        v.velocity = V.scale(V.sub(v.position, v.prevPosition), 1 / Math.max(dt, 1e-8));
        v.prevPosition.copy(v.position);
      }
    }
  }

  _computeLOD() {
    const dist = V.len(this.lodCameraPosition);
    for (let i = 0; i < this.lodDistances.length; i++) {
      if (dist < this.lodDistances[i]) return this.lodReductions[i];
    }
    return this.lodReductions[this.lodReductions.length - 1] || 0.1;
  }

  _applyExternalForces(strand, dt, windDir) {
    const vertices = strand.vertices;
    const grav = this.gravity;

    for (let i = 1; i < vertices.length; i++) {
      const v = vertices[i];
      const t = i / vertices.length;
      const windNoise = this.noise.noise(
        v.position.x * 0.5 + this._time * 0.3,
        v.position.y * 0.5 + this._time * 0.2,
        v.position.z * 0.5 + strand.noisePhase
      );
      const windMag = this.windStrength * (0.5 + t * 0.5) * (1 + windNoise * this.windTurbulence);
      const windForce = V.scale(windDir, windMag);
      const gravityForce = V.scale(grav, t * 0.5 + 0.5);
      const totalForce = V.add(gravityForce, windForce);

      const vel = v.velocity;
      vel.x += totalForce.x * dt * (1 - this.damping);
      vel.y += totalForce.y * dt * (1 - this.damping);
      vel.z += totalForce.z * dt * (1 - this.damping);
      vel.scale(this.damping);

      const newPos = V.add(v.position, V.scale(vel, dt));
      v.prevPosition.copy(v.position);
      v.position.copy(newPos);
    }
  }

  _applyStretchConstraints(strand) {
    const verts = strand.vertices;
    const stiffness = this.stretchStiffness;
    const allowance = this.stretchAllowance;

    for (let iter = 0; iter < 3; iter++) {
      for (let i = 0; i < verts.length - 1; i++) {
        const v0 = verts[i];
        const v1 = verts[i + 1];
        const delta = V.sub(v1.position, v0.position);
        const dist = V.len(delta);
        const rest = strand.restLengths[i];
        if (dist < 1e-10) continue;
        const diff = dist - rest;
        if (Math.abs(diff) > rest * allowance) {
          const correction = diff * 0.5 * stiffness;
          const dir = V.scale(delta, 1 / dist);
          if (i === 0) {
            v1.position = V.sub(v1.position, V.scale(dir, correction * 2));
          } else {
            v0.position = V.add(v0.position, V.scale(dir, correction));
            v1.position = V.sub(v1.position, V.scale(dir, correction));
          }
        }
      }
    }
  }

  _applyBendingConstraints(strand) {
    const verts = strand.vertices;
    const stiffness = this.bendingStiffness;

    for (let i = 1; i < verts.length - 1; i++) {
      const v0 = verts[i - 1];
      const v1 = verts[i];
      const v2 = verts[i + 1];

      const e0 = V.sub(v1.position, v0.position);
      const e1 = V.sub(v2.position, v1.position);
      const len0 = V.len(e0);
      const len1 = V.len(e1);
      if (len0 < 1e-10 || len1 < 1e-10) continue;

      const d0 = V.scale(e0, 1 / len0);
      const d1 = V.scale(e1, 1 / len1);
      const cosAngle = _clamp(V.dot(d0, d1), -1, 1);
      const angle = Math.acos(cosAngle);
      const restAngle = strand.restAngles[i - 1];
      const angleDiff = angle - restAngle;

      if (Math.abs(angleDiff) < 0.001) continue;

      const correction = angleDiff * stiffness;
      const axis = V.norm(V.cross(d0, d1));
      if (!axis) continue;

      const rot0 = V.cross(d0, V.scale(axis, correction * 0.3));
      const rot1 = V.cross(d1, V.scale(axis, correction * 0.3));

      if (i > 1) {
        v0.position = V.add(v0.position, V.scale(rot0, len0 * 0.5));
      }
      v1.position = V.add(v1.position, V.add(V.scale(V.neg(rot0), len0 * 0.5), V.scale(rot1, len1 * 0.5)));
      if (i < verts.length - 2) {
        v2.position = V.add(v2.position, V.scale(V.neg(rot1), len1 * 0.5));
      }
    }
  }

  _applyCollisions(strand) {
    const verts = strand.vertices;
    const margin = this.collisionMargin;

    for (const collider of this.colliders) {
      const { type, params } = collider;
      for (let i = 0; i < verts.length; i++) {
        const v = verts[i];
        const p = v.position;
        let correction = null;

        if (type === 'sphere') {
          const center = params.center || new Vec3();
          const r = params.radius || 0.1;
          const d = V.sub(p, center);
          const dist = V.len(d);
          const targetDist = r + margin;
          if (dist < targetDist && dist > 1e-8) {
            correction = V.scale(d, (targetDist - dist) / dist);
          }
        } else if (type === 'capsule') {
          const a = params.a || new Vec3(0, -0.5, 0);
          const b = params.b || new Vec3(0, 0.5, 0);
          const r = params.radius || 0.05;
          const ab = V.sub(b, a);
          const abLenSq = V.lenSq(ab);
          if (abLenSq < 1e-10) continue;
          const t = _clamp(V.dot(V.sub(p, a), ab) / abLenSq, 0, 1);
          const closest = V.add(a, V.scale(ab, t));
          const d = V.sub(p, closest);
          const dist = V.len(d);
          const targetDist = r + margin;
          if (dist < targetDist && dist > 1e-8) {
            correction = V.scale(d, (targetDist - dist) / dist);
          }
        } else if (type === 'plane') {
          const normal = V.norm(params.normal || new Vec3(0, 1, 0));
          const offset = params.offset || 0;
          const d = V.dot(p, normal) - offset;
          if (d < margin) {
            correction = V.scale(normal, margin - d);
          }
        } else if (type === 'mesh') {
          correction = this._sdfCollision(p, margin);
        }

        if (correction) {
          v.position = V.add(v.position, correction);
        }
      }
    }
  }

  _sdfCollision(p, margin) {
    const pos = this.meshPositions;
    const idx = this.meshIndices;
    let minDist = Infinity;
    let bestNormal = null;

    for (let i = 0; i < idx.length; i += 3) {
      const a = new Vec3(pos[idx[i] * 3], pos[idx[i] * 3 + 1], pos[idx[i] * 3 + 2]);
      const b = new Vec3(pos[idx[i + 1] * 3], pos[idx[i + 1] * 3 + 1], pos[idx[i + 1] * 3 + 2]);
      const c = new Vec3(pos[idx[i + 2] * 3], pos[idx[i + 2] * 3 + 1], pos[idx[i + 2] * 3 + 2]);

      const ab = V.sub(b, a), ac = V.sub(c, a);
      const n = V.norm(V.cross(ab, ac));
      if (!n) continue;

      const d = V.dot(V.sub(p, a), n);
      const absD = Math.abs(d);
      if (absD < minDist) {
        const proj = V.sub(p, V.scale(n, d));
        const bary = this._pointInTriangle(proj, a, b, c);
        if (bary) {
          minDist = absD;
          bestNormal = V.scale(n, d > 0 ? 1 : -1);
        }
      }
    }

    if (bestNormal && minDist < margin) {
      return V.scale(bestNormal, margin - minDist);
    }
    return null;
  }

  _pointInTriangle(p, a, b, c) {
    const v0 = V.sub(c, a);
    const v1 = V.sub(b, a);
    const v2 = V.sub(p, a);
    const dot00 = V.dot(v0, v0);
    const dot01 = V.dot(v0, v1);
    const dot02 = V.dot(v0, v2);
    const dot11 = V.dot(v1, v1);
    const dot12 = V.dot(v1, v2);
    const invDenom = 1 / (dot00 * dot11 - dot01 * dot01);
    if (!isFinite(invDenom)) return null;
    const u = (dot11 * dot02 - dot01 * dot12) * invDenom;
    const v = (dot00 * dot12 - dot01 * dot02) * invDenom;
    return (u >= 0 && v >= 0 && u + v <= 1);
  }

  _applyFrizz(strand) {
    if (this.frizzStrength < 1e-8) return;
    const verts = strand.vertices;
    const strength = this.frizzStrength;

    for (let i = 1; i < verts.length; i++) {
      const v = verts[i];
      const t = i / verts.length;
      const n = this.frizzNoise.noise(
        v.position.x * 8 + strand.frizzOffset,
        v.position.y * 8 + this._time * 0.5,
        v.position.z * 8 + strand.noisePhase
      );
      const displacement = n * strength * (t * 0.8 + 0.2);
      const dir1 = new Vec3(Math.sin(v.position.y * 13 + strand.frizzOffset), 0, Math.cos(v.position.z * 11 + strand.frizzOffset));
      const dir2 = V.cross(dir1, V.norm(V.sub(v.position, strand.vertices[i - 1].position)));
      const offset = V.scale(V.norm(V.add(dir1, V.scale(dir2, 0.5))), displacement);
      if (offset) v.position = V.add(v.position, offset);
    }
  }

  _applyClumping(strand) {
    if (this.clumpStrength < 1e-8 || this._clumpCenters.length === 0) return;
    const center = this._clumpCenters[strand.clumpIndex % this._clumpCenters.length];
    if (!center) return;
    const weight = strand.clumpWeight * this.clumpStrength;
    if (weight < 1e-8) return;
    const verts = strand.vertices;

    for (let i = 1; i < verts.length; i++) {
      const v = verts[i];
      const t = i / verts.length;
      const pullStrength = weight * (1 - t * 0.5);
      const dirToCenter = V.sub(new Vec3(center.x, v.position.y, center.z), v.position);
      const dist = V.len(dirToCenter);
      if (dist < 1e-8) continue;
      const pull = V.scale(dirToCenter, 1 / dist);
      const maxPull = 0.001 * pullStrength;
      v.position = V.add(v.position, V.scale(pull, maxPull));
    }
  }

  _selfCollision(stepSize) {
    const strands = this.strands;
    const radius = this.selfCollisionRadius;
    const radiusSq = radius * radius;

    for (let s = 0; s < strands.length; s += stepSize) {
      const strandA = strands[s];
      for (let si = 1; si < strandA.vertices.length; si++) {
        const va = strandA.vertices[si];
        for (let t = s + stepSize; t < strands.length; t += stepSize) {
          const strandB = strands[t];
          if (strandA.clumpIndex !== strandB.clumpIndex && this.rng.next() > 0.1) continue;
          const sib = Math.floor(this.rng.next() * (strandB.vertices.length - 1)) + 1;
          const vb = strandB.vertices[sib];
          const d = V.sub(va.position, vb.position);
          const distSq = V.lenSq(d);
          if (distSq < radiusSq && distSq > 1e-12) {
            const dist = Math.sqrt(distSq);
            const correction = (radius - dist) * 0.5;
            const dir = V.scale(d, 1 / dist);
            va.position = V.add(va.position, V.scale(dir, correction));
            vb.position = V.sub(vb.position, V.scale(dir, correction));
          }
        }
      }
    }
  }

  _marschnerAbsorption(lambda, distance) {
    const sigmaA = 40;
    const absorption = Math.exp(-sigmaA * distance * 2);
    return { r: Math.exp(-sigmaA * distance * (1 + 0.2)), g: absorption, b: absorption * 0.8 };
  }

  marschnerScatter(incident, view, normal, strandTangent, thickness) {
    const ior = 1.55;
    const cosThetaI = V.dot(incident, normal);
    const sinThetaI = Math.sqrt(1 - _clamp(cosThetaI * cosThetaI, 0, 1));
    const sinThetaT = sinThetaI / ior;
    const cosThetaT = Math.sqrt(1 - _clamp(sinThetaT * sinThetaT, 0, 1));

    const halfDirR = V.norm(V.add(incident, view));
    const rPath = Math.exp(-Math.acos(_clamp(V.dot(halfDirR, normal), -1, 1)) * 5);

    const refracted = V.add(V.scale(incident, 1 / ior), V.scale(normal, (cosThetaI - cosThetaT) / ior));
    const halfDirTT = V.norm(V.add(refracted, view));
    const ttDir = V.sub(view, refracted);
    const ttDist = V.len(ttDir) * thickness;
    const ttAbsorption = this._marschnerAbsorption(0, ttDist);
    const ttPath = Math.exp(-Math.acos(_clamp(V.dot(halfDirTT, normal), -1, 1)) * 3);

    const exitDir = V.sub(refracted, V.scale(normal, 2 * V.dot(refracted, normal)));
    const halfDirTRT = V.norm(V.add(exitDir, view));
    const trtDist = thickness * 2;
    const trtAbsorption = this._marschnerAbsorption(0, trtDist);
    const trtPath = Math.exp(-Math.acos(_clamp(V.dot(halfDirTRT, normal), -1, 1)) * 8);

    return {
      R: rPath * 0.7,
      TT: { r: ttPath * ttAbsorption.r * 0.5, g: ttPath * ttAbsorption.g * 0.5, b: ttPath * ttAbsorption.b * 0.5 },
      TRT: { r: trtPath * trtAbsorption.r * 0.3, g: trtPath * trtAbsorption.g * 0.3, b: trtPath * trtAbsorption.b * 0.3 }
    };
  }

  computeOpacity(cameraPosition) {
    const opacityMap = new Float32Array(this.strands.length);
    const strandPositions = new Float32Array(this.strands.length * 3);
    const camDir = V.norm(cameraPosition);

    for (let i = 0; i < this.strands.length; i++) {
      const s = this.strands[i];
      const tip = s.getTipPosition();
      strandPositions[i * 3] = tip.x;
      strandPositions[i * 3 + 1] = tip.y;
      strandPositions[i * 3 + 2] = tip.z;
    }

    for (let i = 0; i < this.strands.length; i++) {
      const s = this.strands[i];
      let shadow = 0;
      for (let v = 1; v < s.vertices.length; v++) {
        const p = s.vertices[v].position;
        const d = V.sub(p, cameraPosition);
        const depth = V.dot(d, camDir);
        const lateral = V.len(V.sub(d, V.scale(camDir, depth)));

        for (let j = 0; j < this.strands.length; j++) {
          if (i === j) continue;
          const tj = this.strands[j].getTipPosition();
          const dj = V.sub(tj, cameraPosition);
          const depthJ = V.dot(dj, camDir);
          if (depthJ > depth && depthJ - depth < 0.05) {
            const latJ = V.len(V.sub(dj, V.scale(camDir, depthJ)));
            if (latJ < 0.01) {
              shadow += (0.05 - (depthJ - depth)) * 20 * (0.01 - latJ) * 100;
            }
          }
        }
      }
      opacityMap[i] = _clamp(1 - shadow * 0.3, 0, 1);
    }
    return opacityMap;
  }

  getStrands() {
    const positions = [];
    const colors = [];
    const thicknesses = [];

    for (const strand of this.strands) {
      const strandPos = [];
      const strandColors = [];
      const strandThick = [];

      for (let i = 0; i < strand.vertices.length; i++) {
        const v = strand.vertices[i];
        const t = i / (strand.vertices.length - 1);
        strandPos.push(v.position.x, v.position.y, v.position.z);

        const r = strand.colorRoot.r + (strand.colorTip.r - strand.colorRoot.r) * t;
        const g = strand.colorRoot.g + (strand.colorTip.g - strand.colorRoot.g) * t;
        const b = strand.colorRoot.b + (strand.colorTip.b - strand.colorRoot.b) * t;
        strandColors.push(r, g, b);

        const taper = 1 - t * 0.6;
        const thick = strand.thickness * taper * (1 + this.frizzStrength * 5 * t);
        strandThick.push(thick);
      }

      positions.push(strandPos);
      colors.push(strandColors);
      thicknesses.push(strandThick);
    }

    return { positions, colors, thicknesses, strandCount: this.strands.length };
  }

  getStrandCount() {
    return this.strands.length;
  }

  dispose() {
    this.strands.length = 0;
    this._clumpCenters.length = 0;
    this.colliders.length = 0;
  }
}
