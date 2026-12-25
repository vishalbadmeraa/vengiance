// ============================================================================
// VENGIANCE Reality Generation Engine — Volume Rendering Engine
// ============================================================================
// Pure JavaScript, zero dependencies beyond core/math.js
// Features: voxel grid, ray marching, transfer functions, volumetric lighting,
// black body emission, level sets, VDB-style sparse grid, advection,
// divergence-free projection, buoyancy, vorticity confinement, combustion,
// full RTE approximation.
// ============================================================================

import { Vec3 } from './math.js';

const PI = Math.PI;
const INV_PI = 1 / PI;
const INV_4PI = 1 / (4 * PI);
const EPS = 1e-8;
const INF = 1e30;

// ────────────────────────────────────────────────────────────────────────────
// Volume Type Constants
// ────────────────────────────────────────────────────────────────────────────

const VolumeType = Object.freeze({
  DENSITY_CLOUD: 'density_cloud',
  TEMPERATURE_FIRE: 'temperature_fire',
  VELOCITY_SMOKE: 'velocity_smoke',
  SDF_SOLID: 'sdf_solid',
  FOG: 'fog',
  EMISSION: 'emission'
});

// ────────────────────────────────────────────────────────────────────────────
// Transfer Function Control Point
// ────────────────────────────────────────────────────────────────────────────

class ControlPoint {
  constructor(value, r, g, b, alpha) {
    this.value = value;
    this.r = r;
    this.g = g;
    this.b = b;
    this.alpha = alpha;
  }
}

// ────────────────────────────────────────────────────────────────────────────
// Transfer Function (1D + 2D)
// ────────────────────────────────────────────────────────────────────────────

class TransferFunction {
  constructor() {
    this.controlPoints1D = [];
    this.controlPoints2D = [];
    this._lut1D = null;
    this._lut2D = null;
    this._dirty = true;
  }

  addControlPoint1D(value, r, g, b, alpha) {
    this.controlPoints1D.push(new ControlPoint(value, r, g, b, alpha));
    this.controlPoints1D.sort((a, b) => a.value - b.value);
    this._dirty = true;
  }

  addControlPoint2D(density, temperature, r, g, b) {
    this.controlPoints2D.push({ d: density, t: temperature, r, g, b });
    this._dirty = true;
  }

  _buildLUT() {
    if (!this._dirty) return;
    const size = 256;
    this._lut1D = new Float32Array(size * 4);
    if (this.controlPoints1D.length === 0) {
      for (let i = 0; i < size; i++) {
        this._lut1D[i * 4] = 1;
        this._lut1D[i * 4 + 1] = 1;
        this._lut1D[i * 4 + 2] = 1;
        this._lut1D[i * 4 + 3] = i / size;
      }
    } else if (this.controlPoints1D.length === 1) {
      const cp = this.controlPoints1D[0];
      for (let i = 0; i < size; i++) {
        this._lut1D[i * 4] = cp.r;
        this._lut1D[i * 4 + 1] = cp.g;
        this._lut1D[i * 4 + 2] = cp.b;
        this._lut1D[i * 4 + 3] = cp.alpha;
      }
    } else {
      for (let i = 0; i < size; i++) {
        const v = i / (size - 1);
        let idx = 0;
        while (idx < this.controlPoints1D.length - 1 && this.controlPoints1D[idx + 1].value < v) idx++;
        if (idx >= this.controlPoints1D.length - 1) {
          const cp = this.controlPoints1D[this.controlPoints1D.length - 1];
          this._lut1D[i * 4] = cp.r;
          this._lut1D[i * 4 + 1] = cp.g;
          this._lut1D[i * 4 + 2] = cp.b;
          this._lut1D[i * 4 + 3] = cp.alpha;
        } else {
          const a = this.controlPoints1D[idx];
          const b = this.controlPoints1D[idx + 1];
          const t = b.value > a.value ? (v - a.value) / (b.value - a.value) : 0;
          const s = t * t * (3 - 2 * t);
          this._lut1D[i * 4] = a.r + (b.r - a.r) * s;
          this._lut1D[i * 4 + 1] = a.g + (b.g - a.g) * s;
          this._lut1D[i * 4 + 2] = a.b + (b.b - a.b) * s;
          this._lut1D[i * 4 + 3] = a.alpha + (b.alpha - a.alpha) * s;
        }
      }
    }
    this._build2DLUT();
    this._dirty = false;
  }

  _build2DLUT() {
    const size = 64;
    this._lut2D = new Float32Array(size * size * 3);
    for (let di = 0; di < size; di++) {
      for (let ti = 0; ti < size; ti++) {
        const d = di / (size - 1);
        const t = ti / (size - 1);
        let rr = 0, gg = 0, bb = 0;
        let wsum = 0;
        for (const cp of this.controlPoints2D) {
          const dd = cp.d - d;
          const dt = cp.t - t;
          const dist2 = dd * dd + dt * dt;
          if (dist2 < EPS) { rr = cp.r; gg = cp.g; bb = cp.b; wsum = 1; break; }
          const w = 1 / (dist2 + 0.001);
          rr += cp.r * w; gg += cp.g * w; bb += cp.b * w;
          wsum += w;
        }
        const idx = (di * size + ti) * 3;
        if (wsum > 0) {
          this._lut2D[idx] = rr / wsum;
          this._lut2D[idx + 1] = gg / wsum;
          this._lut2D[idx + 2] = bb / wsum;
        }
      }
    }
  }

  sample1D(density) {
    this._buildLUT();
    const v = Math.max(0, Math.min(1, density));
    const idx = Math.floor(v * 255);
    const frac = v * 255 - idx;
    const i0 = Math.min(idx, 255);
    const i1 = Math.min(idx + 1, 255);
    const o = i0 * 4;
    const o2 = i1 * 4;
    return {
      r: this._lut1D[o] + (this._lut1D[o2] - this._lut1D[o]) * frac,
      g: this._lut1D[o + 1] + (this._lut1D[o2 + 1] - this._lut1D[o + 1]) * frac,
      b: this._lut1D[o + 2] + (this._lut1D[o2 + 2] - this._lut1D[o + 2]) * frac,
      a: this._lut1D[o + 3] + (this._lut1D[o2 + 3] - this._lut1D[o + 3]) * frac
    };
  }

  sample2D(density, temperature) {
    this._buildLUT();
    const d = Math.max(0, Math.min(1, density));
    const t = Math.max(0, Math.min(1, temperature));
    const di = Math.floor(d * 63);
    const ti = Math.floor(t * 63);
    const df = d * 63 - di;
    const tf = t * 63 - ti;
    const di0 = Math.min(di, 63);
    const di1 = Math.min(di + 1, 63);
    const ti0 = Math.min(ti, 63);
    const ti1 = Math.min(ti + 1, 63);
    const lerp2 = (di, ti) => {
      const idx = (di * 64 + ti) * 3;
      return { r: this._lut2D[idx], g: this._lut2D[idx + 1], b: this._lut2D[idx + 2] };
    };
    const c00 = lerp2(di0, ti0);
    const c10 = lerp2(di1, ti0);
    const c01 = lerp2(di0, ti1);
    const c11 = lerp2(di1, ti1);
    const c0 = { r: c00.r + (c10.r - c00.r) * df, g: c00.g + (c10.g - c00.g) * df, b: c00.b + (c10.b - c00.b) * df };
    const c1 = { r: c01.r + (c11.r - c01.r) * df, g: c01.g + (c11.g - c01.g) * df, b: c01.b + (c11.b - c01.b) * df };
    return { r: c0.r + (c1.r - c0.r) * tf, g: c0.g + (c1.g - c0.g) * tf, b: c0.b + (c1.b - c0.b) * tf };
  }
}

// ────────────────────────────────────────────────────────────────────────────
// Black Body Emission (Planck's law approximation)
// ────────────────────────────────────────────────────────────────────────────

function blackBodyEmission(tempK) {
  const T = Math.max(1000, Math.min(10000, tempK));
  const t = T * 0.001;
  let r, g, b;
  if (t <= 6.5) {
    r = 1.0;
    g = Math.max(0, Math.min(1, (t - 1.5) / 2.5));
    b = Math.max(0, Math.min(1, (t - 3.0) / 2.0));
  } else {
    r = Math.max(0, Math.min(1, 1 - (t - 6.5) / 3.5));
    g = Math.max(0, Math.min(1, 1 - (t - 6.5) / 4.0));
    b = 1.0;
  }
  const intensity = Math.min(1, 0.0001 * T * T * T);
  return { r: r * intensity, g: g * intensity, b: b * intensity };
}

// ────────────────────────────────────────────────────────────────────────────
// Henyey-Greenstein Phase Function
// ────────────────────────────────────────────────────────────────────────────

function henyeyGreenstein(cosTheta, g) {
  const gg = g * g;
  const denom = 1 + gg - 2 * g * cosTheta;
  if (Math.abs(denom) < 1e-10) return 1;
  return INV_4PI * (1 - gg) / (denom * Math.sqrt(denom));
}

// ────────────────────────────────────────────────────────────────────────────
// Voxel Grid (Uniform)
// ────────────────────────────────────────────────────────────────────────────

class VoxelGrid {
  constructor(resX, resY, resZ) {
    this.res = new Vec3(resX, resY, resZ);
    this.size = resX * resY * resZ;
    this.density = new Float32Array(this.size);
    this.temperature = new Float32Array(this.size);
    this.velocityX = new Float32Array(this.size);
    this.velocityY = new Float32Array(this.size);
    this.velocityZ = new Float32Array(this.size);
    this.colorR = new Float32Array(this.size);
    this.colorG = new Float32Array(this.size);
    this.colorB = new Float32Array(this.size);
    this.emissionR = new Float32Array(this.size);
    this.emissionG = new Float32Array(this.size);
    this.emissionB = new Float32Array(this.size);
    this.soot = new Float32Array(this.size);
    this.fuel = new Float32Array(this.size);
    this.oxidant = new Float32Array(this.size);
    this.sdf = new Float32Array(this.size);
    this.flags = new Uint8Array(this.size);
  }

  _idx(ix, iy, iz) {
    return (ix * this.res.y + iy) * this.res.z + iz;
  }

  _clamp(ix, iy, iz) {
    const rx = Math.max(0, Math.min(this.res.x - 1, ix));
    const ry = Math.max(0, Math.min(this.res.y - 1, iy));
    const rz = Math.max(0, Math.min(this.res.z - 1, iz));
    return (rx * this.res.y + ry) * this.res.z + rz;
  }

  sampleDensity(ix, iy, iz) {
    return this.density[this._clamp(ix, iy, iz)];
  }

  sampleTemperature(ix, iy, iz) {
    return this.temperature[this._clamp(ix, iy, iz)];
  }

  sampleSDF(ix, iy, iz) {
    return this.sdf[this._clamp(ix, iy, iz)];
  }

  sampleVelocity(ix, iy, iz) {
    const idx = this._clamp(ix, iy, iz);
    return { x: this.velocityX[idx], y: this.velocityY[idx], z: this.velocityZ[idx] };
  }

  sampleColor(ix, iy, iz) {
    const idx = this._clamp(ix, iy, iz);
    return { r: this.colorR[idx], g: this.colorG[idx], b: this.colorB[idx] };
  }

  sampleEmission(ix, iy, iz) {
    const idx = this._clamp(ix, iy, iz);
    return { r: this.emissionR[idx], g: this.emissionG[idx], b: this.emissionB[idx] };
  }

  trilinear(x, y, z, field) {
    const res = this.res;
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const iz = Math.floor(z);
    const fx = x - ix;
    const fy = y - iy;
    const fz = z - iz;
    const v000 = field[this._clamp(ix, iy, iz)];
    const v100 = field[this._clamp(ix + 1, iy, iz)];
    const v010 = field[this._clamp(ix, iy + 1, iz)];
    const v110 = field[this._clamp(ix + 1, iy + 1, iz)];
    const v001 = field[this._clamp(ix, iy, iz + 1)];
    const v101 = field[this._clamp(ix + 1, iy, iz + 1)];
    const v011 = field[this._clamp(ix, iy + 1, iz + 1)];
    const v111 = field[this._clamp(ix + 1, iy + 1, iz + 1)];
    const c00 = v000 + (v100 - v000) * fx;
    const c10 = v010 + (v110 - v010) * fx;
    const c01 = v001 + (v101 - v001) * fx;
    const c11 = v011 + (v111 - v011) * fx;
    const c0 = c00 + (c10 - c00) * fy;
    const c1 = c01 + (c11 - c01) * fy;
    return c0 + (c1 - c0) * fz;
  }

  trilinearVec(x, y, z, fx, fy, fz) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const iz = Math.floor(z);
    const fx2 = x - ix;
    const fy2 = y - iy;
    const fz2 = z - iz;
    const idx000 = this._clamp(ix, iy, iz);
    const idx100 = this._clamp(ix + 1, iy, iz);
    const idx010 = this._clamp(ix, iy + 1, iz);
    const idx110 = this._clamp(ix + 1, iy + 1, iz);
    const idx001 = this._clamp(ix, iy, iz + 1);
    const idx101 = this._clamp(ix + 1, iy, iz + 1);
    const idx011 = this._clamp(ix, iy + 1, iz + 1);
    const idx111 = this._clamp(ix + 1, iy + 1, iz + 1);
    const lerp = (a, b, c, d, e, f, g, h) => {
      const c00 = a + (b - a) * fx2;
      const c10 = c + (d - c) * fx2;
      const c01 = e + (f - e) * fx2;
      const c11 = g + (h - g) * fx2;
      const c0 = c00 + (c10 - c00) * fy2;
      const c1 = c01 + (c11 - c01) * fy2;
      return c0 + (c1 - c0) * fz2;
    };
    return {
      x: lerp(fx[idx000], fx[idx100], fx[idx010], fx[idx110], fx[idx001], fx[idx101], fx[idx011], fx[idx111]),
      y: lerp(fy[idx000], fy[idx100], fy[idx010], fy[idx110], fy[idx001], fy[idx101], fy[idx011], fy[idx111]),
      z: lerp(fz[idx000], fz[idx100], fz[idx010], fz[idx110], fz[idx001], fz[idx101], fz[idx011], fz[idx111])
    };
  }

  clear() {
    this.density.fill(0);
    this.temperature.fill(0);
    this.velocityX.fill(0);
    this.velocityY.fill(0);
    this.velocityZ.fill(0);
    this.colorR.fill(0);
    this.colorG.fill(0);
    this.colorB.fill(0);
    this.emissionR.fill(0);
    this.emissionG.fill(0);
    this.emissionB.fill(0);
    this.soot.fill(0);
    this.fuel.fill(0);
    this.oxidant.fill(0);
    this.sdf.fill(INF);
    this.flags.fill(0);
  }
}

// ────────────────────────────────────────────────────────────────────────────
// VDB-Style Sparse Hierarchical Grid (B+tree-like, Tile-Based Compression)
// ────────────────────────────────────────────────────────────────────────────

const TILE_SIZE = 2;
const TILE_VOL = TILE_SIZE * TILE_SIZE * TILE_SIZE;
const BRANCH_FACTOR = 4;
const LEAF_BITS = 1;
const BRANCH_BITS = 2;
const LEVELS = 3;

class VDBTile {
  constructor() {
    this.density = new Float32Array(TILE_VOL);
    this.temperature = new Float32Array(TILE_VOL);
    this.colorR = new Float32Array(TILE_VOL);
    this.colorG = new Float32Array(TILE_VOL);
    this.colorB = new Float32Array(TILE_VOL);
    this.active = false;
    this.constant = true;
    this.constantDensity = 0;
    this.constantTemp = 0;
  }
}

class VDBBranch {
  constructor() {
    this.children = new Array(BRANCH_FACTOR * BRANCH_FACTOR * BRANCH_FACTOR);
    this.tileMask = new Uint8Array(BRANCH_FACTOR * BRANCH_FACTOR * BRANCH_FACTOR);
  }
}

class VDBGrid {
  constructor() {
    this.root = new VDBBranch();
    this.tilePool = [];
    this._maxTiles = 65536;
  }

  _getTile(ix, iy, iz) {
    const bx = ix >> (LEAF_BITS + BRANCH_BITS * (LEVELS - 1));
    const by = iy >> (LEAF_BITS + BRANCH_BITS * (LEVELS - 1));
    const bz = iz >> (LEAF_BITS + BRANCH_BITS * (LEVELS - 1));
    if (bx < 0 || bx >= BRANCH_FACTOR || by < 0 || by >= BRANCH_FACTOR || bz < 0 || bz >= BRANCH_FACTOR) return null;
    const bi = (bx * BRANCH_FACTOR + by) * BRANCH_FACTOR + bz;
    const l1 = this.root.children[bi];
    if (!l1) return null;
    const lx = (ix >> LEAF_BITS) & (BRANCH_FACTOR - 1);
    const ly = (iy >> LEAF_BITS) & (BRANCH_FACTOR - 1);
    const lz = (iz >> LEAF_BITS) & (BRANCH_FACTOR - 1);
    if (l1 instanceof VDBBranch) {
      const li = (lx * BRANCH_FACTOR + ly) * BRANCH_FACTOR + lz;
      const l2 = l1.children[li];
      if (!l2 || l2 instanceof VDBBranch) return null;
      return l2;
    }
    if (l1 instanceof VDBTile) {
      return l1;
    }
    return null;
  }

  _getOrCreateTile(ix, iy, iz) {
    const bx = ix >> (LEAF_BITS + BRANCH_BITS * (LEVELS - 1));
    const by = iy >> (LEAF_BITS + BRANCH_BITS * (LEVELS - 1));
    const bz = iz >> (LEAF_BITS + BRANCH_BITS * (LEVELS - 1));
    const bi = (bx * BRANCH_FACTOR + by) * BRANCH_FACTOR + bz;
    if (!this.root.children[bi]) {
      this.root.children[bi] = new VDBBranch();
    }
    const lx = (ix >> LEAF_BITS) & (BRANCH_FACTOR - 1);
    const ly = (iy >> LEAF_BITS) & (BRANCH_FACTOR - 1);
    const lz = (iz >> LEAF_BITS) & (BRANCH_FACTOR - 1);
    const li = (lx * BRANCH_FACTOR + ly) * BRANCH_FACTOR + lz;
    const branch = this.root.children[bi];
    if (!branch.children[li]) {
      branch.children[li] = new VDBTile();
    }
    return branch.children[li];
  }

  setVoxel(ix, iy, iz, density, temp, cr, cg, cb) {
    const tile = this._getOrCreateTile(ix, iy, iz);
    const tx = ix & (TILE_SIZE - 1);
    const ty = iy & (TILE_SIZE - 1);
    const tz = iz & (TILE_SIZE - 1);
    const ti = (tx * TILE_SIZE + ty) * TILE_SIZE + tz;
    tile.density[ti] = density;
    tile.temperature[ti] = temp;
    tile.colorR[ti] = cr;
    tile.colorG[ti] = cg;
    tile.colorB[ti] = cb;
    tile.active = true;
  }

  sampleWorld(px, py, pz) {
    const ix = Math.floor(px);
    const iy = Math.floor(py);
    const iz = Math.floor(pz);
    const tile = this._getTile(ix, iy, iz);
    if (!tile || !tile.active) return { density: 0, temperature: 0, r: 0, g: 0, b: 0 };
    const tx = ix & (TILE_SIZE - 1);
    const ty = iy & (TILE_SIZE - 1);
    const tz = iz & (TILE_SIZE - 1);
    const ti = (tx * TILE_SIZE + ty) * TILE_SIZE + tz;
    return {
      density: tile.density[ti],
      temperature: tile.temperature[ti],
      r: tile.colorR[ti], g: tile.colorG[ti], b: tile.colorB[ti]
    };
  }

  compress() {
    for (const child of this.root.children) {
      if (!child || !(child instanceof VDBBranch)) continue;
      for (let i = 0; i < child.children.length; i++) {
        const c = child.children[i];
        if (!c || !(c instanceof VDBTile) || !c.active) continue;
        const d0 = c.density[0];
        const t0 = c.temperature[0];
        const r0 = c.colorR[0];
        const g0 = c.colorG[0];
        const b0 = c.colorB[0];
        let constant = true;
        for (let j = 1; j < TILE_VOL; j++) {
          if (c.density[j] !== d0 || c.temperature[j] !== t0 ||
              c.colorR[j] !== r0 || c.colorG[j] !== g0 || c.colorB[j] !== b0) {
            constant = false;
            break;
          }
        }
        if (constant) {
          c.constant = true;
          c.constantDensity = d0;
          c.constantTemp = t0;
        }
      }
    }
  }

  iterateActive(fn) {
    for (const child of this.root.children) {
      if (!child || !(child instanceof VDBBranch)) continue;
      for (let i = 0; i < child.children.length; i++) {
        const tile = child.children[i];
        if (!tile || !tile.active) continue;
        const bx = Math.floor(i / (BRANCH_FACTOR * BRANCH_FACTOR)) << (LEAF_BITS + BRANCH_BITS);
        const by = Math.floor((i % (BRANCH_FACTOR * BRANCH_FACTOR)) / BRANCH_FACTOR) << LEAF_BITS;
        const bz = (i % BRANCH_FACTOR) << LEAF_BITS;
        fn(tile, bx, by, bz);
      }
    }
  }
}

// ────────────────────────────────────────────────────────────────────────────
// Level Set (SDF-based volume with narrow band + fast marching)
// ────────────────────────────────────────────────────────────────────────────

class LevelSet {
  constructor(resX, resY, resZ) {
    this.res = new Vec3(resX, resY, resZ);
    this.grid = new Float32Array(resX * resY * resZ);
    this.status = new Int8Array(resX * resY * resZ);
    this.narrowBand = [];

    const size = resX * resY * resZ;
    for (let i = 0; i < size; i++) {
      this.grid[i] = INF;
      this.status[i] = 0;
    }
  }

  _idx(ix, iy, iz) {
    return (ix * this.res.y + iy) * this.res.z + iz;
  }

  _clampIdx(ix, iy, iz) {
    const rx = Math.max(0, Math.min(this.res.x - 1, ix));
    const ry = Math.max(0, Math.min(this.res.y - 1, iy));
    const rz = Math.max(0, Math.min(this.res.z - 1, iz));
    return (rx * this.res.y + ry) * this.res.z + rz;
  }

  initFromSDF(sdfFunc, bounds) {
    const res = this.res;
    for (let ix = 0; ix < res.x; ix++) {
      for (let iy = 0; iy < res.y; iy++) {
        for (let iz = 0; iz < res.z; iz++) {
          const px = bounds.min.x + (ix / (res.x - 1)) * (bounds.max.x - bounds.min.x);
          const py = bounds.min.y + (iy / (res.y - 1)) * (bounds.max.y - bounds.min.y);
          const pz = bounds.min.z + (iz / (res.z - 1)) * (bounds.max.z - bounds.min.z);
          const p = new Vec3(px, py, pz);
          const d = sdfFunc(p);
          const idx = this._idx(ix, iy, iz);
          this.grid[idx] = d;
          if (Math.abs(d) <= 6) {
            this.status[idx] = 1;
            this.narrowBand.push({ ix, iy, iz });
          } else if (d > 0) {
            this.status[idx] = -1;
          } else {
            this.status[idx] = 2;
          }
        }
      }
    }
  }

  fastMarchingReinit() {
    const narrow = this.narrowBand;
    const N = 6;
    const neighbors = [
      [1, 0, 0], [-1, 0, 0],
      [0, 1, 0], [0, -1, 0],
      [0, 0, 1], [0, 0, -1]
    ];
    let trials = [];
    for (const n of narrow) {
      for (const nb of neighbors) {
        const nx = n.ix + nb[0];
        const ny = n.iy + nb[1];
        const nz = n.iz + nb[2];
        if (nx < 0 || nx >= this.res.x || ny < 0 || ny >= this.res.y || nz < 0 || nz >= this.res.z) continue;
        const idx = this._idx(nx, ny, nz);
        if (this.status[idx] !== 0) continue;
        const d = this.solveQuadratic(nx, ny, nz);
        if (d < INF) {
          this.grid[idx] = d;
          this.status[idx] = 1;
          trials.push({ ix: nx, iy: ny, iz: nz, dist: d });
        }
      }
    }
    trials.sort((a, b) => a.dist - b.dist);
    let iter = 0;
    while (trials.length > 0 && iter < 100000) {
      const front = trials.shift();
      if (this.status[this._idx(front.ix, front.iy, front.iz)] === 2) continue;
      const idx = this._idx(front.ix, front.iy, front.iz);
      this.status[idx] = 2;
      for (const nb of neighbors) {
        const nx = front.ix + nb[0];
        const ny = front.iy + nb[1];
        const nz = front.iz + nb[2];
        if (nx < 0 || nx >= this.res.x || ny < 0 || ny >= this.res.y || nz < 0 || nz >= this.res.z) continue;
        const nidx = this._idx(nx, ny, nz);
        if (this.status[nidx] !== 0) continue;
        const d = this.solveQuadratic(nx, ny, nz);
        if (d < INF) {
          this.grid[nidx] = d;
          this.status[nidx] = 1;
          let inserted = false;
          for (let i = 0; i < trials.length; i++) {
            if (d < trials[i].dist) {
              trials.splice(i, 0, { ix: nx, iy: ny, iz: nz, dist: d });
              inserted = true;
              break;
            }
          }
          if (!inserted) trials.push({ ix: nx, iy: ny, iz: nz, dist: d });
        }
      }
      iter++;
    }
  }

  solveQuadratic(ix, iy, iz) {
    const res = this.res;
    let minDist = INF;
    const neighbors = [
      { dx: 1, idx: this._clampIdx(ix + 1, iy, iz) },
      { dx: -1, idx: this._clampIdx(ix - 1, iy, iz) },
      { dy: 1, idx: this._clampIdx(ix, iy + 1, iz) },
      { dy: -1, idx: this._clampIdx(ix, iy - 1, iz) },
      { dz: 1, idx: this._clampIdx(ix, iy, iz + 1) },
      { dz: -1, idx: this._clampIdx(ix, iy, iz - 1) }
    ];
    const dists = [];
    for (const n of neighbors) {
      const d = this.grid[n.idx];
      if (d < INF) dists.push(d);
    }
    if (dists.length === 0) return INF;
    const a = dists.length;
    let sum = 0;
    for (const d of dists) sum += d;
    const b = -2 * sum;
    let c = 0;
    for (const d of dists) c += d * d;
    c -= 1;
    const disc = b * b - 4 * a * c;
    if (disc < 0) return INF;
    const sqrtDisc = Math.sqrt(disc);
    const r1 = (-b + sqrtDisc) / (2 * a);
    const r2 = (-b - sqrtDisc) / (2 * a);
    let r = r1 > 0 ? r1 : r2;
    if (r <= 0) r = r2 > 0 ? r2 : r1;
    if (r <= 0 || !isFinite(r)) return INF;
    const minNeighbor = Math.min(...dists);
    if (r < minNeighbor - 0.5) return INF;
    return r;
  }

  sampleWorld(px, py, pz) {
    const res = this.res;
    const ix = Math.floor(px);
    const iy = Math.floor(py);
    const iz = Math.floor(pz);
    return this.trilinear(ix, iy, iz, px - ix, py - iy, pz - iz);
  }

  trilinear(ix, iy, iz, fx, fy, fz) {
    const v000 = this.grid[this._clampIdx(ix, iy, iz)];
    const v100 = this.grid[this._clampIdx(ix + 1, iy, iz)];
    const v010 = this.grid[this._clampIdx(ix, iy + 1, iz)];
    const v110 = this.grid[this._clampIdx(ix + 1, iy + 1, iz)];
    const v001 = this.grid[this._clampIdx(ix, iy, iz + 1)];
    const v101 = this.grid[this._clampIdx(ix + 1, iy, iz + 1)];
    const v011 = this.grid[this._clampIdx(ix, iy + 1, iz + 1)];
    const v111 = this.grid[this._clampIdx(ix + 1, iy + 1, iz + 1)];
    const c00 = v000 + (v100 - v000) * fx;
    const c10 = v010 + (v110 - v010) * fx;
    const c01 = v001 + (v101 - v001) * fx;
    const c11 = v011 + (v111 - v011) * fx;
    const c0 = c00 + (c10 - c00) * fy;
    const c1 = c01 + (c11 - c01) * fy;
    return c0 + (c1 - c0) * fz;
  }

  gradient(ix, iy, iz, h) {
    h = h || 1;
    const gx = (this.sampleWorld(ix + h, iy, iz) - this.sampleWorld(ix - h, iy, iz)) / (2 * h);
    const gy = (this.sampleWorld(ix, iy + h, iz) - this.sampleWorld(ix, iy - h, iz)) / (2 * h);
    const gz = (this.sampleWorld(ix, iy, iz + h) - this.sampleWorld(ix, iy, iz - h)) / (2 * h);
    const len = Math.sqrt(gx * gx + gy * gy + gz * gz);
    if (len < 1e-10) return { x: 0, y: 0, z: 0 };
    return { x: gx / len, y: gy / len, z: gz / len };
  }
}

// ────────────────────────────────────────────────────────────────────────────
// Main VENGIANCE_Volume Class
// ────────────────────────────────────────────────────────────────────────────

export class VENGIANCE_Volume {
  constructor(resX = 64, resY = 64, resZ = 64) {
    this.grid = new VoxelGrid(resX, resY, resZ);
    this.vdb = new VDBGrid();
    this.levelSet = new LevelSet(resX, resY, resZ);
    this.transferFn = new TransferFunction();
    this.type = VolumeType.DENSITY_CLOUD;
    this.bounds = { min: new Vec3(-1, -1, -1), max: new Vec3(1, 1, 1) };
    this.phaseG = 0.0;
    this.scatteringAlbedo = 0.5;
    this.absorptionCoeff = 0.5;
    this.scatteringCoeff = 0.5;
    this.emissionCoeff = 0.1;
    this.shadowSamples = 4;
    this.aoRadius = 0.5;
    this.stepSize = 0.02;
    this.minStep = 0.001;
    this.maxStep = 0.1;
    this.emptyThreshold = 0.001;
    this.earlyAlpha = 0.99;
    this.ambientLight = new Vec3(0.2, 0.3, 0.4);
    this.lightDir = new Vec3(0.5, 1, 0.3).normalize();
    this.lightColor = new Vec3(1, 0.95, 0.85);
    this.lightIntensity = 2.0;
    this.time = 0;
    this.dt = 0.016;
    this.gravity = new Vec3(0, -2.0, 0);
    this.buoyancyStrength = 5.0;
    this.buoyancyAmbientTemp = 0.0;
    this.vorticityStrength = 1.5;
    this.combustionFuelRate = 2.0;
    this.combustionOxidantRate = 1.0;
    this.combustionTemp = 4.0;
    this.combustionSoot = 0.5;
    this.combustionIgnitionTemp = 0.3;

    this._initDefaultTF();
  }

  _initDefaultTF() {
    this.transferFn.addControlPoint1D(0.0, 0.0, 0.0, 0.0, 0.0);
    this.transferFn.addControlPoint1D(0.05, 0.1, 0.1, 0.1, 0.01);
    this.transferFn.addControlPoint1D(0.25, 0.5, 0.5, 0.5, 0.05);
    this.transferFn.addControlPoint1D(0.5, 0.8, 0.8, 0.8, 0.3);
    this.transferFn.addControlPoint1D(0.75, 1.0, 1.0, 1.0, 0.7);
    this.transferFn.addControlPoint1D(1.0, 1.0, 1.0, 1.0, 1.0);
    this.transferFn.addControlPoint2D(0.0, 0.0, 0.0, 0.0, 0.0);
    this.transferFn.addControlPoint2D(0.5, 0.0, 1.0, 0.9, 0.7);
    this.transferFn.addControlPoint2D(0.5, 0.5, 1.0, 0.6, 0.3);
    this.transferFn.addControlPoint2D(0.5, 1.0, 1.0, 0.2, 0.05);
    this.transferFn.addControlPoint2D(1.0, 1.0, 1.0, 0.1, 0.02);
  }

  // ----------------------------------------------------------------
  // Volume Type Presets
  // ----------------------------------------------------------------

  setType(type) {
    this.type = type;
    switch (type) {
      case VolumeType.DENSITY_CLOUD:
        this.scatteringAlbedo = 0.8;
        this.absorptionCoeff = 0.3;
        this.scatteringCoeff = 0.7;
        this.emissionCoeff = 0.0;
        this.phaseG = 0.3;
        break;
      case VolumeType.TEMPERATURE_FIRE:
        this.scatteringAlbedo = 0.4;
        this.absorptionCoeff = 0.8;
        this.scatteringCoeff = 0.2;
        this.emissionCoeff = 1.0;
        this.phaseG = 0.0;
        break;
      case VolumeType.VELOCITY_SMOKE:
        this.scatteringAlbedo = 0.3;
        this.absorptionCoeff = 0.9;
        this.scatteringCoeff = 0.1;
        this.emissionCoeff = 0.0;
        this.phaseG = -0.1;
        break;
      case VolumeType.SDF_SOLID:
        this.scatteringAlbedo = 0.1;
        this.absorptionCoeff = 0.95;
        this.scatteringCoeff = 0.05;
        this.emissionCoeff = 0.0;
        this.phaseG = 0.0;
        break;
      case VolumeType.FOG:
        this.scatteringAlbedo = 0.9;
        this.absorptionCoeff = 0.1;
        this.scatteringCoeff = 0.9;
        this.emissionCoeff = 0.0;
        this.phaseG = 0.0;
        break;
      case VolumeType.EMISSION:
        this.scatteringAlbedo = 0.2;
        this.absorptionCoeff = 0.3;
        this.scatteringCoeff = 0.1;
        this.emissionCoeff = 1.5;
        this.phaseG = 0.0;
        break;
    }
  }

  // ----------------------------------------------------------------
  // Voxel Sampling (world-space)
  // ----------------------------------------------------------------

  _worldToVoxel(px, py, pz) {
    const b = this.bounds;
    const r = this.grid.res;
    return {
      x: (px - b.min.x) / (b.max.x - b.min.x) * (r.x - 1),
      y: (py - b.min.y) / (b.max.y - b.min.y) * (r.y - 1),
      z: (pz - b.min.z) / (b.max.z - b.min.z) * (r.z - 1)
    };
  }

  _sampleDensity(px, py, pz) {
    const v = this._worldToVoxel(px, py, pz);
    if (v.x < 0 || v.x >= this.grid.res.x - 1 || v.y < 0 || v.y >= this.grid.res.y - 1 || v.z < 0 || v.z >= this.grid.res.z - 1) return 0;
    return this.grid.trilinear(v.x, v.y, v.z, this.grid.density);
  }

  _sampleTemperature(px, py, pz) {
    const v = this._worldToVoxel(px, py, pz);
    if (v.x < 0 || v.x >= this.grid.res.x - 1 || v.y < 0 || v.y >= this.grid.res.y - 1 || v.z < 0 || v.z >= this.grid.res.z - 1) return 0;
    return this.grid.trilinear(v.x, v.y, v.z, this.grid.temperature);
  }

  _sampleEmission(px, py, pz) {
    const v = this._worldToVoxel(px, py, pz);
    if (v.x < 0 || v.x >= this.grid.res.x - 1 || v.y < 0 || v.y >= this.grid.res.y - 1 || v.z < 0 || v.z >= this.grid.res.z - 1) return { r: 0, g: 0, b: 0 };
    const vx = this.grid.trilinear(v.x, v.y, v.z, this.grid.emissionR);
    const vy = this.grid.trilinear(v.x, v.y, v.z, this.grid.emissionG);
    const vz = this.grid.trilinear(v.x, v.y, v.z, this.grid.emissionB);
    return { r: vx, g: vy, b: vz };
  }

  _sampleColor(px, py, pz) {
    const v = this._worldToVoxel(px, py, pz);
    if (v.x < 0 || v.x >= this.grid.res.x - 1 || v.y < 0 || v.y >= this.grid.res.y - 1 || v.z < 0 || v.z >= this.grid.res.z - 1) return { r: 0, g: 0, b: 0 };
    const r = this.grid.trilinear(v.x, v.y, v.z, this.grid.colorR);
    const g = this.grid.trilinear(v.x, v.y, v.z, this.grid.colorG);
    const b = this.grid.trilinear(v.x, v.y, v.z, this.grid.colorB);
    return { r, g, b };
  }

  _sampleVelocity(px, py, pz) {
    const v = this._worldToVoxel(px, py, pz);
    if (v.x < 0 || v.x >= this.grid.res.x - 1 || v.y < 0 || v.y >= this.grid.res.y - 1 || v.z < 0 || v.z >= this.grid.res.z - 1) return { x: 0, y: 0, z: 0 };
    return this.grid.trilinearVec(v.x, v.y, v.z, this.grid.velocityX, this.grid.velocityY, this.grid.velocityZ);
  }

  _sampleSDF(px, py, pz) {
    const v = this._worldToVoxel(px, py, pz);
    if (v.x < 0 || v.x >= this.grid.res.x - 1 || v.y < 0 || v.y >= this.grid.res.y - 1 || v.z < 0 || v.z >= this.grid.res.z - 1) return INF;
    return this.grid.trilinear(v.x, v.y, v.z, this.grid.sdf);
  }

  _densityGradient(px, py, pz, h) {
    h = h || 0.01;
    const dx = (this._sampleDensity(px + h, py, pz) - this._sampleDensity(px - h, py, pz)) / (2 * h);
    const dy = (this._sampleDensity(px, py + h, pz) - this._sampleDensity(px, py - h, pz)) / (2 * h);
    const dz = (this._sampleDensity(px, py, pz + h) - this._sampleDensity(px, py, pz - h)) / (2 * h);
    return { x: dx, y: dy, z: dz };
  }

  _densityNormal(px, py, pz) {
    const g = this._densityGradient(px, py, pz);
    const len = Math.sqrt(g.x * g.x + g.y * g.y + g.z * g.z);
    if (len < 1e-10) return { x: 0, y: 1, z: 0 };
    return { x: g.x / len, y: g.y / len, z: g.z / len };
  }

  // ----------------------------------------------------------------
  // Shadow Ray (density accumulation to light)
  // ----------------------------------------------------------------

  _shadowTransmittance(px, py, pz) {
    const lx = this.lightDir.x;
    const ly = this.lightDir.y;
    const lz = this.lightDir.z;
    const b = this.bounds;
    let t = 0;
    const maxDist = 5.0;
    const steps = this.shadowSamples;
    const step = maxDist / steps;
    let density = 0;
    for (let i = 0; i < steps; i++) {
      t += step;
      const sx = px + lx * t;
      const sy = py + ly * t;
      const sz = pz + lz * t;
      if (sx < b.min.x || sx > b.max.x || sy < b.min.y || sy > b.max.y || sz < b.min.z || sz > b.max.z) break;
      density += this._sampleDensity(sx, sy, sz) * step;
    }
    return Math.exp(-this.absorptionCoeff * density);
  }

  // ----------------------------------------------------------------
  // Ambient Occlusion
  // ----------------------------------------------------------------

  _ambientOcclusion(px, py, pz) {
    const dirs = [
      [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1],
      [0.707, 0.707, 0], [-0.707, 0.707, 0], [0.707, -0.707, 0], [-0.707, -0.707, 0]
    ];
    let occlusion = 0;
    const r = this.aoRadius;
    const steps = 3;
    for (const d of dirs) {
      let dsum = 0;
      for (let s = 1; s <= steps; s++) {
        const t = (s / steps) * r;
        dsum += this._sampleDensity(px + d[0] * t, py + d[1] * t, pz + d[2] * t) * (1 / steps);
      }
      occlusion += Math.min(1, dsum * this.absorptionCoeff * r);
    }
    return occlusion / dirs.length;
  }

  // ----------------------------------------------------------------
  // Single Scattering
  // ----------------------------------------------------------------

  _singleScatter(px, py, pz, viewDir) {
    const density = this._sampleDensity(px, py, pz);
    if (density < this.emptyThreshold) return { r: 0, g: 0, b: 0 };
    const cosTheta = -(viewDir.x * this.lightDir.x + viewDir.y * this.lightDir.y + viewDir.z * this.lightDir.z);
    const phase = henyeyGreenstein(cosTheta, this.phaseG);
    const shadow = this._shadowTransmittance(px, py, pz);
    const ao = 1 - this._ambientOcclusion(px, py, pz);
    const light = {
      r: this.lightColor.x * this.lightIntensity * shadow * phase * ao,
      g: this.lightColor.y * this.lightIntensity * shadow * phase * ao,
      b: this.lightColor.z * this.lightIntensity * shadow * phase * ao
    };
    const ambient = {
      r: this.ambientLight.x * ao,
      g: this.ambientLight.y * ao,
      b: this.ambientLight.z * ao
    };
    return {
      r: (light.r + ambient.r) * this.scatteringAlbedo * density,
      g: (light.g + ambient.g) * this.scatteringAlbedo * density,
      b: (light.b + ambient.b) * this.scatteringAlbedo * density
    };
  }

  // ----------------------------------------------------------------
  // Multi-Scattering (Random-Walk Diffusion, 2-Bounce)
  // ----------------------------------------------------------------

  _multiScatter(px, py, pz, viewDir) {
    const density = this._sampleDensity(px, py, pz);
    if (density < this.emptyThreshold) return { r: 0, g: 0, b: 0 };
    const scatter = this._singleScatter(px, py, pz, viewDir);
    const rng = { s: (px * 73856093 + py * 19349663 + pz * 83492791) | 0 };
    rng.next = function() {
      this.s = (this.s * 1664525 + 1013904223) | 0;
      return (this.s >>> 0) / 4294967296;
    };
    let bounceR = 0, bounceG = 0, bounceB = 0;
    for (let b = 0; b < 2; b++) {
      const theta = rng.next() * 2 * PI;
      const phi = Math.acos(2 * rng.next() - 1);
      const dir = { x: Math.sin(phi) * Math.cos(theta), y: Math.sin(phi) * Math.sin(theta), z: Math.cos(phi) };
      const dist = -Math.log(1 - rng.next() + 1e-10) / (this.absorptionCoeff + this.scatteringCoeff + 1e-10);
      const bx = px + dir.x * dist;
      const by = py + dir.y * dist;
      const bz = pz + dir.z * dist;
      const bounceDensity = this._sampleDensity(bx, by, bz);
      if (bounceDensity > this.emptyThreshold) {
        const cosTheta = -(viewDir.x * dir.x + viewDir.y * dir.y + viewDir.z * dir.z);
        const phase = henyeyGreenstein(cosTheta, this.phaseG);
        const shadow = this._shadowTransmittance(bx, by, bz);
        const term = bounceDensity * phase * shadow * this.scatteringAlbedo;
        bounceR += term * this.lightColor.x;
        bounceG += term * this.lightColor.y;
        bounceB += term * this.lightColor.z;
      }
    }
    const mult = (2 - 1) / (2 + 1);
    return {
      r: scatter.r + bounceR * mult * 0.5,
      g: scatter.g + bounceG * mult * 0.5,
      b: scatter.b + bounceB * mult * 0.5
    };
  }

  // ----------------------------------------------------------------
  // Volume Shading (Blinn-Phong on Density Gradient)
  // ----------------------------------------------------------------

  _volumeShading(px, py, pz, viewDir) {
    const n = this._densityNormal(px, py, pz);
    const l = this.lightDir;
    const v = viewDir;
    const ndotl = Math.max(0, -(n.x * l.x + n.y * l.y + n.z * l.z));
    const ndotv = Math.max(0, -(n.x * v.x + n.y * v.y + n.z * v.z));
    const hx = -(l.x + v.x);
    const hy = -(l.y + v.y);
    const hz = -(l.z + v.z);
    const hl = Math.sqrt(hx * hx + hy * hy + hz * hz);
    const ndoth = hl > 1e-10 ? Math.max(0, (n.x * hx + n.y * hy + n.z * hz) / hl) : 0;
    const diffuse = ndotl;
    const specular = Math.pow(ndoth, 32);
    const density = this._sampleDensity(px, py, pz);
    return {
      diffuse: diffuse * density,
      specular: specular * density
    };
  }

  // ----------------------------------------------------------------
  // Full RTE Approximation (Emission + Absorption + Scattering)
  // ----------------------------------------------------------------

  _rteContribution(px, py, pz, viewDir) {
    const density = this._sampleDensity(px, py, pz);
    if (density < this.emptyThreshold) return { r: 0, g: 0, b: 0, alpha: 0 };
    const color = this._sampleColor(px, py, pz);
    const temp = this._sampleTemperature(px, py, pz);
    const emit = this._sampleEmission(px, py, pz);
    const bb = blackBodyEmission(5000 + temp * 5000);
    let colR = 0, colG = 0, colB = 0;
    const tf1 = this.transferFn.sample1D(density);
    const tf2 = this.transferFn.sample2D(density, temp);
    const finalR = color.r * 0.3 + tf1.r * 0.3 + tf2.r * 0.4;
    const finalG = color.g * 0.3 + tf1.g * 0.3 + tf2.g * 0.4;
    const finalB = color.b * 0.3 + tf1.b * 0.3 + tf2.b * 0.4;
    const shading = this._volumeShading(px, py, pz, viewDir);
    const scatter = this._multiScatter(px, py, pz, viewDir);
    const alpha = tf1.a * density;
    colR += finalR * shading.diffuse * 0.5;
    colG += finalG * shading.diffuse * 0.5;
    colB += finalB * shading.diffuse * 0.5;
    colR += shading.specular * 0.3;
    colG += shading.specular * 0.3;
    colB += shading.specular * 0.3;
    colR += scatter.r * 0.7;
    colG += scatter.g * 0.7;
    colB += scatter.b * 0.7;
    colR += emit.r * this.emissionCoeff;
    colG += emit.g * this.emissionCoeff;
    colB += emit.b * this.emissionCoeff;
    colR += bb.r * this.emissionCoeff * 0.5 * temp;
    colG += bb.g * this.emissionCoeff * 0.5 * temp;
    colB += bb.b * this.emissionCoeff * 0.5 * temp;
    return { r: colR, g: colG, b: colB, a: alpha };
  }

  // ----------------------------------------------------------------
  // Ray Marching (Front-to-Back)
  // ----------------------------------------------------------------

  _rayBoxIntersect(ox, oy, oz, dx, dy, dz) {
    const b = this.bounds;
    const invDx = 1 / (Math.abs(dx) < 1e-10 ? 1e-10 : dx);
    const invDy = 1 / (Math.abs(dy) < 1e-10 ? 1e-10 : dy);
    const invDz = 1 / (Math.abs(dz) < 1e-10 ? 1e-10 : dz);
    const t1 = (b.min.x - ox) * invDx;
    const t2 = (b.max.x - ox) * invDx;
    const t3 = (b.min.y - oy) * invDy;
    const t4 = (b.max.y - oy) * invDy;
    const t5 = (b.min.z - oz) * invDz;
    const t6 = (b.max.z - oz) * invDz;
    const tmin = Math.max(Math.max(Math.min(t1, t2), Math.min(t3, t4)), Math.min(t5, t6));
    const tmax = Math.min(Math.min(Math.max(t1, t2), Math.max(t3, t4)), Math.max(t5, t6));
    if (tmax < 0 || tmin > tmax) return null;
    return { near: Math.max(0, tmin), far: tmax };
  }

  _emptySpaceSkip(px, py, pz) {
    const density = this._sampleDensity(px, py, pz);
    if (density < this.emptyThreshold) {
      const step = this.maxStep;
      const dx = this.lightDir.x * step;
      const dy = this.lightDir.y * step;
      const dz = this.lightDir.z * step;
      return { skipped: true, step: step };
    }
    return { skipped: false, step: this.stepSize * (1 + density * 0.5) };
  }

  rayMarch(ox, oy, oz, dx, dy, dz) {
    const hit = this._rayBoxIntersect(ox, oy, oz, dx, dy, dz);
    if (!hit) return { r: 0, g: 0, b: 0, alpha: 0, depth: INF };
    let t = hit.near;
    const far = hit.far;
    let accR = 0, accG = 0, accB = 0;
    let alpha = 0;
    const viewDir = { x: -dx, y: -dy, z: -dz };
    let depth = INF;
    while (t < far && alpha < this.earlyAlpha) {
      const px = ox + dx * t;
      const py = oy + dy * t;
      const pz = oz + dz * t;
      const skip = this._emptySpaceSkip(px, py, pz);
      if (skip.skipped) {
        t += skip.step;
        continue;
      }
      const s = this._rteContribution(px, py, pz, viewDir);
      if (s.a > 0) {
        const integ = Math.exp(-this.absorptionCoeff * s.a * skip.step);
        const trans = 1 - integ;
        accR += s.r * trans * (1 - alpha);
        accG += s.g * trans * (1 - alpha);
        accB += s.b * trans * (1 - alpha);
        alpha += s.a * skip.step * (1 - alpha);
        if (alpha > 0.01 && depth === INF) depth = t;
      }
      t += skip.step;
    }
    return { r: accR, g: accG, b: accB, alpha: Math.min(1, alpha), depth };
  }

  // ----------------------------------------------------------------
  // SDF Ray Marching (Level Set)
  // ----------------------------------------------------------------

  rayMarchSDF(ox, oy, oz, dx, dy, dz) {
    const hit = this._rayBoxIntersect(ox, oy, oz, dx, dy, dz);
    if (!hit) return 0;
    let t = hit.near;
    const far = hit.far;
    let totalStep = 0;
    while (t < far) {
      const px = ox + dx * t;
      const py = oy + dy * t;
      const pz = oz + dz * t;
      const d = this._sampleSDF(px, py, pz);
      if (d < 0.001) return t;
      const step = Math.max(this.minStep, Math.min(d, this.maxStep));
      t += step;
      totalStep++;
      if (totalStep > 500) break;
    }
    return INF;
  }

  // ----------------------------------------------------------------
  // Semi-Lagrangian Advection
  // ----------------------------------------------------------------

  advect(field, dt) {
    const res = this.grid.res;
    const src = new Float32Array(field);
    for (let ix = 0; ix < res.x; ix++) {
      for (let iy = 0; iy < res.y; iy++) {
        for (let iz = 0; iz < res.z; iz++) {
          const px = this.bounds.min.x + (ix / (res.x - 1)) * (this.bounds.max.x - this.bounds.min.x);
          const py = this.bounds.min.y + (iy / (res.y - 1)) * (this.bounds.max.y - this.bounds.min.y);
          const pz = this.bounds.min.z + (iz / (res.z - 1)) * (this.bounds.max.z - this.bounds.min.z);
          const vel = this._sampleVelocity(px, py, pz);
          const bx = px - vel.x * dt;
          const by = py - vel.y * dt;
          const bz = pz - vel.z * dt;
          const bv = this._worldToVoxel(bx, by, bz);
          if (bv.x >= 0 && bv.x < res.x - 1 && bv.y >= 0 && bv.y < res.y - 1 && bv.z >= 0 && bv.z < res.z - 1) {
            field[this.grid._idx(ix, iy, iz)] = this.grid.trilinear(bv.x, bv.y, bv.z, src);
          }
        }
      }
    }
  }

  advectDensity() {
    this.advect(this.grid.density, this.dt);
  }

  advectTemperature() {
    this.advect(this.grid.temperature, this.dt);
  }

  advectVelocity() {
    const res = this.grid.res;
    const vxSrc = new Float32Array(this.grid.velocityX);
    const vySrc = new Float32Array(this.grid.velocityY);
    const vzSrc = new Float32Array(this.grid.velocityZ);
    for (let ix = 0; ix < res.x; ix++) {
      for (let iy = 0; iy < res.y; iy++) {
        for (let iz = 0; iz < res.z; iz++) {
          const px = this.bounds.min.x + (ix / (res.x - 1)) * (this.bounds.max.x - this.bounds.min.x);
          const py = this.bounds.min.y + (iy / (res.y - 1)) * (this.bounds.max.y - this.bounds.min.y);
          const pz = this.bounds.min.z + (iz / (res.z - 1)) * (this.bounds.max.z - this.bounds.min.z);
          const vel = this._sampleVelocity(px, py, pz);
          const bx = px - vel.x * this.dt;
          const by = py - vel.y * this.dt;
          const bz = pz - vel.z * this.dt;
          const bv = this._worldToVoxel(bx, by, bz);
          if (bv.x >= 0 && bv.x < res.x - 1 && bv.y >= 0 && bv.y < res.y - 1 && bv.z >= 0 && bv.z < res.z - 1) {
            this.grid.velocityX[this.grid._idx(ix, iy, iz)] = this.grid.trilinear(bv.x, bv.y, bv.z, vxSrc);
            this.grid.velocityY[this.grid._idx(ix, iy, iz)] = this.grid.trilinear(bv.x, bv.y, bv.z, vySrc);
            this.grid.velocityZ[this.grid._idx(ix, iy, iz)] = this.grid.trilinear(bv.x, bv.y, bv.z, vzSrc);
          }
        }
      }
    }
  }

  // ----------------------------------------------------------------
  // Divergence-Free Projection (Pressure Solve Poisson)
  // ----------------------------------------------------------------

  divergenceFree() {
    const res = this.grid.res;
    const nx = res.x, ny = res.y, nz = res.z;
    const pressure = new Float32Array(nx * ny * nz);
    const rhs = new Float32Array(nx * ny * nz);
    for (let ix = 1; ix < nx - 1; ix++) {
      for (let iy = 1; iy < ny - 1; iy++) {
        for (let iz = 1; iz < nz - 1; iz++) {
          const idx = (ix * ny + iy) * nz + iz;
          const dx = this.grid.velocityX[(ix + 1) * ny * nz + iy * nz + iz] - this.grid.velocityX[(ix - 1) * ny * nz + iy * nz + iz];
          const dy = this.grid.velocityY[ix * ny * nz + (iy + 1) * nz + iz] - this.grid.velocityY[ix * ny * nz + (iy - 1) * nz + iz];
          const dz = this.grid.velocityZ[ix * ny * nz + iy * nz + (iz + 1)] - this.grid.velocityZ[ix * ny * nz + iy * nz + (iz - 1)];
          rhs[idx] = -(dx + dy + dz) / (2 * Math.min(nx, ny, nz));
        }
      }
    }
    for (let iter = 0; iter < 40; iter++) {
      let maxResidual = 0;
      for (let ix = 1; ix < nx - 1; ix++) {
        for (let iy = 1; iy < ny - 1; iy++) {
          for (let iz = 1; iz < nz - 1; iz++) {
            const idx = (ix * ny + iy) * nz + iz;
            const px = pressure[(ix - 1) * ny * nz + iy * nz + iz];
            const py = pressure[(ix + 1) * ny * nz + iy * nz + iz];
            const pz = pressure[ix * ny * nz + (iy - 1) * nz + iz];
            const pw = pressure[ix * ny * nz + (iy + 1) * nz + iz];
            const pu = pressure[ix * ny * nz + iy * nz + (iz - 1)];
            const pv = pressure[ix * ny * nz + iy * nz + (iz + 1)];
            const pNew = (px + py + pz + pw + pu + pv - rhs[idx]) / 6;
            const residual = Math.abs(pNew - pressure[idx]);
            if (residual > maxResidual) maxResidual = residual;
            pressure[idx] = pNew;
          }
        }
      }
      if (maxResidual < 1e-4) break;
    }
    for (let ix = 1; ix < nx - 1; ix++) {
      for (let iy = 1; iy < ny - 1; iy++) {
        for (let iz = 1; iz < nz - 1; iz++) {
          const idx = (ix * ny + iy) * nz + iz;
          const gradPx = (pressure[(ix + 1) * ny * nz + iy * nz + iz] - pressure[(ix - 1) * ny * nz + iy * nz + iz]) * 0.5;
          const gradPy = (pressure[ix * ny * nz + (iy + 1) * nz + iz] - pressure[ix * ny * nz + (iy - 1) * nz + iz]) * 0.5;
          const gradPz = (pressure[ix * ny * nz + iy * nz + (iz + 1)] - pressure[ix * ny * nz + iy * nz + (iz - 1)]) * 0.5;
          this.grid.velocityX[idx] -= gradPx;
          this.grid.velocityY[idx] -= gradPy;
          this.grid.velocityZ[idx] -= gradPz;
        }
      }
    }
  }

  // ----------------------------------------------------------------
  // Buoyancy (Boussinesq Approximation)
  // ----------------------------------------------------------------

  applyBuoyancy() {
    const res = this.grid.res;
    const gx = this.gravity.x;
    const gy = this.gravity.y;
    const gz = this.gravity.z;
    const strength = this.buoyancyStrength;
    const ambient = this.buoyancyAmbientTemp;
    for (let ix = 0; ix < res.x; ix++) {
      for (let iy = 0; iy < res.y; iy++) {
        for (let iz = 0; iz < res.z; iz++) {
          const idx = (ix * res.y + iy) * res.z + iz;
          const temp = this.grid.temperature[idx];
          const density = this.grid.density[idx];
          if (density < this.emptyThreshold) continue;
          const buoyancy = (temp - ambient) * strength * density;
          const smokeFactor = density * 0.5;
          this.grid.velocityX[idx] += -gx * buoyancy * smokeFactor * this.dt;
          this.grid.velocityY[idx] += -gy * buoyancy * smokeFactor * this.dt;
          this.grid.velocityZ[idx] += -gz * buoyancy * smokeFactor * this.dt;
        }
      }
    }
  }

  // ----------------------------------------------------------------
  // Vorticity Confinement
  // ----------------------------------------------------------------

  applyVorticityConfinement() {
    const res = this.grid.res;
    const nx = res.x, ny = res.y, nz = res.z;
    const wx = new Float32Array(nx * ny * nz);
    const wy = new Float32Array(nx * ny * nz);
    const wz = new Float32Array(nx * ny * nz);
    for (let ix = 1; ix < nx - 1; ix++) {
      for (let iy = 1; iy < ny - 1; iy++) {
        for (let iz = 1; iz < nz - 1; iz++) {
          const idx = (ix * ny + iy) * nz + iz;
          const dx_vy = this.grid.velocityY[(ix + 1) * ny * nz + iy * nz + iz] - this.grid.velocityY[(ix - 1) * ny * nz + iy * nz + iz];
          const dy_vx = this.grid.velocityX[ix * ny * nz + (iy + 1) * nz + iz] - this.grid.velocityX[ix * ny * nz + (iy - 1) * nz + iz];
          const dy_vz = this.grid.velocityZ[ix * ny * nz + (iy + 1) * nz + iz] - this.grid.velocityZ[ix * ny * nz + (iy - 1) * nz + iz];
          const dz_vy = this.grid.velocityY[ix * ny * nz + iy * nz + (iz + 1)] - this.grid.velocityY[ix * ny * nz + iy * nz + (iz - 1)];
          const dz_vx = this.grid.velocityX[ix * ny * nz + iy * nz + (iz + 1)] - this.grid.velocityX[ix * ny * nz + iy * nz + (iz - 1)];
          const dx_vz = this.grid.velocityZ[(ix + 1) * ny * nz + iy * nz + iz] - this.grid.velocityZ[(ix - 1) * ny * nz + iy * nz + iz];
          wx[idx] = (dy_vz - dz_vy) * 0.5;
          wy[idx] = (dz_vx - dx_vz) * 0.5;
          wz[idx] = (dx_vy - dy_vx) * 0.5;
        }
      }
    }
    for (let ix = 2; ix < nx - 2; ix++) {
      for (let iy = 2; iy < ny - 2; iy++) {
        for (let iz = 2; iz < nz - 2; iz++) {
          const idx = (ix * ny + iy) * nz + iz;
          const gwxx = wx[(ix + 1) * ny * nz + iy * nz + iz] - wx[(ix - 1) * ny * nz + iy * nz + iz];
          const gwyy = wy[ix * ny * nz + (iy + 1) * nz + iz] - wy[ix * ny * nz + (iy - 1) * nz + iz];
          const gwzz = wz[ix * ny * nz + iy * nz + (iz + 1)] - wz[ix * ny * nz + iy * nz + (iz - 1)];
          const gwx = wx[(ix + 1) * ny * nz + iy * nz + iz] - wx[(ix - 1) * ny * nz + iy * nz + iz];
          const gwy = wy[ix * ny * nz + (iy + 1) * nz + iz] - wy[ix * ny * nz + (iy - 1) * nz + iz];
          const gwz = wz[ix * ny * nz + iy * nz + (iz + 1)] - wz[ix * ny * nz + iy * nz + (iz - 1)];
          const nLen = Math.sqrt(gwx * gwx + gwy * gwy + gwz * gwz);
          if (nLen < 1e-10) continue;
          const nxDir = gwx / nLen, nyDir = gwy / nLen, nzDir = gwz / nLen;
          const crossX = nyDir * wz[idx] - nzDir * wy[idx];
          const crossY = nzDir * wx[idx] - nxDir * wz[idx];
          const crossZ = nxDir * wy[idx] - nyDir * wx[idx];
          const eps = this.vorticityStrength * this.dt;
          this.grid.velocityX[idx] += crossX * eps;
          this.grid.velocityY[idx] += crossY * eps;
          this.grid.velocityZ[idx] += crossZ * eps;
        }
      }
    }
  }

  // ----------------------------------------------------------------
  // Combustion (Arrhenius 1-Step Model)
  // ----------------------------------------------------------------

  applyCombustion() {
    const res = this.grid.res;
    const preExp = 10.0;
    const activationE = 2.0;
    for (let ix = 0; ix < res.x; ix++) {
      for (let iy = 0; iy < res.y; iy++) {
        for (let iz = 0; iz < res.z; iz++) {
          const idx = (ix * res.y + iy) * res.z + iz;
          const fuel = this.grid.fuel[idx];
          const oxidant = this.grid.oxidant[idx];
          if (fuel < this.emptyThreshold || oxidant < this.emptyThreshold) continue;
          const temp = this.grid.temperature[idx];
          if (temp < this.combustionIgnitionTemp) continue;
          const rate = preExp * Math.exp(-activationE / (temp + 0.1)) * Math.min(fuel, oxidant);
          const fuelConsumed = Math.min(fuel, rate * this.combustionFuelRate * this.dt);
          const oxConsumed = Math.min(oxidant, fuelConsumed * this.combustionOxidantRate);
          this.grid.fuel[idx] -= fuelConsumed;
          this.grid.oxidant[idx] -= oxConsumed;
          this.grid.temperature[idx] += fuelConsumed * this.combustionTemp * this.dt;
          this.grid.soot[idx] += fuelConsumed * this.combustionSoot * this.dt;
          this.grid.emissionR[idx] += fuelConsumed * this.combustionSoot * 0.8;
          this.grid.emissionG[idx] += fuelConsumed * this.combustionSoot * 0.4;
          this.grid.emissionB[idx] += fuelConsumed * this.combustionSoot * 0.1;
          this.grid.density[idx] += fuelConsumed * 0.3;
        }
      }
    }
  }

  // ----------------------------------------------------------------
  // Step Simulation
  // ----------------------------------------------------------------

  stepSimulation() {
    this.applyBuoyancy();
    this.applyVorticityConfinement();
    this.advectVelocity();
    this.divergenceFree();
    this.advectDensity();
    this.advectTemperature();
    this.applyCombustion();
    this.time += this.dt;
    this.vdb.compress();
  }

  // ----------------------------------------------------------------
  // Fill with Procedural Data
  // ----------------------------------------------------------------

  fillNoise(seed) {
    const res = this.grid.res;
    const rng = { s: seed | 0 };
    rng.next = function() {
      this.s = (this.s * 1664525 + 1013904223) | 0;
      return (this.s >>> 0) / 4294967296;
    };
    const p = new Uint8Array(512);
    const perm = new Uint8Array(256);
    for (let i = 0; i < 256; i++) perm[i] = i;
    for (let i = 255; i > 0; i--) { const j = Math.floor(rng.next() * (i + 1)); [perm[i], perm[j]] = [perm[j], perm[i]]; }
    for (let i = 0; i < 512; i++) p[i] = perm[i & 255];
    const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
    const lerp = (a, b, t) => a + t * (b - a);
    const grad = (h, x, y, z) => {
      const v = h & 15, u = v < 8 ? x : y, w = v < 4 ? y : (v === 12 || v === 14 ? x : z);
      return ((v & 1) ? -u : u) + ((v & 2) ? -w : w);
    };
    const noise3 = (x, y, z) => {
      const X = Math.floor(x) & 255, Y = Math.floor(y) & 255, Z = Math.floor(z) & 255;
      x -= Math.floor(x); y -= Math.floor(y); z -= Math.floor(z);
      const u = fade(x), v = fade(y), w = fade(z);
      const A = p[X] + Y, AA = p[A] + Z, AB = p[A + 1] + Z;
      const B = p[X + 1] + Y, BA = p[B] + Z, BB = p[B + 1] + Z;
      return lerp(
        lerp(lerp(grad(p[AA], x, y, z), grad(p[BA], x - 1, y, z), u),
             lerp(grad(p[AB], x, y - 1, z), grad(p[BB], x - 1, y - 1, z), u), v),
        lerp(lerp(grad(p[AA + 1], x, y, z - 1), grad(p[BA + 1], x - 1, y, z - 1), u),
             lerp(grad(p[AB + 1], x, y - 1, z - 1), grad(p[BB + 1], x - 1, y - 1, z - 1), u), v), w);
    };
    const fbm = (x, y, z, octaves) => {
      let v = 0, a = 1, f = 1, m = 0;
      for (let i = 0; i < (octaves || 5); i++) { v += a * noise3(x * f, y * f, z * f); m += a; a *= 0.5; f *= 2; }
      return v / m;
    };
    for (let ix = 0; ix < res.x; ix++) {
      for (let iy = 0; iy < res.y; iy++) {
        for (let iz = 0; iz < res.z; iz++) {
          const nx = ix / res.x, ny = iy / res.y, nz = iz / res.z;
          const dens = fbm(nx * 3 + 0.5, ny * 3 + 0.5, nz * 3 + 0.5, 4) * 0.5 + 0.5;
          const dist = Math.sqrt((nx - 0.5) ** 2 + (ny - 0.5) ** 2 + (nz - 0.5) ** 2);
          const mask = Math.max(0, 1 - dist * 2);
          const idx = (ix * res.y + iy) * res.z + iz;
          this.grid.density[idx] = dens * mask * 0.8;
          this.grid.temperature[idx] = fbm(nx * 4 + 1, ny * 4 + 1, nz * 4 + 1, 3) * 0.5 + 0.5;
          this.grid.velocityX[idx] = (rng.next() - 0.5) * 0.02;
          this.grid.velocityY[idx] = (rng.next() - 0.5) * 0.02;
          this.grid.velocityZ[idx] = (rng.next() - 0.5) * 0.02;
          this.grid.soot[idx] = this.grid.density[idx] * 0.3;
          this.grid.fuel[idx] = Math.max(0, 1 - dist * 1.5) * 0.5;
          this.grid.oxidant[idx] = 0.3;
        }
      }
    }
  }

  // ----------------------------------------------------------------
  // SDF-Based Level Set Initialization
  // ----------------------------------------------------------------

  initFromSDF(sdfFunc) {
    const res = this.grid.res;
    for (let ix = 0; ix < res.x; ix++) {
      for (let iy = 0; iy < res.y; iy++) {
        for (let iz = 0; iz < res.z; iz++) {
          const px = this.bounds.min.x + (ix / (res.x - 1)) * (this.bounds.max.x - this.bounds.min.x);
          const py = this.bounds.min.y + (iy / (res.y - 1)) * (this.bounds.max.y - this.bounds.min.y);
          const pz = this.bounds.min.z + (iz / (res.z - 1)) * (this.bounds.max.z - this.bounds.min.z);
          const p = new Vec3(px, py, pz);
          const d = sdfFunc(p);
          const idx = (ix * res.y + iy) * res.z + iz;
          this.grid.sdf[idx] = d;
          if (d < 0) {
            this.grid.density[idx] = Math.min(1, -d * 0.5);
            this.grid.colorR[idx] = 0.8;
            this.grid.colorG[idx] = 0.8;
            this.grid.colorB[idx] = 0.85;
          }
        }
      }
    }
    this.levelSet.initFromSDF(sdfFunc, this.bounds);
  }

  // ----------------------------------------------------------------
  // VDB Population
  // ----------------------------------------------------------------

  populateVDB() {
    const res = this.grid.res;
    for (let ix = 0; ix < res.x; ix++) {
      for (let iy = 0; iy < res.y; iy++) {
        for (let iz = 0; iz < res.z; iz++) {
          const idx = (ix * res.y + iy) * res.z + iz;
          if (this.grid.density[idx] > this.emptyThreshold) {
            this.vdb.setVoxel(ix, iy, iz,
              this.grid.density[idx],
              this.grid.temperature[idx],
              this.grid.colorR[idx],
              this.grid.colorG[idx],
              this.grid.colorB[idx]);
          }
        }
      }
    }
    this.vdb.compress();
  }

  // ----------------------------------------------------------------
  // Render Main Entry Point
  // ----------------------------------------------------------------

  render(camera, width, height) {
    const image = new Float32Array(width * height * 4);
    const depthBuffer = new Float32Array(width * height);
    const fov = camera.fov || 60;
    const aspect = width / height;
    const tanFov = Math.tan((fov * PI) / 360);
    const camPos = camera.position || new Vec3(0, 0, -3);
    const camTarget = camera.target || new Vec3(0, 0, 0);
    const camUp = camera.up || Vec3.UP;
    const fwd = new Vec3().copy(camTarget).sub(camPos).normalize();
    const right = new Vec3().copy(fwd).cross(camUp).normalize();
    const up = new Vec3().copy(right).cross(fwd).normalize();
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const px = (2 * (x + 0.5) / width - 1) * tanFov * aspect;
        const py = (1 - 2 * (y + 0.5) / height) * tanFov;
        const pz = -1;
        const rd = new Vec3(
          right.x * px + up.x * py + fwd.x * pz,
          right.y * px + up.y * py + fwd.y * pz,
          right.z * px + up.z * py + fwd.z * pz
        ).normalize();
        const result = this.rayMarch(camPos.x, camPos.y, camPos.z, rd.x, rd.y, rd.z);
        const idx = (y * width + x) * 4;
        image[idx] = Math.max(0, Math.min(1, result.r));
        image[idx + 1] = Math.max(0, Math.min(1, result.g));
        image[idx + 2] = Math.max(0, Math.min(1, result.b));
        image[idx + 3] = Math.min(1, result.alpha);
        depthBuffer[y * width + x] = result.depth;
      }
    }
    return { image, depth: depthBuffer, width, height };
  }

  // ----------------------------------------------------------------
  // Render Density Buffer (for compositing/debug)
  // ----------------------------------------------------------------

  renderDensityBuffer(camera, width, height) {
    const buffer = new Float32Array(width * height);
    const fov = camera.fov || 60;
    const aspect = width / height;
    const tanFov = Math.tan((fov * PI) / 360);
    const camPos = camera.position || new Vec3(0, 0, -3);
    const camTarget = camera.target || new Vec3(0, 0, 0);
    const camUp = camera.up || Vec3.UP;
    const fwd = new Vec3().copy(camTarget).sub(camPos).normalize();
    const right = new Vec3().copy(fwd).cross(camUp).normalize();
    const up = new Vec3().copy(right).cross(fwd).normalize();
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const px = (2 * (x + 0.5) / width - 1) * tanFov * aspect;
        const py = (1 - 2 * (y + 0.5) / height) * tanFov;
        const pz = -1;
        const rd = new Vec3(
          right.x * px + up.x * py + fwd.x * pz,
          right.y * px + up.y * py + fwd.y * pz,
          right.z * px + up.z * py + fwd.z * pz
        ).normalize();
        let totalDensity = 0;
        const hit = this._rayBoxIntersect(camPos.x, camPos.y, camPos.z, rd.x, rd.y, rd.z);
        if (hit) {
          let t = hit.near;
          const far = hit.far;
          while (t < far) {
            const px2 = camPos.x + rd.x * t;
            const py2 = camPos.y + rd.y * t;
            const pz2 = camPos.z + rd.z * t;
            totalDensity += this._sampleDensity(px2, py2, pz2) * this.stepSize;
            t += this.stepSize;
          }
        }
        buffer[y * width + x] = Math.min(1, totalDensity);
      }
    }
    return { density: buffer, width, height };
  }

  // ----------------------------------------------------------------
  // Serialization Helpers
  // ----------------------------------------------------------------

  toJSON() {
    const res = this.grid.res;
    const data = {
      type: this.type,
      bounds: {
        min: [this.bounds.min.x, this.bounds.min.y, this.bounds.min.z],
        max: [this.bounds.max.x, this.bounds.max.y, this.bounds.max.z]
      },
      res: [res.x, res.y, res.z],
      density: Array.from(this.grid.density),
      temperature: Array.from(this.grid.temperature),
      colorR: Array.from(this.grid.colorR),
      colorG: Array.from(this.grid.colorG),
      colorB: Array.from(this.grid.colorB),
      emissionR: Array.from(this.grid.emissionR),
      emissionG: Array.from(this.grid.emissionG),
      emissionB: Array.from(this.grid.emissionB),
      velocityX: Array.from(this.grid.velocityX),
      velocityY: Array.from(this.grid.velocityY),
      velocityZ: Array.from(this.grid.velocityZ),
      soot: Array.from(this.grid.soot),
      fuel: Array.from(this.grid.fuel),
      oxidant: Array.from(this.grid.oxidant),
      sdf: Array.from(this.grid.sdf),
      phaseG: this.phaseG,
      scatteringAlbedo: this.scatteringAlbedo,
      absorptionCoeff: this.absorptionCoeff,
      scatteringCoeff: this.scatteringCoeff,
      emissionCoeff: this.emissionCoeff
    };
    return data;
  }

  static fromJSON(data) {
    const vol = new VENGIANCE_Volume(data.res[0], data.res[1], data.res[2]);
    vol.type = data.type || VolumeType.DENSITY_CLOUD;
    vol.bounds = {
      min: new Vec3(data.bounds.min[0], data.bounds.min[1], data.bounds.min[2]),
      max: new Vec3(data.bounds.max[0], data.bounds.max[1], data.bounds.max[2])
    };
    const fields = ['density', 'temperature', 'colorR', 'colorG', 'colorB',
      'emissionR', 'emissionG', 'emissionB', 'velocityX', 'velocityY', 'velocityZ',
      'soot', 'fuel', 'oxidant', 'sdf'];
    for (const f of fields) {
      if (data[f]) {
        vol.grid[f] = new Float32Array(data[f]);
      }
    }
    if (data.phaseG !== undefined) vol.phaseG = data.phaseG;
    if (data.scatteringAlbedo !== undefined) vol.scatteringAlbedo = data.scatteringAlbedo;
    if (data.absorptionCoeff !== undefined) vol.absorptionCoeff = data.absorptionCoeff;
    if (data.scatteringCoeff !== undefined) vol.scatteringCoeff = data.scatteringCoeff;
    if (data.emissionCoeff !== undefined) vol.emissionCoeff = data.emissionCoeff;
    return vol;
  }
}

// ────────────────────────────────────────────────────────────────────────────
// Exports
// ────────────────────────────────────────────────────────────────────────────

export { VolumeType, TransferFunction, ControlPoint, VoxelGrid, VDBGrid, VDBTile, VDBBranch, LevelSet, blackBodyEmission, henyeyGreenstein };
