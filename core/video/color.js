export const LUT_PRESETS = {
  tealandorange: { description: 'Teal and Orange cinematic look', shadows: [0, 0.05, 0.1], highlights: [0.1, 0.05, 0] },
  bleachbypass: { description: 'High contrast desaturated look', shadows: [0, 0, 0.02], highlights: [0.02, 0.02, 0.02] },
  crossprocess: { description: 'Cross-processing simulation', shadows: [0.1, -0.05, -0.1], highlights: [-0.05, 0.05, 0.1] },
};

export const FILM_EMULATIONS = {
  kodakportra: {
    name: 'Kodak Portra 400',
    description: 'Warm skin tones, soft contrast, muted colors',
    lift: [-0.01, -0.005, 0.01],
    gamma: [1.05, 1.02, 0.98],
    gain: [1.05, 1.0, 0.95],
    saturation: 0.85,
    contrast: 0.95,
    temperature: 8,
    tint: 3,
    shadows: [0.02, 0.01, -0.01],
    highlights: [0.03, 0.01, -0.02],
    grain: { size: 0.8, intensity: 0.04, speed: 1.0 },
    curves: { r: [[0, 0], [0.25, 0.28], [0.5, 0.53], [0.75, 0.78], [1, 1]], g: [[0, 0], [0.25, 0.26], [0.5, 0.51], [0.75, 0.76], [1, 1]], b: [[0, 0.01], [0.25, 0.24], [0.5, 0.49], [0.75, 0.74], [1, 0.98]] },
  },
  fujivelvia: {
    name: 'Fuji Velvia 50',
    description: 'Vivid saturated colors, high contrast, deep blacks',
    lift: [0, 0, 0],
    gamma: [0.95, 0.95, 0.95],
    gain: [1.1, 1.05, 1.0],
    saturation: 1.35,
    contrast: 1.15,
    temperature: 5,
    tint: 0,
    shadows: [0, -0.02, -0.03],
    highlights: [0.02, 0.01, 0],
    grain: { size: 0.5, intensity: 0.03, speed: 1.0 },
    curves: { r: [[0, 0], [0.25, 0.22], [0.5, 0.52], [0.75, 0.8], [1, 1]], g: [[0, 0], [0.25, 0.23], [0.5, 0.51], [0.75, 0.78], [1, 1]], b: [[0, 0], [0.25, 0.24], [0.5, 0.5], [0.75, 0.76], [1, 1]] },
  },
  kodaktrix: {
    name: 'Kodak Tri-X 400',
    description: 'Classic black and white film grain',
    lift: [0, 0, 0],
    gamma: [1.1, 1.1, 1.1],
    gain: [1.0, 1.0, 1.0],
    saturation: 0.0,
    contrast: 1.2,
    temperature: 0,
    tint: 0,
    shadows: [0, 0, 0],
    highlights: [0, 0, 0],
    grain: { size: 1.2, intensity: 0.12, speed: 1.5 },
    curves: { r: [[0, 0], [0.15, 0.08], [0.5, 0.52], [0.85, 0.92], [1, 1]], g: [[0, 0], [0.15, 0.08], [0.5, 0.52], [0.85, 0.92], [1, 1]], b: [[0, 0], [0.15, 0.08], [0.5, 0.52], [0.85, 0.92], [1, 1]] },
  },
  cineon: {
    name: 'Cineon Log',
    description: 'Logarithmic encoding for film scanning',
    lift: [0, 0, 0],
    gamma: [1.2, 1.2, 1.2],
    gain: [0.9, 0.9, 0.9],
    saturation: 0.7,
    contrast: 0.85,
    temperature: 2,
    tint: 0,
    shadows: [0.05, 0.05, 0.05],
    highlights: [-0.02, -0.02, -0.02],
    grain: { size: 0.6, intensity: 0.02, speed: 1.0 },
    curves: { r: [[0, 0.01], [0.18, 0.18], [0.5, 0.5], [0.82, 0.82], [1, 0.99]], g: [[0, 0.01], [0.18, 0.18], [0.5, 0.5], [0.82, 0.82], [1, 0.99]], b: [[0, 0.01], [0.18, 0.18], [0.5, 0.5], [0.82, 0.82], [1, 0.99]] },
  },
  logc: {
    name: 'ARRI Log-C',
    description: 'Logarithmic encoding for digital cinema cameras',
    lift: [0, 0, 0],
    gamma: [1.15, 1.15, 1.15],
    gain: [0.92, 0.92, 0.92],
    saturation: 0.75,
    contrast: 0.88,
    temperature: 1,
    tint: 0,
    shadows: [0.04, 0.04, 0.04],
    highlights: [-0.01, -0.01, -0.01],
    grain: { size: 0.4, intensity: 0.015, speed: 1.0 },
    curves: { r: [[0, 0.005], [0.12, 0.12], [0.5, 0.5], [0.88, 0.88], [1, 0.995]], g: [[0, 0.005], [0.12, 0.12], [0.5, 0.5], [0.88, 0.88], [1, 0.995]], b: [[0, 0.005], [0.12, 0.12], [0.5, 0.5], [0.88, 0.88], [1, 0.995]] },
  },
};

function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function lerp(a, b, t) { return a + t * (b - a); }

function rgbToHsv(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0, s = mx === 0 ? 0 : d / mx, v = mx;
  if (d !== 0) {
    if (mx === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
    else if (mx === g) h = ((b - r) / d + 2) / 6;
    else h = ((r - g) / d + 4) / 6;
  }
  return [h, s, v];
}

function hsvToRgb(h, s, v) {
  const i = Math.floor(h * 6), f = h * 6 - i, p = v * (1 - s), q = v * (1 - f * s), t = v * (1 - (1 - f) * s);
  switch (i % 6) {
    case 0: return [v, t, p]; case 1: return [q, v, p]; case 2: return [p, v, t];
    case 3: return [p, q, v]; case 4: return [t, p, v]; case 5: return [v, p, q];
  }
  return [v, t, p];
}

function splinesFromPoints(points) {
  const n = points.length;
  if (n < 2) return (x) => x;
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const dx = new Float64Array(n - 1);
  const dy = new Float64Array(n - 1);
  const m = new Float64Array(n);
  const s = new Float64Array(n);
  for (let i = 0; i < n - 1; i++) {
    dx[i] = xs[i + 1] - xs[i];
    dy[i] = (ys[i + 1] - ys[i]) / (dx[i] || 1e-10);
  }
  m[0] = dy[0]; m[n - 1] = dy[n - 2];
  for (let i = 1; i < n - 1; i++) {
    m[i] = (dy[i - 1] + dy[i]) * 0.5;
  }
  for (let i = 0; i < n - 1; i++) {
    const a = ys[i], b = m[i], c = 3 * dy[i] - 2 * m[i] - m[i + 1], d = m[i] + m[i + 1] - 2 * dy[i];
    s[i] = a; s[i + n] = b; s[i + 2 * n] = c; s[i + 3 * n] = d;
  }
  return function evalSpline(x) {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let idx = 0;
    for (let i = 0; i < n - 1; i++) {
      if (x >= xs[i] && x <= xs[i + 1]) { idx = i; break; }
    }
    const t = (x - xs[idx]) / (dx[idx] || 1e-10);
    const t2 = t * t, t3 = t2 * t;
    return s[idx] + s[idx + n] * t + s[idx + 2 * n] * t2 + s[idx + 3 * n] * t3;
  };
}

function buildLUT3D(data, size) {
  if (!data || !size) return null;
  const lut = new Float32Array(size * size * size * 3);
  for (let b = 0; b < size; b++) {
    for (let g = 0; g < size; g++) {
      for (let r = 0; r < size; r++) {
        const idx = (b * size * size + g * size + r) * 3;
        const srcIdx = (b * size * size + g * size + r) * 3;
        if (srcIdx + 2 < data.length) {
          lut[idx] = data[srcIdx];
          lut[idx + 1] = data[srcIdx + 1];
          lut[idx + 2] = data[srcIdx + 2];
        }
      }
    }
  }
  return lut;
}

function sampleLUT3D(lut, size, r, g, b) {
  const rs = clamp01(r) * (size - 1);
  const gs = clamp01(g) * (size - 1);
  const bs = clamp01(b) * (size - 1);
  const r0 = Math.floor(rs), g0 = Math.floor(gs), b0 = Math.floor(bs);
  const r1 = Math.min(r0 + 1, size - 1), g1 = Math.min(g0 + 1, size - 1), b1 = Math.min(b0 + 1, size - 1);
  const rf = rs - r0, gf = gs - g0, bf = bs - b0;
  const s = size * 3;
  function sampleAt(ri, gi, bi) {
    const idx = (bi * size * size + gi * size + ri) * 3;
    return [lut[idx], lut[idx + 1], lut[idx + 2]];
  }
  const c000 = sampleAt(r0, g0, b0), c100 = sampleAt(r1, g0, b0);
  const c010 = sampleAt(r0, g1, b0), c110 = sampleAt(r1, g1, b0);
  const c001 = sampleAt(r0, g0, b1), c101 = sampleAt(r1, g0, b1);
  const c011 = sampleAt(r0, g1, b1), c111 = sampleAt(r1, g1, b1);
  const result = new Float64Array(3);
  for (let ch = 0; ch < 3; ch++) {
    const c00 = lerp(c000[ch], c100[ch], rf);
    const c01 = lerp(c001[ch], c101[ch], rf);
    const c10 = lerp(c010[ch], c110[ch], rf);
    const c11 = lerp(c011[ch], c111[ch], rf);
    const c0 = lerp(c00, c10, gf);
    const c1 = lerp(c01, c11, gf);
    result[ch] = lerp(c0, c1, bf);
  }
  return result;
}

function luma(r, g, b) { return 0.2126 * r + 0.7152 * g + 0.0722 * b; }

function generateGrainBuffer(width, height, intensity, speed, frame) {
  const size = width * height * 4;
  const buf = new Float32Array(size);
  const seed = frame * speed * 127.1;
  for (let i = 0; i < size; i += 4) {
    const hash = Math.sin(seed + i * 0.1031) * 43758.5453;
    const noise = (hash - Math.floor(hash)) * 2 - 1;
    buf[i] = buf[i + 1] = buf[i + 2] = noise * intensity;
    buf[i + 3] = 0;
  }
  return buf;
}

function computeLuminanceThreshold(pixels, width, height, threshold) {
  const size = width * height;
  const mask = new Float32Array(size);
  for (let i = 0; i < size; i++) {
    const idx = i * 4;
    mask[i] = luma(pixels[idx], pixels[idx + 1], pixels[idx + 2]) > threshold ? 1 : 0;
  }
  return mask;
}

function boxBlur(mask, width, height, radius) {
  const result = new Float32Array(mask.length);
  const temp = new Float32Array(mask.length);
  for (let y = 0; y < height; y++) {
    let sum = 0;
    for (let x = -radius; x <= radius; x++) {
      const sx = clamp(x, 0, width - 1);
      sum += mask[y * width + sx];
    }
    for (let x = 0; x < width; x++) {
      temp[y * width + x] = sum / (radius * 2 + 1);
      const remove = clamp(x - radius, 0, width - 1);
      const add = clamp(x + radius + 1, 0, width - 1);
      sum += mask[y * width + add] - mask[y * width + remove];
    }
  }
  for (let x = 0; x < width; x++) {
    let sum = 0;
    for (let y = -radius; y <= radius; y++) {
      const sy = clamp(y, 0, height - 1);
      sum += temp[sy * width + x];
    }
    for (let y = 0; y < height; y++) {
      result[y * width + x] = sum / (radius * 2 + 1);
      const remove = clamp(y - radius, 0, height - 1);
      const add = clamp(y + radius + 1, 0, height - 1);
      sum += temp[add * width + x] - temp[remove * width + x];
    }
  }
  return result;
}

export class ColorGrader {
  constructor() {
    this.lift = [0, 0, 0];
    this.gamma = [1, 1, 1];
    this.gain = [1, 1, 1];
    this.curves = { master: [], r: [], g: [], b: [] };
    this._splineFns = { master: null, r: null, g: null, b: null };
    this.lut = null;
    this.lutSize = 0;
    this.hsvAdjust = { shadows: [0, 0, 0], midtones: [0, 0, 0], highlights: [0, 0, 0] };
    this.splitTone = { shadows: [0, 0, 0], highlights: [0, 0, 0] };
    this.grain = { size: 1, intensity: 0, speed: 1 };
    this.halation = { enabled: false, threshold: 0.8, radius: 20, intensity: 0.3 };
    this.vignette = { enabled: false, cx: 0.5, cy: 0.5, radius: 0.5, intensity: 0.5 };
    this.chromaticAberration = { enabled: false, intensity: 0 };
    this.temperature = 0;
    this.tint = 0;
    this.saturation = 1;
    this.contrast = 1;
    this.brightness = 1;
    this.exposure = 0;
    this.pedestal = 0;
    this.gammaMaster = 1;
    this._ops = [];
    this._enabled = {
      liftGammaGain: true,
      curves: true,
      lut: true,
      hsv: true,
      splitTone: true,
      grain: true,
      halation: true,
      vignette: true,
      chromaticAberration: true,
      temperature: true,
      saturation: true,
      contrast: true,
      brightness: true,
      exposure: true,
    };
  }

  setLift(r, g, b) { this.lift = [r, g, b]; return this; }
  setGamma(r, g, b) { this.gamma = [r, g, b]; return this; }
  setGain(r, g, b) { this.gain = [r, g, b]; return this; }
  setTemperature(t) { this.temperature = t; return this; }
  setTint(t) { this.tint = t; return this; }
  setSaturation(s) { this.saturation = s; return this; }
  setContrast(c) { this.contrast = c; return this; }
  setBrightness(b) { this.brightness = b; return this; }
  setExposure(e) { this.exposure = e; return this; }
  setPedestal(p) { this.pedestal = p; return this; }
  setGammaMaster(g) { this.gammaMaster = g; return this; }

  addCurvePoint(x, y, channel = 'master') {
    if (!this.curves[channel]) this.curves[channel] = [];
    this.curves[channel].push([clamp01(x), clamp01(y)]);
    this.curves[channel].sort((a, b) => a[0] - b[0]);
    this._splineFns[channel] = splinesFromPoints(this.curves[channel]);
    return this;
  }

  clearCurves(channel) {
    this.curves[channel] = [];
    this._splineFns[channel] = null;
    return this;
  }

  applyLUT(lut3d, size) {
    if (lut3d instanceof Float32Array && size) {
      this.lut = lut3d;
      this.lutSize = size;
    } else if (Array.isArray(lut3d)) {
      const sz = size || Math.round(Math.pow(lut3d.length / 3, 1 / 3));
      this.lut = buildLUT3D(lut3d, sz);
      this.lutSize = sz;
    }
    return this;
  }

  applyPreset(name) {
    const preset = FILM_EMULATIONS[name];
    if (!preset) return this;
    this.lift = [...(preset.lift || [0, 0, 0])];
    this.gamma = [...(preset.gamma || [1, 1, 1])];
    this.gain = [...(preset.gain || [1, 1, 1])];
    this.saturation = preset.saturation ?? 1;
    this.contrast = preset.contrast ?? 1;
    this.temperature = preset.temperature ?? 0;
    this.tint = preset.tint ?? 0;
    if (preset.shadows) this.splitTone.shadows = [...preset.shadows];
    if (preset.highlights) this.splitTone.highlights = [...preset.highlights];
    if (preset.grain) this.grain = { ...preset.grain };
    if (preset.curves) {
      for (const ch of ['r', 'g', 'b']) {
        if (preset.curves[ch]) {
          this.curves[ch] = preset.curves[ch].map((p) => [...p]);
          this._splineFns[ch] = splinesFromPoints(this.curves[ch]);
        }
      }
    }
    return this;
  }

  setHSVAdjust(channel, shadows, midtones, highlights) {
    this.hsvAdjust[channel] = { shadows, midtones, highlights };
    return this;
  }

  setSplitTone(shadowColor, highlightColor) {
    this.splitTone.shadows = [...shadowColor];
    this.splitTone.highlights = [...highlightColor];
    return this;
  }

  setGrain(size, intensity, speed) {
    this.grain = { size, intensity, speed };
    return this;
  }

  setHalation(enabled, threshold = 0.8, radius = 20, intensity = 0.3) {
    this.halation = { enabled, threshold, radius, intensity };
    return this;
  }

  setVignette(enabled, cx = 0.5, cy = 0.5, radius = 0.5, intensity = 0.5) {
    this.vignette = { enabled, cx, cy, radius, intensity };
    return this;
  }

  setChromaticAberration(enabled, intensity = 1) {
    this.chromaticAberration = { enabled, intensity };
    return this;
  }

  enable(op, flag) { this._enabled[op] = flag; return this; }

  process(pixels, width, height) {
    let src = pixels;
    if (this._enabled.exposure && this.exposure !== 0) {
      src = this._applyExposure(src, width, height);
    }
    if (this._enabled.brightness && this.brightness !== 1) {
      src = this._applyBrightness(src, width, height);
    }
    if (this._enabled.contrast && this.contrast !== 1) {
      src = this._applyContrast(src, width, height);
    }
    if (this._enabled.liftGammaGain) {
      src = this._applyLiftGammaGain(src, width, height);
    }
    if (this._enabled.temperature && (this.temperature !== 0 || this.tint !== 0)) {
      src = this._applyTemperatureTint(src, width, height);
    }
    if (this._enabled.saturation && this.saturation !== 1) {
      src = this._applySaturation(src, width, height);
    }
    if (this._enabled.curves) {
      src = this._applyCurves(src, width, height);
    }
    if (this._enabled.lut && this.lut) {
      src = this._applyLUT(src, width, height);
    }
    if (this._enabled.hsv) {
      src = this._applyHSV(src, width, height);
    }
    if (this._enabled.splitTone) {
      src = this._applySplitTone(src, width, height);
    }
    if (this._enabled.grain && this.grain.intensity > 0) {
      src = this._applyGrain(src, width, height, 0);
    }
    if (this._enabled.halation && this.halation.enabled) {
      src = this._applyHalation(src, width, height);
    }
    if (this._enabled.vignette && this.vignette.enabled) {
      src = this._applyVignette(src, width, height);
    }
    if (this._enabled.chromaticAberration && this.chromaticAberration.enabled) {
      src = this._applyChromaticAberration(src, width, height);
    }
    return src;
  }

  processFrame(pixels, width, height, frame) {
    let src = pixels;
    if (this._enabled.exposure && this.exposure !== 0) src = this._applyExposure(src, width, height);
    if (this._enabled.brightness && this.brightness !== 1) src = this._applyBrightness(src, width, height);
    if (this._enabled.contrast && this.contrast !== 1) src = this._applyContrast(src, width, height);
    if (this._enabled.liftGammaGain) src = this._applyLiftGammaGain(src, width, height);
    if (this._enabled.temperature && (this.temperature !== 0 || this.tint !== 0)) src = this._applyTemperatureTint(src, width, height);
    if (this._enabled.saturation && this.saturation !== 1) src = this._applySaturation(src, width, height);
    if (this._enabled.curves) src = this._applyCurves(src, width, height);
    if (this._enabled.lut && this.lut) src = this._applyLUT(src, width, height);
    if (this._enabled.hsv) src = this._applyHSV(src, width, height);
    if (this._enabled.splitTone) src = this._applySplitTone(src, width, height);
    if (this._enabled.grain && this.grain.intensity > 0) src = this._applyGrain(src, width, height, frame);
    if (this._enabled.halation && this.halation.enabled) src = this._applyHalation(src, width, height);
    if (this._enabled.vignette && this.vignette.enabled) src = this._applyVignette(src, width, height);
    if (this._enabled.chromaticAberration && this.chromaticAberration.enabled) src = this._applyChromaticAberration(src, width, height);
    return src;
  }

  _applyExposure(px, w, h) {
    const out = new Float32Array(px.length);
    const mul = Math.pow(2, this.exposure);
    for (let i = 0; i < px.length; i += 4) {
      out[i] = clamp01(px[i] * mul);
      out[i + 1] = clamp01(px[i + 1] * mul);
      out[i + 2] = clamp01(px[i + 2] * mul);
      out[i + 3] = px[i + 3];
    }
    return out;
  }

  _applyBrightness(px, w, h) {
    const out = new Float32Array(px.length);
    const b = this.brightness;
    for (let i = 0; i < px.length; i += 4) {
      out[i] = clamp01(px[i] * b);
      out[i + 1] = clamp01(px[i + 1] * b);
      out[i + 2] = clamp01(px[i + 2] * b);
      out[i + 3] = px[i + 3];
    }
    return out;
  }

  _applyContrast(px, w, h) {
    const out = new Float32Array(px.length);
    const c = this.contrast;
    const f = (1 + c) * 0.5;
    for (let i = 0; i < px.length; i += 4) {
      out[i] = clamp01((px[i] - 0.5) * f + 0.5);
      out[i + 1] = clamp01((px[i + 1] - 0.5) * f + 0.5);
      out[i + 2] = clamp01((px[i + 2] - 0.5) * f + 0.5);
      out[i + 3] = px[i + 3];
    }
    return out;
  }

  _applyLiftGammaGain(px, w, h) {
    const out = new Float32Array(px.length);
    const [lr, lg, lb] = this.lift;
    const [gr, gg, gb] = this.gamma;
    const [kr, kg, kb] = this.gain;
    const invGammaR = 1 / (gr || 1e-10);
    const invGammaG = 1 / (gg || 1e-10);
    const invGammaB = 1 / (gb || 1e-10);
    for (let i = 0; i < px.length; i += 4) {
      let r = px[i] + lr;
      let g = px[i + 1] + lg;
      let b = px[i + 2] + lb;
      r = r <= 0 ? 0 : Math.pow(r, invGammaR);
      g = g <= 0 ? 0 : Math.pow(g, invGammaG);
      b = b <= 0 ? 0 : Math.pow(b, invGammaB);
      out[i] = clamp01(r * kr);
      out[i + 1] = clamp01(g * kg);
      out[i + 2] = clamp01(b * kb);
      out[i + 3] = px[i + 3];
    }
    return out;
  }

  _applyTemperatureTint(px, w, h) {
    const out = new Float32Array(px.length);
    const temp = this.temperature * 0.01;
    const tint = this.tint * 0.01;
    for (let i = 0; i < px.length; i += 4) {
      out[i] = clamp01(px[i] + temp * 0.1);
      out[i + 1] = clamp01(px[i + 1] + tint * 0.1);
      out[i + 2] = clamp01(px[i + 2] - temp * 0.1);
      out[i + 3] = px[i + 3];
    }
    return out;
  }

  _applySaturation(px, w, h) {
    const out = new Float32Array(px.length);
    const s = this.saturation;
    for (let i = 0; i < px.length; i += 4) {
      const lum = luma(px[i], px[i + 1], px[i + 2]);
      out[i] = clamp01(lum + (px[i] - lum) * s);
      out[i + 1] = clamp01(lum + (px[i + 1] - lum) * s);
      out[i + 2] = clamp01(lum + (px[i + 2] - lum) * s);
      out[i + 3] = px[i + 3];
    }
    return out;
  }

  _applyCurves(px, w, h) {
    const out = new Float32Array(px.length);
    const fns = this._splineFns;
    for (let i = 0; i < px.length; i += 4) {
      let r = px[i], g = px[i + 1], b = px[i + 2];
      if (fns.master) r = clamp01(fns.master(r));
      if (fns.master) g = clamp01(fns.master(g));
      if (fns.master) b = clamp01(fns.master(b));
      if (fns.r) r = clamp01(fns.r(r));
      if (fns.g) g = clamp01(fns.g(g));
      if (fns.b) b = clamp01(fns.b(b));
      out[i] = r;
      out[i + 1] = g;
      out[i + 2] = b;
      out[i + 3] = px[i + 3];
    }
    return out;
  }

  _applyLUT(px, w, h) {
    const out = new Float32Array(px.length);
    const lut = this.lut;
    const size = this.lutSize;
    for (let i = 0; i < px.length; i += 4) {
      const result = sampleLUT3D(lut, size, px[i], px[i + 1], px[i + 2]);
      out[i] = clamp01(result[0]);
      out[i + 1] = clamp01(result[1]);
      out[i + 2] = clamp01(result[2]);
      out[i + 3] = px[i + 3];
    }
    return out;
  }

  _applyHSV(px, w, h) {
    const out = new Float32Array(px.length);
    const adj = this.hsvAdjust;
    for (let i = 0; i < px.length; i += 4) {
      const lum = luma(px[i], px[i + 1], px[i + 2]);
      const zone = lum < 0.33 ? 'shadows' : lum < 0.66 ? 'midtones' : 'highlights';
      const [h, s, v] = rgbToHsv(px[i], px[i + 1], px[i + 2]);
      const [dh, ds, dv] = adj[zone] || [0, 0, 0];
      const nh = (h + dh) % 1;
      const ns = clamp01(s + ds);
      const nv = clamp01(v + dv);
      const [rr, gg, bb] = hsvToRgb(nh < 0 ? nh + 1 : nh, ns, nv);
      out[i] = clamp01(rr);
      out[i + 1] = clamp01(gg);
      out[i + 2] = clamp01(bb);
      out[i + 3] = px[i + 3];
    }
    return out;
  }

  _applySplitTone(px, w, h) {
    const out = new Float32Array(px.length);
    const [sr, sg, sb] = this.splitTone.shadows;
    const [hr, hg, hb] = this.splitTone.highlights;
    for (let i = 0; i < px.length; i += 4) {
      const lum = luma(px[i], px[i + 1], px[i + 2]);
      const shadowWeight = 1 - clamp01(lum * 2);
      const highlightWeight = clamp01((lum - 0.5) * 2);
      out[i] = clamp01(px[i] + sr * shadowWeight + hr * highlightWeight);
      out[i + 1] = clamp01(px[i + 1] + sg * shadowWeight + hg * highlightWeight);
      out[i + 2] = clamp01(px[i + 2] + sb * shadowWeight + hb * highlightWeight);
      out[i + 3] = px[i + 3];
    }
    return out;
  }

  _applyGrain(px, w, h, frame) {
    const grain = generateGrainBuffer(w, h, this.grain.intensity, this.grain.speed, frame);
    const out = new Float32Array(px.length);
    for (let i = 0; i < px.length; i += 4) {
      out[i] = clamp01(px[i] + grain[i]);
      out[i + 1] = clamp01(px[i + 1] + grain[i + 1]);
      out[i + 2] = clamp01(px[i + 2] + grain[i + 2]);
      out[i + 3] = px[i + 3];
    }
    return out;
  }

  _applyHalation(px, w, h) {
    const { threshold, radius, intensity } = this.halation;
    const lumMask = computeLuminanceThreshold(px, w, h, threshold);
    const blurred = boxBlur(lumMask, w, h, Math.max(1, Math.round(radius)));
    const out = new Float32Array(px.length);
    for (let i = 0; i < px.length; i += 4) {
      const maskVal = blurred[(i / 4) | 0] * intensity;
      out[i] = clamp01(px[i] + maskVal * 0.8);
      out[i + 1] = clamp01(px[i + 1] + maskVal * 0.2);
      out[i + 2] = clamp01(px[i + 2] + maskVal * 0.1);
      out[i + 3] = px[i + 3];
    }
    return out;
  }

  _applyVignette(px, w, h) {
    const out = new Float32Array(px.length);
    const { cx, cy, radius, intensity } = this.vignette;
    const maxDist = Math.sqrt(cx * cx + cy * cy) || 1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const dx = (x / w - cx);
        const dy = (y / h - cy);
        const dist = Math.sqrt(dx * dx + dy * dy);
        const vignette = 1 - clamp01((dist - radius * 0.5) / (radius * 0.5 + 1e-10)) * intensity;
        out[i] = clamp01(px[i] * vignette);
        out[i + 1] = clamp01(px[i + 1] * vignette);
        out[i + 2] = clamp01(px[i + 2] * vignette);
        out[i + 3] = px[i + 3];
      }
    }
    return out;
  }

  _applyChromaticAberration(px, w, h) {
    const out = new Float32Array(px.length);
    const ca = this.chromaticAberration.intensity;
    const cx = w * 0.5, cy = h * 0.5;
    const maxDist = Math.sqrt(cx * cx + cy * cy) || 1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const dx = (x - cx) / maxDist;
        const dy = (y - cy) / maxDist;
        const offsetR = ca * dx * 0.01;
        const offsetG = ca * dy * 0.01;
        const offsetB = -(ca * dx * 0.01);
        const rX = clamp(Math.round(x + offsetR * w), 0, w - 1);
        const rY = clamp(Math.round(y + offsetG * h), 0, h - 1);
        const bX = clamp(Math.round(x + offsetB * w), 0, w - 1);
        const bY = clamp(Math.round(y), 0, h - 1);
        const rIdx = (rY * w + rX) * 4;
        const gIdx = i;
        const bIdx = (bY * w + bX) * 4;
        out[i] = clamp01(px[rIdx]);
        out[i + 1] = clamp01(px[gIdx + 1]);
        out[i + 2] = clamp01(px[bIdx + 2]);
        out[i + 3] = px[i + 3];
      }
    }
    return out;
  }
}
