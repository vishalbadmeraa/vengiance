export function createRidgedNoise(seed, octaves = 5, lacunarity = 2, gain = 0.5) {
  const base = _createBaseNoise(seed);
  return (x, y, z) => {
    let v = 0, a = 1, f = 1, m = 0;
    for (let i = 0; i < octaves; i++) {
      const n = 1 - Math.abs(base.noise(x * f, y * f, z * f));
      v += a * n * n;
      m += a;
      a *= gain;
      f *= lacunarity;
    }
    return v / m;
  };
}

export function createBillowNoise(seed, octaves = 5, lacunarity = 2, gain = 0.5) {
  const base = _createBaseNoise(seed);
  return (x, y, z) => {
    let v = 0, a = 1, f = 1, m = 0;
    for (let i = 0; i < octaves; i++) {
      const n = Math.abs(base.noise(x * f, y * f, z * f));
      v += a * (n * 2 - 1);
      m += a;
      a *= gain;
      f *= lacunarity;
    }
    return v / m;
  };
}

export function createClampedNoise(seed, lo = 0, hi = 1, octaves = 4) {
  const base = _createBaseNoise(seed);
  return (x, y, z) => {
    let v = 0, a = 1, f = 1, m = 0;
    for (let i = 0; i < octaves; i++) {
      v += a * base.noise(x * f, y * f, z * f);
      m += a;
      a *= 0.5;
      f *= 2;
    }
    return Math.max(lo, Math.min(hi, v / m));
  };
}

export function createTerracedNoise(seed, steps = 4, smoothness = 0.3, octaves = 4) {
  const base = _createBaseNoise(seed);
  return (x, y, z) => {
    let v = 0, a = 1, f = 1, m = 0;
    for (let i = 0; i < octaves; i++) {
      v += a * base.noise(x * f, y * f, z * f);
      m += a;
      a *= 0.5;
      f *= 2;
    }
    const n = v / m;
    const stepped = Math.round(n * steps) / steps;
    const smooth = n * (1 - smoothness) + stepped * smoothness;
    return Math.max(-1, Math.min(1, smooth));
  };
}

export function createVoronoiEdgeNoise(seed, cells = 5, jitter = 0.5) {
  const rng = _makeRng(seed);
  const _hash = (x, y, z) => {
    const h = (x * 374761393 + y * 668265263 + z * 1274126177) | 0;
    return ((h ^ (h >> 13)) * 1274126177) & 0x7fffffff;
  };
  const _randFromHash = (h) => ((h >>> 0) / 4294967296);

  return (x, y, z) => {
    const cx = Math.floor(x * cells);
    const cy = Math.floor(y * cells);
    const cz = Math.floor(z * cells);
    let minDist = Infinity;
    let edgeDist = Infinity;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = cx + dx, ny = cy + dy, nz = cz + dz;
          const h = _hash(nx, ny, nz);
          const jx = (_randFromHash(h) - 0.5) * jitter;
          const jy = (_randFromHash(h + 1) - 0.5) * jitter;
          const jz = (_randFromHash(h + 2) - 0.5) * jitter;
          const px = nx + 0.5 + jx;
          const py = ny + 0.5 + jy;
          const pz = nz + 0.5 + jz;
          const dx = (px - x * cells);
          const dy = (py - y * cells);
          const dz = (pz - z * cells);
          const dist = dx * dx + dy * dy + dz * dz;
          if (dist < minDist) {
            edgeDist = minDist;
            minDist = dist;
          } else if (dist < edgeDist) {
            edgeDist = dist;
          }
        }
      }
    }
    return Math.min(edgeDist - minDist, 1) * 0.5;
  };
}

export function createDomainWarpedNoise(seed, warpStrength = 0.3, warpFreq = 3) {
  const base = _createBaseNoise(seed);
  const warp = _createBaseNoise(seed + 1);
  return (x, y, z) => {
    const wx = warp.noise(x * warpFreq, y * warpFreq, z * warpFreq) * warpStrength;
    const wy = warp.noise(x * warpFreq + 10, y * warpFreq + 10, z * warpFreq + 10) * warpStrength;
    const wz = warp.noise(x * warpFreq + 20, y * warpFreq + 20, z * warpFreq + 20) * warpStrength;
    return base.noise(x + wx, y + wy, z + wz);
  };
}

export function createHybridMultiFractal(seed, octaves = 6, lacunarity = 2, gain = 0.5) {
  const base = _createBaseNoise(seed);
  return (x, y, z) => {
    let v = 1, a = 1, f = 1, weight = 1, offset = 0.7;
    for (let i = 0; i < octaves; i++) {
      const n = base.noise(x * f, y * f, z * f);
      const nAbs = Math.abs(n);
      weight = Math.min(nAbs * weight, 1);
      v += a * (offset + (1 - offset) * weight) * n;
      a *= gain;
      f *= lacunarity;
      weight = Math.max(0, 1 - nAbs);
    }
    return v * 0.5;
  };
}

export function createCellularNoise(seed, cells = 8, valueFn = 'f1') {
  const rng = _makeRng(seed);
  const _hash = (x, y, z) => (x * 374761393 + y * 668265263 + z * 1274126177) | 0;
  const _rand = (h) => ((h >>> 0) / 4294967296);

  const getDistances = (x, y, z) => {
    const cx = Math.floor(x * cells), cy = Math.floor(y * cells), cz = Math.floor(z * cells);
    const dists = [];
    for (let dz = -1; dz <= 1; dz++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const h = _hash(cx + dx, cy + dy, cz + dz);
          const jx = (_rand(h) - 0.5) * 0.8;
          const jy = (_rand(h + 1) - 0.5) * 0.8;
          const jz = (_rand(h + 2) - 0.5) * 0.8;
          const px = cx + dx + 0.5 + jx;
          const py = cy + dy + 0.5 + jy;
          const pz = cz + dz + 0.5 + jz;
          const ddx = px - x * cells, ddy = py - y * cells, ddz = pz - z * cells;
          dists.push(Math.sqrt(ddx * ddx + ddy * ddy + ddz * ddz));
        }
      }
    }
    dists.sort((a, b) => a - b);
    return dists;
  };

  return (x, y, z) => {
    const d = getDistances(x, y, z);
    if (valueFn === 'f1') return d[0];
    if (valueFn === 'f2') return d[1];
    if (valueFn === 'f2-f1') return d[1] - d[0];
    if (valueFn === 'f1+f2') return (d[0] + d[1]) * 0.5;
    return d[0];
  };
}

export class NoiseVariantBuilder {
  constructor(seed = Math.random() * 2147483647) {
    this.seed = seed | 0;
    this._noises = new Map();
  }

  ridged(octaves = 5, lacunarity = 2, gain = 0.5) {
    return this._cache('ridged', octaves, lacunarity, gain,
      () => createRidgedNoise(this.seed, octaves, lacunarity, gain));
  }

  billow(octaves = 5, lacunarity = 2, gain = 0.5) {
    return this._cache('billow', octaves, lacunarity, gain,
      () => createBillowNoise(this.seed, octaves, lacunarity, gain));
  }

  clamped(lo = 0, hi = 1, octaves = 4) {
    return this._cache('clamped', lo, hi, octaves,
      () => createClampedNoise(this.seed, lo, hi, octaves));
  }

  terraced(steps = 4, smoothness = 0.3, octaves = 4) {
    return this._cache('terraced', steps, smoothness, octaves,
      () => createTerracedNoise(this.seed, steps, smoothness, octaves));
  }

  voronoiEdge(cells = 5, jitter = 0.5) {
    return this._cache('voronoiEdge', cells, jitter, 0,
      () => createVoronoiEdgeNoise(this.seed, cells, jitter));
  }

  domainWarped(warpStrength = 0.3, warpFreq = 3) {
    return this._cache('domainWarped', warpStrength, warpFreq, 0,
      () => createDomainWarpedNoise(this.seed, warpStrength, warpFreq));
  }

  cellular(cells = 8, valueFn = 'f1') {
    return this._cache('cellular', cells, valueFn, 0,
      () => createCellularNoise(this.seed, cells, valueFn));
  }

  hybridMultiFractal(octaves = 6, lacunarity = 2, gain = 0.5) {
    return this._cache('hybridMulti', octaves, lacunarity, gain,
      () => createHybridMultiFractal(this.seed, octaves, lacunarity, gain));
  }

  _cache(key, ...args) {
    const cacheKey = `${key}_${args.join('_')}`;
    if (this._noises.has(cacheKey)) return this._noises.get(cacheKey);
    const fn = args[args.length - 1]();
    this._noises.set(cacheKey, fn);
    return fn;
  }

  clearCache() { this._noises.clear(); }
}

function _makeRng(seed) {
  return { s: seed | 0, next() { this.s = (this.s * 1664525 + 1013904223) | 0; return (this.s >>> 0) / 4294967296; } };
}

function _createBaseNoise(seed) {
  const perm = new Uint8Array(512);
  const p = new Uint8Array(256);
  const rng = _makeRng(seed);
  for (let i = 0; i < 256; i++) p[i] = i;
  for (let i = 255; i > 0; i--) { const j = Math.floor(rng.next() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];

  const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
  const lerp = (a, b, t) => a + t * (b - a);
  const grad = (h, x, y, z) => {
    const v = h & 15, u = v < 8 ? x : y, w = v < 4 ? y : (v === 12 || v === 14 ? x : z);
    return ((v & 1) ? -u : u) + ((v & 2) ? -w : w);
  };

  const noise = (x, y, z) => {
    const X = Math.floor(x) & 255, Y = Math.floor(y) & 255, Z = Math.floor(z) & 255;
    x -= Math.floor(x); y -= Math.floor(y); z -= Math.floor(z);
    const u = fade(x), v = fade(y), w = fade(z);
    const A = perm[X] + Y, AA = perm[A] + Z, AB = perm[A + 1] + Z;
    const B = perm[X + 1] + Y, BA = perm[B] + Z, BB = perm[B + 1] + Z;
    return lerp(
      lerp(lerp(grad(perm[AA], x, y, z), grad(perm[BA], x - 1, y, z), u),
           lerp(grad(perm[AB], x, y - 1, z), grad(perm[BB], x - 1, y - 1, z), u), v),
      lerp(lerp(grad(perm[AA + 1], x, y, z - 1), grad(perm[BA + 1], x - 1, y, z - 1), u),
           lerp(grad(perm[AB + 1], x, y - 1, z - 1), grad(perm[BB + 1], x - 1, y - 1, z - 1), u), v), w);
  };

  return { noise };
}

export default {
  createRidgedNoise, createBillowNoise, createClampedNoise,
  createTerracedNoise, createVoronoiEdgeNoise,
  createDomainWarpedNoise, createHybridMultiFractal, createCellularNoise,
  NoiseVariantBuilder
};
