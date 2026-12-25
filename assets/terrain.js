// ============================================================================
// VENGIANCE Reality Generation Engine — Terrain System
// ============================================================================
// ESM module. Depends on core/math.js (Vec3, Noise, Random).
// Pure JavaScript, zero external dependencies.
// ============================================================================

import { Vec3, Noise, Random } from '../core/math.js';

// ────────────────────────────────────────────────────────────────────────────
// HeightmapUtils — Static heightmap processing utilities
// ────────────────────────────────────────────────────────────────────────────

class HeightmapUtils {
  static normalize(h, min = null, max = null) {
    const n = h.length;
    const out = new Float32Array(n);
    if (min === null || max === null) {
      let mn = Infinity;
      let mx = -Infinity;
      for (let i = 0; i < n; i++) {
        if (h[i] < mn) mn = h[i];
        if (h[i] > mx) mx = h[i];
      }
      min = mn; max = mx;
    }
    const range = max - min;
    if (range < 1e-30) return out;
    const inv = 1 / range;
    for (let i = 0; i < n; i++) {
      out[i] = (h[i] - min) * inv;
    }
    return out;
  }

  static smooth(h, radius) {
    const w = Math.sqrt(h.length) | 0;
    const d = h.length / w | 0;
    const out = new Float32Array(h.length);
    const r = Math.max(1, radius | 0);
    const r2 = r * r;
    for (let y = 0; y < d; y++) {
      for (let x = 0; x < w; x++) {
        let sum = 0;
        let count = 0;
        for (let dy = -r; dy <= r; dy++) {
          for (let dx = -r; dx <= r; dx++) {
            if (dx * dx + dy * dy > r2) continue;
            const sx = x + dx;
            const sy = y + dy;
            if (sx < 0 || sx >= w || sy < 0 || sy >= d) continue;
            sum += h[sy * w + sx];
            count++;
          }
        }
        out[y * w + x] = count > 0 ? sum / count : 0;
      }
    }
    return out;
  }

  static gaussianBlur(h, radius, sigma) {
    const w = Math.sqrt(h.length) | 0;
    const d = h.length / w | 0;
    const out = new Float32Array(h.length);
    const r = Math.max(1, radius | 0);
    const s = sigma > 0 ? sigma : r * 0.5;
    const s2 = 2 * s * s;
    const kernel = new Float32Array(r * 2 + 1);
    let kSum = 0;
    for (let i = -r; i <= r; i++) {
      const v = Math.exp(-(i * i) / s2);
      kernel[i + r] = v;
      kSum += v;
    }
    const invKSum = 1 / kSum;

    const temp = new Float32Array(h.length);
    for (let y = 0; y < d; y++) {
      for (let x = 0; x < w; x++) {
        let sum = 0;
        for (let dx = -r; dx <= r; dx++) {
          const sx = x + dx;
          if (sx < 0 || sx >= w) continue;
          sum += h[y * w + sx] * kernel[dx + r];
        }
        temp[y * w + x] = sum * invKSum;
      }
    }
    for (let y = 0; y < d; y++) {
      for (let x = 0; x < w; x++) {
        let sum = 0;
        for (let dy = -r; dy <= r; dy++) {
          const sy = y + dy;
          if (sy < 0 || sy >= d) continue;
          sum += temp[sy * w + x] * kernel[dy + r];
        }
        out[y * w + x] = sum * invKSum;
      }
    }
    return out;
  }

  static step(h, threshold) {
    const n = h.length;
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      out[i] = h[i] >= threshold ? 1 : 0;
    }
    return out;
  }

  static terrace(h, levels) {
    const n = h.length;
    const out = new Float32Array(n);
    const lvls = Math.max(2, levels | 0);
    let mn = Infinity, mx = -Infinity;
    for (let i = 0; i < n; i++) {
      if (h[i] < mn) mn = h[i];
      if (h[i] > mx) mx = h[i];
    }
    const range = mx - mn;
    if (range < 1e-30) return new Float32Array(h);
    for (let i = 0; i < n; i++) {
      const t = (h[i] - mn) / range;
      const idx = Math.round(t * (lvls - 1));
      out[i] = mn + (idx / (lvls - 1)) * range;
    }
    return out;
  }

  static invert(h) {
    const n = h.length;
    const out = new Float32Array(n);
    let mn = Infinity, mx = -Infinity;
    for (let i = 0; i < n; i++) {
      if (h[i] < mn) mn = h[i];
      if (h[i] > mx) mx = h[i];
    }
    for (let i = 0; i < n; i++) {
      out[i] = mx - h[i] + mn;
    }
    return out;
  }

  static blend(a, b, mask) {
    const n = a.length;
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const t = Math.max(0, Math.min(1, mask[i]));
      out[i] = a[i] * (1 - t) + b[i] * t;
    }
    return out;
  }

  static add(a, b) {
    const n = a.length;
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) out[i] = a[i] + b[i];
    return out;
  }

  static subtract(a, b) {
    const n = a.length;
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) out[i] = a[i] - b[i];
    return out;
  }

  static multiply(a, b) {
    const n = a.length;
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) out[i] = a[i] * b[i];
    return out;
  }

  static cliffMap(h) {
    const w = Math.sqrt(h.length) | 0;
    const d = h.length / w | 0;
    const out = new Float32Array(h.length);
    const res = 1;
    for (let y = 1; y < d - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const dx = (h[y * w + Math.min(x + 1, w - 1)] - h[y * w + Math.max(x - 1, 0)]) / (2 * res);
        const dz = (h[Math.min(y + 1, d - 1) * w + x] - h[Math.max(y - 1, 0) * w + x]) / (2 * res);
        out[y * w + x] = Math.sqrt(dx * dx + dz * dz);
      }
    }
    return out;
  }

  static aspectMap(h) {
    const w = Math.sqrt(h.length) | 0;
    const d = h.length / w | 0;
    const out = new Float32Array(h.length);
    const res = 1;
    for (let y = 1; y < d - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const dx = (h[y * w + Math.min(x + 1, w - 1)] - h[y * w + Math.max(x - 1, 0)]) / (2 * res);
        const dz = (h[Math.min(y + 1, d - 1) * w + x] - h[Math.max(y - 1, 0) * w + x]) / (2 * res);
        out[y * w + x] = Math.atan2(dz, dx);
      }
    }
    return out;
  }

  static curvatureMap(h) {
    const w = Math.sqrt(h.length) | 0;
    const d = h.length / w | 0;
    const out = new Float32Array(h.length);
    const res = 1;
    for (let y = 2; y < d - 2; y++) {
      for (let x = 2; x < w - 2; x++) {
        const c = h[y * w + x];
        const l = h[y * w + x - 1];
        const r = h[y * w + x + 1];
        const u = h[(y - 1) * w + x];
        const dn = h[(y + 1) * w + x];
        const dxx = (l - 2 * c + r) / (res * res);
        const dzz = (u - 2 * c + dn) / (res * res);
        out[y * w + x] = dxx + dzz;
      }
    }
    return out;
  }

  static exportToPNG(h, filename) {
    const n = h.length;
    const s = Math.sqrt(n) | 0;
    const bytes = new Uint8Array(s * s * 4);
    let mn = Infinity, mx = -Infinity;
    for (let i = 0; i < n; i++) {
      if (h[i] < mn) mn = h[i];
      if (h[i] > mx) mx = h[i];
    }
    const range = mx - mn || 1;
    for (let i = 0; i < n; i++) {
      const v = Math.max(0, Math.min(255, ((h[i] - mn) / range) * 255)) | 0;
      bytes[i * 4] = v;
      bytes[i * 4 + 1] = v;
      bytes[i * 4 + 2] = v;
      bytes[i * 4 + 3] = 255;
    }
    return bytes;
  }
}

// ────────────────────────────────────────────────────────────────────────────
// TerrainGenerator
// ────────────────────────────────────────────────────────────────────────────

class TerrainGenerator {
  constructor(options = {}) {
    this.width = options.width || 256;
    this.depth = options.depth || 256;
    this.resolution = options.resolution || 1;
    this.seed = options.seed || 42;
    this.heightScale = options.heightScale || 50;
    this.noise = new Noise(this.seed);
  }

  generateHeightmap(params = {}) {
    const width = this.width;
    const depth = this.depth;
    const size = width * depth;
    const h = new Float32Array(size);

    const octaves = params.octaves || 6;
    const persistence = params.persistence !== undefined ? params.persistence : 0.5;
    const lacunarity = params.lacunarity || 2;
    const baseFrequency = params.baseFrequency || 0.01;
    const heightScale = params.heightScale !== undefined ? params.heightScale : this.heightScale;
    const seed = params.seed !== undefined ? params.seed : this.seed;
    const warpStrength = params.warpStrength !== undefined ? params.warpStrength : 0;

    if (seed !== this.seed) {
      this.noise.setSeed(seed);
      this.seed = seed;
    }

    const halfW = width * 0.5;
    const halfD = depth * 0.5;

    if (warpStrength > 0) {
      for (let z = 0; z < depth; z++) {
        for (let x = 0; x < width; x++) {
          const nx = (x - halfW) * baseFrequency;
          const nz = (z - halfD) * baseFrequency;
          const warpX = this.noise.simplex2(nx, nz) * warpStrength;
          const warpZ = this.noise.simplex2(nx + 100, nz + 100) * warpStrength;
          h[z * width + x] = this.noise.fbm(
            nx + warpX, nz + warpZ,
            octaves, lacunarity, persistence
          ) * heightScale;
        }
      }
    } else {
      for (let z = 0; z < depth; z++) {
        for (let x = 0; x < width; x++) {
          const nx = (x - halfW) * baseFrequency;
          const nz = (z - halfD) * baseFrequency;
          h[z * width + x] = this.noise.fbm(
            nx, nz,
            octaves, lacunarity, persistence
          ) * heightScale;
        }
      }
    }

    return h;
  }

  generateWithErosion(params = {}) {
    const h = this.generateHeightmap(params);
    const iterations = params.iterations || 200;
    const rainRate = params.rainRate || 0.01;
    const evaporation = params.evaporation || 0.5;
    const deposition = params.deposition !== undefined ? params.deposition : 0.01;
    const sedimentCapacity = params.sedimentCapacity || 100;
    const gravity = params.gravity || 9.8;
    const dt = params.dt || 0.01;
    const pipeLength = params.pipeLength || 1;

    const eroded = ErosionSimulator.simulate(h, this.width, this.depth, {
      iterations, rainRate, evaporation, deposition,
      sedimentCapacity, gravity, pipeLength, dt
    });

    return eroded;
  }

  generateTerrainMesh(params = {}) {
    const h = params.heightmap || this.generateHeightmap(params);
    const width = this.width;
    const depth = this.depth;
    const res = this.resolution;
    const halfW = width * 0.5;
    const halfD = depth * 0.5;

    const vertexCount = width * depth;
    const positions = new Float32Array(vertexCount * 3);
    const normals = new Float32Array(vertexCount * 3);
    const uvs = new Float32Array(vertexCount * 2);

    for (let z = 0; z < depth; z++) {
      for (let x = 0; x < width; x++) {
        const idx = z * width + x;
        const px = (x - halfW) * res;
        const pz = (z - halfD) * res;
        const py = h[idx];
        positions[idx * 3] = px;
        positions[idx * 3 + 1] = py;
        positions[idx * 3 + 2] = pz;
        uvs[idx * 2] = x / (width - 1);
        uvs[idx * 2 + 1] = z / (depth - 1);
      }
    }

    const v3 = new Vec3();
    const edge1 = new Vec3();
    const edge2 = new Vec3();
    const normalAcc = new Float32Array(vertexCount * 3);

    for (let z = 0; z < depth - 1; z++) {
      for (let x = 0; x < width - 1; x++) {
        const i0 = z * width + x;
        const i1 = z * width + (x + 1);
        const i2 = (z + 1) * width + x;
        const i3 = (z + 1) * width + (x + 1);

        const p0x = positions[i0 * 3], p0y = positions[i0 * 3 + 1], p0z = positions[i0 * 3 + 2];
        const p1x = positions[i1 * 3], p1y = positions[i1 * 3 + 1], p1z = positions[i1 * 3 + 2];
        const p2x = positions[i2 * 3], p2y = positions[i2 * 3 + 1], p2z = positions[i2 * 3 + 2];
        const p3x = positions[i3 * 3], p3y = positions[i3 * 3 + 1], p3z = positions[i3 * 3 + 2];

        edge1.x = p1x - p0x; edge1.y = p1y - p0y; edge1.z = p1z - p0z;
        edge2.x = p2x - p0x; edge2.y = p2y - p0y; edge2.z = p2z - p0z;
        v3.copy(edge1).cross(edge2).normalize();
        normalAcc[i0 * 3] += v3.x; normalAcc[i0 * 3 + 1] += v3.y; normalAcc[i0 * 3 + 2] += v3.z;
        normalAcc[i1 * 3] += v3.x; normalAcc[i1 * 3 + 1] += v3.y; normalAcc[i1 * 3 + 2] += v3.z;
        normalAcc[i2 * 3] += v3.x; normalAcc[i2 * 3 + 1] += v3.y; normalAcc[i2 * 3 + 2] += v3.z;

        edge1.x = p3x - p1x; edge1.y = p3y - p1y; edge1.z = p3z - p1z;
        edge2.x = p2x - p1x; edge2.y = p2y - p1y; edge2.z = p2z - p1z;
        v3.copy(edge1).cross(edge2).normalize();
        normalAcc[i1 * 3] += v3.x; normalAcc[i1 * 3 + 1] += v3.y; normalAcc[i1 * 3 + 2] += v3.z;
        normalAcc[i3 * 3] += v3.x; normalAcc[i3 * 3 + 1] += v3.y; normalAcc[i3 * 3 + 2] += v3.z;
        normalAcc[i2 * 3] += v3.x; normalAcc[i2 * 3 + 1] += v3.y; normalAcc[i2 * 3 + 2] += v3.z;
      }
    }

    for (let i = 0; i < vertexCount; i++) {
      const nx = normalAcc[i * 3], ny = normalAcc[i * 3 + 1], nz = normalAcc[i * 3 + 2];
      const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
      if (len > 1e-10) {
        normals[i * 3] = nx / len;
        normals[i * 3 + 1] = ny / len;
        normals[i * 3 + 2] = nz / len;
      } else {
        normals[i * 3] = 0;
        normals[i * 3 + 1] = 1;
        normals[i * 3 + 2] = 0;
      }
    }

    const triCount = (width - 1) * (depth - 1) * 2;
    const indices = new Uint32Array(triCount * 3);
    let idx = 0;
    for (let z = 0; z < depth - 1; z++) {
      for (let x = 0; x < width - 1; x++) {
        const i0 = z * width + x;
        const i1 = z * width + (x + 1);
        const i2 = (z + 1) * width + x;
        const i3 = (z + 1) * width + (x + 1);
        indices[idx++] = i0; indices[idx++] = i1; indices[idx++] = i2;
        indices[idx++] = i1; indices[idx++] = i3; indices[idx++] = i2;
      }
    }

    return { positions, normals, uvs, indices };
  }

  getHeight(x, z) {
    const width = this.width;
    const depth = this.depth;
    const hw = width * 0.5;
    const hd = depth * 0.5;
    const fx = x / this.resolution + hw;
    const fz = z / this.resolution + hd;

    const ix = Math.floor(fx);
    const iz = Math.floor(fz);
    if (ix < 0 || ix >= width - 1 || iz < 0 || iz >= depth - 1) return 0;

    const tx = fx - ix;
    const tz = fz - iz;

    const h00 = this._heightCache ? this._heightCache[iz * width + ix] : 0;
    const h10 = this._heightCache ? this._heightCache[iz * width + (ix + 1)] : 0;
    const h01 = this._heightCache ? this._heightCache[(iz + 1) * width + ix] : 0;
    const h11 = this._heightCache ? this._heightCache[(iz + 1) * width + (ix + 1)] : 0;

    const h0 = h00 * (1 - tx) + h10 * tx;
    const h1 = h01 * (1 - tx) + h11 * tx;
    return h0 * (1 - tz) + h1 * tz;
  }

  setSeed(seed) {
    this.seed = seed;
    this.noise.setSeed(seed);
  }

  setHeightCache(h) {
    this._heightCache = h;
  }

  generateSplatMap(heightmap, width, height) {
    const size = width * height;
    const splat = new Uint8Array(size);
    const noiseGen = new Noise(this.seed + 777);

    let mn = Infinity, mx = -Infinity;
    for (let i = 0; i < size; i++) {
      if (heightmap[i] < mn) mn = heightmap[i];
      if (heightmap[i] > mx) mx = heightmap[i];
    }
    const range = mx - mn || 1;

    for (let z = 0; z < height; z++) {
      for (let x = 0; x < width; x++) {
        const i = z * width + x;
        const t = (heightmap[i] - mn) / range;
        const n = noiseGen.simplex2(x * 0.05, z * 0.05) * 0.1;

        if (t + n < 0.30) {
          splat[i] = 0;
        } else if (t + n < 0.50) {
          splat[i] = 1;
        } else if (t + n < 0.75) {
          splat[i] = 2;
        } else {
          splat[i] = 3;
        }
      }
    }
    return splat;
  }

  erosionPass(heightmap, width, height, iterations = 200) {
    const size = width * height;
    const h = new Float32Array(heightmap);
    const water = new Float32Array(size);
    const sediment = new Float32Array(size);
    const inertia = 0.05;
    const sedimentCapacityFactor = 4;
    const minSedimentCapacity = 0.01;
    const depositSpeed = 0.3;
    const erodeSpeed = 0.3;
    const evaporateSpeed = 0.02;
    const gravity = 4;
    const maxDropletLifetime = 30;

    const rng = new Random(this.seed);

    for (let iter = 0; iter < iterations; iter++) {
      let posX = rng.nextFloat(0, width - 1);
      let posZ = rng.nextFloat(0, height - 1);
      let dirX = 0;
      let dirZ = 0;
      let speed = 1;
      let waterAmount = 1;
      let sedimentAmount = 0;

      for (let lifetime = 0; lifetime < maxDropletLifetime; lifetime++) {
        const cellX = posX | 0;
        const cellZ = posZ | 0;
        if (cellX < 0 || cellX >= width - 1 || cellZ < 0 || cellZ >= height - 1) break;

        const offsetX = posX - cellX;
        const offsetZ = posZ - cellZ;

        const i00 = cellZ * width + cellX;
        const i10 = cellZ * width + (cellX + 1);
        const i01 = (cellZ + 1) * width + cellX;
        const i11 = (cellZ + 1) * width + (cellX + 1);

        const h00 = h[i00], h10 = h[i10], h01 = h[i01], h11 = h[i11];
        const heightX = h00 * (1 - offsetX) * (1 - offsetZ) + h10 * offsetX * (1 - offsetZ) + h01 * (1 - offsetX) * offsetZ + h11 * offsetX * offsetZ;

        const gradX = (h10 - h00) * (1 - offsetZ) + (h11 - h01) * offsetZ;
        const gradZ = (h01 - h00) * (1 - offsetX) + (h11 - h10) * offsetX;

        dirX = dirX * inertia - gradX * (1 - inertia);
        dirZ = dirZ * inertia - gradZ * (1 - inertia);

        let len = Math.sqrt(dirX * dirX + dirZ * dirZ);
        if (len < 1e-10) {
          dirX = rng.nextFloat(-1, 1);
          dirZ = rng.nextFloat(-1, 1);
          len = Math.sqrt(dirX * dirX + dirZ * dirZ);
        }
        dirX /= len;
        dirZ /= len;

        posX += dirX;
        posZ += dirZ;

        if (posX < 0 || posX >= width - 1 || posZ < 0 || posZ >= height - 1) break;

        const newCellX = posX | 0;
        const newCellZ = posZ | 0;
        const newOffsetX = posX - newCellX;
        const newOffsetZ = posZ - newCellZ;
        const ni00 = newCellZ * width + newCellX;
        const ni10 = newCellZ * width + (newCellX + 1);
        const ni01 = (newCellZ + 1) * width + newCellX;
        const ni11 = (newCellZ + 1) * width + (newCellX + 1);
        const newHeight = h[ni00] * (1 - newOffsetX) * (1 - newOffsetZ) + h[ni10] * newOffsetX * (1 - newOffsetZ) + h[ni01] * (1 - newOffsetX) * newOffsetZ + h[ni11] * newOffsetX * newOffsetZ;

        const heightDiff = newHeight - heightX;
        const sedimentCapacity = Math.max(-heightDiff * speed * waterAmount * sedimentCapacityFactor, minSedimentCapacity);

        if (sedimentAmount > sedimentCapacity || heightDiff > 0) {
          const depositAmount = heightDiff > 0 ? Math.min(heightDiff, sedimentAmount) : (sedimentAmount - sedimentCapacity) * depositSpeed;
          sedimentAmount -= depositAmount;
          h[i00] += depositAmount * (1 - offsetX) * (1 - offsetZ);
          h[i10] += depositAmount * offsetX * (1 - offsetZ);
          h[i01] += depositAmount * (1 - offsetX) * offsetZ;
          h[i11] += depositAmount * offsetX * offsetZ;
        } else {
          const erodeAmount = Math.min((sedimentCapacity - sedimentAmount) * erodeSpeed, -heightDiff);
          sedimentAmount += erodeAmount;
          h[i00] -= erodeAmount * (1 - offsetX) * (1 - offsetZ);
          h[i10] -= erodeAmount * offsetX * (1 - offsetZ);
          h[i01] -= erodeAmount * (1 - offsetX) * offsetZ;
          h[i11] -= erodeAmount * offsetX * offsetZ;
        }

        speed = Math.sqrt(Math.max(0, speed * speed + heightDiff * gravity));
        waterAmount *= (1 - evaporateSpeed);

        if (waterAmount < 0.01) break;
      }
    }

    return h;
  }

  generateNormalMap(heightmap, width, height) {
    const normals = new Float32Array(width * height * 3);

    for (let z = 0; z < height; z++) {
      for (let x = 0; x < width; x++) {
        const idx = z * width + x;
        const left = x > 0 ? heightmap[z * width + (x - 1)] : heightmap[idx];
        const right = x < width - 1 ? heightmap[z * width + (x + 1)] : heightmap[idx];
        const up = z > 0 ? heightmap[(z - 1) * width + x] : heightmap[idx];
        const down = z < height - 1 ? heightmap[(z + 1) * width + x] : heightmap[idx];

        const dx = (right - left) * 0.5;
        const dz = (down - up) * 0.5;
        const nx = -dx;
        const ny = 1;
        const nz = -dz;
        const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
        const invLen = 1 / len;

        normals[idx * 3] = nx * invLen;
        normals[idx * 3 + 1] = ny * invLen;
        normals[idx * 3 + 2] = nz * invLen;
      }
    }
    return normals;
  }

  generateDetailNoise(x, z, scale) {
    let value = 0;
    let amplitude = 1;
    let frequency = scale;
    let maxValue = 0;
    const octaves = 4;
    const lacunarity = 2.0;
    const persistence = 0.5;

    for (let i = 0; i < octaves; i++) {
      value += amplitude * this.noise.simplex2(x * frequency, z * frequency);
      maxValue += amplitude;
      amplitude *= persistence;
      frequency *= lacunarity;
    }

    return value / maxValue;
  }

  generateTreePositions(heightmap, width, height, count, seed) {
    const trees = [];
    const rng = new Random(seed);
    const noiseGen = new Noise(seed + 1);

    const speciesByHeight = [
      { maxH: 0.35, species: ['oak'] },
      { maxH: 0.60, species: ['oak', 'birch'] },
      { maxH: 0.75, species: ['pine', 'birch'] },
      { maxH: 1.0, species: ['pine'] }
    ];

    let mn = Infinity, mx = -Infinity;
    for (let i = 0; i < heightmap.length; i++) {
      if (heightmap[i] < mn) mn = heightmap[i];
      if (heightmap[i] > mx) mx = heightmap[i];
    }
    const range = mx - mn || 1;

    const minDim = Math.min(width, height);
    const heightMin = minDim < 32 ? 0.02 : 0.05;
    const heightMax = minDim < 32 ? 0.85 : 0.75;
    const slopeMax = minDim < 32 ? 0.9 : 0.6;
    const noiseThreshold = minDim < 32 ? -0.5 : -0.3;

    let attempts = 0;
    while (trees.length < count && attempts < count * 10) {
      attempts++;
      const x = (rng.nextFloat(2, width - 2)) | 0;
      const z = (rng.nextFloat(2, height - 2)) | 0;
      const i = z * width + x;
      if (i < 0 || i >= heightmap.length) continue;
      const h = (heightmap[i] - mn) / range;

      if (h > heightMax || h < heightMin) continue;

      const left = heightmap[z * width + (x - 1)];
      const right = heightmap[z * width + (x + 1)];
      const up = heightmap[(z - 1) * width + x];
      const down = heightmap[(z + 1) * width + x];
      const slope = (Math.abs(right - left) + Math.abs(down - up)) / (range * 2);
      if (slope > slopeMax) continue;

      const noiseVal = noiseGen.simplex2(x * 0.1, z * 0.1);
      if (noiseVal < noiseThreshold) continue;

      let speciesPool = null;
      for (const band of speciesByHeight) {
        if (h < band.maxH) { speciesPool = band.species; break; }
      }
      if (!speciesPool) speciesPool = ['pine'];
      const species = speciesPool[rng.nextFloat(0, 0.999) * speciesPool.length | 0];

      const scale = rng.nextFloat(0.7, 1.3);
      trees.push({
        x: x - width * 0.5,
        z: z - height * 0.5,
        scale,
        species
      });
    }
    return trees;
  }

  generateRockPositions(heightmap, width, height, count, seed) {
    const rocks = [];
    const rng = new Random(seed);

    let mn = Infinity, mx = -Infinity;
    for (let i = 0; i < heightmap.length; i++) {
      if (heightmap[i] < mn) mn = heightmap[i];
      if (heightmap[i] > mx) mx = heightmap[i];
    }
    const range = mx - mn || 1;

    const slopeMap = HeightmapUtils.cliffMap(heightmap);
    let slopeMax = 0;
    for (let i = 0; i < slopeMap.length; i++) {
      if (slopeMap[i] > slopeMax) slopeMax = slopeMap[i];
    }
    const slopeInv = 1 / (slopeMax || 1);

    let attempts = 0;
    while (rocks.length < count && attempts < count * 10) {
      attempts++;
      const x = (rng.nextFloat(1, width - 2)) | 0;
      const z = (rng.nextFloat(1, height - 2)) | 0;
      const i = z * width + x;
      const normalizedHeight = (heightmap[i] - mn) / range;
      const slope = slopeMap[i] * slopeInv;

      const clusterBias = slope > 0.3 ? 0.8 : 0.3;
      if (rng.nextFloat(0, 1) > clusterBias) continue;

      const scale = normalizedHeight > 0.6
        ? rng.nextFloat(1.5, 4.0)
        : rng.nextFloat(0.3, 1.5);

      const rotation = rng.nextFloat(0, Math.PI * 2);

      rocks.push({
        x: x - width * 0.5,
        z: z - height * 0.5,
        scale,
        rotation
      });
    }
    return rocks;
  }

  generateGrassDensityMap(heightmap, width, height) {
    const size = width * height;
    const density = new Float32Array(size);
    const slopeMap = HeightmapUtils.cliffMap(heightmap);

    let mn = Infinity, mx = -Infinity;
    for (let i = 0; i < size; i++) {
      if (heightmap[i] < mn) mn = heightmap[i];
      if (heightmap[i] > mx) mx = heightmap[i];
    }
    const range = mx - mn || 1;

    let slopeMax = 0;
    for (let i = 0; i < size; i++) {
      if (slopeMap[i] > slopeMax) slopeMax = slopeMap[i];
    }
    const slopeInv = 1 / (slopeMax || 1);

    for (let i = 0; i < size; i++) {
      const h = (heightmap[i] - mn) / range;
      const slope = slopeMap[i] * slopeInv;

      const heightFactor = 1.0 - Math.min(1.0, h * 1.6);
      const slopeFactor = 1.0 - Math.min(1.0, slope * 2.0);
      const noiseVal = this.noise.simplex2((i % width) * 0.08, ((i / width) | 0) * 0.08) * 0.3;

      density[i] = Math.max(0, Math.min(1, heightFactor * slopeFactor + noiseVal));
    }
    return density;
  }
}

// ────────────────────────────────────────────────────────────────────────────
// BiomeMap
// ────────────────────────────────────────────────────────────────────────────

class BiomeMap {
  constructor(width, depth, biomes) {
    this.width = width;
    this.depth = depth;
    this.biomes = biomes || new Map();
    this._biomeIds = null;
    this._heightmap = null;
  }

  generate(heightmap, params = {}) {
    const width = this.width;
    const depth = this.depth;
    const size = width * depth;
    const ids = new Uint8Array(size);
    this._heightmap = heightmap;
    this._biomeIds = ids;

    const tNoise = params.temperatureNoise || 0.5;
    const hNoise = params.humidityNoise || 0.5;
    const seed = params.seed || 42;
    const rng = new Random(seed);
    const tempNoiseGen = new Noise(seed + 1);
    const humidNoiseGen = new Noise(seed + 2);

    const slopeMap = HeightmapUtils.cliffMap(heightmap);

    const biomesArr = Array.from(this.biomes.values());
    const count = biomesArr.length;
    if (count === 0) return ids;

    let elevationMin = Infinity, elevationMax = -Infinity;
    for (let i = 0; i < size; i++) {
      if (heightmap[i] < elevationMin) elevationMin = heightmap[i];
      if (heightmap[i] > elevationMax) elevationMax = heightmap[i];
    }
    const elevRange = elevationMax - elevationMin || 1;

    for (let z = 0; z < depth; z++) {
      for (let x = 0; x < width; x++) {
        const i = z * width + x;
        const elevation = (heightmap[i] - elevationMin) / elevRange;
        const slope = slopeMap[i];
        const temp = tempNoiseGen.simplex2(x * tNoise, z * tNoise) * 0.5 + 0.5;
        const humid = humidNoiseGen.simplex2(x * hNoise, z * hNoise) * 0.5 + 0.5;

        let bestScore = -Infinity;
        let bestIdx = 0;
        for (let b = 0; b < count; b++) {
          const biome = biomesArr[b];
          let score = 0;
          if (elevation >= biome.elevation[0] && elevation <= biome.elevation[1]) {
            const eMid = (biome.elevation[0] + biome.elevation[1]) * 0.5;
            score += 1 - Math.abs(elevation - eMid);
          } else {
            const eDist = Math.min(
              Math.abs(elevation - biome.elevation[0]),
              Math.abs(elevation - biome.elevation[1])
            );
            score -= eDist * 2;
          }
          if (temp >= biome.temperature[0] && temp <= biome.temperature[1]) {
            const tMid = (biome.temperature[0] + biome.temperature[1]) * 0.5;
            score += 0.8 * (1 - Math.abs(temp - tMid));
          } else {
            const tDist = Math.min(
              Math.abs(temp - biome.temperature[0]),
              Math.abs(temp - biome.temperature[1])
            );
            score -= tDist * 1.5;
          }
          if (humid >= biome.humidity[0] && humid <= biome.humidity[1]) {
            const hMid = (biome.humidity[0] + biome.humidity[1]) * 0.5;
            score += 0.6 * (1 - Math.abs(humid - hMid));
          } else {
            const hDist = Math.min(
              Math.abs(humid - biome.humidity[0]),
              Math.abs(humid - biome.humidity[1])
            );
            score -= hDist * 1.5;
          }
          if (slope >= biome.slope[0] && slope <= biome.slope[1]) {
            score += 0.4;
          } else {
            score -= Math.abs(slope - (biome.slope[0] + biome.slope[1]) * 0.5) * 3;
          }
          if (score > bestScore) {
            bestScore = score;
            bestIdx = b;
          }
        }
        ids[i] = bestIdx;
      }
    }

    return ids;
  }

  getBiomeAt(x, z) {
    if (!this._biomeIds) return null;
    const ix = Math.floor(x);
    const iz = Math.floor(z);
    if (ix < 0 || ix >= this.width || iz < 0 || iz >= this.depth) return null;
    const idx = this._biomeIds[iz * this.width + ix];
    const biomesArr = Array.from(this.biomes.values());
    return biomesArr[idx] || null;
  }

  getColorMap() {
    const size = this.width * this.height;
    const colors = new Uint8Array(size * 3);
    const biomesArr = Array.from(this.biomes.values());
    if (!this._biomeIds) return colors;
    for (let i = 0; i < size; i++) {
      const b = biomesArr[this._biomeIds[i]];
      if (b) {
        colors[i * 3] = b.color[0];
        colors[i * 3 + 1] = b.color[1];
        colors[i * 3 + 2] = b.color[2];
      }
    }
    return colors;
  }

  static getDefaultBiomes() {
    return [
      {
        name: 'ocean',
        color: [30, 80, 180],
        temperature: [0.2, 0.8],
        humidity: [0.6, 1.0],
        elevation: [0.0, 0.2],
        slope: [0, 0.1],
        vegetationDensity: 0,
        treeDensity: 0,
        groundMaterial: 'sand'
      },
      {
        name: 'beach',
        color: [210, 190, 140],
        temperature: [0.4, 0.9],
        humidity: [0.3, 0.7],
        elevation: [0.15, 0.3],
        slope: [0, 0.15],
        vegetationDensity: 0.1,
        treeDensity: 0,
        groundMaterial: 'sand'
      },
      {
        name: 'grassland',
        color: [90, 180, 60],
        temperature: [0.3, 0.7],
        humidity: [0.3, 0.6],
        elevation: [0.25, 0.6],
        slope: [0, 0.2],
        vegetationDensity: 0.6,
        treeDensity: 0.05,
        groundMaterial: 'dirt'
      },
      {
        name: 'forest',
        color: [40, 130, 40],
        temperature: [0.3, 0.7],
        humidity: [0.5, 0.9],
        elevation: [0.25, 0.65],
        slope: [0, 0.3],
        vegetationDensity: 0.9,
        treeDensity: 0.6,
        groundMaterial: 'dirt'
      },
      {
        name: 'denseForest',
        color: [20, 90, 20],
        temperature: [0.3, 0.8],
        humidity: [0.7, 1.0],
        elevation: [0.2, 0.6],
        slope: [0, 0.3],
        vegetationDensity: 1.0,
        treeDensity: 0.9,
        groundMaterial: 'dirt'
      },
      {
        name: 'taiga',
        color: [60, 120, 80],
        temperature: [0.1, 0.35],
        humidity: [0.4, 0.8],
        elevation: [0.3, 0.7],
        slope: [0, 0.25],
        vegetationDensity: 0.5,
        treeDensity: 0.3,
        groundMaterial: 'dirt'
      },
      {
        name: 'tundra',
        color: [160, 170, 180],
        temperature: [0.0, 0.2],
        humidity: [0.2, 0.5],
        elevation: [0.4, 0.8],
        slope: [0, 0.2],
        vegetationDensity: 0.2,
        treeDensity: 0,
        groundMaterial: 'stone'
      },
      {
        name: 'desert',
        color: [200, 180, 100],
        temperature: [0.6, 1.0],
        humidity: [0.0, 0.2],
        elevation: [0.2, 0.5],
        slope: [0, 0.2],
        vegetationDensity: 0.05,
        treeDensity: 0,
        groundMaterial: 'sand'
      },
      {
        name: 'savanna',
        color: [160, 200, 60],
        temperature: [0.6, 0.9],
        humidity: [0.15, 0.4],
        elevation: [0.25, 0.5],
        slope: [0, 0.2],
        vegetationDensity: 0.3,
        treeDensity: 0.1,
        groundMaterial: 'dirt'
      },
      {
        name: 'jungle',
        color: [10, 100, 10],
        temperature: [0.6, 1.0],
        humidity: [0.7, 1.0],
        elevation: [0.1, 0.5],
        slope: [0, 0.35],
        vegetationDensity: 1.0,
        treeDensity: 0.8,
        groundMaterial: 'dirt'
      },
      {
        name: 'swamp',
        color: [60, 100, 50],
        temperature: [0.4, 0.8],
        humidity: [0.8, 1.0],
        elevation: [0.0, 0.3],
        slope: [0, 0.1],
        vegetationDensity: 0.7,
        treeDensity: 0.3,
        groundMaterial: 'mud'
      },
      {
        name: 'mountain',
        color: [120, 110, 100],
        temperature: [0.0, 0.4],
        humidity: [0.3, 0.7],
        elevation: [0.6, 1.0],
        slope: [0.3, 1.0],
        vegetationDensity: 0.1,
        treeDensity: 0,
        groundMaterial: 'stone'
      },
      {
        name: 'snow',
        color: [230, 235, 245],
        temperature: [0.0, 0.1],
        humidity: [0.2, 0.6],
        elevation: [0.8, 1.0],
        slope: [0, 0.4],
        vegetationDensity: 0,
        treeDensity: 0,
        groundMaterial: 'snow'
      },
      {
        name: 'volcanic',
        color: [80, 30, 10],
        temperature: [0.5, 1.0],
        humidity: [0.0, 0.3],
        elevation: [0.4, 0.9],
        slope: [0.2, 0.8],
        vegetationDensity: 0,
        treeDensity: 0,
        groundMaterial: 'stone'
      }
    ];
  }
}

// ────────────────────────────────────────────────────────────────────────────
// ErosionSimulator
// ────────────────────────────────────────────────────────────────────────────

class ErosionSimulator {
  static simulate(heightmap, width, depth, params = {}) {
    const iterations = params.iterations || 200;
    const rainRate = params.rainRate || 0.01;
    const evaporation = params.evaporation || 0.5;
    const deposition = params.deposition !== undefined ? params.deposition : 0.01;
    const sedimentCapacity = params.sedimentCapacity || 100;
    const gravity = params.gravity || 9.8;
    const dt = params.dt || 0.01;
    const pipeLength = params.pipeLength || 1;

    const size = width * depth;
    const h = new Float32Array(heightmap);
    const water = new Float32Array(size);
    const sediment = new Float32Array(size);
    const velocity = new Float32Array(size);

    const rng = new Random(42);

    for (let iter = 0; iter < iterations; iter++) {
      for (let i = 0; i < size; i++) {
        water[i] += rainRate * rng.nextFloat(0.5, 1.5);
      }

      for (let pass = 0; pass < 4; pass++) {
        const flow = new Float32Array(size);
        for (let y = 1; y < depth - 1; y++) {
          for (let x = 1; x < width - 1; x++) {
            const i = y * width + x;
            const totalH = h[i] + water[i];
            const nbs = [
              { dx: -1, dz: 0 }, { dx: 1, dz: 0 },
              { dx: 0, dz: -1 }, { dx: 0, dz: 1 }
            ];
            let outflow = 0;
            for (const nb of nbs) {
              const ni = (y + nb.dz) * width + (x + nb.dx);
              const delta = (totalH - (h[ni] + water[ni])) / pipeLength;
              if (delta > 0) {
                const q = Math.min(water[i] * 0.25, delta * dt);
                flow[ni] += q;
                outflow += q;
              }
            }
            flow[i] -= outflow;
          }
        }
        for (let i = 0; i < size; i++) {
          water[i] += flow[i];
          if (water[i] < 0) water[i] = 0;
        }
      }

      for (let i = 0; i < size; i++) {
        const totalH = h[i] + water[i];
        const avgNb = _getAvgNeighbor(totalH, h, water, width, depth, i);
        const slope = Math.abs(totalH - avgNb) / pipeLength;
        velocity[i] = Math.sqrt(gravity * slope);
      }

      for (let i = 0; i < size; i++) {
        const cap = sedimentCapacity * velocity[i] * water[i];
        if (sediment[i] > cap) {
          const deposit = (sediment[i] - cap) * deposition;
          h[i] += deposit;
          sediment[i] -= deposit;
        } else {
          const erode = (cap - sediment[i]) * deposition * 0.5;
          const maxErode = water[i] * 0.1;
          const actualErode = Math.min(erode, maxErode);
          h[i] -= actualErode;
          sediment[i] += actualErode;
        }
      }

      for (let i = 0; i < size; i++) {
        const avgSedi = _getAvgNeighbor(sediment[i], sediment, null, width, depth, i);
        const diff = avgSedi - sediment[i];
        sediment[i] += diff * 0.1;
      }

      for (let i = 0; i < size; i++) {
        water[i] *= (1 - evaporation);
        if (water[i] < 1e-6) water[i] = 0;
      }
    }

    return h;
  }

  static thermalErosion(heightmap, width, depth, params = {}) {
    const talusAngle = params.talusAngle || 0.5;
    const iterations = params.iterations || 100;
    const res = params.resolution || 1;
    const h = new Float32Array(heightmap);

    for (let iter = 0; iter < iterations; iter++) {
      for (let y = 1; y < depth - 1; y++) {
        for (let x = 1; x < width - 1; x++) {
          const i = y * width + x;
          const nbs = [
            { dx: -1, dz: 0 }, { dx: 1, dz: 0 },
            { dx: 0, dz: -1 }, { dx: 0, dz: 1 }
          ];
          const shuffled = nbs.sort(() => Math.random() - 0.5);
          for (const nb of shuffled) {
            const ni = (y + nb.dz) * width + (x + nb.dx);
            const diff = h[i] - h[ni];
            if (diff > talusAngle * res) {
              const move = (diff - talusAngle * res) * 0.5;
              h[i] -= move;
              h[ni] += move;
            }
          }
        }
      }
    }

    return h;
  }
}

function _getAvgNeighbor(val, heightmap, water, width, depth, i) {
  const y = (i / width) | 0;
  const x = i % width;
  let sum = 0;
  let count = 0;
  const nbs = [
    { dx: -1, dz: 0 }, { dx: 1, dz: 0 },
    { dx: 0, dz: -1 }, { dx: 0, dz: 1 }
  ];
  for (const nb of nbs) {
    const nx = x + nb.dx;
    const nz = y + nb.dz;
    if (nx < 0 || nx >= width || nz < 0 || nz >= depth) continue;
    const ni = nz * width + nx;
    if (water) {
      sum += heightmap[ni] + (water ? water[ni] : 0);
    } else {
      sum += heightmap[ni];
    }
    count++;
  }
  return count > 0 ? sum / count : val;
}

// ────────────────────────────────────────────────────────────────────────────
// Exports
// ────────────────────────────────────────────────────────────────────────────

export { TerrainGenerator, BiomeMap, ErosionSimulator, HeightmapUtils };
