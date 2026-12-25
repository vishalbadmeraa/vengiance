import { Vec3, Noise, Random } from '../core/math.js';

const DEG = Math.PI / 180;
const CYLINDER_SEGMENTS = 8;
const LEAF_QUAD_SEGMENTS = 4;

function buildCircleXZ(radius, segments, centerY) {
  const verts = [];
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    verts.push(Math.cos(a) * radius, centerY, Math.sin(a) * radius);
  }
  return verts;
}

function cross3(ax, ay, az, bx, by, bz) {
  return [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
}

function normalize3(x, y, z) {
  const l = Math.sqrt(x * x + y * y + z * z) || 1;
  return [x / l, y / l, z / l];
}

function sub3(ax, ay, az, bx, by, bz) {
  return [ax - bx, ay - by, az - bz];
}

function add3(ax, ay, az, bx, by, bz) {
  return [ax + bx, ay + by, az + bz];
}

function scale3(x, y, z, s) {
  return [x * s, y * s, z * s];
}

function lerp3(ax, ay, az, bx, by, bz, t) {
  return [ax + (bx - ax) * t, ay + (by - ay) * t, az + (bz - az) * t];
}

function len3(x, y, z) {
  return Math.sqrt(x * x + y * y + z * z);
}

function buildCylinderMesh(p0, p1, r0, r1, segments, taper) {
  const [sx, sy, sz] = p0;
  const [ex, ey, ez] = p1;
  const dx = ex - sx, dy = ey - sy, dz = ez - sz;
  const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (len < 1e-8) return null;

  const nx = dx / len, ny = dy / len, nz = dz / len;

  let upX = 0, upY = 1, upZ = 0;
  const ndoty = Math.abs(ny);
  if (ndoty > 0.999) { upX = 1; upY = 0; upZ = 0; }

  const [rx, ry, rz] = normalize3(...cross3(nx, ny, nz, upX, upY, upZ));
  const [ux, uy, uz] = cross3(rx, ry, rz, nx, ny, nz);

  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];

  const heightSteps = Math.max(1, Math.ceil(len * 2));

  for (let h = 0; h <= heightSteps; h++) {
    const t = h / heightSteps;
    const r = r0 + (r1 - r0) * Math.pow(t, taper || 1);
    const cx = sx + dx * t, cy = sy + dy * t, cz = sz + dz * t;

    for (let i = 0; i <= segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);

      const px = cx + (rx * ca + ux * sa) * r;
      const py = cy + (ry * ca + uy * sa) * r;
      const pz = cz + (rz * ca + uz * sa) * r;

      positions.push(px, py, pz);

      const nnx = rx * ca + ux * sa;
      const nny = ry * ca + uy * sa;
      const nnz = rz * ca + uz * sa;
      const [nxn, nyn, nzn] = normalize3(nnx, nny, nnz);
      normals.push(nxn, nyn, nzn);

      uvs.push(i / segments, t);
    }
  }

  const vertsPerRing = segments + 1;
  for (let h = 0; h < heightSteps; h++) {
    for (let i = 0; i < segments; i++) {
      const a = h * vertsPerRing + i;
      const b = a + 1;
      const c = (h + 1) * vertsPerRing + i;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  return { positions: new Float32Array(positions), normals: new Float32Array(normals), uvs: new Float32Array(uvs), indices: new Uint32Array(indices) };
}

function buildLeafQuad(center, dir, size) {
  const [dx, dy, dz] = normalize3(...dir);
  let upX = 0, upY = 1, upZ = 0;
  if (Math.abs(dy) > 0.999) { upX = 1; upY = 0; upZ = 0; }
  const [rx, ry, rz] = normalize3(...cross3(dx, dy, dz, upX, upY, upZ));
  const [ux, uy, uz] = cross3(rx, ry, rz, dx, dy, dz);

  const hs = size * 0.5;
  const cx = center[0], cy = center[1], cz = center[2];

  const v0 = [cx + (-rx - ux) * hs, cy + (-ry - uy) * hs, cz + (-rz - uz) * hs];
  const v1 = [cx + (rx - ux) * hs, cy + (ry - uy) * hs, cz + (rz - uz) * hs];
  const v2 = [cx + (rx + ux) * hs, cy + (ry + uy) * hs, cz + (rz + uz) * hs];
  const v3 = [cx + (-rx + ux) * hs, cy + (-ry + uy) * hs, cz + (-rz + uz) * hs];

  const n = normalize3(0 - dx, 0 - dy, 0 - dz);

  const positions = new Float32Array([...v0, ...v1, ...v2, ...v2, ...v3, ...v0]);
  const normalsArr = new Float32Array([...n, ...n, ...n, ...n, ...n, ...n]);
  const uvsArr = new Float32Array([0, 0, 1, 0, 1, 1, 1, 1, 0, 1, 0, 0]);
  const indicesArr = new Uint32Array([0, 1, 2, 3, 4, 5]);

  return { positions, normals: normalsArr, uvs: uvsArr, indices: indicesArr };
}

function mergeMeshes(meshes) {
  let totalPos = 0, totalNorm = 0, totalUv = 0, totalIdx = 0;
  for (const m of meshes) {
    if (!m) continue;
    totalPos += m.positions.length;
    totalNorm += m.normals.length;
    totalUv += m.uvs.length;
    totalIdx += m.indices.length;
  }
  if (totalPos === 0) return { positions: new Float32Array(0), normals: new Float32Array(0), uvs: new Float32Array(0), indices: new Uint32Array(0) };

  const positions = new Float32Array(totalPos);
  const normals = new Float32Array(totalNorm);
  const uvs = new Float32Array(totalUv);
  const indices = new Uint32Array(totalIdx);

  let offPos = 0, offNorm = 0, offUv = 0, offIdx = 0, vertCount = 0;
  for (const m of meshes) {
    if (!m) continue;
    positions.set(m.positions, offPos);
    normals.set(m.normals, offNorm);
    uvs.set(m.uvs, offUv);
    for (let i = 0; i < m.indices.length; i++) {
      indices[offIdx + i] = m.indices[i] + vertCount;
    }
    vertCount += m.positions.length / 3;
    offPos += m.positions.length;
    offNorm += m.normals.length;
    offUv += m.uvs.length;
    offIdx += m.indices.length;
  }

  return { positions, normals, uvs, indices };
}

// ============================================================================
// LSystemTree
// ============================================================================

class LSystemTree {
  constructor(options = {}) {
    this.axiom = options.axiom || 'F';
    this.rules = new Map();
    if (options.rules) {
      for (const [k, v] of Object.entries(options.rules)) {
        this.rules.set(k, v);
      }
    }
    this.angle = options.angle !== undefined ? options.angle : 25;
    this.iterations = options.iterations || 5;
    this.trunkLength = options.trunkLength || 1;
    this.trunkRadius = options.trunkRadius || 0.1;
    this.taper = options.taper !== undefined ? options.taper : 0.9;
    this.leafSize = options.leafSize || 0.3;
    this.leafColor = options.leafColor ? options.leafColor.clone() : new Vec3(0.2, 0.6, 0.1);
    this._rng = new Random(options.seed || 42);
    this._branches = [];
    this._leaves = [];
    this._commands = [];
    this._generated = false;
  }

  addRule(symbol, replacement) {
    this.rules.set(symbol, replacement);
  }

  setAxiom(axiom) {
    this.axiom = axiom;
  }

  setSeed(seed) {
    this._rng = new Random(seed);
  }

  generate() {
    this._branches = [];
    this._leaves = [];
    this._commands = [];

    let current = this.axiom;
    for (let i = 0; i < this.iterations; i++) {
      let next = '';
      for (const ch of current) {
        if (this.rules.has(ch)) {
          next += this.rules.get(ch);
        } else {
          next += ch;
        }
      }
      current = next;
    }

    this._commands = current;
    this._interpret();
    this._generated = true;
  }

  _interpret() {
    const stack = [];
    let pos = new Vec3(0, 0, 0);
    let h = 0;
    let dir = new Vec3(0, 1, 0);
    let up = new Vec3(0, 0, -1);
    let right = new Vec3(1, 0, 0);
    const branchStack = [];

    const deg = DEG * this.angle;

    for (const ch of this._commands) {
      switch (ch) {
        case 'F': {
          const end = pos.clone().add(dir.clone().scale(this.trunkLength * Math.pow(0.75, h)));
          const r = this.trunkRadius * Math.pow(this.taper, h);
          this._branches.push({ start: pos.clone(), end, radius: r, height: h });
          pos.copy(end);
          h++;
          break;
        }
        case 'f': {
          pos.add(dir.clone().scale(this.trunkLength * Math.pow(0.75, h)));
          h++;
          break;
        }
        case '+': {
          const q = _quatFromAxisAngle(up.toArray(), deg * (this._rng.next() * 0.4 + 0.8));
          dir = _applyQuatToVec3(q, dir);
          right = _applyQuatToVec3(q, right);
          break;
        }
        case '-': {
          const q = _quatFromAxisAngle(up.toArray(), -deg * (this._rng.next() * 0.4 + 0.8));
          dir = _applyQuatToVec3(q, dir);
          right = _applyQuatToVec3(q, right);
          break;
        }
        case '&': {
          const q = _quatFromAxisAngle(right.toArray(), deg * (this._rng.next() * 0.3 + 0.85));
          dir = _applyQuatToVec3(q, dir);
          up = _applyQuatToVec3(q, up);
          break;
        }
        case '^': {
          const q = _quatFromAxisAngle(right.toArray(), -deg * (this._rng.next() * 0.3 + 0.85));
          dir = _applyQuatToVec3(q, dir);
          up = _applyQuatToVec3(q, up);
          break;
        }
        case '\\': {
          const q = _quatFromAxisAngle(dir.toArray(), deg * 0.5);
          up = _applyQuatToVec3(q, up);
          right = _applyQuatToVec3(q, right);
          break;
        }
        case '/': {
          const q = _quatFromAxisAngle(dir.toArray(), -deg * 0.5);
          up = _applyQuatToVec3(q, up);
          right = _applyQuatToVec3(q, right);
          break;
        }
        case '[': {
          branchStack.push({ pos: pos.clone(), dir: dir.clone(), up: up.clone(), right: right.clone(), h });
          break;
        }
        case ']': {
          if (branchStack.length > 0) {
            const s = branchStack.pop();
            pos.copy(s.pos);
            dir.copy(s.dir);
            up.copy(s.up);
            right.copy(s.right);
            h = s.h;
          }
          break;
        }
        case 'L': {
          this._leaves.push({ position: pos.clone(), direction: dir.clone(), size: this.leafSize * (this._rng.next() * 0.4 + 0.8) });
          break;
        }
        case 'T': {
          const end = pos.clone().add(dir.clone().scale(this.trunkLength * Math.pow(0.75, h) * 0.6));
          const r = this.trunkRadius * Math.pow(this.taper, h) * 0.6;
          this._branches.push({ start: pos.clone(), end, radius: r, height: h });
          pos.copy(end);
          h++;
          break;
        }
      }
    }
  }

  buildMesh() {
    if (!this._generated) this.generate();

    const meshes = [];

    for (const br of this._branches) {
      const s = br.start, e = br.end;
      const r0 = br.radius;
      const r1 = r0 * Math.pow(this.taper, 0.5) * 0.3;
      const m = buildCylinderMesh([s.x, s.y, s.z], [e.x, e.y, e.z], r0, r1, CYLINDER_SEGMENTS, 1);
      if (m) meshes.push(m);
    }

    for (const lf of this._leaves) {
      const m = buildLeafQuad([lf.position.x, lf.position.y, lf.position.z], [lf.direction.x, lf.direction.y, lf.direction.z], lf.size);
      if (m) meshes.push(m);
    }

    return mergeMeshes(meshes);
  }

  getBranchPoints() {
    if (!this._generated) this.generate();
    return this._branches.map(b => ({
      start: b.start.clone(),
      end: b.end.clone(),
      radius: b.radius
    }));
  }

  getLeafPoints() {
    if (!this._generated) this.generate();
    return this._leaves.map(l => ({
      position: l.position.clone(),
      direction: l.direction.clone(),
      size: l.size
    }));
  }

  static Oak() {
    const tree = new LSystemTree({ axiom: 'F', angle: 25, iterations: 5, trunkLength: 1, trunkRadius: 0.12, taper: 0.9, leafSize: 0.35, leafColor: new Vec3(0.2, 0.55, 0.1) });
    tree.addRule('F', 'FF[+F]F[-F]F');
    tree.addRule('L', '[+F][-F]');
    return tree;
  }

  static Pine() {
    const tree = new LSystemTree({ axiom: 'F', angle: 20, iterations: 6, trunkLength: 0.9, trunkRadius: 0.08, taper: 0.85, leafSize: 0.2, leafColor: new Vec3(0.1, 0.35, 0.08) });
    tree.addRule('F', 'F[+F]F[-F][&F]');
    return tree;
  }

  static Palm() {
    const tree = new LSystemTree({ axiom: 'F', angle: 30, iterations: 4, trunkLength: 1.5, trunkRadius: 0.1, taper: 0.95, leafSize: 0.5, leafColor: new Vec3(0.15, 0.5, 0.08) });
    tree.addRule('F', 'FF[++L][--L]');
    tree.addRule('L', 'F[+F][-F]');
    return tree;
  }

  static Bonsai() {
    const tree = new LSystemTree({ axiom: 'F', angle: 35, iterations: 5, trunkLength: 0.4, trunkRadius: 0.15, taper: 0.85, leafSize: 0.2, leafColor: new Vec3(0.15, 0.45, 0.08) });
    tree.addRule('F', 'FF[+F][-F][&F]');
    return tree;
  }

  static Willow() {
    const tree = new LSystemTree({ axiom: 'F', angle: 30, iterations: 5, trunkLength: 1.2, trunkRadius: 0.1, taper: 0.88, leafSize: 0.25, leafColor: new Vec3(0.12, 0.4, 0.06) });
    tree.addRule('F', 'FF[+F][-F][+F][-F]F');
    return tree;
  }

  static Random(seed) {
    const rng = new Random(seed);
    const presets = ['oak', 'pine', 'palm', 'willow'];
    const pick = presets[Math.floor(rng.next() * presets.length)];
    const tree = LSystemTree[pick.charAt(0).toUpperCase() + pick.slice(1)]();
    tree.setSeed(rng.nextInt(0, 99999));
    const scale = rng.nextFloat(0.6, 1.4);
    tree.trunkLength *= scale;
    tree.trunkRadius *= Math.sqrt(scale);
    tree.angle *= rng.nextFloat(0.8, 1.2);
    tree.leafColor = new Vec3(rng.nextFloat(0.05, 0.3), rng.nextFloat(0.3, 0.7), rng.nextFloat(0.03, 0.15));
    return tree;
  }
}

// ============================================================================
// SpaceColonizationTree
// ============================================================================

class SpaceColonizationTree {
  constructor(options = {}) {
    this.crownPoints = [];
    this.branchLength = options.branchLength || 0.3;
    this.killDistance = options.killDistance || 0.3;
    this.influenceDistance = options.influenceDistance || 1.5;
    this.trunkHeight = options.trunkHeight || 2;
    this.maxBranches = options.maxBranches || 5000;
    this.branchRadius = options.branchRadius || 0.04;
    this.taper = options.taper !== undefined ? options.taper : 0.85;
    this.leafSize = options.leafSize || 0.2;
    this.leafColor = options.leafColor ? options.leafColor.clone() : new Vec3(0.2, 0.6, 0.1);
    this.segmentRadius = options.segmentRadius || 0.02;
    this._rng = new Random(options.seed || 42);
    this._branches = [];
    this._leaves = [];
    this._nodes = [];
    this._generated = false;
  }

  setSeed(seed) {
    this._rng = new Random(seed);
  }

  setCrownShape(shape, params = {}) {
    this._crownShape = shape;
    this._crownParams = params;
    const radius = params.radius || 3;
    const height = params.height || 4;
    const density = params.density || 500;

    this.crownPoints = [];
    const rng = this._rng;

    switch (shape) {
      case 'sphere': {
        for (let i = 0; i < density; i++) {
          const theta = rng.next() * Math.PI * 2;
          const phi = Math.acos(2 * rng.next() - 1);
          const r = radius * Math.cbrt(rng.next());
          this.crownPoints.push(new Vec3(
            r * Math.sin(phi) * Math.cos(theta),
            r * Math.cos(phi) + this.trunkHeight + height * 0.3,
            r * Math.sin(phi) * Math.sin(theta)
          ));
        }
        break;
      }
      case 'cone': {
        for (let i = 0; i < density; i++) {
          const theta = rng.next() * Math.PI * 2;
          const t = rng.next();
          const r = radius * (1 - t) * Math.sqrt(rng.next());
          const y = t * height;
          this.crownPoints.push(new Vec3(
            r * Math.cos(theta),
            y + this.trunkHeight,
            r * Math.sin(theta)
          ));
        }
        break;
      }
      case 'dome': {
        for (let i = 0; i < density; i++) {
          const theta = rng.next() * Math.PI * 2;
          const r = radius * Math.sqrt(rng.next());
          const maxH = Math.sqrt(Math.max(0, radius * radius - r * r));
          const y = rng.next() * maxH;
          this.crownPoints.push(new Vec3(
            r * Math.cos(theta),
            y + this.trunkHeight,
            r * Math.sin(theta)
          ));
        }
        break;
      }
      case 'cylinder': {
        for (let i = 0; i < density; i++) {
          const theta = rng.next() * Math.PI * 2;
          const r = radius * Math.sqrt(rng.next());
          const y = rng.next() * height;
          this.crownPoints.push(new Vec3(
            r * Math.cos(theta),
            y + this.trunkHeight,
            r * Math.sin(theta)
          ));
        }
        break;
      }
      case 'custom': {
        if (params.points) {
          this.crownPoints = params.points.map(p => new Vec3(p.x, p.y, p.z));
        }
        break;
      }
    }
  }

  generate() {
    this._branches = [];
    this._leaves = [];
    this._nodes = [];

    if (this.crownPoints.length === 0) {
      this.setCrownShape('sphere');
    }

    const activePoints = this.crownPoints.map(p => p.clone());

    const base = new Vec3(0, 0, 0);
    const trunkTop = new Vec3(0, this.trunkHeight, 0);
    this._nodes.push(base.clone());
    this._nodes.push(trunkTop.clone());
    this._branches.push({ start: base.clone(), end: trunkTop.clone(), radius: this.branchRadius * 2, height: 0 });

    for (let iter = 0; iter < 1000; iter++) {
      if (activePoints.length === 0) break;
      if (this._nodes.length > this.maxBranches) break;

      const nodeCount = this._nodes.length;
      const directions = new Array(nodeCount);
      const counts = new Array(nodeCount).fill(0);

      for (let i = 0; i < nodeCount; i++) {
        directions[i] = new Vec3(0, 0, 0);
      }

      for (let pi = activePoints.length - 1; pi >= 0; pi--) {
        const pt = activePoints[pi];
        let closestIdx = -1;
        let closestDist = this.influenceDistance;

        for (let ni = 0; ni < nodeCount; ni++) {
          const d = pt.distanceTo(this._nodes[ni]);
          if (d < closestDist) {
            closestDist = d;
            closestIdx = ni;
          }
        }

        if (closestIdx >= 0) {
          const dir = pt.clone().sub(this._nodes[closestIdx]);
          directions[closestIdx].add(dir);
          counts[closestIdx]++;

          if (closestDist < this.killDistance) {
            activePoints.splice(pi, 1);
          }
        }
      }

      let newNodes = 0;
      for (let ni = 0; ni < nodeCount; ni++) {
        if (counts[ni] === 0) continue;
        const dir = directions[ni].normalize();
        const nodePos = this._nodes[ni];
        const newPos = nodePos.clone().add(dir.clone().scale(this.branchLength));

        const depth = Math.floor(nodePos.y / this.trunkHeight);
        const r = this.branchRadius * Math.pow(this.taper, depth) * (0.5 + this._rng.next() * 0.5);

        this._nodes.push(newPos);
        this._branches.push({ start: nodePos.clone(), end: newPos, radius: r, height: nodePos.y });
        newNodes++;

        if (this._rng.next() < 0.15) {
          this._leaves.push({
            position: newPos.clone(),
            direction: dir.clone(),
            size: this.leafSize * (0.8 + this._rng.next() * 0.4)
          });
        }
      }

      if (newNodes === 0) break;
    }

    for (const pt of activePoints) {
      this._leaves.push({
        position: pt.clone(),
        direction: pt.clone().sub(this._nodes[0]).normalize(),
        size: this.leafSize * (0.5 + this._rng.next() * 0.5)
      });
    }

    this._generated = true;
  }

  buildMesh() {
    if (!this._generated) this.generate();

    const meshes = [];

    for (const br of this._branches) {
      const s = br.start, e = br.end;
      const r0 = br.radius;
      const branchLen = s.distanceTo(e);
      const r1 = r0 * Math.pow(this.taper, 0.3) * 0.5;
      const m = buildCylinderMesh([s.x, s.y, s.z], [e.x, e.y, e.z], r0, Math.max(r1, 0.002), CYLINDER_SEGMENTS, 1);
      if (m) meshes.push(m);
    }

    for (const lf of this._leaves) {
      const m = buildLeafQuad([lf.position.x, lf.position.y, lf.position.z], [lf.direction.x, lf.direction.y, lf.direction.z], lf.size);
      if (m) meshes.push(m);
    }

    return mergeMeshes(meshes);
  }

  getBranchPoints() {
    if (!this._generated) this.generate();
    return this._branches.map(b => ({
      start: b.start.clone(),
      end: b.end.clone(),
      radius: b.radius
    }));
  }

  getLeafPoints() {
    if (!this._generated) this.generate();
    return this._leaves.map(l => ({
      position: l.position.clone(),
      direction: l.direction.clone(),
      size: l.size
    }));
  }
}

// ============================================================================
// TreeGenerator — factory
// ============================================================================

class TreeInstance {
  constructor(tree, position, scale, rotation) {
    this.tree = tree;
    this.position = position instanceof Vec3 ? position : new Vec3(position.x, position.y, position.z);
    this.scale = scale || 1;
    this.rotation = rotation || 0;
    this.health = 1;
    this.age = 1;
  }
}

class TreeGenerator {
  static create(species, options = {}) {
    switch (species) {
      case 'oak': return LSystemTree.Oak();
      case 'pine': return LSystemTree.Pine();
      case 'palm': return LSystemTree.Palm();
      case 'willow': return LSystemTree.Willow();
      case 'bonsai': return LSystemTree.Bonsai();
      case 'random': return LSystemTree.Random(options.seed || Date.now());
      case 'SpaceColonization':
      case 'custom': {
        const sc = new SpaceColonizationTree(options);
        if (options.crownShape) sc.setCrownShape(options.crownShape, options.crownParams || {});
        return sc;
      }
      default:
        return LSystemTree.Oak();
    }
  }

  static createForest(count, species, spread, seed) {
    const rng = new Random(seed);
    const instances = [];
    for (let i = 0; i < count; i++) {
      const tree = TreeGenerator.create(species, { seed: rng.nextInt(0, 99999) });
      const angle = rng.next() * Math.PI * 2;
      const dist = Math.sqrt(rng.next()) * spread;
      const pos = new Vec3(Math.cos(angle) * dist, 0, Math.sin(angle) * dist);
      const scale = rng.nextFloat(0.7, 1.3);
      const rotation = rng.next() * Math.PI * 2;
      instances.push(new TreeInstance(tree, pos, scale, rotation));
    }
    return instances;
  }
}

// ============================================================================
// VegetationLayer
// ============================================================================

class VegetationLayer {
  constructor() {
    this.trees = [];
    this.grassPatches = [];
    this.bushes = [];
    this.flowers = [];
    this._rng = new Random(42);
  }

  populateTerrain(heightmapFn, terrainWidth, terrainDepth, biomeMap, params = {}) {
    this.clear();

    const treeDensity = params.treeDensity || 0.02;
    const grassDensity = params.grassDensity || 0.3;
    const bushDensity = params.bushDensity || 0.05;
    const flowerDensity = params.flowerDensity || 0.03;
    const seed = params.seed !== undefined ? params.seed : 42;
    const minSlope = params.minSlope !== undefined ? params.minSlope : 0;
    const maxSlope = params.maxSlope !== undefined ? params.maxSlope : 45;
    const maxElevation = params.maxElevation || 100;
    const minElevation = params.minElevation || 0;

    this._rng = new Random(seed);
    const noise = new Noise(seed + 1);

    const step = params.step || 2;

    for (let x = 0; x < terrainWidth; x += step) {
      for (let z = 0; z < terrainDepth; z += step) {
        const wx = x / terrainWidth - 0.5;
        const wz = z / terrainDepth - 0.5;

        const y = heightmapFn(x, z);
        if (y < minElevation || y > maxElevation) continue;

        const dx = heightmapFn(x + 1, z) - heightmapFn(x - 1, z);
        const dz = heightmapFn(x, z + 1) - heightmapFn(x, z - 1);
        const slope = Math.atan2(Math.sqrt(dx * dx + dz * dz), step) * (180 / Math.PI);
        if (slope < minSlope || slope > maxSlope) continue;

        const biome = biomeMap ? biomeMap(x, z) : 'default';
        const biomeAllowed = params.biomeRules ? params.biomeRules[biome] : null;

        const n = noise.simplex2(x * 0.05, z * 0.05);
        const n2 = noise.simplex2(x * 0.1 + 100, z * 0.1 + 100);

        const pos = new Vec3(wx * terrainWidth, y, wz * terrainDepth);
        const seedHere = Math.floor(x * 1000 + z * 1000 + seed);

        if (this._rng.next() < treeDensity) {
          if (biomeAllowed && biomeAllowed.tree === false) continue;
          const species = biomeAllowed && biomeAllowed.treeSpecies
            ? biomeAllowed.treeSpecies
            : this._pickSpecies(biome, n);
          const tree = TreeGenerator.create(species, { seed: seedHere });
          const scale = 0.8 + this._rng.next() * 0.6;
          const rot = this._rng.next() * Math.PI * 2;
          this.trees.push(new TreeInstance(tree, pos.clone(), scale, rot));
        }

        if (this._rng.next() < grassDensity) {
          if (biomeAllowed && biomeAllowed.grass === false) continue;
          const grassColor = this._grassColor(biome, n);
          this.grassPatches.push({
            position: pos.clone(),
            size: 0.1 + this._rng.next() * 0.2,
            color: grassColor,
            density: 3 + Math.floor(this._rng.next() * 5)
          });
        }

        if (this._rng.next() < bushDensity) {
          if (biomeAllowed && biomeAllowed.bush === false) continue;
          const bushColor = new Vec3(
            0.1 + this._rng.next() * 0.3,
            0.3 + this._rng.next() * 0.4,
            0.05 + this._rng.next() * 0.1
          );
          this.bushes.push({
            position: pos.clone(),
            size: 0.3 + this._rng.next() * 0.5,
            color: bushColor,
            density: 1
          });
        }

        if (this._rng.next() < flowerDensity) {
          if (biomeAllowed && biomeAllowed.flower === false) continue;
          const flowerColor = new Vec3(
            0.5 + this._rng.next() * 0.5,
            0.1 + this._rng.next() * 0.3,
            0.1 + this._rng.next() * 0.5
          );
          this.flowers.push({
            position: pos.clone(),
            size: 0.05 + this._rng.next() * 0.1,
            color: flowerColor,
            type: Math.floor(this._rng.next() * 3)
          });
        }
      }
    }
  }

  _pickSpecies(biome, noiseVal) {
    const biomeSpecies = {
      forest: ['oak', 'pine', 'birch'],
      desert: ['palm'],
      taiga: ['pine', 'spruce'],
      jungle: ['palm', 'oak'],
      plains: ['oak', 'willow'],
      default: ['oak', 'pine', 'palm', 'willow']
    };
    const species = biomeSpecies[biome] || biomeSpecies.default;
    const idx = Math.floor(Math.abs(noiseVal * 100) % species.length);
    return species[idx];
  }

  _grassColor(biome, noiseVal) {
    const base = {
      forest: new Vec3(0.15, 0.45, 0.08),
      desert: new Vec3(0.5, 0.4, 0.15),
      taiga: new Vec3(0.1, 0.3, 0.06),
      jungle: new Vec3(0.1, 0.5, 0.1),
      plains: new Vec3(0.2, 0.5, 0.1),
      default: new Vec3(0.2, 0.5, 0.1)
    };
    const c = base[biome] || base.default;
    return new Vec3(
      c.x + noiseVal * 0.05,
      c.y + noiseVal * 0.05,
      c.z + noiseVal * 0.03
    );
  }

  getAllMeshes() {
    const meshes = [];

    for (const inst of this.trees) {
      const m = inst.tree.buildMesh();
      if (!m || m.positions.length === 0) continue;

      const pos = inst.position;
      const scale = inst.scale;
      const rot = inst.rotation;

      const transformed = applyTransform(m, pos, scale, rot);
      meshes.push(transformed);
    }

    for (const gp of this.grassPatches) {
      const m = buildGrassBlade(gp);
      if (m) meshes.push(m);
    }

    for (const bush of this.bushes) {
      const m = buildBushMesh(bush);
      if (m) meshes.push(m);
    }

    for (const fl of this.flowers) {
      const m = buildFlowerMesh(fl);
      if (m) meshes.push(m);
    }

    return meshes;
  }

  getInstanceCount() {
    return this.trees.length + this.grassPatches.length + this.bushes.length + this.flowers.length;
  }

  clear() {
    this.trees = [];
    this.grassPatches = [];
    this.bushes = [];
    this.flowers = [];
  }

  toJSON() {
    return {
      trees: this.trees.map(t => ({
        position: { x: t.position.x, y: t.position.y, z: t.position.z },
        scale: t.scale,
        rotation: t.rotation,
        health: t.health,
        age: t.age
      })),
      grassPatches: this.grassPatches.map(g => ({
        position: { x: g.position.x, y: g.position.y, z: g.position.z },
        size: g.size,
        color: { r: g.color.x, g: g.color.y, b: g.color.z },
        density: g.density
      })),
      bushes: this.bushes.map(b => ({
        position: { x: b.position.x, y: b.position.y, z: b.position.z },
        size: b.size,
        color: { r: b.color.x, g: b.color.y, b: b.color.z }
      })),
      flowers: this.flowers.map(f => ({
        position: { x: f.position.x, y: f.position.y, z: f.position.z },
        size: f.size,
        color: { r: f.color.x, g: f.color.y, b: f.color.z },
        type: f.type
      }))
    };
  }

  fromJSON(json) {
    this.clear();
    if (!json) return;
    if (json.trees) {
      for (const t of json.trees) {
        const tree = TreeGenerator.create('oak');
        this.trees.push(new TreeInstance(
          tree,
          new Vec3(t.position.x, t.position.y, t.position.z),
          t.scale || 1,
          t.rotation || 0
        ));
      }
    }
    if (json.grassPatches) {
      for (const g of json.grassPatches) {
        this.grassPatches.push({
          position: new Vec3(g.position.x, g.position.y, g.position.z),
          size: g.size,
          color: new Vec3(g.color.r, g.color.g, g.color.b),
          density: g.density
        });
      }
    }
    if (json.bushes) {
      for (const b of json.bushes) {
        this.bushes.push({
          position: new Vec3(b.position.x, b.position.y, b.position.z),
          size: b.size,
          color: new Vec3(b.color.r, b.color.g, b.color.b),
          density: 1
        });
      }
    }
    if (json.flowers) {
      for (const f of json.flowers) {
        this.flowers.push({
          position: new Vec3(f.position.x, f.position.y, f.position.z),
          size: f.size,
          color: new Vec3(f.color.r, f.color.g, f.color.b),
          type: f.type || 0
        });
      }
    }
  }
}

// ============================================================================
// Internal helpers
// ============================================================================

function _quatFromAxisAngle(axis, angle) {
  const half = angle * 0.5;
  const s = Math.sin(half);
  return { x: axis[0] * s, y: axis[1] * s, z: axis[2] * s, w: Math.cos(half) };
}

function _applyQuatToVec3(q, v) {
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
}

function applyTransform(mesh, pos, scale, rotY) {
  if (mesh.positions.length === 0) return mesh;

  const cosR = Math.cos(rotY);
  const sinR = Math.sin(rotY);
  const px = pos.x, py = pos.y, pz = pos.z;

  const posArr = new Float32Array(mesh.positions.length);
  const normArr = new Float32Array(mesh.normals.length);

  for (let i = 0; i < mesh.positions.length; i += 3) {
    let x = mesh.positions[i] * scale;
    let y = mesh.positions[i + 1] * scale;
    let z = mesh.positions[i + 2] * scale;

    const rx = x * cosR - z * sinR;
    const rz = x * sinR + z * cosR;
    x = rx; z = rz;

    posArr[i] = x + px;
    posArr[i + 1] = y + py;
    posArr[i + 2] = z + pz;
  }

  for (let i = 0; i < mesh.normals.length; i += 3) {
    let x = mesh.normals[i];
    let y = mesh.normals[i + 1];
    let z = mesh.normals[i + 2];

    const rx = x * cosR - z * sinR;
    const rz = x * sinR + z * cosR;
    normArr[i] = rx;
    normArr[i + 1] = y;
    normArr[i + 2] = rz;
  }

  return {
    positions: posArr,
    normals: normArr,
    uvs: new Float32Array(mesh.uvs),
    indices: new Uint32Array(mesh.indices)
  };
}

function buildGrassBlade(gp) {
  const p = gp.position;
  const s = gp.size;
  const c = gp.color;
  const d = gp.density;

  const meshes = [];
  const rng = new Random(Math.floor(p.x * 1000 + p.z * 1000));

  for (let i = 0; i < d; i++) {
    const bladeH = s * (0.5 + rng.next() * 0.5);
    const bladeW = s * 0.05;
    const offX = (rng.next() - 0.5) * s * 0.5;
    const offZ = (rng.next() - 0.5) * s * 0.5;
    const bend = rng.next() * 0.3;

    const bx = p.x + offX, by = p.y, bz = p.z + offZ;
    const tx = bx + bend * bladeH, ty = by + bladeH, tz = bz;

    const m = buildCylinderMesh([bx, by, bz], [tx, ty, tz], bladeW, bladeW * 0.2, 3, 1);
    if (m) meshes.push(m);
  }

  return mergeMeshes(meshes);
}

function buildBushMesh(bush) {
  const p = bush.position;
  const s = bush.size;
  const c = bush.color;

  const meshes = [];
  const rng = new Random(Math.floor(p.x * 1000 + p.z * 1000));
  const count = 5 + Math.floor(rng.next() * 8);

  for (let i = 0; i < count; i++) {
    const theta = rng.next() * Math.PI * 2;
    const phi = rng.next() * Math.PI * 0.8;
    const r = s * 0.4 * rng.next();
    const bx = p.x + Math.cos(theta) * Math.sin(phi) * r;
    const by = p.y + Math.cos(phi) * r + s * 0.3;
    const bz = p.z + Math.sin(theta) * Math.sin(phi) * r;

    const leafR = s * 0.15 * (0.5 + rng.next() * 0.5);
    const m = buildLeafQuad([bx, by, bz], [0, 1, 0], leafR);
    if (m) meshes.push(m);
  }

  return mergeMeshes(meshes);
}

function buildFlowerMesh(fl) {
  const p = fl.position;
  const s = fl.size;
  const c = fl.color;

  const stemH = s * 2;
  const stemR = s * 0.05;

  const stemMesh = buildCylinderMesh(
    [p.x, p.y, p.z],
    [p.x, p.y + stemH, p.z],
    stemR, stemR * 0.3, 3, 1
  );

  const petalCount = 5 + Math.floor(s * 10);
  const meshes = [];
  if (stemMesh) meshes.push(stemMesh);

  for (let i = 0; i < petalCount; i++) {
    const theta = (i / petalCount) * Math.PI * 2;
    const petalR = s * 0.4;
    const px = p.x + Math.cos(theta) * petalR * 0.5;
    const py = p.y + stemH;
    const pz = p.z + Math.sin(theta) * petalR * 0.5;
    const dir = [Math.cos(theta), 0.3, Math.sin(theta)];
    const m = buildLeafQuad([px, py, pz], dir, petalR);
    if (m) meshes.push(m);
  }

  return mergeMeshes(meshes);
}

// ============================================================================
// Exports
// ============================================================================

export { LSystemTree, SpaceColonizationTree, TreeGenerator, TreeInstance, VegetationLayer };
