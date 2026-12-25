import { Vec3, Mat4, Quat } from '../core/math.js';

let _bodyIdCounter = 0;
let _WASMPhysicsEngine = null;
let _wasmEngineLoading = false;
let _wasmEngineLoaded = false;
async function _initWASMEngine() {
  if (_wasmEngineLoaded || _wasmEngineLoading) return;
  _wasmEngineLoading = true;
  try {
    const mod = await import('./wasm-physics.js');
    _WASMPhysicsEngine = mod.WASMPhysicsEngine;
    _wasmEngineLoaded = true;
  } catch (e) {
    /* WASM physics unavailable */
  }
}
_initWASMEngine();

const V = {
  add: (a, b) => new Vec3(a.x + b.x, a.y + b.y, a.z + b.z),
  sub: (a, b) => new Vec3(a.x - b.x, a.y - b.y, a.z - b.z),
  scale: (v, s) => new Vec3(v.x * s, v.y * s, v.z * s),
  dot: (a, b) => a.x * b.x + a.y * b.y + a.z * b.z,
  cross: (a, b) => new Vec3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x),
  neg: (v) => new Vec3(-v.x, -v.y, -v.z),
  len: (v) => Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z),
  lenSq: (v) => v.x * v.x + v.y * v.y + v.z * v.z,
  norm: (v) => { const l = Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z); return l > 1e-8 ? new Vec3(v.x / l, v.y / l, v.z / l) : new Vec3(); },
  dist: (a, b) => { const dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z; return Math.sqrt(dx * dx + dy * dy + dz * dz); },
  distSq: (a, b) => { const dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z; return dx * dx + dy * dy + dz * dz; },
  clone: (v) => new Vec3(v.x, v.y, v.z),
  abs: (v) => new Vec3(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)),
  min: (a, b) => new Vec3(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.min(a.z, b.z)),
  max: (a, b) => new Vec3(Math.max(a.x, b.x), Math.max(a.y, b.y), Math.max(a.z, b.z)),
  lerp: (a, b, t) => new Vec3(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t),
  mulQV: (q, v) => {
    const x = v.x, y = v.y, z = v.z;
    const qx = q.x, qy = q.y, qz = q.z, qw = q.w;
    const ix = qw * x + qy * z - qz * y;
    const iy = qw * y + qz * x - qx * z;
    const iz = qw * z + qx * y - qy * x;
    const iw = -qx * x - qy * y - qz * z;
    return new Vec3(
      ix * qw + iw * -qx + iy * -qz - iz * -qy,
      iy * qw + iw * -qy + iz * -qx - ix * -qz,
      iz * qw + iw * -qz + ix * -qy - iy * -qx
    );
  },
  mulMV: (m, v) => {
    const e = m.elements;
    const x = v.x, y = v.y, z = v.z;
    const w = e[3] * x + e[7] * y + e[11] * z + e[15];
    const invW = Math.abs(w) > 1e-8 ? 1 / w : 1;
    return new Vec3(
      (e[0] * x + e[4] * y + e[8] * z + e[12]) * invW,
      (e[1] * x + e[5] * y + e[9] * z + e[13]) * invW,
      (e[2] * x + e[6] * y + e[10] * z + e[14]) * invW
    );
  },
  mulMD: (m, v) => {
    const e = m.elements;
    return new Vec3(
      e[0] * v.x + e[4] * v.y + e[8] * v.z,
      e[1] * v.x + e[5] * v.y + e[9] * v.z,
      e[2] * v.x + e[6] * v.y + e[10] * v.z
    );
  }
};

function _clamp(v, minVal, maxVal) { return Math.max(minVal, Math.min(maxVal, v)); }
function _sign(x) { return x < 0 ? -1 : 1; }
function _sq(x) { return x * x; }

let _contactIdCounter = 0;
function _nextContactId() { return _contactIdCounter++; }

const GJK_MAX_ITERS = 64;
const EPA_MAX_ITERS = 64;
const EPA_TOL = 1e-6;
const GJK_TOL = 1e-8;

class SpatialHashGrid {
  constructor(cellSize) {
    this.cellSize = cellSize;
    this.cells = new Map();
  }

  _hash(cx, cy, cz) {
    return `${cx}:${cy}:${cz}`;
  }

  _cellCoord(v) {
    return {
      x: Math.floor(v.x / this.cellSize),
      y: Math.floor(v.y / this.cellSize),
      z: Math.floor(v.z / this.cellSize)
    };
  }

  clear() {
    this.cells.clear();
  }

  insert(body, aabb) {
    if (!aabb || !aabb.min || !aabb.max) return;
    const minC = this._cellCoord(aabb.min);
    const maxC = this._cellCoord(aabb.max);

    // A body with a non-finite or runaway extent would push millions of entries into one cell
    // and eventually exceed the maximum array length, which throws every single step. Such a body
    // cannot produce meaningful contacts, so it is skipped instead of being allowed to poison the
    // whole broadphase. NaN compares false to everything, so this also rejects NaN bounds.
    const spanX = maxC.x - minC.x + 1;
    const spanY = maxC.y - minC.y + 1;
    const spanZ = maxC.z - minC.z + 1;
    if (!(spanX > 0) || !(spanY > 0) || !(spanZ > 0)) return;
    if (spanX * spanY * spanZ > 65536) return;

    for (let cx = minC.x; cx <= maxC.x; cx++) {
      for (let cy = minC.y; cy <= maxC.y; cy++) {
        for (let cz = minC.z; cz <= maxC.z; cz++) {
          const key = this._hash(cx, cy, cz);
          let cell = this.cells.get(key);
          if (!cell) {
            cell = [];
            this.cells.set(key, cell);
          }
          cell.push(body);
        }
      }
    }
  }

  queryPairs(bodies) {
    const pairSet = new Set();
    for (let i = 0; i < bodies.length; i++) {
      const body = bodies[i];
      if (!body._enabled) continue;
      const aabb = body.getAABB();
      const minC = this._cellCoord(aabb.min);
      const maxC = this._cellCoord(aabb.max);
      const seen = new Set();
      for (let cx = minC.x; cx <= maxC.x; cx++) {
        for (let cy = minC.y; cy <= maxC.y; cy++) {
          for (let cz = minC.z; cz <= maxC.z; cz++) {
            const key = this._hash(cx, cy, cz);
            const cell = this.cells.get(key);
            if (!cell) continue;
            for (let j = 0; j < cell.length; j++) {
              const other = cell[j];
              if (body === other || !other._enabled) continue;
              if (body.isStatic && other.isStatic) continue;
              const idA = body.id, idB = other.id;
              const pairKey = idA < idB ? `${idA}:${idB}` : `${idB}:${idA}`;
              if (!seen.has(pairKey)) {
                seen.add(pairKey);
                pairSet.add({
                  bodyA: idA < idB ? body : other,
                  bodyB: idA < idB ? other : body,
                  key: pairKey
                });
              }
            }
          }
        }
      }
    }
    return [...pairSet];
  }
}

export class Collider {
  constructor(type, params = {}) {
    this.type = type;
    this.position = params.position ? params.position.clone() : new Vec3();
    this.rotation = params.rotation ? params.rotation.clone() : new Quat();
    this._cache = {};

    switch (type) {
      case 'sphere':
        this.radius = params.radius || 0.5;
        break;
      case 'box':
        this.halfExtents = params.halfExtents ? params.halfExtents.clone() : new Vec3(0.5, 0.5, 0.5);
        break;
      case 'capsule':
        this.radius = params.radius || 0.25;
        this.height = params.height || 1;
        break;
      case 'mesh':
        this.positions = params.positions || [];
        this.indices = params.indices || [];
        break;
      case 'plane':
        break;
      case 'compound':
        this.children = (params.children || []).map(c => {
          return { collider: c.collider, transform: c.transform ? c.transform.clone() : new Mat4() };
        });
        break;
      default:
        this.type = 'sphere';
        this.radius = 0.5;
    }
  }

  support(worldDir, bodyPos, bodyRot) {
    const localDir = V.mulQV(bodyRot, worldDir);
    const ldLenSq = V.lenSq(localDir);
    const ld = ldLenSq > 1e-12 ? V.norm(localDir) : new Vec3(0, 1, 0);
    let localPoint;

    switch (this.type) {
      case 'sphere':
        localPoint = V.scale(ld, this.radius);
        break;
      case 'box':
        localPoint = new Vec3(
          _sign(ld.x) * this.halfExtents.x,
          _sign(ld.y) * this.halfExtents.y,
          _sign(ld.z) * this.halfExtents.z
        );
        break;
      case 'capsule': {
        const halfH = this.height * 0.5;
        const segEnd = ld.y >= 0 ? halfH : -halfH;
        const segPoint = new Vec3(0, segEnd, 0);
        localPoint = V.add(segPoint, V.scale(ld, this.radius));
        break;
      }
      case 'plane':
        localPoint = V.scale(ld, -1e6);
        break;
      case 'mesh': {
        let maxDot = -Infinity;
        localPoint = new Vec3();
        const pos = this.positions;
        for (let i = 0; i < pos.length; i += 3) {
          const p = new Vec3(pos[i], pos[i + 1], pos[i + 2]);
          const d = V.dot(p, ld);
          if (d > maxDot) {
            maxDot = d;
            localPoint.copy(p);
          }
        }
        break;
      }
      case 'compound': {
        let maxDot = -Infinity;
        localPoint = new Vec3();
        for (const child of this.children) {
          const cRot = new Quat();
          const cPos = new Vec3();
          child.transform.decompose(cPos, cRot, new Vec3());
          const childLocalDir = V.mulQV(cRot, worldDir);
          const childLd = V.norm(childLocalDir);
          const childLocalPoint = child.collider.support(childLd, new Vec3(), new Quat());
          const worldChildPoint = V.add(cPos, V.mulQV(cRot, childLocalPoint));
          const localChildPoint = V.mulQV(bodyRot, worldChildPoint);
          const d = V.dot(localChildPoint, ld);
          if (d > maxDot) {
            maxDot = d;
            localPoint = localChildPoint;
          }
        }
        break;
      }
      default:
        localPoint = new Vec3();
    }

    return V.add(bodyPos, V.mulQV(bodyRot, localPoint));
  }

  getInertiaTensor(mass) {
    if (mass <= 0) return new Vec3(Infinity, Infinity, Infinity);
    switch (this.type) {
      case 'sphere': {
        const i = 0.4 * mass * this.radius * this.radius;
        return new Vec3(i, i, i);
      }
      case 'box': {
        const h = this.halfExtents;
        return new Vec3(
          (1 / 12) * mass * (h.y * h.y + h.z * h.z),
          (1 / 12) * mass * (h.x * h.x + h.z * h.z),
          (1 / 12) * mass * (h.x * h.x + h.y * h.y)
        );
      }
      case 'capsule': {
        const r = this.radius;
        const h = this.height;
        const totalH = h + 2 * r;
        return new Vec3(
          mass * (3 * r * r + totalH * totalH) / 12,
          0.5 * mass * r * r,
          mass * (3 * r * r + totalH * totalH) / 12
        );
      }
      case 'compound': {
        let totalMass = 0;
        const diag = new Vec3();
        for (const child of this.children) {
          const childMass = mass / this.children.length;
          const cRot = new Quat();
          const cPos = new Vec3();
          child.transform.decompose(cPos, cRot, new Vec3());
          const childInertia = child.collider.getInertiaTensor(childMass);
          const d2 = V.dot(cPos, cPos);
          diag.x += childInertia.x + childMass * (d2 - cPos.x * cPos.x);
          diag.y += childInertia.y + childMass * (d2 - cPos.y * cPos.y);
          diag.z += childInertia.z + childMass * (d2 - cPos.z * cPos.z);
          totalMass += childMass;
        }
        return diag;
      }
      default:
        return new Vec3(Infinity, Infinity, Infinity);
    }
  }

  getVolume() {
    switch (this.type) {
      case 'sphere': return (4 / 3) * Math.PI * this.radius * this.radius * this.radius;
      case 'box': {
        const h = this.halfExtents;
        return 8 * h.x * h.y * h.z;
      }
      case 'capsule': {
        const h = this.height;
        const r = this.radius;
        return Math.PI * r * r * h + (4 / 3) * Math.PI * r * r * r;
      }
      case 'plane': return Infinity;
      default: return 0;
    }
  }

  getAABB(bodyPos, bodyRot) {
    let min = new Vec3(), max = new Vec3();
    switch (this.type) {
      case 'sphere': {
        min = V.add(bodyPos, new Vec3(-this.radius, -this.radius, -this.radius));
        max = V.add(bodyPos, new Vec3(this.radius, this.radius, this.radius));
        break;
      }
      case 'box': {
        const h = this.halfExtents;
        const corners = [
          new Vec3(-h.x, -h.y, -h.z), new Vec3(h.x, -h.y, -h.z),
          new Vec3(-h.x, h.y, -h.z), new Vec3(h.x, h.y, -h.z),
          new Vec3(-h.x, -h.y, h.z), new Vec3(h.x, -h.y, h.z),
          new Vec3(-h.x, h.y, h.z), new Vec3(h.x, h.y, h.z)
        ];
        min = new Vec3(Infinity, Infinity, Infinity);
        max = new Vec3(-Infinity, -Infinity, -Infinity);
        for (const c of corners) {
          const wc = V.add(bodyPos, V.mulQV(bodyRot, c));
          min = V.min(min, wc);
          max = V.max(max, wc);
        }
        break;
      }
      case 'capsule': {
        const r = this.radius;
        const halfH = this.height * 0.5;
        const tipA = V.add(bodyPos, V.mulQV(bodyRot, new Vec3(0, -halfH, 0)));
        const tipB = V.add(bodyPos, V.mulQV(bodyRot, new Vec3(0, halfH, 0)));
        min = V.add(V.min(tipA, tipB), new Vec3(-r, -r, -r));
        max = V.add(V.max(tipA, tipB), new Vec3(r, r, r));
        break;
      }
      case 'plane': {
        min = new Vec3(-Infinity, -Infinity, -Infinity);
        max = new Vec3(Infinity, Infinity, Infinity);
        break;
      }
      case 'mesh': {
        const pos = this.positions;
        min = new Vec3(Infinity, Infinity, Infinity);
        max = new Vec3(-Infinity, -Infinity, -Infinity);
        for (let i = 0; i < pos.length; i += 3) {
          const wc = V.add(bodyPos, V.mulQV(bodyRot, new Vec3(pos[i], pos[i + 1], pos[i + 2])));
          min = V.min(min, wc);
          max = V.max(max, wc);
        }
        break;
      }
      case 'compound': {
        min = new Vec3(Infinity, Infinity, Infinity);
        max = new Vec3(-Infinity, -Infinity, -Infinity);
        for (const child of this.children) {
          const cRot = new Quat();
          const cPos = new Vec3();
          child.transform.decompose(cPos, cRot, new Vec3());
          const childPos = V.add(bodyPos, V.mulQV(bodyRot, cPos));
          const childRot = new Quat().copy(bodyRot).multiply(cRot);
          const childAABB = child.collider.getAABB(childPos, childRot);
          min = V.min(min, childAABB.min);
          max = V.max(max, childAABB.max);
        }
        break;
      }
    }
    return { min, max };
  }

  testCollision(other, t1Pos, t1Rot, t2Pos, t2Rot) {
    if (this.type === 'compound' || other.type === 'compound') {
      return testCompound(this, other, t1Pos, t1Rot, t2Pos, t2Rot);
    }
    if (this.type === 'box' && other.type === 'box') {
      return satBoxBox(this, other, t1Pos, t1Rot, t2Pos, t2Rot);
    }
    const primResult = _primitiveCollision(this, other, t1Pos, t1Rot, t2Pos, t2Rot);
    if (primResult !== undefined) return primResult;
    return gjkEpa(this, other, t1Pos, t1Rot, t2Pos, t2Rot);
  }
}

function testCompound(colliderA, colliderB, posA, rotA, posB, rotB) {
  if (colliderA.type === 'compound') {
    for (const child of colliderA.children) {
      const cRot = new Quat();
      const cPos = new Vec3();
      child.transform.decompose(cPos, cRot, new Vec3());
      const childPos = V.add(posA, V.mulQV(rotA, cPos));
      const childRot = new Quat().copy(rotA).multiply(cRot);
      const result = child.collider.testCollision(colliderB, childPos, childRot, posB, rotB);
      if (result) return result;
    }
    return null;
  }
  if (colliderB.type === 'compound') {
    for (const child of colliderB.children) {
      const cRot = new Quat();
      const cPos = new Vec3();
      child.transform.decompose(cPos, cRot, new Vec3());
      const childPos = V.add(posB, V.mulQV(rotB, cPos));
      const childRot = new Quat().copy(rotB).multiply(cRot);
      const result = colliderA.testCollision(child.collider, posA, rotA, childPos, childRot);
      if (result) return result;
    }
    return null;
  }
  return null;
}

class SimplexVertex {
  constructor(pa, pb) {
    this.pa = pa;
    this.pb = pb;
    this.p = V.sub(pa, pb);
  }
}

function _supportPoint(collider, worldDir, pos, rot) {
  return collider.support(worldDir, pos, rot);
}

function _primitiveCollision(colliderA, colliderB, posA, rotA, posB, rotB) {
  const typeA = colliderA.type;
  const typeB = colliderB.type;
  const types = [typeA, typeB].sort().join('-');

  if (types === 'sphere-sphere') {
    const rA = colliderA.radius;
    const rB = colliderB.radius;
    const diff = V.sub(posB, posA);
    const dist = V.len(diff);
    const sumR = rA + rB;
    if (dist >= sumR) return null;
    const normal = dist > 1e-8 ? V.scale(diff, 1 / dist) : new Vec3(1, 0, 0);
    const pen = sumR - dist;
    const contact = V.add(posA, V.scale(normal, rA - pen * 0.5));
    return { point: contact, normal, penetration: pen, contactCount: 1, bodyAPoint: contact, bodyBPoint: contact };
  }

  if (types === 'box-sphere') {
    const sphereColl = colliderA.type === 'sphere' ? colliderA : colliderB;
    const boxColl = colliderA.type === 'box' ? colliderA : colliderB;
    const spherePos = colliderA.type === 'sphere' ? posA : posB;
    const sphereRot = colliderA.type === 'sphere' ? rotA : rotB;
    const boxPos = colliderA.type === 'box' ? posA : posB;
    const boxRot = colliderA.type === 'box' ? rotA : rotB;

    const invBoxRot = boxRot.clone().invert();
    const localSphere = V.mulQV(invBoxRot, V.sub(spherePos, boxPos));
    const h = boxColl.halfExtents;
    const closest = new Vec3(
      _clamp(localSphere.x, -h.x, h.x),
      _clamp(localSphere.y, -h.y, h.y),
      _clamp(localSphere.z, -h.z, h.z)
    );
    const diff = V.sub(localSphere, closest);
    const distSq = V.lenSq(diff);
    const r = sphereColl.radius;
    let localNormal;
    let dist;
    let pen;

    if (distSq > 1e-8) {
      dist = Math.sqrt(distSq);
      if (dist >= r) return null;
      localNormal = V.scale(diff, 1 / dist);
      pen = r - dist;
    } else {
      const absClosest = V.abs(closest);
      const distToFace = new Vec3(
        h.x - absClosest.x,
        h.y - absClosest.y,
        h.z - absClosest.z
      );
      if (distToFace.x <= distToFace.y && distToFace.x <= distToFace.z) {
        dist = -distToFace.x;
        localNormal = new Vec3(-_sign(closest.x), 0, 0);
        if (V.len(localNormal) < 1e-8) localNormal = new Vec3(-1, 0, 0);
      } else if (distToFace.y <= distToFace.z) {
        dist = -distToFace.y;
        localNormal = new Vec3(0, -_sign(closest.y), 0);
        if (V.len(localNormal) < 1e-8) localNormal = new Vec3(0, -1, 0);
      } else {
        dist = -distToFace.z;
        localNormal = new Vec3(0, 0, -_sign(closest.z));
        if (V.len(localNormal) < 1e-8) localNormal = new Vec3(0, 0, -1);
      }
      pen = r + dist;
      if (pen < 0) return null;
    }

    const worldNormal = V.mulQV(boxRot, localNormal).normalize();
    const contact = V.add(closest, V.scale(localNormal, -pen * 0.5));
    const worldContact = V.add(boxPos, V.mulQV(boxRot, contact));
    return { point: worldContact, normal: worldNormal, penetration: pen, contactCount: 1, bodyAPoint: worldContact, bodyBPoint: worldContact };
  }

  if (types === 'capsule-sphere') {
    const sphereColl = colliderA.type === 'sphere' ? colliderA : colliderB;
    const capsColl = colliderA.type === 'capsule' ? colliderA : colliderB;
    const spherePos = colliderA.type === 'sphere' ? posA : posB;
    const sphereRot = colliderA.type === 'sphere' ? rotA : rotB;
    const capsPos = colliderA.type === 'capsule' ? posA : posB;
    const capsRot = colliderA.type === 'capsule' ? rotA : rotB;

    const invCapsRot = capsRot.clone().invert();
    const localSphere = V.mulQV(invCapsRot, V.sub(spherePos, capsPos));
    const h = capsColl.height * 0.5;
    const segStart = new Vec3(0, -h, 0);
    const segEnd = new Vec3(0, h, 0);
    const segDir = V.sub(segEnd, segStart);
    const t = _clamp(V.dot(V.sub(localSphere, segStart), segDir) / V.dot(segDir, segDir), 0, 1);
    const closestOnSeg = V.add(segStart, V.scale(segDir, t));
    const diff = V.sub(localSphere, closestOnSeg);
    const dist = V.len(diff);
    const sumR = sphereColl.radius + capsColl.radius;
    if (dist >= sumR) return null;
    const localNormal = dist > 1e-8 ? V.scale(diff, 1 / dist) : new Vec3(0, 1, 0);
    const pen = sumR - dist;
    const localContact = V.add(closestOnSeg, V.scale(localNormal, capsColl.radius - pen * 0.5));
    const worldNormal = V.mulQV(capsRot, localNormal).normalize();
    const worldContact = V.add(capsPos, V.mulQV(capsRot, localContact));
    return { point: worldContact, normal: worldNormal, penetration: pen, contactCount: 1, bodyAPoint: worldContact, bodyBPoint: worldContact };
  }

  if (types === 'box-capsule') {
    const boxColl = colliderA.type === 'box' ? colliderA : colliderB;
    const capsColl = colliderA.type === 'capsule' ? colliderA : colliderB;
    const boxPos = colliderA.type === 'box' ? posA : posB;
    const boxRot = colliderA.type === 'box' ? rotA : rotB;
    const capsPos = colliderA.type === 'capsule' ? posA : posB;
    const capsRot = colliderA.type === 'capsule' ? rotA : rotB;

    const invBoxRot = boxRot.clone().invert();
    const capsCenter = V.sub(capsPos, boxPos);
    const localCapsCenter = V.mulQV(invBoxRot, capsCenter);
    const localCapsRot = new Quat().copy(invBoxRot).multiply(capsRot);
    const h = capsColl.height * 0.5;
    const segStartLocal = V.mulQV(localCapsRot, new Vec3(0, -h, 0));
    const segEndLocal = V.mulQV(localCapsRot, new Vec3(0, h, 0));
    const segA = V.add(localCapsCenter, segStartLocal);
    const segB = V.add(localCapsCenter, segEndLocal);
    const segDir = V.sub(segB, segA);
    const segLenSq = V.lenSq(segDir);

    const half = boxColl.halfExtents;
    const r = capsColl.radius;
    const numSamples = 8;
    let minDist = Infinity;
    let bestLocalNormal = new Vec3(0, 1, 0);
    let bestLocalContact = new Vec3();
    let pen = 0;

    for (let i = 0; i <= numSamples; i++) {
      const t = i / numSamples;
      const pt = V.add(segA, V.scale(segDir, t));
      const closest = new Vec3(
        _clamp(pt.x, -half.x, half.x),
        _clamp(pt.y, -half.y, half.y),
        _clamp(pt.z, -half.z, half.z)
      );
      const diff = V.sub(pt, closest);
      const d = V.len(diff);
      if (d < r) {
        const localNormal = d > 1e-8 ? V.scale(diff, -1 / d) : new Vec3(0, 1, 0);
        const currPen = r - d;
        if (currPen > pen) {
          pen = currPen;
          bestLocalNormal = localNormal;
          bestLocalContact = V.add(closest, V.scale(localNormal, -currPen * 0.5));
        }
      }
    }

    if (pen <= 0) return null;
    const worldNormal = V.mulQV(boxRot, bestLocalNormal).normalize();
    const worldContact = V.add(boxPos, V.mulQV(boxRot, bestLocalContact));
    return { point: worldContact, normal: worldNormal, penetration: pen, contactCount: 1, bodyAPoint: worldContact, bodyBPoint: worldContact };
  }

  if (types === 'capsule-capsule') {
    const hA = colliderA.height * 0.5;
    const hB = colliderB.height * 0.5;
    const rA = colliderA.radius;
    const rB = colliderB.radius;

    const segAStart = V.add(posA, V.mulQV(rotA, new Vec3(0, -hA, 0)));
    const segAEnd = V.add(posA, V.mulQV(rotA, new Vec3(0, hA, 0)));
    const segBStart = V.add(posB, V.mulQV(rotB, new Vec3(0, -hB, 0)));
    const segBEnd = V.add(posB, V.mulQV(rotB, new Vec3(0, hB, 0)));

    const d1 = V.sub(segAEnd, segAStart);
    const d2 = V.sub(segBEnd, segBStart);
    const r = V.sub(segAStart, segBStart);
    const a = V.dot(d1, d1);
    const e = V.dot(d2, d2);
    const f = V.dot(d2, r);
    const c = V.dot(d1, r);
    const b = V.dot(d1, d2);
    const denom = a * e - b * b;

    let s, t;
    if (Math.abs(denom) < 1e-8) {
      s = 0;
      t = _clamp(f / e, 0, 1);
    } else {
      s = _clamp((b * f - c * e) / denom, 0, 1);
      t = _clamp((b * s + f) / e, 0, 1);
      if (t < 0 || t > 1) {
        s = _clamp(-c / a, 0, 1);
        t = 0;
        const s2 = _clamp((b - c) / a, 0, 1);
        const dSq1 = V.lenSq(V.add(r, V.sub(V.scale(d1, s), V.scale(d2, 0))));
        const dSq2 = V.lenSq(V.add(r, V.sub(V.scale(d1, s2), V.scale(d2, 1))));
        if (dSq2 < dSq1) { s = s2; t = 1; }
      }
    }

    const cA = V.add(segAStart, V.scale(d1, s));
    const cB = V.add(segBStart, V.scale(d2, t));
    const diff = V.sub(cA, cB);
    const dist = V.len(diff);
    const sumR = rA + rB;
    if (dist >= sumR) return null;
    const normal = dist > 1e-8 ? V.scale(diff, 1 / dist) : new Vec3(1, 0, 0);
    const pen = sumR - dist;
    const contact = V.add(cA, V.scale(normal, -pen * 0.5));
    return { point: contact, normal, penetration: pen, contactCount: 1, bodyAPoint: contact, bodyBPoint: contact };
  }

  return undefined;
}

function _gjk(colliderA, colliderB, posA, rotA, posB, rotB) {
  const supportA = (dir) => _supportPoint(colliderA, dir, posA, rotA);
  const supportB = (dir) => _supportPoint(colliderB, dir, posB, rotB);

  let searchDir = V.sub(posB, posA);
  if (V.lenSq(searchDir) < GJK_TOL) {
    searchDir = new Vec3(1, 0, 0);
  }
  const vertices = [];

  let pa = supportA(searchDir);
  let pb = supportB(V.neg(searchDir));
  let p0 = V.sub(pa, pb);
  vertices.push(new SimplexVertex(pa, pb));

  if (V.lenSq(p0) < GJK_TOL) {
    searchDir = new Vec3(0, 1, 0);
    pa = supportA(searchDir);
    pb = supportB(V.neg(searchDir));
    let p1 = V.sub(pa, pb);
    if (V.lenSq(p1) < GJK_TOL) {
      searchDir = new Vec3(0, 0, 1);
      pa = supportA(searchDir);
      pb = supportB(V.neg(searchDir));
    }
    vertices.length = 0;
    vertices.push(new SimplexVertex(pa, pb));
  }

  searchDir = V.neg(vertices[0].p);

  for (let iter = 0; iter < GJK_MAX_ITERS; iter++) {
    pa = supportA(searchDir);
    pb = supportB(V.neg(searchDir));
    const p = V.sub(pa, pb);

    if (V.dot(p, searchDir) < 0) {
      return { collided: false, vertices };
    }

    vertices.push(new SimplexVertex(pa, pb));

    const n = vertices.length;
    if (n === 2) {
      const a = vertices[0].p;
      const b = vertices[1].p;
      const ab = V.sub(b, a);
      const aO = V.neg(a);
      const abSq = V.dot(ab, ab);
      const t = V.dot(aO, ab) / abSq;
      if (t <= 0) {
        searchDir = aO;
        vertices.splice(0, 1);
      } else if (t >= 1) {
        searchDir = V.neg(b);
        vertices.splice(0, 1);
      } else {
        const cp = V.add(a, V.scale(ab, t));
        searchDir = V.neg(cp);
        if (V.lenSq(searchDir) < GJK_TOL) {
          return { collided: true, vertices };
        }
      }
    } else if (n === 3) {
      const a = vertices[0].p, b = vertices[1].p, c = vertices[2].p;
      const ab = V.sub(b, a), ac = V.sub(c, a);
      const nabc = V.cross(ab, ac);
      const aO = V.neg(a);
      const d = V.dot(nabc, aO);
      if (Math.abs(V.lenSq(nabc)) < GJK_TOL) {
        const abSq2 = V.lenSq(ab), acSq2 = V.lenSq(ac);
        if (abSq2 > acSq2) {
          const t2 = V.dot(aO, ab) / abSq2;
          if (t2 <= 0) { searchDir = aO; vertices.splice(0, 2); }
          else if (t2 >= 1) { searchDir = V.neg(b); vertices.splice(0, 2); }
          else { searchDir = V.neg(V.add(a, V.scale(ab, t2))); vertices.splice(0, 2); }
        } else {
          const t3 = V.dot(aO, ac) / acSq2;
          if (t3 <= 0) { searchDir = aO; vertices.splice(0, 1); vertices[0] = vertices[1]; vertices.pop(); }
          else if (t3 >= 1) { searchDir = V.neg(c); vertices.splice(0, 1); vertices[0] = vertices[1]; vertices.pop(); }
          else { searchDir = V.neg(V.add(a, V.scale(ac, t3))); vertices.splice(0, 1); vertices[0] = vertices[1]; vertices.pop(); }
        }
        continue;
      }
      let nDir;
      if (d > 0) {
        nDir = nabc;
      } else {
        nDir = V.neg(nabc);
      }
      const abPerp = V.cross(ab, nDir);
      const acPerp = V.cross(nDir, ac);
      const inAB = V.dot(aO, abPerp) > 0;
      const inAC = V.dot(aO, acPerp) > 0;
      if (!inAB && !inAC) {
        searchDir = nDir;
        const idx = d > 0 ? 2 : 1;
        vertices.splice(0, idx === 2 ? 1 : 0);
        vertices.splice(idx === 2 ? 0 : 2, idx === 2 ? 0 : 1);
      } else if (inAB) {
        const t2 = V.dot(aO, ab) / V.dot(ab, ab);
        if (t2 <= 0) { searchDir = aO; vertices.splice(0, 2); }
        else if (t2 >= 1) { searchDir = V.neg(b); vertices.splice(0, 2); }
        else { searchDir = V.neg(V.add(a, V.scale(ab, t2))); vertices.splice(0, 1); }
      } else {
        const t3 = V.dot(aO, ac) / V.dot(ac, ac);
        if (t3 <= 0) { searchDir = aO; vertices.splice(0, 1); vertices[0] = vertices[1]; vertices.pop(); }
        else if (t3 >= 1) { searchDir = V.neg(c); vertices.splice(0, 1); vertices[0] = vertices[1]; vertices.pop(); }
        else { searchDir = V.neg(V.add(a, V.scale(ac, t3))); vertices.splice(0, 1); vertices[0] = vertices[1]; vertices.pop(); }
      }
    } else if (n === 4) {
      const v = [vertices[0].p, vertices[1].p, vertices[2].p, vertices[3].p];

      const faceData = [
        { idx: [0, 1, 2], opp: 3 },
        { idx: [0, 3, 1], opp: 2 },
        { idx: [0, 2, 3], opp: 1 },
        { idx: [1, 3, 2], opp: 0 }
      ];

      let allInside = true;
      let bestFace = null;
      let bestDist = Infinity;

      for (const fd of faceData) {
        const a = v[fd.idx[0]], b = v[fd.idx[1]], c = v[fd.idx[2]];
        const ab = V.sub(b, a), ac = V.sub(c, a);
        let n = V.cross(ab, ac);
        const nLen = V.len(n);
        if (nLen < GJK_TOL) continue;
        n = V.scale(n, 1 / nLen);

        const opp = v[fd.opp];
        if (V.dot(n, V.sub(opp, a)) > 0) {
          n = V.neg(n);
        }

        const d = V.dot(n, V.neg(a));
        if (d > GJK_TOL) {
          allInside = false;
          if (d < bestDist) {
            bestDist = d;
            bestFace = fd;
          }
        }
      }

      if (allInside) {
        return { collided: true, vertices };
      }

      if (bestFace) {
        const tri = bestFace.idx;
        const newVerts = [vertices[tri[0]], vertices[tri[1]], vertices[tri[2]]];
        vertices.length = 0;
        vertices.push(...newVerts);
        const v0 = vertices[0].p, v1 = vertices[1].p, v2 = vertices[2].p;
        const e1 = V.sub(v1, v0), e2 = V.sub(v2, v0);
        let fn = V.cross(e1, e2);
        const opp = v[bestFace.opp];
        if (V.dot(fn, V.sub(opp, v0)) > 0) {
          fn = V.neg(fn);
        }
        searchDir = fn;
        continue;
      }

      return { collided: true, vertices };
    }

    if (V.lenSq(searchDir) < GJK_TOL) {
      return { collided: true, vertices };
    }
  }

  return { collided: false, vertices };
}

function _epa(gjkResult, colliderA, colliderB, posA, rotA, posB, rotB) {
  const supportA = (dir) => _supportPoint(colliderA, dir, posA, rotA);
  const supportB = (dir) => _supportPoint(colliderB, dir, posB, rotB);

  let polytope = gjkResult.vertices.map(v => new SimplexVertex(v.pa, v.pb));
  let faces = [];

  const tetIndices = [
    [0, 1, 2],
    [0, 3, 1],
    [0, 2, 3],
    [1, 3, 2]
  ];

  for (let attempt = 0; attempt < 3; attempt++) {
    polytope = gjkResult.vertices.map(v => new SimplexVertex(v.pa, v.pb));
    faces = [];
    for (const f of tetIndices) {
      const n = _faceNormal(polytope, f);
      if (V.len(n) > 0.5) faces.push(f);
    }
    if (faces.length >= 3) break;
    _expandSimplex(gjkResult.vertices, colliderA, colliderB, posA, rotA, posB, rotB);
  }

  if (faces.length < 3) {
    return null;
  }

  let faceNormals = faces.map(f => _faceNormal(polytope, f));

  for (let iter = 0; iter < EPA_MAX_ITERS; iter++) {
    let minDist = Infinity;
    let minFaceIdx = -1;
    for (let i = 0; i < faces.length; i++) {
      const f = faces[i];
      const v0 = polytope[f[0]].p;
      const n = faceNormals[i];
      const dist = Math.abs(V.dot(n, v0));
      if (dist < minDist) {
        minDist = dist;
        minFaceIdx = i;
      }
    }

    if (minFaceIdx < 0) break;

    const closestFace = faces[minFaceIdx];
    const closestNormal = faceNormals[minFaceIdx];
    const v0 = polytope[closestFace[0]].p;
    const sign = V.dot(closestNormal, v0) > 0 ? 1 : -1;
    const dir = V.scale(closestNormal, sign);

    const pa = supportA(dir);
    const pb = supportB(V.neg(dir));
    const newVertex = new SimplexVertex(pa, pb);
    const p = newVertex.p;

    const faceDist = V.dot(p, dir) - minDist;
    if (faceDist < EPA_TOL) {
      const contactPoint = _computeContactFromFace(polytope, closestFace, faceNormals[minFaceIdx]);
      const normal = V.norm(dir);
      return {
        point: contactPoint,
        normal,
        penetration: minDist,
        contactCount: 1,
        bodyAPoint: contactPoint,
        bodyBPoint: contactPoint
      };
    }

    polytope.push(newVertex);
    const newIdx = polytope.length - 1;

    const edgeSet = new Set();
    const newFaces = [];
    const keptFaces = [];

    for (let i = 0; i < faces.length; i++) {
      const f = faces[i];
      const n = faceNormals[i];
      const fv0 = polytope[f[0]].p;
      const facing = V.dot(n, V.sub(p, fv0));
      if (facing > 0) {
        for (let j = 0; j < 3; j++) {
          const e0 = f[j];
          const e1 = f[(j + 1) % 3];
          const edgeKey = e0 < e1 ? `${e0}:${e1}` : `${e1}:${e0}`;
          if (edgeSet.has(edgeKey)) {
            edgeSet.delete(edgeKey);
          } else {
            edgeSet.add(edgeKey);
          }
        }
      } else {
        keptFaces.push(i);
      }
    }

    for (const edgeKey of edgeSet) {
      const parts = edgeKey.split(':').map(Number);
      const i0 = parts[0], i1 = parts[1];
      newFaces.push([i0, i1, newIdx]);
    }

    const newFacesList = [];
    for (const nf of newFaces) {
      newFacesList.push(nf);
    }
    const keptFacesList = [];
    for (const kf of keptFaces) {
      keptFacesList.push(faces[kf]);
    }

    faces = [...keptFacesList, ...newFacesList];
    faceNormals = faces.map(f => _faceNormal(polytope, f));
  }

  let minDist = Infinity;
  let bestFace = null;
  let bestNormal = null;
  for (let i = 0; i < faces.length; i++) {
    const f = faces[i];
    const v0 = polytope[f[0]].p;
    const n = faceNormals[i];
    const dist = Math.abs(V.dot(n, v0));
    if (dist < minDist) {
      minDist = dist;
      bestFace = f;
      bestNormal = n;
    }
  }

  if (!bestFace) return null;
  const sign2 = V.dot(bestNormal, polytope[bestFace[0]].p) > 0 ? 1 : -1;
  const normal = V.scale(V.norm(bestNormal), sign2);
  const contactPoint = _computeContactFromFace(polytope, bestFace, bestNormal);
  return {
    point: contactPoint,
    normal,
    penetration: minDist,
    contactCount: 1,
    bodyAPoint: contactPoint,
    bodyBPoint: contactPoint
  };
}

function _faceNormal(vertices, face) {
  const a = vertices[face[0]].p;
  const b = vertices[face[1]].p;
  const c = vertices[face[2]].p;
  const ab = V.sub(b, a);
  const ac = V.sub(c, a);
  const n = V.cross(ab, ac);
  const len = V.len(n);
  if (len < 1e-12) return new Vec3(0, 1, 0);
  return V.scale(n, 1 / len);
}

function _computeContactFromFace(vertices, face, normal) {
  const v0 = vertices[face[0]].p;
  const v1 = vertices[face[1]].p;
  const v2 = vertices[face[2]].p;
  const n = V.norm(normal);

  const d0 = V.dot(V.sub(v0, v1), n);
  const d1 = V.dot(V.sub(v1, v2), n);
  const d2 = V.dot(V.sub(v2, v0), n);

  const closest = _closestPointOnTriangleToOrigin(v0, v1, v2);

  const bary = _barycentric(v0, v1, v2, closest);

  const pa = V.add(
    V.add(
      V.scale(vertices[face[0]].pa, bary.x),
      V.scale(vertices[face[1]].pa, bary.y)
    ),
    V.scale(vertices[face[2]].pa, bary.z)
  );
  const pb = V.add(
    V.add(
      V.scale(vertices[face[0]].pb, bary.x),
      V.scale(vertices[face[1]].pb, bary.y)
    ),
    V.scale(vertices[face[2]].pb, bary.z)
  );

  return V.add(pa, V.scale(V.sub(pb, pa), 0.5));
}

function _closestPointOnTriangleToOrigin(a, b, c) {
  const ab = V.sub(b, a);
  const ac = V.sub(c, a);
  const ap = V.neg(a);

  const d1 = V.dot(ab, ap);
  const d2 = V.dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return a;

  const bp = V.neg(b);
  const d3 = V.dot(ab, bp);
  const d4 = V.dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return b;

  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const t = d1 / (d1 - d3);
    return V.add(a, V.scale(ab, t));
  }

  const cp = V.neg(c);
  const d5 = V.dot(ab, cp);
  const d6 = V.dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return c;

  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const t = d2 / (d2 - d6);
    return V.add(a, V.scale(ac, t));
  }

  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && (d4 - d3) >= 0 && (d5 - d6) >= 0) {
    const t = (d4 - d3) / ((d4 - d3) + (d5 - d6));
    return V.add(b, V.scale(V.sub(c, b), t));
  }

  const denom = 1 / (va + vb + vc);
  const t = vb * denom;
  const s = vc * denom;
  return V.add(a, V.add(V.scale(ab, t), V.scale(ac, s)));
}

function _barycentric(a, b, c, p) {
  const v0 = V.sub(b, a);
  const v1 = V.sub(c, a);
  const v2 = V.sub(p, a);
  const d00 = V.dot(v0, v0);
  const d01 = V.dot(v0, v1);
  const d11 = V.dot(v1, v1);
  const d20 = V.dot(v2, v0);
  const d21 = V.dot(v2, v1);
  const denom = d00 * d11 - d01 * d01;
  if (Math.abs(denom) < 1e-12) return new Vec3(1, 0, 0);
  const v = (d11 * d20 - d01 * d21) / denom;
  const w = (d00 * d21 - d01 * d20) / denom;
  const u = 1 - v - w;
  return new Vec3(u, v, w);
}

function _expandSimplex(vertices, colliderA, colliderB, posA, rotA, posB, rotB) {
  const supportA = (dir) => _supportPoint(colliderA, dir, posA, rotA);
  const supportB = (dir) => _supportPoint(colliderB, dir, posB, rotB);
  const dirs = [
    new Vec3(1, 0, 0),
    new Vec3(-1, 0, 0),
    new Vec3(0, 1, 0),
    new Vec3(0, -1, 0),
    new Vec3(0, 0, 1),
    new Vec3(0, 0, -1),
    new Vec3(1, 1, 1),
    new Vec3(-1, 1, 1),
    new Vec3(1, -1, 1),
    new Vec3(-1, -1, 1),
    new Vec3(1, 1, -1),
    new Vec3(-1, 1, -1),
    new Vec3(1, -1, -1),
    new Vec3(-1, -1, -1)
  ];
  let di = 0;
  while (vertices.length < 4 && di < dirs.length) {
    const dir = V.norm(dirs[di++]);
    const pa = supportA(dir);
    const pb = supportB(V.neg(dir));
    const sv = new SimplexVertex(pa, pb);
    let dup = false;
    for (const v of vertices) {
      if (V.distSq(v.p, sv.p) < 1e-8) { dup = true; break; }
    }
    if (!dup) vertices.push(sv);
  }
  if (vertices.length < 4) return vertices;
  if (_isDegenerateTetrahedron(vertices)) {
    const tried = new Set();
    for (let attempt = 0; attempt < 100 && _isDegenerateTetrahedron(vertices); attempt++) {
      const rdir = new Vec3(
        Math.random() * 2 - 1,
        Math.random() * 2 - 1,
        Math.random() * 2 - 1
      );
      const dir = V.norm(rdir);
      const dk = `${dir.x.toFixed(2)},${dir.y.toFixed(2)},${dir.z.toFixed(2)}`;
      if (tried.has(dk)) continue;
      tried.add(dk);
      const pa = supportA(dir);
      const pb = supportB(V.neg(dir));
      const sv = new SimplexVertex(pa, pb);
      let dup = false;
      for (const v of vertices) {
        if (V.distSq(v.p, sv.p) < 1e-8) { dup = true; break; }
      }
      if (!dup) {
        vertices.pop();
        vertices.push(sv);
      }
    }
  }
  return vertices;
}

function _isDegenerateTetrahedron(verts) {
  if (verts.length < 4) return true;
  const v0 = verts[0].p, v1 = verts[1].p, v2 = verts[2].p, v3 = verts[3].p;
  const e1 = V.sub(v1, v0), e2 = V.sub(v2, v0), e3 = V.sub(v3, v0);
  const vol = Math.abs(V.dot(V.cross(e1, e2), e3));
  return vol < 1e-10;
}

function _gjkEpa(colliderA, colliderB, posA, rotA, posB, rotB) {
  const gjkResult = _gjk(colliderA, colliderB, posA, rotA, posB, rotB);
  if (!gjkResult.collided) return null;
  if (gjkResult.vertices.length < 4) {
    _expandSimplex(gjkResult.vertices, colliderA, colliderB, posA, rotA, posB, rotB);
  }
  return _epa(gjkResult, colliderA, colliderB, posA, rotA, posB, rotB);
}

function _mat3Col(m, col) {
  return new Vec3(m[col * 3], m[col * 3 + 1], m[col * 3 + 2]);
}

function satBoxBox(boxA, boxB, posA, rotA, posB, rotB) {
  const hA = boxA.halfExtents;
  const hB = boxB.halfExtents;

  const rotAMat = _quatToMat3(rotA);
  const rotBMat = _quatToMat3(rotB);

  const colA = [
    _mat3Col(rotAMat, 0),
    _mat3Col(rotAMat, 1),
    _mat3Col(rotAMat, 2)
  ];
  const colB = [
    _mat3Col(rotBMat, 0),
    _mat3Col(rotBMat, 1),
    _mat3Col(rotBMat, 2)
  ];

  const center = V.sub(posB, posA);

  let minPen = Infinity;
  let bestAxis = new Vec3();
  let bestSign = 1;

  const axes = [];
  for (let i = 0; i < 3; i++) axes.push(colA[i]);
  for (let i = 0; i < 3; i++) axes.push(colB[i]);
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      const axis = V.cross(colA[i], colB[j]);
      if (V.lenSq(axis) > 1e-8) axes.push(V.norm(axis));
    }
  }

  for (const axis of axes) {
    const aLen = Math.abs(V.dot(colA[0], axis)) * hA.x +
                 Math.abs(V.dot(colA[1], axis)) * hA.y +
                 Math.abs(V.dot(colA[2], axis)) * hA.z;
    const bLen = Math.abs(V.dot(colB[0], axis)) * hB.x +
                 Math.abs(V.dot(colB[1], axis)) * hB.y +
                 Math.abs(V.dot(colB[2], axis)) * hB.z;
    const dist = Math.abs(V.dot(center, axis));
    const pen = aLen + bLen - dist;
    if (pen < -1e-8) return null;
    if (pen < minPen) {
      minPen = pen;
      bestAxis = axis;
      bestSign = V.dot(center, axis) > 0 ? 1 : -1;
    }
  }

  const normal = V.scale(bestAxis, bestSign);
  const contactPoint = V.add(posA, V.scale(normal, V.dot(V.sub(posB, posA), normal) * 0.5 - minPen * 0.5));

  return {
    point: contactPoint,
    normal,
    penetration: minPen,
    contactCount: 1,
    bodyAPoint: contactPoint,
    bodyBPoint: contactPoint
  };
}

function _quatToMat3(q) {
  const x = q.x, y = q.y, z = q.z, w = q.w;
  const x2 = x + x, y2 = y + y, z2 = z + z;
  const xx = x * x2, xy = x * y2, xz = x * z2;
  const yy = y * y2, yz = y * z2, zz = z * z2;
  const wx = w * x2, wy = w * y2, wz = w * z2;
  return new Float64Array([
    1 - (yy + zz), xy + wz, xz - wy,
    xy - wz, 1 - (xx + zz), yz + wx,
    xz + wy, yz - wx, 1 - (xx + yy)
  ]);
}

function gjkEpa(colliderA, colliderB, posA, rotA, posB, rotB) {
  return _gjkEpa(colliderA, colliderB, posA, rotA, posB, rotB);
}

export class RigidBody {
  constructor(mass, collider, position, rotation) {
    this.id = _bodyIdCounter++;
    this.mass = mass;
    this.inverseMass = mass > 0 ? 1 / mass : 0;
    this.position = position ? position.clone() : new Vec3();
    this.rotation = rotation ? rotation.clone() : new Quat();
    this.linearVelocity = new Vec3();
    this.angularVelocity = new Vec3();
    this.force = new Vec3();
    this.torque = new Vec3();
    this.collider = collider;
    this.restitution = 0.3;
    this.friction = 0.5;
    this.linearDamping = 0.01;
    this.angularDamping = 0.01;
    this.isStatic = mass <= 0;
    this.isKinematic = false;
    this.sleeping = false;
    this.sleepTimer = 0;
    this._enabled = true;
    this._inverseInertia = collider.getInertiaTensor(mass);
    if (this._inverseInertia.x > 0) this._inverseInertia.x = 1 / this._inverseInertia.x;
    if (this._inverseInertia.y > 0) this._inverseInertia.y = 1 / this._inverseInertia.y;
    if (this._inverseInertia.z > 0) this._inverseInertia.z = 1 / this._inverseInertia.z;
    this._inverseInertiaWorld = new Vec3();
  }

  applyForce(force, worldPoint) {
    if (this.isStatic || this.isKinematic) return;
    this.force.add(force);
    if (worldPoint) {
      const r = V.sub(worldPoint, this.position);
      this.torque.add(V.cross(r, force));
    }
  }

  applyImpulse(impulse, worldPoint) {
    if (this.isStatic || this.isKinematic) return;
    this.linearVelocity.add(V.scale(impulse, this.inverseMass));
    if (worldPoint) {
      const r = V.sub(worldPoint, this.position);
      const iWorld = this._worldInvInertia(r);
      this.angularVelocity.add(V.cross(r, V.scale(iWorld, 1)));
    }
  }

  applyTorque(torque) {
    if (this.isStatic || this.isKinematic) return;
    this.torque.add(torque);
  }

  applyTorqueImpulse(impulse) {
    if (this.isStatic || this.isKinematic) return;
    const iWorld = this._worldInvInertia(impulse);
    this.angularVelocity.add(iWorld);
  }

  setLinearVelocity(v) { this.linearVelocity.copy(v); }
  setAngularVelocity(v) { this.angularVelocity.copy(v); }

  getVelocityAtPoint(point) {
    const r = V.sub(point, this.position);
    return V.add(this.linearVelocity, V.cross(this.angularVelocity, r));
  }

  setTransform(pos, rot) {
    this.position.copy(pos);
    this.rotation.copy(rot);
  }

  getTransform() {
    const m = new Mat4();
    m.compose(this.position, this.rotation, new Vec3(1, 1, 1));
    return m;
  }

  getAABB() {
    return this.collider.getAABB(this.position, this.rotation);
  }

  integrate(dt) {
    if (this.isStatic || this.isKinematic || this.sleeping) return;

    const invMass = this.inverseMass;

    this.linearVelocity.add(V.scale(this.force, invMass * dt));
    this.angularVelocity.add(V.scale(this.torque, dt));
    this._applyInverseInertia(this.angularVelocity);

    this.linearVelocity.scale(1 / (1 + this.linearDamping * dt));
    this.angularVelocity.scale(1 / (1 + this.angularDamping * dt));

    this.position.add(V.scale(this.linearVelocity, dt));

    const w = this.angularVelocity;
    const q = this.rotation;
    const qx = 0.5 * dt * (w.x * q.w + w.y * q.z - w.z * q.y);
    const qy = 0.5 * dt * (w.y * q.w + w.z * q.x - w.x * q.z);
    const qz = 0.5 * dt * (w.z * q.w + w.x * q.y - w.y * q.x);
    const qw = 0.5 * dt * (-w.x * q.x - w.y * q.y - w.z * q.z);
    q.x += qx; q.y += qy; q.z += qz; q.w += qw;
    q.normalize();

    this.resetForces();
  }

  _worldInvInertia(dir) {
    const q = this.rotation;
    const iInv = this._inverseInertia;
    const local = V.mulQV(q, dir);
    const scaled = new Vec3(local.x * iInv.x, local.y * iInv.y, local.z * iInv.z);
    return V.mulQV(q, scaled);
  }

  _applyInverseInertia(vec) {
    const q = this.rotation;
    const iInv = this._inverseInertia;
    const local = V.mulQV(q, vec);
    local.x *= iInv.x;
    local.y *= iInv.y;
    local.z *= iInv.z;
    const result = V.mulQV(q, local);
    vec.copy(result);
  }

  resetForces() {
    this.force.x = 0; this.force.y = 0; this.force.z = 0;
    this.torque.x = 0; this.torque.y = 0; this.torque.z = 0;
  }

  wakeUp() {
    this.sleeping = false;
    this.sleepTimer = 0;
  }

  sleep() {
    this.sleeping = true;
  }

  clone() {
    const b = new RigidBody(this.mass, this.collider, this.position, this.rotation);
    b.linearVelocity.copy(this.linearVelocity);
    b.angularVelocity.copy(this.angularVelocity);
    b.restitution = this.restitution;
    b.friction = this.friction;
    b.linearDamping = this.linearDamping;
    b.angularDamping = this.angularDamping;
    b.isStatic = this.isStatic;
    b.isKinematic = this.isKinematic;
    b.sleeping = this.sleeping;
    b._inverseInertia = this._inverseInertia.clone();
    return b;
  }
}

export class Contact {
  constructor(bodyA, bodyB, point, normal, penetration) {
    this.id = _nextContactId();
    this.bodyA = bodyA;
    this.bodyB = bodyB;
    this.point = point ? point.clone() : new Vec3();
    this.normal = normal ? normal.clone() : new Vec3();
    this.penetration = penetration || 0;
    this.contactCount = 1;
    this.accumulatedNormalImpulse = 0;
    this.accumulatedTangentImpulse = new Vec3();
    this.warmStarted = false;
  }
}

export class RaycastHit {
  constructor(body, point, normal, distance) {
    this.body = body;
    this.point = point ? point.clone() : new Vec3();
    this.normal = normal ? normal.clone() : new Vec3();
    this.distance = distance || 0;
  }
}

export class Joint {
  constructor(type, bodyA, bodyB, options = {}) {
    this.type = type;
    this.bodyA = bodyA;
    this.bodyB = bodyB;
    this.anchorA = options.anchorA ? options.anchorA.clone() : new Vec3();
    this.anchorB = options.anchorB ? options.anchorB.clone() : new Vec3();
    this.axisA = options.axisA ? options.axisA.clone() : new Vec3(0, 1, 0);
    this.axisB = options.axisB ? options.axisB.clone() : new Vec3(0, 1, 0);
    this.limits = options.limits || { min: -Infinity, max: Infinity };
    this.stiffness = options.stiffness || 100;
    this.damping = options.damping || 10;
    this.breakForce = options.breakForce || Infinity;
    this._broken = false;
    this._accumulatedImpulse = 0;
  }

  getConstraintViolation() {
    const worldAnchorA = V.add(this.bodyA.position, V.mulQV(this.bodyA.rotation, this.anchorA));
    const worldAnchorB = V.add(this.bodyB.position, V.mulQV(this.bodyB.rotation, this.anchorB));
    return V.sub(worldAnchorB, worldAnchorA);
  }

  applyConstraint(dt) {
    if (this._broken) return;
    const violation = this.getConstraintViolation();
    const violationLen = V.len(violation);

    if (this.type === 'ball') {
      if (violationLen > 1e-6) {
        const normal = V.scale(violation, 1 / violationLen);
        this._resolveLinearConstraint(normal, violationLen, dt);
      }
    } else if (this.type === 'fixed') {
      if (violationLen > 1e-6) {
        const normal = V.scale(violation, 1 / violationLen);
        this._resolveLinearConstraint(normal, violationLen, dt);
      }
      const relAngVel = V.sub(this.bodyA.angularVelocity, this.bodyB.angularVelocity);
      if (V.len(relAngVel) > 1e-6) {
        this.bodyA.angularVelocity.sub(V.scale(relAngVel, 0.5));
        this.bodyB.angularVelocity.add(V.scale(relAngVel, 0.5));
      }
    } else if (this.type === 'hinge') {
      if (violationLen > 1e-6) {
        const normal = V.scale(violation, 1 / violationLen);
        this._resolveLinearConstraint(normal, violationLen, dt);
      }
      const worldAxisA = V.mulQV(this.bodyA.rotation, this.axisA);
      const worldAxisB = V.mulQV(this.bodyB.rotation, this.axisB);
      const hingeDot = V.dot(worldAxisA, worldAxisB);
      const angle = Math.acos(_clamp(hingeDot, -1, 1));
      if (angle > 0.01) {
        const crossAxis = V.norm(V.cross(worldAxisA, worldAxisB));
        if (crossAxis) {
          const impulse = V.scale(crossAxis, angle * this.stiffness * dt);
          this.bodyA.angularVelocity.add(V.scale(impulse, 0.5));
          this.bodyB.angularVelocity.sub(V.scale(impulse, 0.5));
        }
      }
    } else if (this.type === 'slider') {
      const worldAxisA = V.mulQV(this.bodyA.rotation, this.axisA);
      const lateral = V.sub(violation, V.scale(worldAxisA, V.dot(violation, worldAxisA)));
      const lateralLen = V.len(lateral);
      if (lateralLen > 1e-6) {
        this._resolveLinearConstraint(V.scale(lateral, 1 / lateralLen), lateralLen, dt);
      }
      const slide = V.dot(violation, worldAxisA);
      const clamped = _clamp(slide, this.limits.min, this.limits.max);
      const corr = slide - clamped;
      if (Math.abs(corr) > 1e-6) {
        this._resolveLinearConstraint(worldAxisA, Math.abs(corr), dt);
      }
    } else if (this.type === 'spring') {
      const force = V.scale(violation, this.stiffness);
      const relVel = V.sub(
        this.bodyA.getVelocityAtPoint(V.add(this.bodyA.position, V.mulQV(this.bodyA.rotation, this.anchorA))),
        this.bodyB.getVelocityAtPoint(V.add(this.bodyB.position, V.mulQV(this.bodyB.rotation, this.anchorB)))
      );
      const dampingForce = V.scale(relVel, this.damping);
      const totalForce = V.add(force, dampingForce);
      this.bodyA.applyForce(totalForce, V.add(this.bodyA.position, V.mulQV(this.bodyA.rotation, this.anchorA)));
      this.bodyB.applyForce(V.neg(totalForce), V.add(this.bodyB.position, V.mulQV(this.bodyB.rotation, this.anchorB)));
    }
  }

  _resolveLinearConstraint(normal, depth, dt) {
    const worldAnchorA = V.add(this.bodyA.position, V.mulQV(this.bodyA.rotation, this.anchorA));
    const worldAnchorB = V.add(this.bodyB.position, V.mulQV(this.bodyB.rotation, this.anchorB));
    const rA = V.sub(worldAnchorA, this.bodyA.position);
    const rB = V.sub(worldAnchorB, this.bodyB.position);

    const invMassA = this.bodyA.inverseMass;
    const invMassB = this.bodyB.inverseMass;

    const rAxN = V.cross(rA, normal);
    const rBxN = V.cross(rB, normal);

    let invEffMass = invMassA + invMassB;
    const iInvA = this.bodyA._inverseInertia;
    const iInvB = this.bodyB._inverseInertia;
    invEffMass += V.dot(rAxN, this.bodyA._worldInvInertia(rAxN));
    invEffMass += V.dot(rBxN, this.bodyB._worldInvInertia(rBxN));

    if (invEffMass < 1e-10) return;
    const effMass = 1 / invEffMass;

    const relVel = V.sub(
      V.add(this.bodyA.linearVelocity, V.cross(this.bodyA.angularVelocity, rA)),
      V.add(this.bodyB.linearVelocity, V.cross(this.bodyB.angularVelocity, rB))
    );
    const relVelN = V.dot(relVel, normal);

    const bias = 0.2 * depth / Math.max(dt, 1e-6);
    let impulse = effMass * (-relVelN - bias);

    const oldImpulse = this._accumulatedImpulse;
    this._accumulatedImpulse += impulse;
    if (this._accumulatedImpulse < 0) this._accumulatedImpulse = 0;
    impulse = this._accumulatedImpulse - oldImpulse;

    if (this._accumulatedImpulse > this.breakForce) {
      this._broken = true;
      return;
    }

    const impulseVec = V.scale(normal, impulse);
    if (!this.bodyA.isStatic) {
      this.bodyA.linearVelocity.add(V.scale(impulseVec, invMassA));
      this.bodyA.angularVelocity.add(this.bodyA._worldInvInertia(V.cross(rA, impulseVec)));
    }
    if (!this.bodyB.isStatic) {
      this.bodyB.linearVelocity.sub(V.scale(impulseVec, invMassB));
      this.bodyB.angularVelocity.sub(this.bodyB._worldInvInertia(V.cross(rB, impulseVec)));
    }
  }
}

export class PhysicsWorld {
  constructor(gravity) {
    this.gravity = gravity ? gravity.clone() : new Vec3(0, -9.81, 0);
    this.bodies = [];
    this.joints = [];
    this.contacts = [];
    this.solverIterations = 10;
    this.allowSleep = true;
    this._spatialHash = new SpatialHashGrid(4);
    this._contactCache = new Map();
    this._idCounter = 0;
    this._wasmEngine = null;
    this._wasmFallback = false;
    if (_wasmEngineLoaded && _WASMPhysicsEngine) {
      try {
        this._wasmEngine = new _WASMPhysicsEngine();
        this._wasmEngine.gravity = [gravity ? gravity.x : 0, gravity ? gravity.y : -9.81, gravity ? gravity.z : 0];
      } catch (e) {
        this._wasmFallback = true;
      }
    } else {
      this._wasmFallback = true;
    }
  }

  addBody(body) {
    if (body.id === undefined) body.id = _bodyIdCounter++;
    this.bodies.push(body);
  }

  removeBody(body) {
    const idx = this.bodies.indexOf(body);
    if (idx >= 0) this.bodies.splice(idx, 1);
    this.joints = this.joints.filter(j => j.bodyA !== body && j.bodyB !== body);
  }

  addJoint(joint) {
    this.joints.push(joint);
  }

  removeJoint(joint) {
    const idx = this.joints.indexOf(joint);
    if (idx >= 0) this.joints.splice(idx, 1);
  }

  step(dt, substeps) {
    if (this._wasmEngine && !this._wasmFallback) {
      try {
        this._wasmEngine.gravity = [this.gravity.x, this.gravity.y, this.gravity.z];
        for (const body of this.bodies) {
          if (!body._wasmId) {
            body._wasmId = this._wasmEngine.addBody(body.position.x, body.position.y, body.position.z, body.mass > 0 ? 1 / body.mass : 0);
          }
        }
        this._wasmEngine.step(dt, substeps || 1);
        for (const body of this.bodies) {
          if (body._wasmId != null) {
            const pos = this._wasmEngine.getBodyPosition(body._wasmId);
            if (pos) { body.position.x = pos[0]; body.position.y = pos[1]; body.position.z = pos[2]; }
            const vel = this._wasmEngine.getBodyVelocity(body._wasmId);
            if (vel) { body.velocity.x = vel[0]; body.velocity.y = vel[1]; body.velocity.z = vel[2]; }
          }
        }
        this.contacts = [];
        return;
      } catch (e) {
        this._wasmFallback = true;
      }
    }
    substeps = substeps || 1;
    const subDt = dt / substeps;
    for (let s = 0; s < substeps; s++) {
      this._integrateForces(subDt);
      this.detectCollisions();
      this._solveJoints(subDt);
      this.resolveContacts(subDt);
      this._integrateVelocities(subDt);
      this._updateSleepStates(subDt);
    }
  }

  _integrateForces(dt) {
    for (const body of this.bodies) {
      if (body.isStatic || body.isKinematic || body.sleeping) continue;
      body.force.add(V.scale(this.gravity, body.mass));
    }
  }

  _integrateVelocities(dt) {
    for (const body of this.bodies) {
      body.integrate(dt);
    }
  }

  detectCollisions() {
    this.contacts = [];

    // Clear first. It used to happen only at the end of this method, so any throw above left the
    // grid dirty and every later step re-inserted into the same cells — one bad step became a
    // permanent failure. Clearing up front makes the grid's state independent of last step's fate.
    this._spatialHash.clear();

    for (const body of this.bodies) {
      if (!body._enabled) continue;
    }

    const activeBodies = this.bodies.filter(b => b._enabled && !b.sleeping);
    for (const body of activeBodies) {
      const aabb = body.getAABB();
      this._spatialHash.insert(body, aabb);
    }

    const pairs = this._spatialHash.queryPairs(this.bodies);

    for (const pair of pairs) {
      const bodyA = pair.bodyA;
      const bodyB = pair.bodyB;
      if (bodyA === bodyB) continue;

      const result = bodyA.collider.testCollision(
        bodyB.collider,
        bodyA.position, bodyA.rotation,
        bodyB.position, bodyB.rotation
      );

      if (result) {
        const contact = new Contact(bodyA, bodyB, result.point, result.normal, result.penetration);
        contact.contactCount = result.contactCount || 1;

        const cacheKey = bodyA.id < bodyB.id ? `${bodyA.id}:${bodyB.id}` : `${bodyB.id}:${bodyA.id}`;
        const cached = this._contactCache.get(cacheKey);
        if (cached) {
          contact.accumulatedNormalImpulse = cached.accumulatedNormalImpulse * 0.95;
          contact.accumulatedTangentImpulse = V.scale(cached.accumulatedTangentImpulse, 0.95);
          contact.warmStarted = true;
        }

        this.contacts.push(contact);
      }
    }

    this._spatialHash.clear();
  }

  resolveContacts(dt) {
    if (this.contacts.length === 0) return;

    for (let iter = 0; iter < this.solverIterations; iter++) {
      for (const contact of this.contacts) {
        this._resolveContact(contact, dt, iter);
      }
    }

    this._contactCache.clear();
    for (const contact of this.contacts) {
      const cacheKey = contact.bodyA.id < contact.bodyB.id
        ? `${contact.bodyA.id}:${contact.bodyB.id}`
        : `${contact.bodyB.id}:${contact.bodyA.id}`;
      this._contactCache.set(cacheKey, contact);
    }
  }

  _resolveContact(contact, dt, iteration) {
    const bodyA = contact.bodyA;
    const bodyB = contact.bodyB;
    if (bodyA.isStatic && bodyB.isStatic) return;

    const pos = contact.point;
    const normal = contact.normal;
    const rA = V.sub(pos, bodyA.position);
    const rB = V.sub(pos, bodyB.position);

    const invMassA = bodyA.inverseMass;
    const invMassB = bodyB.inverseMass;

    const velA = V.add(bodyA.linearVelocity, V.cross(bodyA.angularVelocity, rA));
    const velB = V.add(bodyB.linearVelocity, V.cross(bodyB.angularVelocity, rB));
    const relVel = V.sub(velA, velB);
    const relVelN = V.dot(relVel, normal);

    const raN = V.cross(rA, normal);
    const rbN = V.cross(rB, normal);

    let invEffMass = invMassA + invMassB;
    invEffMass += V.dot(raN, bodyA._worldInvInertia(raN));
    invEffMass += V.dot(rbN, bodyB._worldInvInertia(rbN));

    if (invEffMass < 1e-10) return;
    const effMass = 1 / invEffMass;

    const restitution = Math.max(bodyA.restitution, bodyB.restitution);
    const friction = Math.sqrt(bodyA.friction * bodyB.friction);
    const biasFactor = iteration === 0 ? 0.2 : 0;
    const penetrationBias = biasFactor * Math.max(contact.penetration - 0.01, 0) / Math.max(dt, 1e-6);

    let jn = effMass * (-relVelN - restitution * relVelN + penetrationBias);

    if (contact.warmStarted && iteration === 0) {
      jn += contact.accumulatedNormalImpulse;
    }

    const oldJ = contact.accumulatedNormalImpulse;
    contact.accumulatedNormalImpulse = Math.max(0, contact.accumulatedNormalImpulse + jn);
    jn = contact.accumulatedNormalImpulse - oldJ;

    const impulseN = V.scale(normal, jn);
    if (!bodyA.isStatic) {
      bodyA.linearVelocity.add(V.scale(impulseN, invMassA));
      bodyA.angularVelocity.add(bodyA._worldInvInertia(V.cross(rA, impulseN)));
    }
    if (!bodyB.isStatic) {
      bodyB.linearVelocity.sub(V.scale(impulseN, invMassB));
      bodyB.angularVelocity.sub(bodyB._worldInvInertia(V.cross(rB, impulseN)));
    }

    const velAFter = V.add(bodyA.linearVelocity, V.cross(bodyA.angularVelocity, rA));
    const velBAfter = V.add(bodyB.linearVelocity, V.cross(bodyB.angularVelocity, rB));
    const relVelAfter = V.sub(velAFter, velBAfter);
    const tangentVel = V.sub(relVelAfter, V.scale(normal, V.dot(relVelAfter, normal)));
    const tangentVelLen = V.len(tangentVel);

    if (tangentVelLen > 1e-8) {
      const tangent = V.scale(tangentVel, 1 / tangentVelLen);

      const raT = V.cross(rA, tangent);
      const rbT = V.cross(rB, tangent);

      let invEffMassT = invMassA + invMassB;
      invEffMassT += V.dot(raT, bodyA._worldInvInertia(raT));
      invEffMassT += V.dot(rbT, bodyB._worldInvInertia(rbT));

      if (invEffMassT > 1e-10) {
        const effMassT = 1 / invEffMassT;
        let jt = -V.dot(relVelAfter, tangent) * effMassT;

        if (contact.warmStarted && iteration === 0) {
          const warmT = V.dot(contact.accumulatedTangentImpulse, tangent);
          jt += warmT * 0.95;
        }

        const maxFriction = contact.accumulatedNormalImpulse * friction;
        const oldJt = V.dot(contact.accumulatedTangentImpulse, tangent);
        let newJt = oldJt + jt;
        newJt = _clamp(newJt, -maxFriction, maxFriction);
        jt = newJt - oldJt;

        contact.accumulatedTangentImpulse = V.add(
          contact.accumulatedTangentImpulse,
          V.scale(tangent, jt)
        );

        const impulseT = V.scale(tangent, jt);
        if (!bodyA.isStatic) {
          bodyA.linearVelocity.add(V.scale(impulseT, invMassA));
          bodyA.angularVelocity.add(bodyA._worldInvInertia(V.cross(rA, impulseT)));
        }
        if (!bodyB.isStatic) {
          bodyB.linearVelocity.sub(V.scale(impulseT, invMassB));
          bodyB.angularVelocity.sub(bodyB._worldInvInertia(V.cross(rB, impulseT)));
        }
      }
    }

    if (contact.penetration > 0.01) {
      const correction = V.scale(normal, contact.penetration * 0.8);
      const totalInvMass = invMassA + invMassB;
      if (totalInvMass > 0) {
        if (!bodyA.isStatic) {
          bodyA.position.add(V.scale(correction, invMassA / totalInvMass));
        }
        if (!bodyB.isStatic) {
          bodyB.position.sub(V.scale(correction, invMassB / totalInvMass));
        }
      }
    }
  }

  _solveJoints(dt) {
    for (const joint of this.joints) {
      joint.applyConstraint(dt);
    }
  }

  _updateSleepStates(dt) {
    if (!this.allowSleep) return;
    for (const body of this.bodies) {
      if (body.isStatic || body.isKinematic) continue;
      const linVelSq = V.lenSq(body.linearVelocity);
      const angVelSq = V.lenSq(body.angularVelocity);
      if (linVelSq < 0.01 && angVelSq < 0.01) {
        body.sleepTimer += dt;
        if (body.sleepTimer > 1.0) {
          body.sleeping = true;
          body.linearVelocity.x = 0; body.linearVelocity.y = 0; body.linearVelocity.z = 0;
          body.angularVelocity.x = 0; body.angularVelocity.y = 0; body.angularVelocity.z = 0;
        }
      } else {
        body.sleepTimer = 0;
        body.sleeping = false;
      }
    }
  }

  raycast(origin, direction, maxDist) {
    const dir = V.norm(direction);
    let closestDist = maxDist;
    let closestHit = null;

    for (const body of this.bodies) {
      if (!body._enabled) continue;
      const hit = this._rayBody(origin, dir, body, closestDist);
      if (hit && hit.distance < closestDist) {
        closestDist = hit.distance;
        closestHit = hit;
      }
    }

    return closestHit;
  }

  _rayBody(origin, direction, body, maxDist) {
    const collider = body.collider;
    if (collider.type === 'plane') {
      return this._rayPlane(origin, direction, body, maxDist);
    } else if (collider.type === 'sphere') {
      return this._raySphere(origin, direction, body, maxDist);
    } else if (collider.type === 'box') {
      return this._rayBox(origin, direction, body, maxDist);
    } else if (collider.type === 'capsule') {
      return this._rayCapsule(origin, direction, body, maxDist);
    } else if (collider.type === 'mesh') {
      return this._rayMesh(origin, direction, body, maxDist);
    }
    return null;
  }

  _raySphere(origin, direction, body, maxDist) {
    const sphereCenter = body.position;
    const r = body.collider.radius;
    const oc = V.sub(origin, sphereCenter);
    const a = V.dot(direction, direction);
    const b = 2 * V.dot(oc, direction);
    const c = V.dot(oc, oc) - r * r;
    const disc = b * b - 4 * a * c;
    if (disc < 0) return null;
    const sqrtDisc = Math.sqrt(disc);
    let t = (-b - sqrtDisc) / (2 * a);
    if (t < 0) t = (-b + sqrtDisc) / (2 * a);
    if (t < 0 || t > maxDist) return null;
    const point = V.add(origin, V.scale(direction, t));
    const normal = V.norm(V.sub(point, sphereCenter));
    return new RaycastHit(body, point, normal, t);
  }

  _rayBox(origin, direction, body, maxDist) {
    const rot = body.rotation;
    const invRot = rot.clone().invert();
    const localOrigin = V.mulQV(invRot, V.sub(origin, body.position));
    const localDir = V.mulQV(invRot, direction);
    const h = body.collider.halfExtents;
    let tMin = -Infinity, tMax = Infinity;
    for (let i = 0; i < 3; i++) {
      const axis = i === 0 ? localDir.x : i === 1 ? localDir.y : localDir.z;
      const orig = i === 0 ? localOrigin.x : i === 1 ? localOrigin.y : localOrigin.z;
      const half = i === 0 ? h.x : i === 1 ? h.y : h.z;
      if (Math.abs(axis) < 1e-8) {
        if (orig < -half || orig > half) return null;
      } else {
        let t1 = (-half - orig) / axis;
        let t2 = (half - orig) / axis;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
        tMin = Math.max(tMin, t1);
        tMax = Math.min(tMax, t2);
        if (tMin > tMax) return null;
      }
    }
    if (tMin < 0) tMin = tMax;
    if (tMin < 0 || tMin > maxDist) return null;
    const localPoint = V.add(localOrigin, V.scale(localDir, tMin));
    const worldPoint = V.add(body.position, V.mulQV(rot, localPoint));
    const localNormal = new Vec3();
    for (let i = 0; i < 3; i++) {
      const val = i === 0 ? localPoint.x : i === 1 ? localPoint.y : localPoint.z;
      const half = i === 0 ? h.x : i === 1 ? h.y : h.z;
      if (Math.abs(Math.abs(val) - half) < 1e-6) {
        if (i === 0) localNormal.x = _sign(val);
        else if (i === 1) localNormal.y = _sign(val);
        else localNormal.z = _sign(val);
        break;
      }
    }
    const worldNormal = V.mulQV(rot, localNormal);
    return new RaycastHit(body, worldPoint, worldNormal, tMin);
  }

  _rayCapsule(origin, direction, body, maxDist) {
    const rot = body.rotation;
    const invRot = rot.clone().invert();
    const localOrigin = V.mulQV(invRot, V.sub(origin, body.position));
    const localDir = V.mulQV(invRot, direction);
    const h = body.collider.height * 0.5;
    const r = body.collider.radius;

    let tMin = Infinity;
    let bestNormal = new Vec3();

    const segments = [
      { a: new Vec3(0, -h, 0), b: new Vec3(0, h, 0) }
    ];

    for (const seg of segments) {
      const oa = V.sub(localOrigin, seg.a);
      const ab = V.sub(seg.b, seg.a);
      const abSq = V.lenSq(ab);
      let t = V.dot(oa, ab) / abSq;
      t = _clamp(t, 0, 1);
      const closestOnSeg = V.add(seg.a, V.scale(ab, t));
      const oc = V.sub(localOrigin, closestOnSeg);
      const a = V.dot(localDir, localDir);
      const b = 2 * V.dot(oc, localDir);
      const c = V.dot(oc, oc) - r * r;
      const disc = b * b - 4 * a * c;
      if (disc < 0) continue;
      const sqrtDisc = Math.sqrt(disc);
      let tHit = (-b - sqrtDisc) / (2 * a);
      if (tHit < 0) tHit = (-b + sqrtDisc) / (2 * a);
      if (tHit < 0 || tHit > maxDist || tHit > tMin) continue;
      tMin = tHit;
      const localHit = V.add(localOrigin, V.scale(localDir, tHit));
      const localNormal = V.norm(V.sub(localHit, closestOnSeg));
      bestNormal = localNormal;
    }

    if (tMin === Infinity) return null;
    const worldPoint = V.add(body.position, V.mulQV(rot, V.add(localOrigin, V.scale(localDir, tMin))));
    const worldNormal = V.mulQV(rot, bestNormal);
    return new RaycastHit(body, worldPoint, worldNormal, tMin);
  }

  _rayPlane(origin, direction, body, maxDist) {
    const n = V.mulQV(body.rotation, new Vec3(0, 1, 0));
    const d = V.dot(body.position, n);
    const denom = V.dot(direction, n);
    if (Math.abs(denom) < 1e-8) return null;
    const t = (d - V.dot(origin, n)) / denom;
    if (t < 0 || t > maxDist) return null;
    const point = V.add(origin, V.scale(direction, t));
    const normal = V.norm(n);
    return new RaycastHit(body, point, normal, t);
  }

  _rayMesh(origin, direction, body, maxDist) {
    const pos = body.collider.positions;
    const idx = body.collider.indices;
    const rot = body.rotation;
    const invRot = rot.clone().invert();
    const localOrigin = V.mulQV(invRot, V.sub(origin, body.position));
    const localDir = V.mulQV(invRot, direction);
    let closestT = maxDist;
    let closestHit = null;

    for (let i = 0; i < idx.length; i += 3) {
      const i0 = idx[i] * 3, i1 = idx[i + 1] * 3, i2 = idx[i + 2] * 3;
      const v0 = new Vec3(pos[i0], pos[i0 + 1], pos[i0 + 2]);
      const v1 = new Vec3(pos[i1], pos[i1 + 1], pos[i1 + 2]);
      const v2 = new Vec3(pos[i2], pos[i2 + 1], pos[i2 + 2]);

      const e1 = V.sub(v1, v0);
      const e2 = V.sub(v2, v0);
      const pVec = V.cross(localDir, e2);
      const det = V.dot(e1, pVec);

      if (Math.abs(det) < 1e-12) continue;
      const invDet = 1 / det;
      const tVec = V.sub(localOrigin, v0);
      const u = V.dot(tVec, pVec) * invDet;
      if (u < 0 || u > 1) continue;
      const qVec = V.cross(tVec, e1);
      const v = V.dot(localDir, qVec) * invDet;
      if (v < 0 || u + v > 1) continue;
      const t = V.dot(e2, qVec) * invDet;
      if (t < 0 || t > closestT) continue;

      closestT = t;
      const localPoint = V.add(localOrigin, V.scale(localDir, t));
      const worldPoint = V.add(body.position, V.mulQV(rot, localPoint));
      const localNormal = V.norm(V.cross(e1, e2));
      const worldNormal = V.mulQV(rot, localNormal);
      closestHit = new RaycastHit(body, worldPoint, worldNormal, t);
    }

    return closestHit;
  }

  getBodiesInSphere(center, radius) {
    const result = [];
    const rSq = radius * radius;
    for (const body of this.bodies) {
      if (!body._enabled) continue;
      if (V.distSq(body.position, center) <= rSq) {
        result.push(body);
      }
    }
    return result;
  }

  setGravity(g) {
    this.gravity.copy(g);
  }

  clear() {
    this.bodies.length = 0;
    this.joints.length = 0;
    this.contacts.length = 0;
    this._contactCache.clear();
  }
}

export { Vec3 } from '../core/math.js';
