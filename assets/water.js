import { Vec3, Noise, Random } from '../core/math.js';

function bitReverse(x, log2n) {
  let r = 0;
  for (let i = 0; i < log2n; i++) {
    r = (r << 1) | (x & 1);
    x >>= 1;
  }
  return r;
}

function fft1d(data, n, inverse) {
  const log2n = Math.round(Math.log2(n));
  for (let i = 0; i < n; i++) {
    const j = bitReverse(i, log2n);
    if (j > i) {
      const ri = i * 2, rj = j * 2;
      const ii = ri + 1, ij = rj + 1;
      let tmp = data[ri]; data[ri] = data[rj]; data[rj] = tmp;
      tmp = data[ii]; data[ii] = data[ij]; data[ij] = tmp;
    }
  }
  const sign = inverse ? 1 : -1;
  for (let len = 2; len <= n; len <<= 1) {
    const halfLen = len >> 1;
    const wAngle = sign * Math.PI / halfLen;
    const wReal = Math.cos(wAngle);
    const wImag = Math.sin(wAngle);
    for (let i = 0; i < n; i += len) {
      let wr = 1, wi = 0;
      for (let j = 0; j < halfLen; j++) {
        const i1 = (i + j) * 2;
        const i2 = (i + j + halfLen) * 2;
        const tr = data[i2] * wr - data[i2 + 1] * wi;
        const ti = data[i2] * wi + data[i2 + 1] * wr;
        data[i2] = data[i1] - tr;
        data[i2 + 1] = data[i1 + 1] - ti;
        data[i1] += tr;
        data[i1 + 1] += ti;
        const nwr = wr * wReal - wi * wImag;
        wi = wr * wImag + wi * wReal;
        wr = nwr;
      }
    }
  }
  if (inverse) {
    const invN = 1 / n;
    for (let i = 0; i < n * 2; i++) data[i] *= invN;
  }
}

function fft2d(data, n, inverse) {
  const rowLen = n * 2;
  for (let i = 0; i < n; i++) {
    const row = data.subarray(i * rowLen, i * rowLen + rowLen);
    fft1d(row, n, inverse);
  }
  const col = new Float32Array(n * 2);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      col[i * 2] = data[i * rowLen + j * 2];
      col[i * 2 + 1] = data[i * rowLen + j * 2 + 1];
    }
    fft1d(col, n, inverse);
    for (let i = 0; i < n; i++) {
      data[i * rowLen + j * 2] = col[i * 2];
      data[i * rowLen + j * 2 + 1] = col[i * 2 + 1];
    }
  }
}

function gaussianPair(rng) {
  const u1 = rng();
  const u2 = rng();
  const r = Math.sqrt(-2 * Math.log(u1 + 1e-10));
  const theta = 2 * Math.PI * u2;
  return [r * Math.cos(theta), r * Math.sin(theta)];
}

class TessendorfOcean {
  constructor(size = 256, patchSize = 100, options = {}) {
    this.size = size;
    this.patchSize = patchSize;
    this.windSpeed = options.windSpeed ?? 10;
    this.windDirX = options.windDirX ?? 1;
    this.windDirZ = options.windDirZ ?? 0;
    this.amplitude = options.amplitude ?? 0.02;
    this.gravity = options.gravity ?? 9.81;
    this.looptime = options.looptime ?? 100;
    this.spectrum = new Float32Array(size * size * 2);
    this.randomPhases = new Float32Array(size * size * 2);
    this.heightField = new Float32Array(size * size);
    this.time = 0;
    this._seed = options.seed ?? 42;
    this._generateInitialSpectrum();
  }

  _rng() {
    this._seed = (this._seed * 1664525 + 1013904223) & 0xffffffff;
    return (this._seed >>> 0) / 4294967296;
  }

  setSeed(seed) {
    this._seed = seed;
    this._generateInitialSpectrum();
  }

  setWind(speed, direction) {
    this.windSpeed = speed;
    this.windDirX = direction.x ?? direction[0] ?? direction;
    this.windDirZ = direction.z ?? direction[1] ?? 0;
    const len = Math.sqrt(this.windDirX * this.windDirX + this.windDirZ * this.windDirZ);
    if (len > 0) { this.windDirX /= len; this.windDirZ /= len; }
    this._generateInitialSpectrum();
  }

  _generateInitialSpectrum() {
    const N = this.size;
    const L = this.patchSize;
    const windX = this.windDirX;
    const windZ = this.windDirZ;
    const V = this.windSpeed;
    const A = this.amplitude;
    const g = this.gravity;
    const Lwind = V * V / g;

    for (let i = 0; i < N; i++) {
      for (let j = 0; j < N; j++) {
        const idx = (i * N + j) * 2;
        const kx = (2 * Math.PI / L) * (i < N / 2 ? i : i - N);
        const kz = (2 * Math.PI / L) * (j < N / 2 ? j : j - N);
        const k2 = kx * kx + kz * kz;
        let Pk = 0;
        if (k2 > 1e-8) {
          const k = Math.sqrt(k2);
          const kL = k * Lwind;
          const expTerm = Math.exp(-1 / (kL * kL));
          const kDotW = (kx * windX + kz * windZ) / k;
          const dirTerm = Math.max(0, kDotW * kDotW);
          Pk = A * expTerm / (k2 * k2) * dirTerm;
        }
        const [g1, g2] = gaussianPair(() => this._rng());
        const sqrtP = Math.sqrt(Pk);
        this.randomPhases[idx] = g1 * sqrtP / Math.SQRT2;
        this.randomPhases[idx + 1] = g2 * sqrtP / Math.SQRT2;
      }
    }
  }

  _dispersion(k) {
    return Math.sqrt(this.gravity * k);
  }

  generateHeightfield(time) {
    const N = this.size;
    const L = this.patchSize;
    const work = new Float32Array(this.spectrum);

    for (let i = 0; i < N; i++) {
      for (let j = 0; j < N; j++) {
        const idx = (i * N + j) * 2;
        const kx = (2 * Math.PI / L) * (i < N / 2 ? i : i - N);
        const kz = (2 * Math.PI / L) * (j < N / 2 ? j : j - N);
        const k = Math.sqrt(kx * kx + kz * kz);
        const omega = this._dispersion(Math.max(k, 1e-8));
        const ct = Math.cos(omega * time);
        const st = Math.sin(omega * time);

        const h0r = this.randomPhases[idx];
        const h0i = this.randomPhases[idx + 1];

        const iNeg = ((-i + N) % N + N) % N;
        const jNeg = ((-j + N) % N + N) % N;
        const negIdx = (iNeg * N + jNeg) * 2;
        const h0NegR = this.randomPhases[negIdx];
        const h0NegI = this.randomPhases[negIdx + 1];

        work[idx] = (h0r + h0NegR) * ct - (h0i - h0NegI) * st;
        work[idx + 1] = (h0i + h0NegI) * ct + (h0r - h0NegR) * st;
      }
    }

    fft2d(work, N, true);

    for (let i = 0; i < N * N; i++) {
      this.heightField[i] = work[i * 2];
    }

    return this.heightField;
  }

  generateMesh(time) {
    this.generateHeightfield(time);
    const N = this.size;
    const L = this.patchSize;
    const vertsPerSide = N;
    const numVerts = vertsPerSide * vertsPerSide;
    const positions = new Float32Array(numVerts * 3);
    const normals = new Float32Array(numVerts * 3);
    const uvs = new Float32Array(numVerts * 2);
    const indices = new Uint16Array((N - 1) * (N - 1) * 6);

    const dx = L / N;
    const invDx = 1 / dx;

    for (let i = 0; i < N; i++) {
      for (let j = 0; j < N; j++) {
        const vi = i * N + j;
        const px = (i / N - 0.5) * L;
        const pz = (j / N - 0.5) * L;
        const py = this.heightField[i * N + j];
        positions[vi * 3] = px;
        positions[vi * 3 + 1] = py;
        positions[vi * 3 + 2] = pz;
        uvs[vi * 2] = i / N;
        uvs[vi * 2 + 1] = j / N;
      }
    }

    for (let i = 0; i < N; i++) {
      for (let j = 0; j < N; j++) {
        const il = i > 0 ? i - 1 : i;
        const ir = i < N - 1 ? i + 1 : i;
        const jd = j > 0 ? j - 1 : j;
        const ju = j < N - 1 ? j + 1 : j;
        const dhdx = (this.heightField[ir * N + j] - this.heightField[il * N + j]) * invDx * 0.5;
        const dhdz = (this.heightField[i * N + ju] - this.heightField[i * N + jd]) * invDx * 0.5;
        const nx = -dhdx;
        const ny = 1;
        const nz = -dhdz;
        const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
        const vi = i * N + j;
        if (len > 0) {
          normals[vi * 3] = nx / len;
          normals[vi * 3 + 1] = ny / len;
          normals[vi * 3 + 2] = nz / len;
        } else {
          normals[vi * 3] = 0;
          normals[vi * 3 + 1] = 1;
          normals[vi * 3 + 2] = 0;
        }
      }
    }

    let idx = 0;
    for (let i = 0; i < N - 1; i++) {
      for (let j = 0; j < N - 1; j++) {
        const a = i * N + j;
        const b = i * N + j + 1;
        const c = (i + 1) * N + j;
        const d = (i + 1) * N + j + 1;
        indices[idx++] = a;
        indices[idx++] = c;
        indices[idx++] = b;
        indices[idx++] = b;
        indices[idx++] = c;
        indices[idx++] = d;
      }
    }

    return { positions, normals, uvs, indices };
  }

  update(dt) {
    this.time += dt;
  }

  getHeightAt(x, z, time) {
    const N = this.size;
    const L = this.patchSize;
    let h = 0;
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < N; j++) {
        const kx = (2 * Math.PI / L) * (i < N / 2 ? i : i - N);
        const kz = (2 * Math.PI / L) * (j < N / 2 ? j : j - N);
        const k = Math.sqrt(kx * kx + kz * kz);
        const omega = this._dispersion(Math.max(k, 1e-8));
        const idx = (i * N + j) * 2;
        const h0r = this.randomPhases[idx];
        const h0i = this.randomPhases[idx + 1];
        const phase = kx * x + kz * z - omega * time;
        const ct = Math.cos(phase);
        const st = Math.sin(phase);
        h += h0r * ct - h0i * st;
      }
    }
    return h;
  }

  getNormalAt(x, z, time) {
    const N = this.size;
    const L = this.patchSize;
    let dhdx = 0, dhdz = 0;
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < N; j++) {
        const kx = (2 * Math.PI / L) * (i < N / 2 ? i : i - N);
        const kz = (2 * Math.PI / L) * (j < N / 2 ? j : j - N);
        const k = Math.sqrt(kx * kx + kz * kz);
        const omega = this._dispersion(Math.max(k, 1e-8));
        const idx = (i * N + j) * 2;
        const h0r = this.randomPhases[idx];
        const h0i = this.randomPhases[idx + 1];
        const phase = kx * x + kz * z - omega * time;
        const ct = Math.cos(phase);
        const st = Math.sin(phase);
        const h = h0r * ct - h0i * st;
        dhdx += h * kx;
        dhdz += h * kz;
      }
    }
    const nx = -dhdx;
    const ny = 1;
    const nz = -dhdz;
    const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (len > 0) return new Vec3(nx / len, ny / len, nz / len);
    return new Vec3(0, 1, 0);
  }
}

class GerstnerWave {
  constructor(direction, amplitude, frequency, speed, steepness) {
    const len = Math.sqrt(direction.x * direction.x + direction.z * direction.z);
    this.direction = { x: direction.x / len, z: direction.z / len };
    this.amplitude = amplitude;
    this.frequency = frequency;
    this.speed = speed;
    this.steepness = steepness;
    this.wavenumber = frequency * frequency / 9.81;
    this.Q = steepness / (this.wavenumber * amplitude * 1);
  }
}

class GerstnerWaves {
  constructor(numWaves = 8, options = {}) {
    this.waves = [];
    this.time = 0;
    this.windSpeed = options.windSpeed ?? 10;
    this.windDirX = options.windDirX ?? 1;
    this.windDirZ = options.windDirZ ?? 0;
    this._seed = options.seed ?? 42;
    if (numWaves > 0) this.generate(numWaves, this._seed);
  }

  _rng() {
    this._seed = (this._seed * 1664525 + 1013904223) & 0xffffffff;
    return (this._seed >>> 0) / 4294967296;
  }

  addWave(direction, amplitude, frequency, speed, steepness) {
    this.waves.push(new GerstnerWave(direction, amplitude, frequency, speed, steepness));
  }

  generate(numWaves, seed) {
    this._seed = seed ?? this._seed;
    this.waves = [];
    const g = 9.81;
    const U = this.windSpeed;
    const windX = this.windDirX;
    const windZ = this.windDirZ;
    const wlen = Math.sqrt(windX * windX + windZ * windZ);
    if (wlen > 0) { windX /= wlen; windZ /= wlen; }

    const omegaPeak = 0.87 * g / U;
    const omegaMin = omegaPeak * 0.3;
    const omegaMax = omegaPeak * 3.0;

    for (let n = 0; n < numWaves; n++) {
      const u = this._rng();
      const omega = omegaMin + (omegaMax - omegaMin) * Math.pow(u, 0.3);
      const k = omega * omega / g;
      const alpha = 8.1e-3;
      const beta = 0.74;
      const pmSpec = alpha * g * g / (omega * omega * omega * omega * omega) *
        Math.exp(-beta * Math.pow(g / (U * omega), 4));
      const amplitude = Math.sqrt(pmSpec * (omegaMax - omegaMin) / numWaves * 2);

      const angle = (this._rng() - 0.5) * Math.PI * 2;
      const spread = Math.pow(Math.cos(angle), 2);
      const dir = {
        x: windX * Math.cos(angle) - windZ * Math.sin(angle),
        z: windZ * Math.cos(angle) + windX * Math.sin(angle)
      };
      const dlen = Math.sqrt(dir.x * dir.x + dir.z * dir.z);
      if (dlen > 0) { dir.x /= dlen; dir.z /= dlen; }

      const steepness = (0.3 + this._rng() * 0.5) * spread;
      const speed = omega / k;

      if (amplitude > 0.001) {
        this.waves.push(new GerstnerWave(dir, amplitude * spread, omega, speed, steepness));
      }
    }

    const totalAmp = this.waves.reduce((s, w) => s + w.amplitude, 0);
    for (const w of this.waves) {
      w.Q = w.steepness / (w.wavenumber * totalAmp * 1);
    }
  }

  getHeightAt(x, z, time) {
    let h = 0;
    const t = time ?? this.time;
    for (const w of this.waves) {
      const phase = w.frequency * t + w.wavenumber * (w.direction.x * x + w.direction.z * z);
      h += w.amplitude * Math.sin(phase);
    }
    return h;
  }

  getDisplacementAt(x, z, time) {
    let dx = 0, dy = 0, dz = 0;
    const t = time ?? this.time;
    for (const w of this.waves) {
      const phase = w.frequency * t + w.wavenumber * (w.direction.x * x + w.direction.z * z);
      const cosP = Math.cos(phase);
      const sinP = Math.sin(phase);
      const QiAi = w.Q * w.amplitude;
      dx -= QiAi * w.direction.x * cosP;
      dz -= QiAi * w.direction.z * cosP;
      dy += w.amplitude * sinP;
    }
    return new Vec3(dx, dy, dz);
  }

  getNormalAt(x, z, time) {
    const t = time ?? this.time;
    let ddx = 1, ddz = 0, ddyx = 0, ddyz = 0, dzx = 0, dzz = 1;
    for (const w of this.waves) {
      const phase = w.frequency * t + w.wavenumber * (w.direction.x * x + w.direction.z * z);
      const cosP = Math.cos(phase);
      const sinP = Math.sin(phase);
      const k = w.wavenumber;
      const QiAi = w.Q * w.amplitude;
      const s = sinP;
      const c = cosP;
      const dxk = QiAi * w.direction.x * k;
      const dzk = QiAi * w.direction.z * k;
      ddx += dxk * w.direction.x * s;
      ddz += dzk * w.direction.z * s;
      dzx += dxk * w.direction.z * s;
      ddyx += w.amplitude * k * w.direction.x * c;
      ddyz += w.amplitude * k * w.direction.z * c;
    }
    const Tx = { x: ddx, y: ddyx, z: dzx };
    const Tz = { x: ddz, y: ddyz, z: dzz };
    const nx = Tx.y * Tz.z - Tx.z * Tz.y;
    const ny = Tx.z * Tz.x - Tx.x * Tz.z;
    const nz = Tx.x * Tz.y - Tx.y * Tz.x;
    const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (len > 0) return new Vec3(nx / len, ny / len, nz / len);
    return new Vec3(0, 1, 0);
  }

  generateMesh(width, depth, segments, time) {
    const t = time ?? this.time;
    const numSegs = segments || 64;
    const verts = (numSegs + 1) * (numSegs + 1);
    const positions = new Float32Array(verts * 3);
    const normals = new Float32Array(verts * 3);
    const uvs = new Float32Array(verts * 2);
    const indices = new Uint16Array(numSegs * numSegs * 6);

    const hw = width / 2;
    const hd = depth / 2;
    const dx = width / numSegs;
    const dz = depth / numSegs;

    for (let i = 0; i <= numSegs; i++) {
      for (let j = 0; j <= numSegs; j++) {
        const px = -hw + i * dx;
        const pz = -hd + j * dz;
        const disp = this.getDisplacementAt(px, pz, t);
        const vi = i * (numSegs + 1) + j;
        positions[vi * 3] = px + disp.x;
        positions[vi * 3 + 1] = disp.y;
        positions[vi * 3 + 2] = pz + disp.z;
        uvs[vi * 2] = i / numSegs;
        uvs[vi * 2 + 1] = j / numSegs;
      }
    }

    for (let i = 0; i <= numSegs; i++) {
      for (let j = 0; j <= numSegs; j++) {
        const px = -hw + i * dx;
        const pz = -hd + j * dz;
        const n = this.getNormalAt(px, pz, t);
        const vi = i * (numSegs + 1) + j;
        normals[vi * 3] = n.x;
        normals[vi * 3 + 1] = n.y;
        normals[vi * 3 + 2] = n.z;
      }
    }

    let idx = 0;
    for (let i = 0; i < numSegs; i++) {
      for (let j = 0; j < numSegs; j++) {
        const a = i * (numSegs + 1) + j;
        const b = i * (numSegs + 1) + j + 1;
        const c = (i + 1) * (numSegs + 1) + j;
        const d = (i + 1) * (numSegs + 1) + j + 1;
        indices[idx++] = a; indices[idx++] = c; indices[idx++] = b;
        indices[idx++] = b; indices[idx++] = c; indices[idx++] = d;
      }
    }

    return { positions, normals, uvs, indices };
  }

  update(dt) {
    this.time += dt;
  }
}

class WaterSurface {
  constructor(type = 'tessendorf', options = {}) {
    this.type = type;
    this.color = options.color ? new Vec3(options.color.x, options.color.y, options.color.z) : new Vec3(0.02, 0.1, 0.25);
    this.shallowColor = options.shallowColor ? new Vec3(options.shallowColor.x, options.shallowColor.y, options.shallowColor.z) : new Vec3(0.0, 0.3, 0.2);
    this.transparency = options.transparency ?? 0.6;
    this.waveHeight = options.waveHeight ?? 1;
    this.foam = options.foam ?? false;
    this.foamTexture = options.foamTexture ?? null;

    if (type === 'gerstner') {
      this.ocean = new GerstnerWaves(options.numWaves ?? 16, options);
    } else {
      this.ocean = new TessendorfOcean(options.size ?? 256, options.patchSize ?? 100, options);
    }
    this.mesh = null;
  }

  switchType(type) {
    if (type === this.type) return;
    const options = {};
    if (type === 'gerstner') {
      this.ocean = new GerstnerWaves(16, { windSpeed: 10, seed: Date.now() });
    } else {
      this.ocean = new TessendorfOcean(256, 100, { windSpeed: 10 });
    }
    this.type = type;
    this.mesh = null;
  }

  update(dt) {
    this.ocean.time += dt;
    if (this.type === 'gerstner') {
      this.mesh = this.ocean.generateMesh(200, 200, 128);
    } else {
      this.mesh = this.ocean.generateMesh(this.ocean.time);
    }
  }

  getHeightAt(x, z) {
    const h = this.ocean.getHeightAt(x, z, this.ocean.time);
    return h * this.waveHeight;
  }

  getNormalAt(x, z) {
    return this.ocean.getNormalAt(x, z, this.ocean.time);
  }

  getMesh() {
    return this.mesh || { positions: new Float32Array(0), normals: new Float32Array(0), uvs: new Float32Array(0), indices: new Uint16Array(0) };
  }

  setColor(color) {
    this.color = color instanceof Vec3 ? color : new Vec3(color.x, color.y, color.z);
  }

  setShallowColor(color) {
    this.shallowColor = color instanceof Vec3 ? color : new Vec3(color.x, color.y, color.z);
  }

  setTransparency(t) {
    this.transparency = Math.max(0, Math.min(1, t));
  }
}

class ShallowWater {
  constructor(width, height, dx = 1) {
    this.width = width;
    this.height = height;
    this.dx = dx;
    this.gravity = 9.81;
    this.viscosity = 0.001;
    this.boundaryType = 'reflective';
    this.size = width * height;

    this.h = new Float32Array(this.size);
    this.hu = new Float32Array(this.size);
    this.hv = new Float32Array(this.size);
    this.bedElevation = new Float32Array(this.size);
    this._flux = new Float32Array(this.size * 3);
    this._hNew = new Float32Array(this.size);
    this._huNew = new Float32Array(this.size);
    this._hvNew = new Float32Array(this.size);

    for (let i = 0; i < this.size; i++) this.h[i] = 0;
  }

  _idx(i, j) {
    return i * this.height + j;
  }

  _idxClamped(i, j) {
    if (this.boundaryType === 'periodic') {
      i = ((i % this.width) + this.width) % this.width;
      j = ((j % this.height) + this.height) % this.height;
      return i * this.height + j;
    }
    const ci = Math.max(0, Math.min(this.width - 1, i));
    const cj = Math.max(0, Math.min(this.height - 1, j));
    return ci * this.height + cj;
  }

  setBedElevation(elevation) {
    if (elevation instanceof Float32Array) {
      this.bedElevation.set(elevation);
    } else {
      for (let i = 0; i < this.width && i < elevation.length; i++) {
        for (let j = 0; j < this.height && j < elevation[i].length; j++) {
          this.bedElevation[this._idx(i, j)] = elevation[i][j];
        }
      }
    }
  }

  initialize(dropX, dropZ, dropRadius, dropHeight) {
    for (let i = 0; i < this.width; i++) {
      for (let j = 0; j < this.height; j++) {
        const px = (i + 0.5) * this.dx;
        const pz = (j + 0.5) * this.dx;
        const dist = Math.sqrt((px - dropX) ** 2 + (pz - dropZ) ** 2);
        if (dist < dropRadius) {
          const weight = 0.5 + 0.5 * Math.cos(Math.PI * dist / dropRadius);
          this.h[this._idx(i, j)] += dropHeight * weight;
        }
      }
    }
  }

  step(dt) {
    const g = this.gravity;
    const nu = this.viscosity;
    const dx = this.dx;
    const n = this.width;
    const m = this.height;

    const _hNew = this._hNew;
    const _huNew = this._huNew;
    const _hvNew = this._hvNew;

    _hNew.set(this.h);
    _huNew.set(this.hu);
    _hvNew.set(this.hv);

    for (let i = 0; i < n; i++) {
      for (let j = 0; j < m; j++) {
        const idx = this._idx(i, j);
        const hL = this.h[this._idxClamped(i - 1, j)];
        const hR = this.h[this._idxClamped(i + 1, j)];
        const hD = this.h[this._idxClamped(i, j - 1)];
        const hU = this.h[this._idxClamped(i, j + 1)];
        const huL = this.hu[this._idxClamped(i - 1, j)];
        const huR = this.hu[this._idxClamped(i + 1, j)];
        const hvD = this.hv[this._idxClamped(i, j - 1)];
        const hvU = this.hv[this._idxClamped(i, j + 1)];
        const bedL = this.bedElevation[this._idxClamped(i - 1, j)];
        const bedR = this.bedElevation[this._idxClamped(i + 1, j)];
        const bedD = this.bedElevation[this._idxClamped(i, j - 1)];
        const bedU = this.bedElevation[this._idxClamped(i, j + 1)];

        const hC = this.h[idx];
        const huC = this.hu[idx];
        const hvC = this.hv[idx];
        const bedC = this.bedElevation[idx];

        const wlL = hL + bedL;
        const wlR = hR + bedR;
        const wlD = hD + bedD;
        const wlU = hU + bedU;
        const wlC = hC + bedC;

        const hStarL = Math.max(0, wlC - bedL);
        const hStarR = Math.max(0, wlC - bedR);
        const hStarD = Math.max(0, wlC - bedD);
        const hStarU = Math.max(0, wlC - bedU);

        const fluxHX = this._hllFlux(hC, hR, huC, huR, g, 1);
        const fluxHX_L = this._hllFlux(hL, hC, huL, huC, g, 1);
        const fluxHZ = this._hllFlux(hC, hU, hvC, hvU, g, 0);
        const fluxHZ_D = this._hllFlux(hD, hC, hvD, hvC, g, 0);

        const fluxHuX = this._hllFluxHu(hC, hR, huC, huR, g);
        const fluxHuX_L = this._hllFluxHu(hL, hC, huL, huC, g);
        const fluxHvZ = this._hllFluxHv(hC, hU, hvC, hvU, g);
        const fluxHvZ_D = this._hllFluxHv(hD, hC, hvD, hvC, g);

        const bedSlopeX = g * 0.5 * (hC + hStarR) * (bedR - bedC) / dx;
        const bedSlopeZ = g * 0.5 * (hC + hStarU) * (bedU - bedC) / dx;

        _hNew[idx] -= dt / dx * (fluxHX - fluxHX_L);
        _hNew[idx] -= dt / dx * (fluxHZ - fluxHZ_D);

        _huNew[idx] -= dt / dx * (fluxHuX - fluxHuX_L);
        _huNew[idx] -= dt / dx * (this._advectionFlux(huC, hvC, g, 2));

        _hvNew[idx] -= dt / dx * (fluxHvZ - fluxHvZ_D);
        _hvNew[idx] -= dt / dx * (this._advectionFlux(hvC, huC, g, 2));

        _huNew[idx] -= dt * bedSlopeX;
        _hvNew[idx] -= dt * bedSlopeZ;

        if (nu > 0) {
          const laplHu = (this.hu[this._idxClamped(i + 1, j)] + this.hu[this._idxClamped(i - 1, j)] +
            this.hu[this._idxClamped(i, j + 1)] + this.hu[this._idxClamped(i, j - 1)] - 4 * huC) / (dx * dx);
          const laplHv = (this.hv[this._idxClamped(i + 1, j)] + this.hv[this._idxClamped(i - 1, j)] +
            this.hv[this._idxClamped(i, j + 1)] + this.hv[this._idxClamped(i, j - 1)] - 4 * hvC) / (dx * dx);
          _huNew[idx] += dt * nu * laplHu;
          _hvNew[idx] += dt * nu * laplHv;
        }

        if (_hNew[idx] < 0) _hNew[idx] = 0;
      }
    }

    this.h.set(_hNew);
    this.hu.set(_huNew);
    this.hv.set(_hvNew);
  }

  _hllFlux(hL, hR, qL, qR, g, isX) {
    if (hL < 1e-10 && hR < 1e-10) return 0;
    const cL = Math.sqrt(g * Math.max(0, hL));
    const cR = Math.sqrt(g * Math.max(0, hR));
    const uL = hL > 1e-10 ? qL / hL : 0;
    const uR = hR > 1e-10 ? qR / hR : 0;
    const sL = Math.min(uL - cL, uR - cR);
    const sR = Math.max(uL + cL, uR + cR);
    const fL = qL;
    const fR = qR;
    if (sL >= 0) return fL;
    if (sR <= 0) return fR;
    return (sR * fL - sL * fR + sL * sR * (hR - hL)) / (sR - sL);
  }

  _hllFluxHu(hL, hR, huL, huR, g) {
    if (hL < 1e-10 && hR < 1e-10) return 0;
    const cL = Math.sqrt(g * Math.max(0, hL));
    const cR = Math.sqrt(g * Math.max(0, hR));
    const uL = hL > 1e-10 ? huL / hL : 0;
    const uR = hR > 1e-10 ? huR / hR : 0;
    const sL = Math.min(uL - cL, uR - cR);
    const sR = Math.max(uL + cL, uR + cR);
    const fL = huL * uL + 0.5 * g * hL * hL;
    const fR = huR * uR + 0.5 * g * hR * hR;
    if (sL >= 0) return fL;
    if (sR <= 0) return fR;
    return (sR * fL - sL * fR + sL * sR * (huR - huL)) / (sR - sL);
  }

  _hllFluxHv(hL, hR, hvL, hvR, g) {
    if (hL < 1e-10 && hR < 1e-10) return 0;
    const cL = Math.sqrt(g * Math.max(0, hL));
    const cR = Math.sqrt(g * Math.max(0, hR));
    const uL = hL > 1e-10 ? hvL / hL : 0;
    const uR = hR > 1e-10 ? hvR / hR : 0;
    const sL = Math.min(uL - cL, uR - cR);
    const sR = Math.max(uL + cL, uR + cR);
    const fL = hvL * uL + 0.5 * g * hL * hL;
    const fR = hvR * uR + 0.5 * g * hR * hR;
    if (sL >= 0) return fL;
    if (sR <= 0) return fR;
    return (sR * fL - sL * fR + sL * sR * (hvR - hvL)) / (sR - sL);
  }

  _advectionFlux(q1, q2, g, dim) {
    return 0;
  }

  getHeightField() {
    return this.h;
  }

  getVelocityField() {
    const u = new Float32Array(this.size);
    const v = new Float32Array(this.size);
    for (let i = 0; i < this.size; i++) {
      u[i] = this.h[i] > 1e-10 ? this.hu[i] / this.h[i] : 0;
      v[i] = this.h[i] > 1e-10 ? this.hv[i] / this.h[i] : 0;
    }
    return { u, v };
  }

  setBoundary(type) {
    this.boundaryType = type;
  }
}

export { TessendorfOcean, GerstnerWaves, WaterSurface, ShallowWater };
