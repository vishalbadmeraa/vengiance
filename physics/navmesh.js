import { Vec3 } from '../core/math.js';

const A_STAR_MAX_ITERS = 10000;
const HEURISTIC_SCALE = 1.0;
const NAV_EPSILON = 0.001;

class BinaryHeap {
  constructor(scoreFn) {
    this.content = [];
    this.scoreFn = scoreFn;
  }

  push(item) {
    this.content.push(item);
    this._bubbleUp(this.content.length - 1);
  }

  pop() {
    const top = this.content[0];
    const end = this.content.pop();
    if (this.content.length > 0) {
      this.content[0] = end;
      this._sinkDown(0);
    }
    return top;
  }

  size() { return this.content.length; }

  _bubbleUp(n) {
    const item = this.content[n];
    const score = this.scoreFn(item);
    while (n > 0) {
      const parentN = Math.floor((n + 1) / 2) - 1;
      const parent = this.content[parentN];
      if (score >= this.scoreFn(parent)) break;
      this.content[parentN] = item;
      this.content[n] = parent;
      n = parentN;
    }
  }

  _sinkDown(n) {
    const length = this.content.length;
    const item = this.content[n];
    const score = this.scoreFn(item);
    while (true) {
      let child2N = (n + 1) * 2;
      let child1N = child2N - 1;
      let swap = null;
      if (child1N < length) {
        const child1 = this.content[child1N];
        if (this.scoreFn(child1) < score) swap = child1N;
      }
      if (child2N < length) {
        const child2 = this.content[child2N];
        if (this.scoreFn(child2) < (swap === null ? score : this.scoreFn(this.content[swap]))) swap = child2N;
      }
      if (swap === null) break;
      this.content[n] = this.content[swap];
      this.content[swap] = item;
      n = swap;
    }
  }
}

export class NavMesh {
  constructor() {
    this.vertices = [];
    this.polygons = [];
    this.portals = [];
    this.bounds = { min: new Vec3(-1e6, -1e6, -1e6), max: new Vec3(1e6, 1e6, 1e6) };
  }

  buildFromMesh(positions, indices, walkableHeight = 1.5, walkableRadius = 0.3, walkableSlope = 45) {
    this.vertices = [];
    this.polygons = [];
    this.portals = [];

    const slopeRad = walkableSlope * Math.PI / 180;
    const cosSlope = Math.cos(slopeRad);

    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i], b = indices[i + 1], c = indices[i + 2];
      const pA = new Vec3(positions[a * 3], positions[a * 3 + 1], positions[a * 3 + 2]);
      const pB = new Vec3(positions[b * 3], positions[b * 3 + 1], positions[b * 3 + 2]);
      const pC = new Vec3(positions[c * 3], positions[c * 3 + 1], positions[c * 3 + 2]);
      const ab = pB.clone().sub(pA);
      const ac = pC.clone().sub(pA);
      const normal = ab.cross(ac);
      const nLen = normal.length();
      if (nLen < 1e-10) continue;
      normal.scale(1 / nLen);
      if (normal.y < cosSlope) continue;
      const poly = {
        indices: [a, b, c],
        center: new Vec3(
          (pA.x + pB.x + pC.x) / 3,
          (pA.y + pB.y + pC.y) / 3,
          (pA.z + pB.z + pC.z) / 3
        ),
        normal,
        height: Math.max(pA.y, pB.y, pC.y) - Math.min(pA.y, pB.y, pC.y),
        area: nLen * 0.5
      };
      this.polygons.push(poly);
    }
    this._buildPortals();
    this._computeBounds(positions);
    return this;
  }

  buildFromHeightmap(heightmap, width, height, cellSize, cellHeight, walkableHeight = 1.5, walkableRadius = 0.3, walkableSlope = 45) {
    this.vertices = [];
    this.polygons = [];
    this.portals = [];
    const slopeRad = walkableSlope * Math.PI / 180;
    const cosSlope = Math.cos(slopeRad);
    const halfWidth = width * cellSize * 0.5;
    const halfHeight = height * cellSize * 0.5;
    const vcols = width + 1;
    const vrows = height + 1;
    const positions = [];

    for (let z = 0; z < vrows; z++) {
      for (let x = 0; x < vcols; x++) {
        const h = heightmap[z * vcols + x] || 0;
        positions.push(
          x * cellSize - halfWidth,
          h * cellHeight,
          z * cellSize - halfHeight
        );
      }
    }

    const indices = [];
    for (let z = 0; z < height; z++) {
      for (let x = 0; x < width; x++) {
        const i0 = z * vcols + x;
        const i1 = z * vcols + x + 1;
        const i2 = (z + 1) * vcols + x;
        const i3 = (z + 1) * vcols + x + 1;
        const h0 = heightmap[i0] || 0, h1 = heightmap[i1] || 0;
        const h2 = heightmap[i2] || 0, h3 = heightmap[i3] || 0;
        const p0 = new Vec3(positions[i0 * 3], positions[i0 * 3 + 1], positions[i0 * 3 + 2]);
        const p1 = new Vec3(positions[i1 * 3], positions[i1 * 3 + 1], positions[i1 * 3 + 2]);
        const p2 = new Vec3(positions[i2 * 3], positions[i2 * 3 + 1], positions[i2 * 3 + 2]);
        const p3 = new Vec3(positions[i3 * 3], positions[i3 * 3 + 1], positions[i3 * 3 + 2]);
        const n1 = p1.clone().sub(p0).cross(p2.clone().sub(p0));
        const n2 = p3.clone().sub(p2).cross(p1.clone().sub(p2));
        const n1Len = n1.length(), n2Len = n2.length();
        if (n1Len > 1e-10) {
          n1.scale(1 / n1Len);
          if (n1.y >= cosSlope) indices.push(i0, i1, i2);
        }
        if (n2Len > 1e-10) {
          n2.scale(1 / n2Len);
          if (n2.y >= cosSlope) indices.push(i1, i3, i2);
        }
      }
    }

    return this.buildFromMesh(positions, indices, walkableHeight, walkableRadius, walkableSlope);
  }

  _computeBounds(positions) {
    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    for (let i = 0; i < positions.length; i += 3) {
      if (positions[i] < minX) minX = positions[i];
      if (positions[i] > maxX) maxX = positions[i];
      if (positions[i + 1] < minY) minY = positions[i + 1];
      if (positions[i + 1] > maxY) maxY = positions[i + 1];
      if (positions[i + 2] < minZ) minZ = positions[i + 2];
      if (positions[i + 2] > maxZ) maxZ = positions[i + 2];
    }
    this.bounds = { min: new Vec3(minX, minY, minZ), max: new Vec3(maxX, maxY, maxZ) };
  }

  _buildPortals() {
    const edgeMap = new Map();
    for (let pi = 0; pi < this.polygons.length; pi++) {
      const poly = this.polygons[pi];
      for (let j = 0; j < 3; j++) {
        const a = poly.indices[j];
        const b = poly.indices[(j + 1) % 3];
        const key = a < b ? `${a}:${b}` : `${b}:${a}`;
        if (!edgeMap.has(key)) edgeMap.set(key, []);
        edgeMap.get(key).push(pi);
      }
    }
    for (const [key, polys] of edgeMap) {
      if (polys.length === 2 && polys[0] !== polys[1]) {
        const [pi, pj] = polys;
        const parts = key.split(':').map(Number);
        const a = parts[0], b = parts[1];
        const pA = this.polygons[pi];
        const pB = this.polygons[pj];
        const mid = new Vec3(
          (pA.center.x + pB.center.x) * 0.5,
          (pA.center.y + pB.center.y) * 0.5,
          (pA.center.z + pB.center.z) * 0.5
        );
        this.portals.push({
          polyA: pi, polyB: pj,
          vertA: a, vertB: b,
          center: mid,
          distance: pA.center.distanceTo(pB.center)
        });
      }
    }
  }

  findClosestPolygon(point) {
    let bestDist = Infinity;
    let bestPoly = -1;
    for (let i = 0; i < this.polygons.length; i++) {
      const d = this.polygons[i].center.distanceTo(point);
      if (d < bestDist) { bestDist = d; bestPoly = i; }
    }
    return bestPoly;
  }

  findPath(startPos, endPos) {
    const startPoly = this.findClosestPolygon(startPos);
    const endPoly = this.findClosestPolygon(endPos);
    if (startPoly < 0 || endPoly < 0) return null;
    if (startPoly === endPoly) return [endPos.clone()];
    const path = this._astar(startPoly, endPoly);
    if (!path || path.length < 2) return [startPos.clone(), endPos.clone()];
    const waypoints = this._stringPull(path, startPos, endPos);
    return waypoints;
  }

  _astar(startIdx, endIdx) {
    const open = new BinaryHeap(n => n.f);
    const closed = new Set();
    const cameFrom = new Map();
    const gScore = new Map();
    const fScore = new Map();
    const startKey = `p${startIdx}`;
    gScore.set(startKey, 0);
    fScore.set(startKey, this._heuristic(startIdx, endIdx));
    open.push({ polyIdx: startIdx, f: fScore.get(startKey) });
    let iterations = 0;
    while (open.size() > 0 && iterations++ < A_STAR_MAX_ITERS) {
      const current = open.pop();
      const curKey = `p${current.polyIdx}`;
      if (current.polyIdx === endIdx) {
        const path = [];
        let p = current.polyIdx;
        while (p !== undefined) {
          path.unshift(p);
          p = cameFrom.get(`p${p}`);
        }
        return path;
      }
      if (closed.has(curKey)) continue;
      closed.add(curKey);
      for (const portal of this.portals) {
        let neighborIdx = -1;
        if (portal.polyA === current.polyIdx) neighborIdx = portal.polyB;
        else if (portal.polyB === current.polyIdx) neighborIdx = portal.polyA;
        if (neighborIdx < 0) continue;
        const nKey = `p${neighborIdx}`;
        if (closed.has(nKey)) continue;
        const tentativeG = gScore.get(curKey) + portal.distance;
        if (tentativeG < (gScore.get(nKey) || Infinity)) {
          cameFrom.set(nKey, current.polyIdx);
          gScore.set(nKey, tentativeG);
          const f = tentativeG + this._heuristic(neighborIdx, endIdx);
          fScore.set(nKey, f);
          open.push({ polyIdx: neighborIdx, f });
        }
      }
    }
    return null;
  }

  _heuristic(a, b) {
    const pa = this.polygons[a].center;
    const pb = this.polygons[b].center;
    return pa.distanceTo(pb) * HEURISTIC_SCALE;
  }

  _stringPull(path, startPos, endPos) {
    if (!path || path.length < 2) return [startPos.clone(), endPos.clone()];
    const waypoints = [startPos.clone()];
    let portalA = startPos.clone();
    let portalB = startPos.clone();
    let apex = startPos.clone();
    let left = startPos.clone();
    let right = startPos.clone();
    let leftIdx = 0;
    let rightIdx = 0;

    for (let i = 0; i < path.length - 1; i++) {
      const portal = this._findPortal(path[i], path[i + 1]);
      if (!portal) continue;
      const vA = this.vertices.length > portal.vertA * 3 ? new Vec3(
        this.vertices[portal.vertA * 3], this.vertices[portal.vertA * 3 + 1], this.vertices[portal.vertA * 3 + 2]
      ) : this.polygons[path[i]].center;
      const vB = this.vertices.length > portal.vertB * 3 ? new Vec3(
        this.vertices[portal.vertB * 3], this.vertices[portal.vertB * 3 + 1], this.vertices[portal.vertB * 3 + 2]
      ) : this.polygons[path[i + 1]].center;

      if (i === 0) {
        left = vA.clone();
        right = vB.clone();
        portalA = vA.clone();
        portalB = vB.clone();
        continue;
      }

      const crossA = (vA.x - apex.x) * (right.x - apex.x) + (vA.z - apex.z) * (right.z - apex.z);
      const crossB = (vB.x - apex.x) * (left.x - apex.x) + (vB.z - apex.z) * (left.z - apex.z);

      const triAreaA = (apex.x - vA.x) * (right.z - vA.z) - (apex.z - vA.z) * (right.x - vA.x);
      const triAreaB = (apex.x - vB.x) * (left.z - vB.z) - (apex.z - vB.z) * (left.x - vB.x);

      if (triAreaA >= 0) {
        if (vA.distanceToSq(right) > NAV_EPSILON) {
          waypoints.push(apex.clone());
          apex = right.clone();
          left = right.clone();
          right = vB.clone();
          leftIdx = i;
          rightIdx = i;
        } else {
          right = vB.clone();
          rightIdx = i;
        }
      }

      if (triAreaB <= 0) {
        if (vB.distanceToSq(left) > NAV_EPSILON) {
          waypoints.push(apex.clone());
          apex = left.clone();
          left = vA.clone();
          right = vB.clone();
          leftIdx = i;
          rightIdx = i;
        } else {
          left = vA.clone();
          leftIdx = i;
        }
      }
    }

    waypoints.push(endPos.clone());
    return waypoints;
  }

  _findPortal(polyA, polyB) {
    for (const p of this.portals) {
      if ((p.polyA === polyA && p.polyB === polyB) || (p.polyA === polyB && p.polyB === polyA)) {
        return p;
      }
    }
    return null;
  }

  randomPoint() {
    if (this.polygons.length === 0) return new Vec3();
    const pi = Math.floor(Math.random() * this.polygons.length);
    const poly = this.polygons[pi];
    const r1 = Math.sqrt(Math.random());
    const r2 = Math.random();
    const a = 1 - r1;
    const b = r1 * (1 - r2);
    const c = r1 * r2;
    const verts = poly.indices;
    const pA = this.vertices.length > 0
      ? new Vec3(this.vertices[verts[0] * 3], this.vertices[verts[0] * 3 + 1], this.vertices[verts[0] * 3 + 2])
      : poly.center;
    const pB = this.vertices.length > 0
      ? new Vec3(this.vertices[verts[1] * 3], this.vertices[verts[1] * 3 + 1], this.vertices[verts[1] * 3 + 2])
      : poly.center;
    const pC = this.vertices.length > 0
      ? new Vec3(this.vertices[verts[2] * 3], this.vertices[verts[2] * 3 + 1], this.vertices[verts[2] * 3 + 2])
      : poly.center;
    return new Vec3(
      a * pA.x + b * pB.x + c * pC.x,
      a * pA.y + b * pB.y + c * pC.y,
      a * pA.z + b * pB.z + c * pC.z
    );
  }

  isWalkable(x, z) {
    if (this.polygons.length === 0) return false;
    for (const poly of this.polygons) {
      if (Math.abs(poly.center.x - x) < 10 && Math.abs(poly.center.z - z) < 10) return true;
    }
    return false;
  }

  getPolygonCount() { return this.polygons.length; }
  getPortalCount() { return this.portals.length; }

  dispose() {
    this.vertices.length = 0;
    this.polygons.length = 0;
    this.portals.length = 0;
  }
}

export class CrowdAgent {
  constructor(navmesh, params = {}) {
    this.navmesh = navmesh;
    this.position = params.position ? params.position.clone() : new Vec3();
    this.velocity = new Vec3();
    this.target = null;
    this.path = null;
    this.pathIndex = 0;
    this.speed = params.speed || 3;
    this.radius = params.radius || 0.3;
    this.height = params.height || 1.5;
    this.maxAccel = params.maxAccel || 8;
    this.maxAngSpeed = params.maxAngSpeed || 6;
    this.arriveRadius = params.arriveRadius || 0.3;
    this.avoidanceRadius = params.avoidanceRadius || 0.5;
    this.avoidanceForce = params.avoidanceForce || 2;
    this._repathTimer = 0;
    this._repathInterval = params.repathInterval || 0.5;
  }

  setTarget(target) {
    this.target = target.clone();
    this.path = this.navmesh.findPath(this.position, this.target);
    this.pathIndex = 0;
    this._repathTimer = 0;
  }

  clearTarget() {
    this.target = null;
    this.path = null;
    this.pathIndex = 0;
  }

  update(dt, agents = []) {
    if (!this.path || this.path.length === 0) {
      this.velocity.scale(0);
      return;
    }

    this._repathTimer += dt;
    if (this._repathTimer >= this._repathInterval && this.target) {
      this._repathTimer = 0;
      this.path = this.navmesh.findPath(this.position, this.target);
      this.pathIndex = 0;
    }

    while (this.pathIndex < this.path.length) {
      const waypoint = this.path[this.pathIndex];
      const dx = waypoint.x - this.position.x;
      const dz = waypoint.z - this.position.z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      if (dist < this.arriveRadius) {
        this.pathIndex++;
      } else {
        break;
      }
    }

    if (this.pathIndex >= this.path.length) {
      if (this.target && this.position.distanceTo(this.target) < this.arriveRadius) {
        this.velocity.scale(0);
        return;
      }
      this.pathIndex = this.path.length - 1;
    }

    const targetWp = this.pathIndex < this.path.length ? this.path[this.pathIndex] : this.position;
    const dx = targetWp.x - this.position.x;
    const dz = targetWp.z - this.position.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    if (dist < 0.01) { this.velocity.scale(0); return; }

    let desiredVx = (dx / dist) * this.speed;
    let desiredVz = (dz / dist) * this.speed;

    let totalAvoidX = 0, totalAvoidZ = 0;
    for (const other of agents) {
      if (other === this) continue;
      const adx = this.position.x - other.position.x;
      const adz = this.position.z - other.position.z;
      const aDist = Math.sqrt(adx * adx + adz * adz);
      const minDist = this.avoidanceRadius + (other.avoidanceRadius || 0.5);
      if (aDist < minDist && aDist > 0.01) {
        const strength = (minDist - aDist) / minDist;
        totalAvoidX += (adx / aDist) * strength * this.avoidanceForce;
        totalAvoidZ += (adz / aDist) * strength * this.avoidanceForce;
      }
    }

    let steerX = (desiredVx + totalAvoidX) - this.velocity.x;
    let steerZ = (desiredVz + totalAvoidZ) - this.velocity.z;
    const steerMag = Math.sqrt(steerX * steerX + steerZ * steerZ);
    if (steerMag > this.maxAccel) {
      steerX = (steerX / steerMag) * this.maxAccel;
      steerZ = (steerZ / steerMag) * this.maxAccel;
    }

    this.velocity.x += steerX * dt;
    this.velocity.z += steerZ * dt;
    const speed = Math.sqrt(this.velocity.x ** 2 + this.velocity.z ** 2);
    if (speed > this.speed) {
      this.velocity.x = (this.velocity.x / speed) * this.speed;
      this.velocity.z = (this.velocity.z / speed) * this.speed;
    }

    this.position.x += this.velocity.x * dt;
    this.position.z += this.velocity.z * dt;

    if (this.path && this.pathIndex < this.path.length) {
      const wp = this.path[this.pathIndex];
      this.position.y = wp.y + 0.5;
    }
  }
}

export default NavMesh;
