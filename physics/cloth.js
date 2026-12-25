import { Vec3, Quat } from '../core/math.js';
import { createPerlin } from '../core/noise.js';

let _constraintIdCounter = 0;

const _clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const _sq = (x) => x * x;

class Particle {
  constructor(pos) {
    this.position = pos.clone();
    this.prevPosition = pos.clone();
    this.velocity = new Vec3();
    this.inverseMass = 1;
    this.pinned = false;
    this.pinTarget = null;
    this.pinBody = null;
    this.pinOffset = new Vec3();
    this.pinLocal = new Vec3();
    this.normal = new Vec3();
  }
}

class DistanceConstraint {
  constructor(i1, i2, restLen, stiffness = 0.8, type = 'structural') {
    this.id = _constraintIdCounter++;
    this.i1 = i1;
    this.i2 = i2;
    this.restLen = restLen;
    this.stiffness = stiffness;
    this.type = type;
    this.broken = false;
    this.maxStrain = Infinity;
  }
}

class BendConstraint {
  constructor(t1, t2, stiffness = 0.5) {
    this.t1 = t1;
    this.t2 = t2;
    this.stiffness = stiffness;
    this.restAngle = 0;
    this.broken = false;
  }
}

class SpatialHash {
  constructor(cellSize = 2) {
    this.cellSize = cellSize;
    this.cells = new Map();
  }

  clear() { this.cells.clear(); }

  _key(cx, cy, cz) { return `${cx}:${cy}:${cz}`; }

  _coord(v) {
    return {
      x: Math.floor(v.x / this.cellSize),
      y: Math.floor(v.y / this.cellSize),
      z: Math.floor(v.z / this.cellSize)
    };
  }

  insert(index, pos) {
    const c = this._coord(pos);
    const key = this._key(c.x, c.y, c.z);
    let cell = this.cells.get(key);
    if (!cell) { cell = []; this.cells.set(key, cell); }
    cell.push(index);
  }

  query(pos) {
    const c = this._coord(pos);
    const result = [];
    for (let ox = -1; ox <= 1; ox++) {
      for (let oy = -1; oy <= 1; oy++) {
        for (let oz = -1; oz <= 1; oz++) {
          const key = this._key(c.x + ox, c.y + oy, c.z + oz);
          const cell = this.cells.get(key);
          if (cell) { for (const idx of cell) result.push(idx); }
        }
      }
    }
    return result;
  }
}

class TriangleCache {
  constructor() {
    this.edges = new Map();
  }

  addEdge(v1, v2) {
    const key = v1 < v2 ? `${v1}:${v2}` : `${v2}:${v1}`;
    let count = this.edges.get(key) || 0;
    this.edges.set(key, count + 1);
  }

  getBoundary() {
    const result = [];
    for (const [key, count] of this.edges) {
      if (count === 1) {
        const parts = key.split(':').map(Number);
        result.push(parts);
      }
    }
    return result;
  }
}

export class VENGIANCE_Cloth {
  constructor(params = {}) {
    this.vertices = [];
    this.indices = [];
    this.normals = [];
    this.particles = [];
    this.structuralConstraints = [];
    this.shearConstraints = [];
    this.bendConstraints = [];
    this.attachments = [];

    this.gravity = params.gravity ?? new Vec3(0, -9.81, 0);
    this.damping = params.damping ?? 0.05;
    this.friction = params.friction ?? 0.3;
    this.solverIterations = params.solverIterations ?? 5;
    this.fixedDt = params.fixedDt ?? 1 / 60;
    this.subSteps = params.subSteps ?? 2;
    this.maxStrain = params.maxStrain ?? Infinity;
    this.pressure = params.pressure ?? 0;
    this.airDensity = params.airDensity ?? 1.2;
    this.dragCoeff = params.dragCoeff ?? 0.02;
    this.selfCollisionDist = params.selfCollisionDist ?? 0.1;
    this.selfCollisionStiffness = params.selfCollisionStiffness ?? 0.5;
    this.enableSelfCollision = params.enableSelfCollision ?? true;
    this.enableTearing = params.enableTearing ?? false;
    this.enablePressure = params.enablePressure ?? false;
    this.enableDrag = params.enableDrag ?? false;
    this.enableLOD = params.enableLOD ?? false;
    this.lodFactor = params.lodFactor ?? 1;

    this.windStrength = params.windStrength ?? 0;
    this.windDirection = params.windDirection ? new Vec3(params.windDirection.x, params.windDirection.y, params.windDirection.z) : new Vec3(1, 0.1, 0.5);
    this.windVariation = params.windVariation ?? 0.5;
    this.windNoise = createPerlin(Math.random() * 2147483647);
    this._windTime = 0;

    this.selfHash = new SpatialHash(this.selfCollisionDist * 2);
    this._timeAccumulator = 0;
    this._triangleNormals = [];
    this._closedVolume = false;

    this.colliders = [];
    this.colliderBodies = [];
  }

  createFromGrid(widthSegs, heightSegs, width, height, origin = new Vec3(-width / 2, 0, -height / 2), rotation = 0) {
    const cols = widthSegs + 1;
    const rows = heightSegs + 1;
    const du = width / widthSegs;
    const dv = height / heightSegs;
    const cosR = Math.cos(rotation), sinR = Math.sin(rotation);

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const u = c * du;
        const v = r * dv;
        const x = origin.x + u * cosR - v * sinR;
        const y = origin.y;
        const z = origin.z + u * sinR + v * cosR;
        const p = new Particle(new Vec3(x, y, z));
        p.prevPosition = p.position.clone();
        this.particles.push(p);
      }
    }

    for (let r = 0; r < heightSegs; r++) {
      for (let c = 0; c < widthSegs; c++) {
        const i0 = r * cols + c;
        const i1 = r * cols + c + 1;
        const i2 = (r + 1) * cols + c;
        const i3 = (r + 1) * cols + c + 1;
        this.indices.push(i0, i1, i2);
        this.indices.push(i1, i3, i2);
      }
    }

    this._buildConstraints(cols, rows);
    this._updateNormals();
    return this;
  }

  createFromMesh(positions, indices) {
    for (const pos of positions) {
      const p = new Particle(pos);
      p.prevPosition = p.position.clone();
      this.particles.push(p);
    }
    this.indices = indices.slice();

    const edgeSet = new Set();
    const triNormalMap = new Map();
    for (let i = 0; i < this.indices.length; i += 3) {
      const a = this.indices[i], b = this.indices[i + 1], c = this.indices[i + 2];
      const pA = this.particles[a].position;
      const pB = this.particles[b].position;
      const pC = this.particles[c].position;
      const edge = (v1, v2) => {
        const key = v1 < v2 ? `${v1}:${v2}` : `${v2}:${v1}`;
        if (edgeSet.has(key)) return false;
        edgeSet.add(key);
        return true;
      };
      if (edge(a, b)) this._addStructural(a, b, pA, pB);
      if (edge(b, c)) this._addStructural(b, c, pB, pC);
      if (edge(c, a)) this._addStructural(c, a, pC, pA);

      const n = new Vec3();
      const ab = pB.clone().sub(pA);
      const ac = pC.clone().sub(pA);
      n.cross(ab, ac);
      const nLen = n.length();
      if (nLen > 1e-10) n.scale(1 / nLen);

      for (const idx of [a, b, c]) {
        if (!triNormalMap.has(idx)) triNormalMap.set(idx, []);
        triNormalMap.get(idx).push(n);
      }
    }

    this._buildBendConstraints();
    this._updateNormals();
    return this;
  }

  _addStructural(i1, i2, p1, p2) {
    const rest = p1.distanceTo(p2);
    const c = new DistanceConstraint(i1, i2, rest, 0.9, 'structural');
    c.maxStrain = this.maxStrain;
    this.structuralConstraints.push(c);
  }

  _buildConstraints(cols, rows) {
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        const p = this.particles[idx];
        if (c < cols - 1) {
          const ri = r * cols + c + 1;
          this._addStructural(idx, ri, p.position, this.particles[ri].position);
        }
        if (r < rows - 1) {
          const bi = (r + 1) * cols + c;
          this._addStructural(idx, bi, p.position, this.particles[bi].position);
        }
      }
    }

    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < cols - 1; c++) {
        const i0 = r * cols + c;
        const i1 = r * cols + c + 1;
        const i2 = (r + 1) * cols + c;
        const i3 = (r + 1) * cols + c + 1;
        const d1 = this.particles[i1].position.distanceTo(this.particles[i2].position);
        const d2 = this.particles[i0].position.distanceTo(this.particles[i3].position);
        this.shearConstraints.push(new DistanceConstraint(i1, i2, d1, 0.5, 'shear'));
        this.shearConstraints.push(new DistanceConstraint(i0, i3, d2, 0.5, 'shear'));
      }
    }

    this._buildBendConstraints();
  }

  _buildBendConstraints() {
    const triAdj = new Map();
    for (let i = 0; i < this.indices.length; i += 3) {
      const a = this.indices[i], b = this.indices[i + 1], c = this.indices[i + 2];
      const addEdge = (v1, v2, triIdx) => {
        const key = v1 < v2 ? `${v1}:${v2}` : `${v2}:${v1}`;
        if (!triAdj.has(key)) triAdj.set(key, []);
        triAdj.get(key).push(triIdx);
      };
      addEdge(a, b, i);
      addEdge(b, c, i);
      addEdge(c, a, i);
    }

    for (const [key, tris] of triAdj) {
      if (tris.length === 2 && tris[0] !== tris[1]) {
        const bc = new BendConstraint(tris[0], tris[1], 0.3);
        const t1 = [this.indices[tris[0]], this.indices[tris[0] + 1], this.indices[tris[0] + 2]];
        const t2 = [this.indices[tris[1]], this.indices[tris[1] + 1], this.indices[tris[1] + 2]];
        const n1 = this._triNormal(t1);
        const n2 = this._triNormal(t2);
        bc.restAngle = Math.acos(_clamp(n1.dot(n2), -1, 1));
        this.bendConstraints.push(bc);
      }
    }
  }

  _triNormal(tri) {
    const a = this.particles[tri[0]].position;
    const b = this.particles[tri[1]].position;
    const c = this.particles[tri[2]].position;
    const ab = b.clone().sub(a);
    const ac = c.clone().sub(a);
    const n = ab.cross(ac);
    const nl = n.length();
    return nl > 1e-10 ? n.scale(1 / nl) : new Vec3(0, 1, 0);
  }

  _updateNormals() {
    const n = this.particles.length;
    this.normals = new Array(n);
    for (let i = 0; i < n; i++) this.normals[i] = new Vec3();

    for (let i = 0; i < this.indices.length; i += 3) {
      const a = this.indices[i], b = this.indices[i + 1], c = this.indices[i + 2];
      const pA = this.particles[a].position;
      const pB = this.particles[b].position;
      const pC = this.particles[c].position;
      const ab = pB.clone().sub(pA);
      const ac = pC.clone().sub(pA);
      const triN = ab.cross(ac);
      const nl = triN.length();
      if (nl > 1e-10) triN.scale(1 / nl);
      this.normals[a].add(triN);
      this.normals[b].add(triN);
      this.normals[c].add(triN);
    }

    for (let i = 0; i < n; i++) {
      const len = this.normals[i].length();
      if (len > 1e-10) this.normals[i].scale(1 / len);
      this.particles[i].normal = this.normals[i];
    }
  }

  pinVertex(index, target = null, body = null) {
    if (index < 0 || index >= this.particles.length) return;
    const p = this.particles[index];
    p.pinned = true;
    if (target) {
      p.pinTarget = target.clone();
      p.pinOffset = target.clone().sub(p.position);
    }
    p.pinBody = body;
    if (body) {
      const local = p.position.clone().sub(body.position);
      p.pinLocal = local;
      p.pinOffset = new Vec3();
    }
  }

  unpinVertex(index) {
    if (index < 0 || index >= this.particles.length) return;
    const p = this.particles[index];
    p.pinned = false;
    p.pinTarget = null;
    p.pinBody = null;
  }

  addCollider(collider, body = null) {
    this.colliders.push(collider);
    this.colliderBodies.push(body);
  }

  clearColliders() {
    this.colliders.length = 0;
    this.colliderBodies.length = 0;
  }

  _applyWind() {
    if (this.windStrength === 0) return;
    const n = this.particles.length;
    for (let i = 0; i < n; i++) {
      const p = this.particles[i];
      if (p.inverseMass === 0 || p.pinned) continue;
      const nv = this.windNoise.fbm(
        p.position.x * 0.1 + this._windTime,
        p.position.y * 0.1,
        p.position.z * 0.1 + this._windTime * 0.7,
        2
      );
      const variation = 1 + nv * this.windVariation;
      const force = this.windDirection.clone().scale(this.windStrength * variation * p.inverseMass);
      p.velocity.add(force.scale(1 / n));
    }
  }

  _applyDrag() {
    if (!this.enableDrag || this.airDensity === 0) return;
    for (let i = 0; i < this.indices.length; i += 3) {
      const a = this.indices[i], b = this.indices[i + 1], c = this.indices[i + 2];
      const pA = this.particles[a], pB = this.particles[b], pC = this.particles[c];
      const vA = pA.velocity, vB = pB.velocity, vC = pC.velocity;
      const avgVel = new Vec3(
        (vA.x + vB.x + vC.x) / 3,
        (vA.y + vB.y + vC.y) / 3,
        (vA.z + vB.z + vC.z) / 3
      );
      const ab = pB.position.clone().sub(pA.position);
      const ac = pC.position.clone().sub(pA.position);
      const triN = ab.cross(ac);
      const area = triN.length() * 0.5;
      const speed = avgVel.length();
      if (speed < 1e-8 || area < 1e-12) continue;
      triN.scale(1 / (area * 2));
      const cosTheta = _clamp(triN.dot(avgVel) / speed, 0, 1);
      const forceMag = -0.5 * this.airDensity * this.dragCoeff * _sq(speed) * area * cosTheta;
      const force = triN.scale(forceMag / 3);
      pA.velocity.add(force);
      pB.velocity.add(force);
      pC.velocity.add(force);
    }
  }

  _applyPressure() {
    if (!this.enablePressure || this.pressure === 0 || !this._closedVolume) return;
    for (let i = 0; i < this.indices.length; i += 3) {
      const a = this.indices[i], b = this.indices[i + 1], c = this.indices[i + 2];
      const pA = this.particles[a], pB = this.particles[b], pC = this.particles[c];
      const ab = pB.position.clone().sub(pA.position);
      const ac = pC.position.clone().sub(pA.position);
      const cross = ab.cross(ac);
      const area = cross.length() * 0.5;
      if (area < 1e-12) continue;
      const n = cross.scale(1 / (area * 2));
      const force = n.scale(this.pressure * area / 3);
      const invScale = (p) => p.inverseMass > 0 ? 1 : 0;
      pA.velocity.add(force.clone().scale(invScale(pA)));
      pB.velocity.add(force.clone().scale(invScale(pB)));
      pC.velocity.add(force.clone().scale(invScale(pC)));
    }
  }

  _satisfyConstraints() {
    const parts = this.particles;
    const structs = this.structuralConstraints;
    const shears = this.shearConstraints;
    const bends = this.bendConstraints;

    for (let iter = 0; iter < this.solverIterations; iter++) {
      for (const c of structs) {
        if (c.broken) continue;
        const p1 = parts[c.i1], p2 = parts[c.i2];
        const w1 = p1.inverseMass, w2 = p2.inverseMass;
        const totalW = w1 + w2;
        if (totalW === 0) continue;
        const delta = p2.position.clone().sub(p1.position);
        const dist = delta.length();
        if (dist < 1e-10) continue;
        const diff = (dist - c.restLen) / dist * c.stiffness;
        if (this.enableTearing && Math.abs(dist - c.restLen) / c.restLen > c.maxStrain) {
          c.broken = true;
          continue;
        }
        const correction = delta.scale(diff / totalW);
        p1.position.add(correction.clone().scale(w1));
        p2.position.sub(correction.clone().scale(w2));
      }

      for (const c of shears) {
        if (c.broken) continue;
        const p1 = parts[c.i1], p2 = parts[c.i2];
        const w1 = p1.inverseMass, w2 = p2.inverseMass;
        const totalW = w1 + w2;
        if (totalW === 0) continue;
        const delta = p2.position.clone().sub(p1.position);
        const dist = delta.length();
        if (dist < 1e-10) continue;
        const diff = (dist - c.restLen) / dist * c.stiffness;
        if (this.enableTearing && Math.abs(dist - c.restLen) / c.restLen > c.maxStrain) {
          c.broken = true;
          continue;
        }
        const correction = delta.scale(diff / totalW);
        p1.position.add(correction.clone().scale(w1));
        p2.position.sub(correction.clone().scale(w2));
      }

      if (iter % 2 === 0) {
        for (const bc of bends) {
          if (bc.broken) continue;
          const t1 = [this.indices[bc.t1], this.indices[bc.t1 + 1], this.indices[bc.t1 + 2]];
          const t2 = [this.indices[bc.t2], this.indices[bc.t2 + 1], this.indices[bc.t2 + 2]];
          const n1 = this._triNormal(t1);
          const n2 = this._triNormal(t2);
          const dot = _clamp(n1.dot(n2), -1, 1);
          const angle = Math.acos(dot);
          const diff = (angle - bc.restAngle) * bc.stiffness;
          if (Math.abs(diff) < 1e-6) continue;
          const axis = n1.clone().cross(n2);
          const aLen = axis.length();
          if (aLen < 1e-10) continue;
          axis.scale(1 / aLen);
          const allVerts = new Set([...t1, ...t2]);
          const center = new Vec3();
          let count = 0;
          for (const vi of allVerts) {
            const p = parts[vi];
            if (p.inverseMass > 0 && !p.pinned) {
              center.add(p.position);
              count++;
            }
          }
          if (count === 0) continue;
          center.scale(1 / count);
          for (const vi of allVerts) {
            const p = parts[vi];
            if (p.inverseMass === 0 || p.pinned) continue;
            const r = p.position.clone().sub(center);
            const rProj = r.dot(axis);
            const tangent = r.clone().sub(axis.clone().scale(rProj));
            const tLen = tangent.length();
            if (tLen < 1e-10) continue;
            const dir = tangent.scale(1 / tLen);
            const correction = dir.scale(diff * tLen * 0.5);
            p.position.add(correction.clone().scale(p.inverseMass));
          }
        }
      }
    }

    this._strainLimiting();
  }

  _strainLimiting() {
    const parts = this.particles;
    const structs = this.structuralConstraints;
    for (const c of structs) {
      if (c.broken) continue;
      const p1 = parts[c.i1], p2 = parts[c.i2];
      const w1 = p1.inverseMass, w2 = p2.inverseMass;
      const totalW = w1 + w2;
      if (totalW === 0) continue;
      const delta = p2.position.clone().sub(p1.position);
      const dist = delta.length();
      if (dist < 1e-10) continue;
      const maxDist = c.restLen * 1.05;
      const minDist = c.restLen * 0.95;
      if (dist > maxDist || dist < minDist) {
        const target = _clamp(dist, minDist, maxDist);
        const diff = (dist - target) / dist;
        const correction = delta.scale(diff / totalW);
        p1.position.add(correction.clone().scale(w1));
        p2.position.sub(correction.clone().scale(w2));
      }
    }
  }

  _selfCollide() {
    if (!this.enableSelfCollision) return;
    const parts = this.particles;
    const dist2 = _sq(this.selfCollisionDist);
    this.selfHash.clear();

    for (let i = 0; i < parts.length; i++) {
      if (parts[i].inverseMass === 0) continue;
      this.selfHash.insert(i, parts[i].position);
    }

    const numTris = this.indices.length / 3;
    for (let ti = 0; ti < numTris; ti++) {
      const a = this.indices[ti * 3], b = this.indices[ti * 3 + 1], c = this.indices[ti * 3 + 2];
      const pA = parts[a], pB = parts[b], pC = parts[c];
      const triCenter = new Vec3(
        (pA.position.x + pB.position.x + pC.position.x) / 3,
        (pA.position.y + pB.position.y + pC.position.y) / 3,
        (pA.position.z + pB.position.z + pC.position.z) / 3
      );
      const candidates = this.selfHash.query(triCenter);
      const seen = new Set();

      for (const vi of candidates) {
        if (vi === a || vi === b || vi === c || seen.has(vi)) continue;
        seen.add(vi);
        const pv = parts[vi];
        if (pv.inverseMass === 0) continue;

        const closest = this._closestPointOnTriangle(pv.position, pA.position, pB.position, pC.position);
        const delta = pv.position.clone().sub(closest);
        const sqDist = delta.lengthSq();
        if (sqDist >= dist2 || sqDist < 1e-12) continue;

        const dist = Math.sqrt(sqDist);
        const pen = this.selfCollisionDist - dist;
        const dir = delta.scale(1 / dist);
        const correction = dir.scale(pen * this.selfCollisionStiffness);

        const wV = pv.inverseMass;
        const wA = pA.inverseMass;
        const wB = pB.inverseMass;
        const wC = pC.inverseMass;
        const totalW = wV + wA + wB + wC;
        if (totalW === 0) continue;

        const bary = this._barycentricCoords(closest, pA.position, pB.position, pC.position);
        pv.position.add(correction.clone().scale(wV / totalW));
        pA.position.sub(correction.clone().scale(bary.x * wA / totalW));
        pB.position.sub(correction.clone().scale(bary.y * wB / totalW));
        pC.position.sub(correction.clone().scale(bary.z * wC / totalW));
      }
    }
  }

  _closestPointOnTriangle(p, a, b, c) {
    const ab = b.clone().sub(a);
    const ac = c.clone().sub(a);
    const ap = p.clone().sub(a);
    const d1 = ab.dot(ap);
    const d2 = ac.dot(ap);
    if (d1 <= 0 && d2 <= 0) return a;
    const bp = p.clone().sub(b);
    const d3 = ab.dot(bp);
    const d4 = ac.dot(bp);
    if (d3 >= 0 && d4 <= d3) return b;
    const vc = d1 * d4 - d3 * d2;
    if (vc <= 0 && d1 >= 0 && d3 <= 0) {
      const t = d1 / (d1 - d3);
      return a.clone().add(ab.scale(t));
    }
    const cp = p.clone().sub(c);
    const d5 = ab.dot(cp);
    const d6 = ac.dot(cp);
    if (d6 >= 0 && d5 <= d6) return c;
    const vb = d5 * d2 - d1 * d6;
    if (vb <= 0 && d2 >= 0 && d6 <= 0) {
      const t = d2 / (d2 - d6);
      return a.clone().add(ac.scale(t));
    }
    const va = d3 * d6 - d5 * d4;
    if (va <= 0 && (d4 - d3) >= 0 && (d5 - d6) >= 0) {
      const t = (d4 - d3) / ((d4 - d3) + (d5 - d6));
      return b.clone().add(c.clone().sub(b).scale(t));
    }
    const denom = 1 / (va + vb + vc);
    const t = vb * denom;
    const s = vc * denom;
    return a.clone().add(ab.scale(t)).add(ac.scale(s));
  }

  _barycentricCoords(p, a, b, c) {
    const v0 = b.clone().sub(a);
    const v1 = c.clone().sub(a);
    const v2 = p.clone().sub(a);
    const d00 = v0.dot(v0);
    const d01 = v0.dot(v1);
    const d11 = v1.dot(v1);
    const d20 = v2.dot(v0);
    const d21 = v2.dot(v1);
    const denom = d00 * d11 - d01 * d01;
    if (Math.abs(denom) < 1e-12) return { x: 1, y: 0, z: 0 };
    const v = (d11 * d20 - d01 * d21) / denom;
    const w = (d00 * d21 - d01 * d20) / denom;
    const u = 1 - v - w;
    return { x: u, y: v, z: w };
  }

  _collideWithColliders() {
    const parts = this.particles;
    for (let i = 0; i < this.colliders.length; i++) {
      const coll = this.colliders[i];
      const body = this.colliderBodies[i];
      const pos = body ? body.position : (coll.position || new Vec3());
      const rot = body ? body.rotation : (coll.rotation || new Quat());

      for (let j = 0; j < parts.length; j++) {
        const p = parts[j];
        if (p.inverseMass === 0 || p.pinned) continue;
        this._collideParticle(p, coll, pos, rot);
      }
    }
  }

  _collideParticle(p, collider, pos, rot) {
    switch (collider.type) {
      case 'sphere': {
        const diff = p.position.clone().sub(pos);
        const dist = diff.length();
        const pen = collider.radius - dist;
        if (pen <= 0) return;
        const normal = dist > 1e-8 ? diff.scale(1 / dist) : new Vec3(0, 1, 0);
        p.position.add(normal.clone().scale(pen));
        const vn = p.velocity.dot(normal);
        if (vn < 0) {
          const tangent = p.velocity.clone().sub(normal.clone().scale(vn));
          p.velocity.sub(normal.clone().scale((1 + 0.3) * vn));
          p.velocity.sub(tangent.scale(this.friction));
        }
        break;
      }
      case 'box': {
        const invRot = rot.clone().invert();
        const local = p.position.clone().sub(pos).applyQuat(invRot);
        const h = collider.halfExtents;
        const closest = new Vec3(
          _clamp(local.x, -h.x, h.x),
          _clamp(local.y, -h.y, h.y),
          _clamp(local.z, -h.z, h.z)
        );
        const diff = local.clone().sub(closest);
        const dist = diff.length();
        const margin = 0.05;
        if (dist >= margin) return;
        if (dist < 1e-10) {
          const absC = new Vec3(Math.abs(local.x), Math.abs(local.y), Math.abs(local.z));
          const excess = new Vec3(h.x - absC.x, h.y - absC.y, h.z - absC.z);
          if (excess.x <= excess.y && excess.x <= excess.z) {
            diff.set(-Math.sign(local.x) * margin, 0, 0);
          } else if (excess.y <= excess.z) {
            diff.set(0, -Math.sign(local.y) * margin, 0);
          } else {
            diff.set(0, 0, -Math.sign(local.z) * margin);
          }
        }
        const pen = margin - dist;
        const localNormal = diff.scale(1 / (dist || margin));
        const worldNormal = localNormal.clone().applyQuat(rot);
        p.position.add(worldNormal.clone().scale(pen));
        const vn = p.velocity.dot(worldNormal);
        if (vn < 0) {
          const tangent = p.velocity.clone().sub(worldNormal.clone().scale(vn));
          p.velocity.sub(worldNormal.clone().scale((1 + 0.3) * vn));
          p.velocity.sub(tangent.scale(this.friction));
        }
        break;
      }
      case 'plane': {
        const normal = new Vec3(0, 1, 0).applyQuat(rot);
        const d = p.position.clone().sub(pos).dot(normal);
        if (d >= 0) return;
        p.position.sub(normal.clone().scale(d));
        const vn = p.velocity.dot(normal);
        if (vn < 0) {
          const tangent = p.velocity.clone().sub(normal.clone().scale(vn));
          p.velocity.sub(normal.clone().scale((1 + 0.3) * vn));
          p.velocity.sub(tangent.scale(this.friction));
        }
        break;
      }
      case 'capsule': {
        const invRot = rot.clone().invert();
        const local = p.position.clone().sub(pos).applyQuat(invRot);
        const halfH = collider.height * 0.5;
        const segStart = new Vec3(0, -halfH, 0);
        const segEnd = new Vec3(0, halfH, 0);
        const segDir = segEnd.clone().sub(segStart);
        const t = _clamp(local.clone().sub(segStart).dot(segDir) / segDir.lengthSq(), 0, 1);
        const closestOnSeg = segStart.clone().add(segDir.clone().scale(t));
        const diff = local.clone().sub(closestOnSeg);
        const dist = diff.length();
        const pen = collider.radius - dist;
        if (pen <= 0) return;
        const localNormal = dist > 1e-8 ? diff.scale(1 / dist) : new Vec3(0, 1, 0);
        const worldNormal = localNormal.clone().applyQuat(rot);
        p.position.add(worldNormal.clone().scale(pen));
        const vn = p.velocity.dot(worldNormal);
        if (vn < 0) {
          const tangent = p.velocity.clone().sub(worldNormal.clone().scale(vn));
          p.velocity.sub(worldNormal.clone().scale((1 + 0.3) * vn));
          p.velocity.sub(tangent.scale(this.friction));
        }
        break;
      }
      case 'mesh': {
        const verts = collider.positions;
        const idx = collider.indices;
        let minDist = Infinity;
        let bestNormal = new Vec3(0, 1, 0);
        let bestPen = 0;
        for (let k = 0; k < idx.length; k += 3) {
          const a = new Vec3(verts[idx[k] * 3], verts[idx[k] * 3 + 1], verts[idx[k] * 3 + 2]).applyQuat(rot).add(pos);
          const b = new Vec3(verts[idx[k + 1] * 3], verts[idx[k + 1] * 3 + 1], verts[idx[k + 1] * 3 + 2]).applyQuat(rot).add(pos);
          const c = new Vec3(verts[idx[k + 2] * 3], verts[idx[k + 2] * 3 + 1], verts[idx[k + 2] * 3 + 2]).applyQuat(rot).add(pos);
          const closest = this._closestPointOnTriangle(p.position, a, b, c);
          const delta = p.position.clone().sub(closest);
          const d = delta.length();
          if (d < minDist) {
            minDist = d;
            const ab = b.clone().sub(a);
            const ac = c.clone().sub(a);
            bestNormal = ab.cross(ac);
            const nl = bestNormal.length();
            if (nl > 1e-10) bestNormal.scale(1 / nl);
            if (bestNormal.dot(delta) < 0) bestNormal.negate();
            bestPen = 0.05 - d;
          }
        }
        if (minDist < 0.05) {
          p.position.add(bestNormal.clone().scale(bestPen));
          const vn = p.velocity.dot(bestNormal);
          if (vn < 0) {
            const tangent = p.velocity.clone().sub(bestNormal.clone().scale(vn));
            p.velocity.sub(bestNormal.clone().scale((1 + 0.3) * vn));
            p.velocity.sub(tangent.scale(this.friction));
          }
        }
        break;
      }
    }
  }

  _tearBrokenConstraints() {
    if (!this.enableTearing) return;
    const broken = new Set();
    for (const c of this.structuralConstraints) {
      if (c.broken) { broken.add(c.i1); broken.add(c.i2); }
    }
    for (const c of this.shearConstraints) {
      if (c.broken) { broken.add(c.i1); broken.add(c.i2); }
    }
    if (broken.size < 3) return;

    const keptTris = [];
    const triCount = this.indices.length / 3;
    for (let i = 0; i < triCount; i++) {
      const a = this.indices[i * 3], b = this.indices[i * 3 + 1], c = this.indices[i * 3 + 2];
      let brokenEdges = 0;
      const ea = this._isEdgeBroken(a, b) ? 1 : 0;
      const eb = this._isEdgeBroken(b, c) ? 1 : 0;
      const ec = this._isEdgeBroken(c, a) ? 1 : 0;
      brokenEdges = ea + eb + ec;
      if (brokenEdges >= 2) continue;
      if (brokenEdges === 1) {
        const verts = [a, b, c];
        let goodEdge = [];
        for (let j = 0; j < 3; j++) {
          const v1 = verts[j], v2 = verts[(j + 1) % 3];
          const eBroken = this._isEdgeBroken(v1, v2);
          if (!eBroken) goodEdge.push(v1, v2);
        }
        const unique = [...new Set(goodEdge)];
        if (unique.length >= 3) {
          keptTris.push(unique[0], unique[1], unique[2]);
        }
      } else {
        keptTris.push(a, b, c);
      }
    }
    this.indices = keptTris;
  }

  _isEdgeBroken(v1, v2) {
    for (const c of this.structuralConstraints) {
      if (!c.broken && ((c.i1 === v1 && c.i2 === v2) || (c.i1 === v2 && c.i2 === v1))) return false;
    }
    for (const c of this.shearConstraints) {
      if (!c.broken && ((c.i1 === v1 && c.i2 === v2) || (c.i1 === v2 && c.i2 === v1))) return false;
    }
    return true;
  }

  _computeVolume() {
    let vol = 0;
    for (let i = 0; i < this.indices.length; i += 3) {
      const a = this.particles[this.indices[i]].position;
      const b = this.particles[this.indices[i + 1]].position;
      const c = this.particles[this.indices[i + 2]].position;
      const cross = b.clone().sub(a).cross(c.clone().sub(a));
      vol += a.dot(cross);
    }
    return vol / 6;
  }

  _pinUpdate() {
    for (const p of this.particles) {
      if (!p.pinned) continue;
      if (p.pinBody) {
        const worldPos = p.pinLocal.clone().applyQuat(p.pinBody.rotation).add(p.pinBody.position);
        p.position.copy(worldPos);
        p.prevPosition.copy(worldPos);
        p.velocity.set(0, 0, 0);
      } else if (p.pinTarget) {
        p.position.copy(p.pinTarget);
        p.prevPosition.copy(p.pinTarget);
        p.velocity.set(0, 0, 0);
      }
    }
  }

  _substep(dt) {
    const parts = this.particles;
    const g = this.gravity;

    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      if (p.inverseMass === 0 || p.pinned) continue;
      p.velocity.add(g.clone().scale(dt));
      p.velocity.scale(1 / (1 + this.damping * dt));
      p.prevPosition.copy(p.position);
      p.position.add(p.velocity.clone().scale(dt));
    }

    this._pinUpdate();
    this._applyWind();
    this._applyDrag();
    this._applyPressure();
    this._collideWithColliders();
    this._selfCollide();
    this._satisfyConstraints();

    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      if (p.inverseMass === 0 || p.pinned) continue;
      p.velocity.copy(p.position).sub(p.prevPosition).scale(1 / dt);
    }
  }

  simulate(dt) {
    this._windTime += dt;
    this._timeAccumulator += dt;
    const fixedDt = this.fixedDt / this.subSteps;

    while (this._timeAccumulator >= fixedDt) {
      this._substep(fixedDt);
      this._timeAccumulator -= fixedDt;
      this._tearBrokenConstraints();
    }

    this._updateNormals();
  }

  getMesh() {
    const positions = new Float64Array(this.particles.length * 3);
    for (let i = 0; i < this.particles.length; i++) {
      positions[i * 3] = this.particles[i].position.x;
      positions[i * 3 + 1] = this.particles[i].position.y;
      positions[i * 3 + 2] = this.particles[i].position.z;
    }

    const normals = new Float64Array(this.normals.length * 3);
    for (let i = 0; i < this.normals.length; i++) {
      normals[i * 3] = this.normals[i].x;
      normals[i * 3 + 1] = this.normals[i].y;
      normals[i * 3 + 2] = this.normals[i].z;
    }

    return {
      positions,
      indices: new Uint32Array(this.indices),
      normals
    };
  }

  getVertexPositions() {
    return this.particles.map(p => p.position.clone());
  }

  getVelocityAt(index) {
    return this.particles[index].velocity.clone();
  }

  setMass(index, mass) {
    this.particles[index].inverseMass = mass > 0 ? 1 / mass : 0;
  }

  setUniformMass(mass) {
    const inv = mass > 0 ? 1 / mass : 0;
    for (const p of this.particles) p.inverseMass = inv;
  }

  reset() {
    for (const p of this.particles) {
      p.velocity.set(0, 0, 0);
      p.prevPosition.copy(p.position);
    }
    this._timeAccumulator = 0;
  }

  setWind(direction, strength, variation) {
    if (direction) this.windDirection = direction;
    this.windStrength = strength;
    if (variation !== undefined) this.windVariation = variation;
  }

  checkClosed() {
    if (this.indices.length < 12) { this._closedVolume = false; return false; }
    const edgeCount = new Map();
    for (let i = 0; i < this.indices.length; i += 3) {
      const a = this.indices[i], b = this.indices[i + 1], c = this.indices[i + 2];
      const add = (v1, v2) => {
        const key = v1 < v2 ? `${v1}:${v2}` : `${v2}:${v1}`;
        edgeCount.set(key, (edgeCount.get(key) || 0) + 1);
      };
      add(a, b); add(b, c); add(c, a);
    }
    for (const count of edgeCount.values()) {
      if (count !== 2) { this._closedVolume = false; return false; }
    }
    this._closedVolume = true;
    return true;
  }

  getLODMesh(lodLevel = 0) {
    if (lodLevel <= 1 || !this.enableLOD) return this.getMesh();
    const step = Math.min(lodLevel, this.particles.length >> 1);
    const ratio = Math.max(1, Math.floor(Math.log2(step)));
    const stride = Math.min(ratio + 1, 4);
    const map = new Map();
    let idx = 0;
    for (let i = 0; i < this.particles.length; i += stride) {
      map.set(i, idx++);
    }
    const lodPos = new Float64Array(map.size * 3);
    for (const [orig, dest] of map) {
      lodPos[dest * 3] = this.particles[orig].position.x;
      lodPos[dest * 3 + 1] = this.particles[orig].position.y;
      lodPos[dest * 3 + 2] = this.particles[orig].position.z;
    }
    const lodIdx = [];
    for (let i = 0; i < this.indices.length; i += 3) {
      const a = map.get(this.indices[i]);
      const b = map.get(this.indices[i + 1]);
      const c = map.get(this.indices[i + 2]);
      if (a !== undefined && b !== undefined && c !== undefined && a !== b && b !== c && a !== c) {
        lodIdx.push(a, b, c);
      }
    }
    return { positions: lodPos, indices: new Uint32Array(lodIdx), normals: new Float64Array(map.size * 3) };
  }

  subdivide(targetDetail) {
    const parts = this.particles;
    const oldIdx = this.indices;
    const newParts = parts.map(p => new Particle(p.position));
    const edgeMap = new Map();
    let nextIdx = parts.length;

    const getMid = (v1, v2) => {
      const key = v1 < v2 ? `${v1}:${v2}` : `${v2}:${v1}`;
      if (edgeMap.has(key)) return edgeMap.get(key);
      const mid = new Particle(
        new Vec3(
          (parts[v1].position.x + parts[v2].position.x) * 0.5,
          (parts[v1].position.y + parts[v2].position.y) * 0.5,
          (parts[v1].position.z + parts[v2].position.z) * 0.5
        )
      );
      newParts.push(mid);
      edgeMap.set(key, nextIdx);
      return nextIdx++;
    };

    const newIdx = [];
    for (let i = 0; i < oldIdx.length; i += 3) {
      const a = oldIdx[i], b = oldIdx[i + 1], c = oldIdx[i + 2];
      const mab = getMid(a, b);
      const mbc = getMid(b, c);
      const mca = getMid(c, a);
      newIdx.push(a, mab, mca);
      newIdx.push(b, mbc, mab);
      newIdx.push(c, mca, mbc);
      newIdx.push(mab, mbc, mca);
    }

    this.particles = newParts;
    this.indices = newIdx;
    this.structuralConstraints = [];
    this.shearConstraints = [];
    this.bendConstraints = [];

    const edgeSet = new Set();
    for (let i = 0; i < this.indices.length; i += 3) {
      const a = this.indices[i], b = this.indices[i + 1], c = this.indices[i + 2];
      const addEdge = (v1, v2) => {
        const key = v1 < v2 ? `${v1}:${v2}` : `${v2}:${v1}`;
        if (edgeSet.has(key)) return false;
        edgeSet.add(key);
        return true;
      };
      if (addEdge(a, b)) this._addStructural(a, b, this.particles[a].position, this.particles[b].position);
      if (addEdge(b, c)) this._addStructural(b, c, this.particles[b].position, this.particles[c].position);
      if (addEdge(c, a)) this._addStructural(c, a, this.particles[c].position, this.particles[a].position);
    }
    this._buildBendConstraints();
    this._updateNormals();
  }

  dispose() {
    this.particles.length = 0;
    this.indices.length = 0;
    this.structuralConstraints.length = 0;
    this.shearConstraints.length = 0;
    this.bendConstraints.length = 0;
    this.colliders.length = 0;
    this.colliderBodies.length = 0;
  }
}
