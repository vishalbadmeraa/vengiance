let noiseNativeModule = null;
let noiseNativeLoading = false;
function getNoiseNative() {
  if (noiseNativeModule === undefined && !noiseNativeLoading) {
    noiseNativeLoading = true;
    import('./noise-native.ts').then(mod => {
      noiseNativeModule = mod;
    }).catch(() => {
      noiseNativeModule = null;
    });
  }
  return noiseNativeModule;
}

export function perlinNative(width, height, options = {}) {
  const native = getNoiseNative();
  if (native && width * height >= 256) {
    try {
      return native.perlinNative(width, height, options);
    } catch (e) { /* fallback */ }
  }
  const perlin = createPerlin(options.seed || Date.now());
  const grid = [];
  for (let y = 0; y < height; y++) {
    const row = [];
    for (let x = 0; x < width; x++) {
      row.push(perlin.noise(x / width * 4, y / height * 4, 0));
    }
    grid.push(row);
  }
  return grid;
}

export function fbmNative(width, height, octaves = 5, options = {}) {
  const native = getNoiseNative();
  if (native && width * height >= 256) {
    try {
      return native.fbmNative(width, height, octaves, options);
    } catch (e) { /* fallback */ }
  }
  const perlin = createPerlin(options.seed || Date.now());
  const grid = [];
  for (let y = 0; y < height; y++) {
    const row = [];
    for (let x = 0; x < width; x++) {
      row.push(perlin.fbm(x / width * 4, y / height * 4, 0, octaves));
    }
    grid.push(row);
  }
  return grid;
}

export function createPerlin(seed) {
  const perm = new Uint8Array(512);
  const p = new Uint8Array(256);
  const rng = { s: seed | 0, next() { this.s = (this.s * 1664525 + 1013904223) | 0; return (this.s >>> 0) / 4294967296; } };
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

  const fbm = (x, y, z, octaves = 5) => {
    let v = 0, a = 1, f = 1, m = 0;
    for (let i = 0; i < octaves; i++) { v += a * noise(x * f, y * f, z * f); m += a; a *= 0.5; f *= 2; }
    return v / m;
  };

  return { noise, fbm };
}

export function createSimplex(seed) {
  const rng = { s: seed | 0, next() { this.s = (this.s * 1664525 + 1013904223) | 0; return (this.s >>> 0) / 4294967296; } };
  const p = new Uint8Array(512);
  const perm = new Uint8Array(256);
  for (let i = 0; i < 256; i++) perm[i] = i;
  for (let i = 255; i > 0; i--) { const j = Math.floor(rng.next() * (i + 1)); [perm[i], perm[j]] = [perm[j], perm[i]]; }
  for (let i = 0; i < 512; i++) p[i] = perm[i & 255];

  const F3 = 1 / 3, G3 = 1 / 6;
  const noise3 = (x, y, z) => {
    const s = (x + y + z) * F3, i = Math.floor(x + s), j = Math.floor(y + s), k = Math.floor(z + s);
    const t = (i + j + k) * G3;
    const X0 = i - t, Y0 = j - t, Z0 = k - t;
    const x0 = x - X0, y0 = y - Y0, z0 = z - Z0;
    let i1, j1, k1, i2, j2, k2;
    if (x0 >= y0) { if (y0 >= z0) { i1 = 1; j1 = 0; k1 = 0; i2 = 1; j2 = 1; k2 = 0; } else if (x0 >= z0) { i1 = 1; j1 = 0; k1 = 0; i2 = 1; j2 = 0; k2 = 1; } else { i1 = 0; j1 = 0; k1 = 1; i2 = 1; j2 = 0; k2 = 1; } }
    else { if (y0 < z0) { i1 = 0; j1 = 0; k1 = 1; i2 = 0; j2 = 1; k2 = 1; } else if (x0 < z0) { i1 = 0; j1 = 1; k1 = 0; i2 = 0; j2 = 1; k2 = 1; } else { i1 = 0; j1 = 1; k1 = 0; i2 = 1; j2 = 1; k2 = 0; } }
    const x1 = x0 - i1 + G3, y1 = y0 - j1 + G3, z1 = z0 - k1 + G3;
    const x2 = x0 - i2 + 2*G3, y2 = y0 - j2 + 2*G3, z2 = z0 - k2 + 2*G3;
    const x3 = x0 - 1 + 3*G3, y3 = y0 - 1 + 3*G3, z3 = z0 - 1 + 3*G3;
    const ii = i & 255, jj = j & 255, kk = k & 255;
    const gi0 = p[ii + p[jj + p[kk]]] % 12, gi1 = p[ii + i1 + p[jj + j1 + p[kk + k1]]] % 12;
    const gi2 = p[ii + i2 + p[jj + j2 + p[kk + k2]]] % 12, gi3 = p[ii + 1 + p[jj + 1 + p[kk + 1]]] % 12;
    const n0 = (t = 0.6 - x0*x0 - y0*y0 - z0*z0) < 0 ? 0 : t*t*t*t * (grad3Lookup(gi0, x0, y0, z0));
    const n1 = (t = 0.6 - x1*x1 - y1*y1 - z1*z1) < 0 ? 0 : t*t*t*t * (grad3Lookup(gi1, x1, y1, z1));
    const n2 = (t = 0.6 - x2*x2 - y2*y2 - z2*z2) < 0 ? 0 : t*t*t*t * (grad3Lookup(gi2, x2, y2, z2));
    const n3 = (t = 0.6 - x3*x3 - y3*y3 - z3*z3) < 0 ? 0 : t*t*t*t * (grad3Lookup(gi3, x3, y3, z3));
    return 32 * (n0 + n1 + n2 + n3);
  };
  return { noise3 };
}

const GRAD3 = [
  [1,1,0],[-1,1,0],[1,-1,0],[-1,-1,0],[1,0,1],[-1,0,1],[1,0,-1],[-1,0,-1],
  [0,1,1],[0,-1,1],[0,1,-1],[0,-1,-1]
];
function grad3Lookup(hash, x, y, z) {
  const g = GRAD3[hash];
  return g[0]*x + g[1]*y + g[2]*z;
}
