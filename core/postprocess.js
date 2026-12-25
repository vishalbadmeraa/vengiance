// ─── SSAO Pass ────────────────────────────────────────────────────────────────

class SSAOPass {
  constructor(width, height, options = {}) {
    this.width = width;
    this.height = height;
    this.radius = options.radius ?? 30;
    this.bias = options.bias ?? 0.02;
    this.intensity = options.intensity ?? 1.0;
    this.kernelSize = options.kernelSize ?? 16;
    this.noiseSize = options.noiseSize ?? 4;

    this.kernel = this.generateKernel(this.kernelSize);
    this.noise = this.generateNoise(this.noiseSize * this.noiseSize);

    let minMag = Infinity;
    for (let i = 0; i < this.kernel.length; i++) {
      const k = this.kernel[i];
      const m = Math.sqrt(k.x * k.x + k.y * k.y);
      if (m < minMag) minMag = m;
    }
    this._minKernelMag = minMag;
  }

  generateKernel(size) {
    const kernel = [];
    for (let i = 0; i < size; i++) {
      const u1 = this._rand(i, 0);
      const u2 = this._rand(i, 1);
      const theta = 2.0 * Math.PI * u1;
      const phi = Math.acos(1.0 - 2.0 * u2);

      let x = Math.sin(phi) * Math.cos(theta);
      let y = Math.sin(phi) * Math.sin(theta);
      let z = Math.cos(phi);

      const scale = i / size;
      const lerp = 0.1 + 0.9 * scale * scale;
      x *= lerp;
      y *= lerp;
      z *= lerp;

      kernel.push({ x, y, z });
    }
    return kernel;
  }

  generateNoise(size) {
    const noise = [];
    for (let i = 0; i < size; i++) {
      for (let j = 0; j < size; j++) {
        const idx = i * size + j;
        noise.push({
          x: this._rand(idx, 2) * 2.0 - 1.0,
          y: this._rand(idx, 3) * 2.0 - 1.0,
          z: 0.0,
        });
      }
    }
    return noise;
  }

  computeDepthBuffer(colorData, width, height) {
    const pixelCount = width * height;
    const depth = new Float32Array(pixelCount);

    for (let i = 0; i < pixelCount; i++) {
      const offset = i * 4;
      const r = colorData[offset];
      const g = colorData[offset + 1];
      const b = colorData[offset + 2];
      depth[i] = 1.0 - (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255.0;
    }
    return depth;
  }

  isNoop(width) {
    return this._minKernelMag * (width || this.width) >= this.radius;
  }

  apply(depthData, normalData, width, height) {
    const w = width || this.width;
    const h = height || this.height;
    const occlusion = new Float32Array(w * h);
    const noiseW = this.noiseSize;
    const kernel = this.kernel;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = y * w + x;
        const centerDepth = depthData[idx];

        if (centerDepth < 0.001) {
          occlusion[idx] = 0.0;
          continue;
        }

        const nx = x % noiseW;
        const ny = y % noiseW;
        const noiseIdx = ny * noiseW + nx;
        const noiseVec = this.noise[noiseIdx % this.noise.length];

        let occluded = 0.0;
        const sampleCount = kernel.length;

        for (let s = 0; s < sampleCount; s++) {
          const sample = kernel[s];

          const sx = sample.x * noiseVec.x - sample.y * noiseVec.y;
          const sy = sample.x * noiseVec.y + sample.y * noiseVec.x;

          const sampleX = x + Math.round(sx * this.radius);
          const sampleY = y + Math.round(sy * this.radius);

          if (sampleX < 0 || sampleX >= w || sampleY < 0 || sampleY >= h) {
            continue;
          }

          const sampleIdx = sampleY * w + sampleX;
          const sampleDepth = depthData[sampleIdx];

          const depthDiff = centerDepth - sampleDepth;

          if (depthDiff > this.bias) {
            const dist = Math.sqrt(sx * sx + sy * sy);
            const falloff = Math.max(0.0, 1.0 - dist / (this.radius / w));
            occluded += falloff;
          }
        }

        occlusion[idx] = Math.min(1.0, occluded / sampleCount);
      }
    }
    return occlusion;
  }

  compose(colorData, occlusionData, width, height) {
    if (!occlusionData) return;
    const w = width || this.width;
    const h = height || this.height;
    const pixelCount = w * h;

    for (let i = 0; i < pixelCount; i++) {
      const offset = i * 4;
      const ao = occlusionData[i] * this.intensity;
      const factor = 1.0 - Math.min(1.0, Math.max(0.0, ao));

      colorData[offset] = colorData[offset] * factor | 0;
      colorData[offset + 1] = colorData[offset + 1] * factor | 0;
      colorData[offset + 2] = colorData[offset + 2] * factor | 0;
    }
  }

  _rand(seed, channel) {
    let h = (seed * 2654435761 + channel * 3266489917) >>> 0;
    h = ((h >> 16) ^ h) * 0x45d9f3b >>> 0;
    h = ((h >> 16) ^ h) * 0x45d9f3b >>> 0;
    h = (h >> 16) ^ h;
    return (h & 0xffff) / 0xffff;
  }
}

// ─── Bloom Pass ────────────────────────────────────────────────────────────────

class BloomPass {
  constructor(width, height, options = {}) {
    this.width = width;
    this.height = height;
    this.threshold = options.threshold ?? 0.7;
    this.intensity = options.intensity ?? 0.5;
    this.radius = options.radius ?? 8;
    this._scratch = null;
    this._tmp = null;
  }

  extractBrightPass(colorData, width, height) {
    const w = width || this.width;
    const h = height || this.height;
    const pixelCount = w * h;
    const len = pixelCount * 4;

    if (!this._scratch || this._scratch.length !== len) {
      this._scratch = new Uint8ClampedArray(len);
    }
    const bright = this._scratch;
    const thresholdLum = this.threshold * 255;
    const data = colorData;

    for (let off = 0; off < len; off += 4) {
      const r = data[off];
      const g = data[off + 1];
      const b = data[off + 2];

      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;

      if (lum > thresholdLum) {
        const boost = (lum - thresholdLum) / (255 - thresholdLum);
        const scale = 1.0 + boost;
        const vr = r * scale;
        const vg = g * scale;
        const vb = b * scale;
        bright[off] = vr > 255 ? 255 : vr | 0;
        bright[off + 1] = vg > 255 ? 255 : vg | 0;
        bright[off + 2] = vb > 255 ? 255 : vb | 0;
        bright[off + 3] = 255;
      } else {
        bright[off] = 0;
        bright[off + 1] = 0;
        bright[off + 2] = 0;
        bright[off + 3] = 0;
      }
    }
    return bright;
  }

  gaussianBlur(data, width, height, radius) {
    const w = width || this.width;
    const h = height || this.height;
    const r = radius || this.radius;
    const pixelCount = w * h;
    const len = pixelCount * 4;

    if (!this._tmp || this._tmp.length !== len) {
      this._tmp = new Uint8ClampedArray(len);
    }
    const tmp = this._tmp;
    const dst = this._scratch || (this._scratch = new Uint8ClampedArray(len));

    const kernelSize = r * 2 + 1;
    const kernel = new Float32Array(kernelSize);
    const sigma = r / 2.5;
    const sig2 = 2.0 * sigma * sigma;
    let sum = 0;
    for (let i = 0; i < kernelSize; i++) {
      const x = i - r;
      kernel[i] = Math.exp(-(x * x) / sig2);
      sum += kernel[i];
    }
    for (let i = 0; i < kernelSize; i++) kernel[i] /= sum;

    const lastX = w - 1;
    const lastY = h - 1;
    const endLeadH = Math.min(r, w);
    const endInterH = w - r;
    const endLeadV = Math.min(r, h);
    const endInterV = h - r;

    for (let y = 0; y < h; y++) {
      const yOff = y * w;
      const rowBase = yOff * 4;
      let x = 0;

      for (; x < endLeadH; x++) {
        let rs = 0, gs = 0, bs = 0;
        for (let k = -r; k <= r; k++) {
          let sx = x + k;
          if (sx < 0) sx = 0;
          else if (sx > lastX) sx = lastX;
          const o = (yOff + sx) * 4;
          const wt = kernel[k + r];
          rs += data[o] * wt;
          gs += data[o + 1] * wt;
          bs += data[o + 2] * wt;
        }
        const o = rowBase + x * 4;
        tmp[o] = rs > 255 ? 255 : rs < 0 ? 0 : rs | 0;
        tmp[o + 1] = gs > 255 ? 255 : gs < 0 ? 0 : gs | 0;
        tmp[o + 2] = bs > 255 ? 255 : bs < 0 ? 0 : bs | 0;
        tmp[o + 3] = data[o + 3];
      }

      for (; x < endInterH; x++) {
        let rs = 0, gs = 0, bs = 0;
        const base = rowBase + x * 4;
        for (let k = -r; k <= r; k++) {
          const o = base + (k << 2);
          const wt = kernel[k + r];
          rs += data[o] * wt;
          gs += data[o + 1] * wt;
          bs += data[o + 2] * wt;
        }
        tmp[base] = rs > 255 ? 255 : rs < 0 ? 0 : rs | 0;
        tmp[base + 1] = gs > 255 ? 255 : gs < 0 ? 0 : gs | 0;
        tmp[base + 2] = bs > 255 ? 255 : bs < 0 ? 0 : bs | 0;
        tmp[base + 3] = data[base + 3];
      }

      for (; x < w; x++) {
        let rs = 0, gs = 0, bs = 0;
        for (let k = -r; k <= r; k++) {
          let sx = x + k;
          if (sx < 0) sx = 0;
          else if (sx > lastX) sx = lastX;
          const o = (yOff + sx) * 4;
          const wt = kernel[k + r];
          rs += data[o] * wt;
          gs += data[o + 1] * wt;
          bs += data[o + 2] * wt;
        }
        const o = rowBase + x * 4;
        tmp[o] = rs > 255 ? 255 : rs < 0 ? 0 : rs | 0;
        tmp[o + 1] = gs > 255 ? 255 : gs < 0 ? 0 : gs | 0;
        tmp[o + 2] = bs > 255 ? 255 : bs < 0 ? 0 : bs | 0;
        tmp[o + 3] = data[o + 3];
      }
    }

    for (let y = 0; y < h; y++) {
      const yOff = y * w;
      const rowBase = yOff * 4;
      let x = 0;

      if (y < endLeadV || y > lastY - r) {
        for (x = 0; x < w; x++) {
          let rs = 0, gs = 0, bs = 0;
          for (let k = -r; k <= r; k++) {
            let sy = y + k;
            if (sy < 0) sy = 0;
            else if (sy > lastY) sy = lastY;
            const o = (sy * w + x) * 4;
            const wt = kernel[k + r];
            rs += tmp[o] * wt;
            gs += tmp[o + 1] * wt;
            bs += tmp[o + 2] * wt;
          }
          const o = rowBase + x * 4;
          dst[o] = rs > 255 ? 255 : rs < 0 ? 0 : rs | 0;
          dst[o + 1] = gs > 255 ? 255 : gs < 0 ? 0 : gs | 0;
          dst[o + 2] = bs > 255 ? 255 : bs < 0 ? 0 : bs | 0;
          dst[o + 3] = tmp[o + 3];
        }
        continue;
      }

      for (; x < w; x++) {
        let rs = 0, gs = 0, bs = 0;
        const base = rowBase + x * 4;
        for (let k = -r; k <= r; k++) {
          const o = base + ((k * w) << 2);
          const wt = kernel[k + r];
          rs += tmp[o] * wt;
          gs += tmp[o + 1] * wt;
          bs += tmp[o + 2] * wt;
        }
        dst[base] = rs > 255 ? 255 : rs < 0 ? 0 : rs | 0;
        dst[base + 1] = gs > 255 ? 255 : gs < 0 ? 0 : gs | 0;
        dst[base + 2] = bs > 255 ? 255 : bs < 0 ? 0 : bs | 0;
        dst[base + 3] = tmp[base + 3];
      }
    }

    return dst;
  }

  compose(colorData, bloomData, width, height) {
    const w = width || this.width;
    const h = height || this.height;
    const pixelCount = w * h;

    for (let i = 0; i < pixelCount; i++) {
      const off = i * 4;
      const vr = colorData[off] + bloomData[off] * this.intensity;
      const vg = colorData[off + 1] + bloomData[off + 1] * this.intensity;
      const vb = colorData[off + 2] + bloomData[off + 2] * this.intensity;
      colorData[off] = vr > 255 ? 255 : vr | 0;
      colorData[off + 1] = vg > 255 ? 255 : vg | 0;
      colorData[off + 2] = vb > 255 ? 255 : vb | 0;
    }
  }
}

// ─── Color Grading Pass ────────────────────────────────────────────────────────

class ColorGradingPass {
  constructor(options = {}) {
    this.temperature = options.temperature ?? 0;
    this.tint = options.tint ?? 0;
    this.contrast = options.contrast ?? 1.0;
    this.saturation = options.saturation ?? 1.0;
    this.exposure = options.exposure ?? 1.0;
    this.vignette = options.vignette ?? 0.3;
    this.lift = options.lift ?? { r: 0, g: 0, b: 0 };
    this.gamma = options.gamma ?? { r: 1, g: 1, b: 1 };
    this.gain = options.gain ?? { r: 1, g: 1, b: 1 };

    this._lutR = new Float64Array(256);
    this._lutG = new Float64Array(256);
    this._lutB = new Float64Array(256);
    this._vig = null;
    this._vigKey = '';
  }

  _buildLuts() {
    const t = this.temperature * 0.1;
    const ti = this.tint * 0.1;
    const invContrast = 1.0 / Math.max(0.001, this.contrast);
    const exposureScale = Math.pow(2.0, this.exposure);
    const lutR = this._lutR;
    const lutG = this._lutG;
    const lutB = this._lutB;

    for (let i = 0; i < 256; i++) {
      const v = (i / 255.0) * exposureScale;
      lutR[i] = (v + t - 0.5) * invContrast + 0.5;
      lutG[i] = (v + ti - 0.5) * invContrast + 0.5;
      lutB[i] = (v - t - 0.5) * invContrast + 0.5;
    }
  }

  _getVignette(w, h, pixelCount) {
    const vig = this.vignette;
    if (vig <= 0) return null;
    const key = w + 'x' + h + ':' + vig;
    if (this._vigKey === key && this._vig) return this._vig;
    const arr = new Float64Array(pixelCount);
    const cx = w * 0.5;
    const cy = h * 0.5;
    let i = 0;
    for (let y = 0; y < h; y++) {
      const dy = (y - cy) / cy;
      for (let x = 0; x < w; x++) {
        const dx = (x - cx) / cx;
        const dist = Math.sqrt(dx * dx + dy * dy);
        let f = 1.0 - vig * dist * dist;
        if (f < 0) f = 0;
        arr[i++] = f;
      }
    }
    this._vig = arr;
    this._vigKey = key;
    return arr;
  }

  apply(colorData, width, height) {
    const w = width;
    const h = height;
    const pixelCount = w * h;
    const data = colorData;
    const sat = this.saturation;

    this._buildLuts();
    const lutR = this._lutR;
    const lutG = this._lutG;
    const lutB = this._lutB;
    const vig = this._getVignette(w, h, pixelCount);

    const liftDef = this.lift.r === 0 && this.lift.g === 0 && this.lift.b === 0;
    const gammaDef = this.gamma.r === 1 && this.gamma.g === 1 && this.gamma.b === 1;
    const gainDef = this.gain.r === 1 && this.gain.g === 1 && this.gain.b === 1;
    const postSimple = liftDef && gammaDef && gainDef;

    if (postSimple) {
      if (vig) {
        for (let i = 0; i < pixelCount; i++) {
          const off = i * 4;
          const pr = lutR[data[off]];
          const pg = lutG[data[off + 1]];
          const pb = lutB[data[off + 2]];
          const lum = 0.2126 * pr + 0.7152 * pg + 0.0722 * pb;
          const f = vig[i];
          const vr = (lum + sat * (pr - lum)) * f * 255.0 + 0.5;
          const vg = (lum + sat * (pg - lum)) * f * 255.0 + 0.5;
          const vb = (lum + sat * (pb - lum)) * f * 255.0 + 0.5;
          data[off] = vr > 255 ? 255 : vr < 0 ? 0 : vr | 0;
          data[off + 1] = vg > 255 ? 255 : vg < 0 ? 0 : vg | 0;
          data[off + 2] = vb > 255 ? 255 : vb < 0 ? 0 : vb | 0;
        }
      } else {
        for (let i = 0; i < pixelCount; i++) {
          const off = i * 4;
          const pr = lutR[data[off]];
          const pg = lutG[data[off + 1]];
          const pb = lutB[data[off + 2]];
          const lum = 0.2126 * pr + 0.7152 * pg + 0.0722 * pb;
          const vr = (lum + sat * (pr - lum)) * 255.0 + 0.5;
          const vg = (lum + sat * (pg - lum)) * 255.0 + 0.5;
          const vb = (lum + sat * (pb - lum)) * 255.0 + 0.5;
          data[off] = vr > 255 ? 255 : vr < 0 ? 0 : vr | 0;
          data[off + 1] = vg > 255 ? 255 : vg < 0 ? 0 : vg | 0;
          data[off + 2] = vb > 255 ? 255 : vb < 0 ? 0 : vb | 0;
        }
      }
    } else {
      const liR = this.lift.r, liG = this.lift.g, liB = this.lift.b;
      const giR = 1.0 / Math.max(0.001, this.gamma.r);
      const giG = 1.0 / Math.max(0.001, this.gamma.g);
      const giB = 1.0 / Math.max(0.001, this.gamma.b);
      const gaR = this.gain.r, gaG = this.gain.g, gaB = this.gain.b;

      if (vig) {
        for (let i = 0; i < pixelCount; i++) {
          const off = i * 4;
          const pr = lutR[data[off]];
          const pg = lutG[data[off + 1]];
          const pb = lutB[data[off + 2]];
          const lum = 0.2126 * pr + 0.7152 * pg + 0.0722 * pb;
          let sr = lum + sat * (pr - lum);
          let sg = lum + sat * (pg - lum);
          let sb = lum + sat * (pb - lum);
          sr = Math.pow(Math.max(0, sr + liR), giR) * gaR;
          sg = Math.pow(Math.max(0, sg + liG), giG) * gaG;
          sb = Math.pow(Math.max(0, sb + liB), giB) * gaB;
          const f = vig[i];
          const vr = sr * f * 255.0 + 0.5;
          const vg = sg * f * 255.0 + 0.5;
          const vb = sb * f * 255.0 + 0.5;
          data[off] = vr > 255 ? 255 : vr < 0 ? 0 : vr | 0;
          data[off + 1] = vg > 255 ? 255 : vg < 0 ? 0 : vg | 0;
          data[off + 2] = vb > 255 ? 255 : vb < 0 ? 0 : vb | 0;
        }
      } else {
        for (let i = 0; i < pixelCount; i++) {
          const off = i * 4;
          const pr = lutR[data[off]];
          const pg = lutG[data[off + 1]];
          const pb = lutB[data[off + 2]];
          const lum = 0.2126 * pr + 0.7152 * pg + 0.0722 * pb;
          let sr = lum + sat * (pr - lum);
          let sg = lum + sat * (pg - lum);
          let sb = lum + sat * (pb - lum);
          sr = Math.pow(Math.max(0, sr + liR), giR) * gaR;
          sg = Math.pow(Math.max(0, sg + liG), giG) * gaG;
          sb = Math.pow(Math.max(0, sb + liB), giB) * gaB;
          const vr = sr * 255.0 + 0.5;
          const vg = sg * 255.0 + 0.5;
          const vb = sb * 255.0 + 0.5;
          data[off] = vr > 255 ? 255 : vr < 0 ? 0 : vr | 0;
          data[off + 1] = vg > 255 ? 255 : vg < 0 ? 0 : vg | 0;
          data[off + 2] = vb > 255 ? 255 : vb < 0 ? 0 : vb | 0;
        }
      }
    }
  }
}

// ─── Post-Process Stack ────────────────────────────────────────────────────────

class PostProcessStack {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.passes = [];
  }

  addPass(pass) {
    this.passes.push(pass);
    return this;
  }

  run(framebuffer) {
    const data = framebuffer.data;
    const w = framebuffer.width || this.width;
    const h = framebuffer.height || this.height;

    for (const pass of this.passes) {
      if (pass instanceof SSAOPass) {
        if (pass.isNoop(w)) continue;
        const depth = pass.computeDepthBuffer(data, w, h);
        const occlusion = pass.apply(depth, null, w, h);
        pass.compose(data, occlusion, w, h);
      } else if (pass instanceof BloomPass) {
        const bright = pass.extractBrightPass(data, w, h);
        const blurred = pass.gaussianBlur(bright, w, h, pass.radius);
        pass.compose(data, blurred, w, h);
      } else if (pass instanceof ColorGradingPass) {
        pass.apply(data, w, h);
      } else {
        if (typeof pass.apply === 'function') {
          pass.apply(data, w, h);
        }
      }
    }
  }

  static defaultStack(width, height) {
    const stack = new PostProcessStack(width, height);
    stack.addPass(new SSAOPass(width, height));
    stack.addPass(new BloomPass(width, height));
    stack.addPass(new ColorGradingPass({ saturation: 1.30, contrast: 1.13, exposure: 1.04, vignette: 0.38 }));
    return stack;
  }
  static animeStack(width, height) {
    const s = PostProcessStack.defaultStack(width, height);
    s.passes[2].saturation = 1.30;
    s.passes[2].contrast = 1.13;
    s.passes[2].temperature = 0.03;
    s.passes[2].vignette = 0.38;
    return s;
  }
}

// ─── Exports ──────────────────────────────────────────────────────────────────

export { SSAOPass, BloomPass, ColorGradingPass, PostProcessStack };