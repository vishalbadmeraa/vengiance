// ─── VENGIANCE Post-Processing Stack ─────────────────────────────────────────
// Canvas 2D pixel-buffer based (no WebGL), pure JavaScript.
// Chainable effects with per-effect enabled/disabled, configurable params.
// ──────────────────────────────────────────────────────────────────────────────

function toFloat(pixels) {
  if (pixels instanceof Float32Array) return pixels;
  const f = new Float32Array(pixels.length);
  for (let i = 0; i < pixels.length; i++) f[i] = pixels[i] / 255;
  return f;
}

function toUint8(data) {
  const out = new Uint8Array(data.length);
  for (let i = 0; i < data.length; i++) out[i] = Math.round(clamp(data[i]) * 255);
  return out;
}

function alloc(len) {
  return new Float32Array(len);
}

function clamp(v, lo = 0, hi = 1) {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function lum(r, g, b) {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function srgbToLinear(c) {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function linearToSrgb(c) {
  return c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
}

// ─── Kawase dual-filter bloom (6-pass) ───────────────────────────────────────

function kawaseDown(src, w, h, half) {
  const dw = Math.ceil(w * 0.5);
  const dh = Math.ceil(h * 0.5);
  const out = alloc(dw * dh * 4);
  for (let y = 0; y < dh; y++) {
    for (let x = 0; x < dw; x++) {
      const sx = x * 2, sy = y * 2;
      const r = [0, 0, 0, 0];
      let n = 0;
      for (let ky = -1; ky <= 1; ky += 2) {
        for (let kx = -1; kx <= 1; kx += 2) {
          const px = clamp(sx + kx + (half ? 0 : 1), 0, w - 1);
          const py = clamp(sy + ky + (half ? 0 : 1), 0, h - 1);
          const si = (py * w + px) * 4;
          r[0] += src[si]; r[1] += src[si + 1]; r[2] += src[si + 2]; r[3] += src[si + 3];
          n++;
        }
      }
      const di = (y * dw + x) * 4;
      for (let c = 0; c < 4; c++) out[di + c] = r[c] / n;
    }
  }
  return { data: out, width: dw, height: dh };
}

function kawaseUp(src, sw, sh, tw, th) {
  const out = alloc(tw * th * 4);
  for (let y = 0; y < th; y++) {
    for (let x = 0; x < tw; x++) {
      const sx = Math.floor(x * 0.5), sy = Math.floor(y * 0.5);
      const fx = (x * 0.5) - sx, fy = (y * 0.5) - sy;
      let r = [0, 0, 0, 0];
      for (let ky = 0; ky <= 1; ky++) {
        for (let kx = 0; kx <= 1; kx++) {
          const px = clamp(sx + kx, 0, sw - 1);
          const py = clamp(sy + ky, 0, sh - 1);
          const si = (py * sw + px) * 4;
          const wx = kx === 0 ? 1 - fx : fx;
          const wy = ky === 0 ? 1 - fy : fy;
          const w = wx * wy;
          for (let c = 0; c < 4; c++) r[c] += src[si + c] * w;
        }
      }
      const di = (y * tw + x) * 4;
      for (let c = 0; c < 4; c++) out[di + c] = r[c];
    }
  }
  return out;
}

function gaussianKernel(r) {
  const size = r * 2 + 1;
  const sigma = r / 3;
  const k = new Float32Array(size);
  const denom = 2 * sigma * sigma;
  let sum = 0;
  for (let i = 0; i < size; i++) {
    const x = i - r;
    k[i] = Math.exp(-(x * x) / denom);
    sum += k[i];
  }
  for (let i = 0; i < size; i++) k[i] /= sum;
  return k;
}

function blurH(src, w, h, kernel) {
  const r = kernel.length >> 1;
  const out = alloc(src.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const acc = [0, 0, 0, 0];
      for (let k = -r; k <= r; k++) {
        const sx = clamp(x + k, 0, w - 1);
        const si = (y * w + sx) * 4;
        const w2 = kernel[k + r];
        for (let c = 0; c < 4; c++) acc[c] += src[si + c] * w2;
      }
      for (let c = 0; c < 4; c++) out[idx + c] = acc[c];
    }
  }
  return out;
}

function blurV(src, w, h, kernel) {
  const r = kernel.length >> 1;
  const out = alloc(src.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const acc = [0, 0, 0, 0];
      for (let k = -r; k <= r; k++) {
        const sy = clamp(y + k, 0, h - 1);
        const si = (sy * w + x) * 4;
        const w2 = kernel[k + r];
        for (let c = 0; c < 4; c++) acc[c] += src[si + c] * w2;
      }
      for (let c = 0; c < 4; c++) out[idx + c] = acc[c];
    }
  }
  return out;
}

function separableBlur(src, w, h, radius) {
  const k = gaussianKernel(Math.max(1, radius));
  return blurV(blurH(src, w, h, k), w, h, k);
}

// ─── VENGIANCE_PostProcess ────────────────────────────────────────────────────

export class VENGIANCE_PostProcess {
  constructor() {
    this.stack = [];
    this._history = null;
    this._taaFrame = 0;
    this._lut3d = null;
    this._lensSeed = 0;
  }

  // ── Stack management ───────────────────────────────────────────────────────

  add(effect) {
    effect.enabled = effect.enabled !== undefined ? effect.enabled : true;
    this.stack.push(effect);
    return this;
  }

  remove(name) {
    this.stack = this.stack.filter(e => e.name !== name);
    return this;
  }

  get(name) {
    return this.stack.find(e => e.name === name);
  }

  clear() {
    this.stack = [];
    this._history = null;
    return this;
  }

  // ── Main apply ─────────────────────────────────────────────────────────────

  apply(pixels, width, height, time = 0) {
    let data = toFloat(pixels);
    const len = width * height * 4;
    const depth = this._depth;
    const velocity = this._velocity;
    const normal = this._normal;

    for (const effect of this.stack) {
      if (!effect.enabled) continue;
      data = this._runEffect(data, width, height, time, effect, depth, velocity, normal);
    }

    return toUint8(data);
  }

  _runEffect(data, w, h, t, effect, depth, vel, norm) {
    const p = effect.params || {};
    switch (effect.name) {
      case 'bloom': return this._bloom(data, w, h, p, t);
      case 'dof': return this._dof(data, w, h, p, depth);
      case 'motionBlur': return this._motionBlur(data, w, h, p, vel);
      case 'taa': return this._taa(data, w, h, p, vel);
      case 'ssao': return this._ssao(data, w, h, p, depth, norm);
      case 'ssr': return this._ssr(data, w, h, p, depth, norm);
      case 'toneMap': return this._toneMap(data, w, h, p);
      case 'colorGrading': return this._colorGrading(data, w, h, p);
      case 'vignette': return this._vignette(data, w, h, p, t);
      case 'lensFlare': return this._lensFlare(data, w, h, p, t);
      case 'chromaticAberration': return this._chromaticAberration(data, w, h, p);
      case 'filmGrain': return this._filmGrain(data, w, h, p, t);
      case 'sharpening': return this._sharpening(data, w, h, p);
      case 'fxaa': return this._fxaa(data, w, h, p);
      default: return data;
    }
  }

  setDepthBuffer(buf) { this._depth = buf; return this; }
  setVelocityBuffer(buf) { this._velocity = buf; return this; }
  setNormalBuffer(buf) { this._normal = buf; return this; }

  // ── Bloom ──────────────────────────────────────────────────────────────────

  _bloom(data, w, h, p, t) {
    const threshold = p.threshold ?? 0.7;
    let intensity = p.intensity ?? 0.3;
    const radius = p.radius ?? 4;
    const mode = p.mode ?? 'kawase';
    const len = w * h * 4;

    // adaptive bloom: auto-exposure-based threshold
    if (p.adaptive) {
      let avgLum = 0;
      for (let i = 0; i < len; i += 4) {
        avgLum += lum(data[i], data[i + 1], data[i + 2]);
      }
      avgLum /= (w * h);
      const exposure = avgLum > 0.01 ? 1 / avgLum : 1;
      const effectiveThreshold = threshold / exposure;
      const brightness = alloc(len);
      for (let i = 0; i < len; i += 4) {
        const l = lum(data[i], data[i + 1], data[i + 2]) * exposure;
        if (l > effectiveThreshold) {
          brightness[i] = data[i] * exposure;
          brightness[i + 1] = data[i + 1] * exposure;
          brightness[i + 2] = data[i + 2] * exposure;
          brightness[i + 3] = data[i + 3];
        }
      }
      let blurred;
      if (mode === 'gaussian') {
        blurred = separableBlur(brightness, w, h, radius);
      } else {
        blurred = this._kawaseBloom(brightness, w, h);
      }
      const out = alloc(len);
      for (let i = 0; i < len; i += 4) {
        out[i] = data[i] + blurred[i] * intensity;
        out[i + 1] = data[i + 1] + blurred[i + 1] * intensity;
        out[i + 2] = data[i + 2] + blurred[i + 2] * intensity;
        out[i + 3] = data[i + 3];
      }
      return out;
    }

    const bright = alloc(len);
    for (let i = 0; i < len; i += 4) {
      const l = lum(data[i], data[i + 1], data[i + 2]);
      if (l > threshold) {
        bright[i] = data[i]; bright[i + 1] = data[i + 1];
        bright[i + 2] = data[i + 2]; bright[i + 3] = data[i + 3];
      }
    }

    let blurred;
    if (mode === 'gaussian') {
      blurred = separableBlur(bright, w, h, radius);
    } else {
      blurred = this._kawaseBloom(bright, w, h);
    }

    if (p.dirtTexture) intensity *= p.dirtTexture;

    const out = alloc(len);
    for (let i = 0; i < len; i += 4) {
      out[i] = data[i] + blurred[i] * intensity;
      out[i + 1] = data[i + 1] + blurred[i + 1] * intensity;
      out[i + 2] = data[i + 2] + blurred[i + 2] * intensity;
      out[i + 3] = data[i + 3];
    }
    return out;
  }

  _kawaseBloom(data, w, h) {
    const passes = 6;
    const mips = [{ data, width: w, height: h }];
    let cur = data, cw = w, ch = h;
    for (let i = 0; i < passes; i++) {
      const half = i % 2 === 0;
      const result = kawaseDown(cur, cw, ch, half);
      mips.push(result);
      cur = result.data;
      cw = result.width;
      ch = result.height;
    }

    let upData = mips[mips.length - 1].data;
    let uw = mips[mips.length - 1].width;
    let uh = mips[mips.length - 1].height;

    for (let i = passes - 1; i >= 0; i--) {
      const target = mips[i];
      upData = kawaseUp(upData, uw, uh, target.width, target.height);
      const blend = alloc(target.width * target.height * 4);
      const tlen = target.width * target.height * 4;
      for (let j = 0; j < tlen; j++) {
        blend[j] = upData[j] + target.data[j];
      }
      upData = blend;
      uw = target.width;
      uh = target.height;
    }

    // upsample back to full size
    let result = upData;
    let rw = uw, rh = uh;
    while (rw < w || rh < h) {
      const nw = Math.min(rw * 2, w);
      const nh = Math.min(rh * 2, h);
      result = kawaseUp(result, rw, rh, nw, nh);
      rw = nw;
      rh = nh;
    }
    return result;
  }

  // ── Depth of Field ─────────────────────────────────────────────────────────

  _dof(data, w, h, p, depth) {
    if (!depth) return data;
    const focalDist = p.focalDistance ?? 5.0;
    const aperture = p.aperture ?? 0.15;
    const maxBlur = p.maxBlurRadius ?? 8;
    const bokehShape = p.bokehShape ?? 'circle';
    const fgBlur = p.foregroundBlur ?? true;
    const bgBlur = p.backgroundBlur ?? true;
    const len = w * h * 4;

    // circle of confusion
    const coc = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) {
      const diff = depth[i] - focalDist;
      const blurAmount = Math.abs(diff) * aperture;
      if (diff < 0 && !fgBlur) coc[i] = 0;
      else if (diff > 0 && !bgBlur) coc[i] = 0;
      else coc[i] = clamp(blurAmount, 0, 1) * maxBlur;
    }

    const out = alloc(len);
    const kernel = gaussianKernel(maxBlur);
    const r = kernel.length >> 1;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const cocVal = coc[y * w + x];
        if (cocVal < 0.5) {
          for (let c = 0; c < 4; c++) out[idx + c] = data[idx + c];
          continue;
        }
        const localR = Math.min(Math.round(cocVal), r);
        if (localR < 1) {
          for (let c = 0; c < 4; c++) out[idx + c] = data[idx + c];
          continue;
        }
        let acc = [0, 0, 0, 0], totalW = 0;
        for (let ky = -localR; ky <= localR; ky++) {
          for (let kx = -localR; kx <= localR; kx++) {
            // bokeh shape control
            let skip = false;
            if (bokehShape === 'hexagon') {
              const ax = Math.abs(kx), ay = Math.abs(ky);
              if (ay > localR * 0.866 && ax < localR * 0.5) skip = true;
            } else if (bokehShape === 'octagon') {
              const ax = Math.abs(kx), ay = Math.abs(ky);
              const sum = ax + ay;
              if (sum > localR * 1.414) skip = true;
            }
            if (skip) continue;

            const sx = clamp(x + kx, 0, w - 1);
            const sy = clamp(y + ky, 0, h - 1);
            const si = (sy * w + sx) * 4;
            const kw = kernel[Math.min(Math.abs(kx), r)] * kernel[Math.min(Math.abs(ky), r)];
            for (let c = 0; c < 4; c++) acc[c] += data[si + c] * kw;
            totalW += kw;
          }
        }
        if (totalW > 0) {
          for (let c = 0; c < 4; c++) out[idx + c] = acc[c] / totalW;
        } else {
          for (let c = 0; c < 4; c++) out[idx + c] = data[idx + c];
        }
      }
    }

    // blend with original based on coc
    for (let i = 0; i < len; i += 4) {
      const cocVal = coc[(i / 4) | 0];
      const blend = clamp(cocVal / maxBlur);
      for (let c = 0; c < 3; c++) {
        out[i + c] = lerp(data[i + c], out[i + c], blend);
      }
      out[i + 3] = data[i + 3];
    }
    return out;
  }

  // ── Motion Blur ────────────────────────────────────────────────────────────

  _motionBlur(data, w, h, p, vel) {
    if (!vel) return data;
    const samples = p.samples ?? 8;
    const maxLength = p.maxLength ?? 16;
    const len = w * h * 4;
    const out = alloc(len);

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const vi = (y * w + x) * 2;
        let vx = vel[vi], vy = vel[vi + 1];
        const length = Math.sqrt(vx * vx + vy * vy);
        if (length < 0.001) {
          for (let c = 0; c < 4; c++) out[idx + c] = data[idx + c];
          continue;
        }
        // per-pixel blur length
        const blurLen = Math.min(length, maxLength);
        vx = (vx / length) * blurLen;
        vy = (vy / length) * blurLen;
        const step = 1 / samples;
        let acc = [0, 0, 0, 0];
        for (let s = 0; s < samples; s++) {
          const t = s * step;
          const sx = clamp(Math.round(x + vx * t), 0, w - 1);
          const sy = clamp(Math.round(y + vy * t), 0, h - 1);
          const si = (sy * w + sx) * 4;
          for (let c = 0; c < 4; c++) acc[c] += data[si + c];
        }
        for (let c = 0; c < 4; c++) out[idx + c] = acc[c] / samples;
      }
    }
    return out;
  }

  // ── TAA (Temporal Anti-Aliasing) ───────────────────────────────────────────

  _taa(data, w, h, p, vel) {
    const feedback = p.feedback ?? 0.9;
    const len = w * h * 4;
    const motionRejection = p.motionRejection ?? true;

    if (!this._history || this._histW !== w || this._histH !== h) {
      this._history = alloc(len);
      for (let i = 0; i < len; i++) this._history[i] = data[i];
      this._histW = w;
      this._histH = h;
      return data;
    }

    const current = data;
    const history = this._history;
    const out = alloc(len);

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;

        // motion vector rejection
        if (motionRejection && vel) {
          const vi = (y * w + x) * 2;
          const vx = vel[vi], vy = vel[vi + 1];
          const speed = Math.sqrt(vx * vx + vy * vy);
          if (speed > 0.5) {
            for (let c = 0; c < 4; c++) out[idx + c] = current[idx + c];
            continue;
          }
        }

        // neighborhood clamping
        let minR = Infinity, maxR = -Infinity;
        let minG = Infinity, maxG = -Infinity;
        let minB = Infinity, maxB = -Infinity;
        const rad = 1;
        for (let ky = -rad; ky <= rad; ky++) {
          for (let kx = -rad; kx <= rad; kx++) {
            const sx = clamp(x + kx, 0, w - 1);
            const sy = clamp(y + ky, 0, h - 1);
            const si = (sy * w + sx) * 4;
            if (current[si] < minR) minR = current[si];
            if (current[si] > maxR) maxR = current[si];
            if (current[si + 1] < minG) minG = current[si + 1];
            if (current[si + 1] > maxG) maxG = current[si + 1];
            if (current[si + 2] < minB) minB = current[si + 2];
            if (current[si + 2] > maxB) maxB = current[si + 2];
          }
        }

        // YCoCg color space clipping
        const toYCoCg = (r, g, b) => {
          const y = r * 0.25 + g * 0.5 + b * 0.25;
          const co = r - b;
          const cg = -r * 0.25 + g * 0.5 - b * 0.25;
          return [y, co, cg];
        };
        const fromYCoCg = (y, co, cg) => {
          return [y + co - cg, y + cg, y - co - cg];
        };

        const curYC = toYCoCg(current[idx], current[idx + 1], current[idx + 2]);
        const histYC = toYCoCg(history[idx], history[idx + 1], history[idx + 2]);

        const minYC = toYCoCg(minR, minG, minB);
        const maxYC = toYCoCg(maxR, maxG, maxB);

        const clamped = [
          clamp(histYC[0], minYC[0], maxYC[0]),
          clamp(histYC[1], minYC[1], maxYC[1]),
          clamp(histYC[2], minYC[2], maxYC[2])
        ];
        const clampedRGB = fromYCoCg(clamped[0], clamped[1], clamped[2]);

        for (let c = 0; c < 3; c++) {
          out[idx + c] = lerp(current[idx + c], clampedRGB[c], feedback);
        }
        out[idx + 3] = current[idx + 3];
      }
    }

    // update history
    for (let i = 0; i < len; i++) this._history[i] = out[i];
    return out;
  }

  // ── SSAO (HBAO) ───────────────────────────────────────────────────────────

  _ssao(data, w, h, p, depth, normal) {
    if (!depth) return data;
    const radius = p.radius ?? 2.0;
    const bias = p.bias ?? 0.01;
    const power = p.power ?? 1.5;
    const samples = p.samples ?? 16;
    const bilateral = p.bilateralBlur ?? true;
    const len = w * h * 4;
    const out = alloc(len);

    // generate sample directions
    const dirs = [];
    for (let i = 0; i < samples; i++) {
      const angle = (i / samples) * Math.PI * 2;
      const dist = 0.5 + 0.5 * Math.random();
      dirs.push([Math.cos(angle) * dist * radius, Math.sin(angle) * dist * radius]);
    }

    // compute depth buffer gradients for HBAO
    const ddx = new Float32Array(w * h);
    const ddy = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const left = x > 0 ? depth[y * w + (x - 1)] : depth[i];
        const right = x < w - 1 ? depth[y * w + (x + 1)] : depth[i];
        const up = y > 0 ? depth[(y - 1) * w + x] : depth[i];
        const down = y < h - 1 ? depth[(y + 1) * w + x] : depth[i];
        ddx[i] = (right - left) * 0.5;
        ddy[i] = (down - up) * 0.5;
      }
    }

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const d0 = depth[y * w + x];
        if (d0 >= 1) {
          for (let c = 0; c < 4; c++) out[idx + c] = data[idx + c];
          continue;
        }

        // HBAO: integrated over tangent-aligned hemispheres
        const gradX = ddx[y * w + x];
        const gradY = ddy[y * w + x];
        const gradLen = Math.sqrt(gradX * gradX + gradY * gradY) + 0.0001;
        const tanX = -gradY / gradLen;
        const tanY = gradX / gradLen;

        let occlusion = 0;
        const nSteps = 4;

        for (let s = 0; s < samples; s += 2) {
          for (let side = -1; side <= 1; side += 2) {
            const dirX = tanX * side * dirs[s][0] - tanY * side * dirs[s][1];
            const dirY = tanY * side * dirs[s][0] + tanX * side * dirs[s][1];
            let maxAO = 0;

            for (let step = 1; step <= nSteps; step++) {
              const t = (step / nSteps) * radius;
              const sx = clamp(Math.round(x + dirX * t), 0, w - 1);
              const sy = clamp(Math.round(y + dirY * t), 0, h - 1);
              const d1 = depth[sy * w + sx];
              const diff = d1 - d0;
              if (diff > bias) {
                const ao = 1 - Math.exp(-diff * 2);
                maxAO = Math.max(maxAO, ao);
              }
            }
            occlusion += maxAO;
          }
        }

        const ao = 1 - clamp(Math.pow(occlusion / samples, power));
        for (let c = 0; c < 3; c++) out[idx + c] = data[idx + c] * ao;
        out[idx + 3] = data[idx + 3];
      }
    }

    // bilateral blur cleanup
    if (bilateral) {
      const blurOut = alloc(len);
      const blurR = 2;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const idx = (y * w + x) * 4;
          const d0 = depth[y * w + x];
          let acc = [0, 0, 0, 0], totalW = 0;
          for (let ky = -blurR; ky <= blurR; ky++) {
            for (let kx = -blurR; kx <= blurR; kx++) {
              const sx = clamp(x + kx, 0, w - 1);
              const sy = clamp(y + ky, 0, h - 1);
              const si = (sy * w + sx) * 4;
              const d1 = depth[sy * w + sx];
              const spatialW = Math.exp(-(kx * kx + ky * ky) / (2 * 1.5));
              const depthW = Math.exp(-Math.abs(d1 - d0) * 10);
              const wComb = spatialW * depthW;
              for (let c = 0; c < 4; c++) acc[c] += out[si + c] * wComb;
              totalW += wComb;
            }
          }
          if (totalW > 0) {
            for (let c = 0; c < 4; c++) blurOut[idx + c] = acc[c] / totalW;
          }
        }
      }
      return blurOut;
    }

    return out;
  }

  // ── SSR (Screen Space Reflections) ─────────────────────────────────────────

  _ssr(data, w, h, p, depth, normal) {
    if (!depth || !normal) return data;
    const maxSteps = p.maxSteps ?? 64;
    const stepSize = p.stepSize ?? 0.5;
    const binarySearch = p.binarySearch ?? true;
    const roughnessBlur = p.roughnessBlur ?? true;
    const fadeDistance = p.fadeDistance ?? 50;
    const len = w * h * 4;
    const out = alloc(len);
    for (let i = 0; i < len; i++) out[i] = data[i];

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const d0 = depth[y * w + x];
        if (d0 >= 1 || d0 <= 0) continue;

        // reconstruct view-space normal from normal buffer
        const ni = (y * w + x) * 3;
        const nx = normal[ni], ny = normal[ni + 1], nz = normal[ni + 2];
        const nLen = Math.sqrt(nx * nx + ny * ny + nz * nz);
        if (nLen < 0.001) continue;

        // reflection direction (assume view dir is -Z)
        const viewDot = -nz / nLen;
        const rx = 2 * viewDot * nx / nLen;
        const ry = 2 * viewDot * ny / nLen;
        const rz = 2 * viewDot * nz / nLen + 1;

        // ray march in screen space
        const rcpRz = 1 / (rz + 0.0001);
        const stepX = rx * rcpRz * stepSize;
        const stepY = ry * rcpRz * stepSize;

        let sx = x + stepX;
        let sy = y + stepY;
        let hit = false;
        let hitX = x, hitY = y;
        let prevDepth = d0;

        for (let s = 0; s < maxSteps; s++) {
          if (sx < 0 || sx >= w || sy < 0 || sy >= h) break;
          const si = Math.round(sy) * w + Math.round(sx);
          const sd = depth[si];
          const dd = Math.abs(sd - d0);
          if (dd > 0.01 && sd < 1) {
            hit = true;
            hitX = sx;
            hitY = sy;
            break;
          }
          prevDepth = sd;
          sx += stepX;
          sy += stepY;
        }

        if (!hit) continue;

        // binary search refinement
        if (binarySearch) {
          let loX = sx - stepX, loY = sy - stepY;
          let hiX = sx, hiY = sy;
          for (let b = 0; b < 6; b++) {
            const midX = (loX + hiX) * 0.5;
            const midY = (loY + hiY) * 0.5;
            const mi = Math.round(midY) * w + Math.round(midX);
            if (mi < 0 || mi >= w * h) break;
            const midD = depth[mi];
            const diff = midD - d0;
            if (diff > 0.01 && midD < 1) {
              hiX = midX; hiY = midY;
            } else {
              loX = midX; loY = midY;
            }
          }
          hitX = (loX + hiX) * 0.5;
          hitY = (loY + hiY) * 0.5;
        }

        const hi = (Math.round(hitY) * w + Math.round(hitX)) * 4;
        const dist = Math.sqrt((hitX - x) * (hitX - x) + (hitY - y) * (hitY - y));
        const fade = 1 - clamp(dist / fadeDistance);

        // roughness-based blur: higher roughness = more blur on reflection
        let reflect = [data[hi], data[hi + 1], data[hi + 2]];
        if (roughnessBlur && p.roughness) {
          const rBlur = clamp(p.roughness) * 3;
          if (rBlur > 0.5) {
            let acc = [0, 0, 0], cnt = 0;
            const rr = Math.round(rBlur);
            for (let ky = -rr; ky <= rr; ky++) {
              for (let kx = -rr; kx <= rr; kx++) {
                const rsi = (clamp(Math.round(hitY) + ky, 0, h - 1) * w + clamp(Math.round(hitX) + kx, 0, w - 1)) * 4;
                acc[0] += data[rsi];
                acc[1] += data[rsi + 1];
                acc[2] += data[rsi + 2];
                cnt++;
              }
            }
            if (cnt > 0) reflect = [acc[0] / cnt, acc[1] / cnt, acc[2] / cnt];
          }
        }

        for (let c = 0; c < 3; c++) {
          out[idx + c] = lerp(data[idx + c], reflect[c], fade * 0.5);
        }
      }
    }
    return out;
  }

  // ── Tone Mapping ───────────────────────────────────────────────────────────

  _toneMap(data, w, h, p) {
    const type = p.type ?? 'aces';
    const exposure = p.exposure ?? 1.0;
    const whitePoint = p.whitePoint ?? 1.0;
    const len = w * h * 4;
    const out = alloc(len);

    let fn;
    switch (type) {
      case 'reinhard':
        fn = (x) => x / (1 + x);
        break;
      case 'uncharted2':
        fn = this._uncharted2;
        break;
      case 'khronos':
        fn = this._khronosPbrNeutral;
        break;
      case 'hejl':
        fn = this._hejlRichard;
        break;
      case 'filmic':
        fn = (x) => (x * (6.2 * x + 0.5)) / (x * (6.2 * x + 1.7) + 0.06);
        break;
      case 'linear':
        fn = (x) => x;
        break;
      case 'aces':
      default:
        fn = (x) => x * (2.51 * x + 0.03) / (x * (2.43 * x + 0.59) + 0.14);
        break;
    }

    const wp = whitePoint > 1 ? whitePoint : 1;
    for (let i = 0; i < len; i += 4) {
      for (let c = 0; c < 3; c++) {
        let v = data[i + c] * exposure;
        v = fn(v);
        if (wp > 1) v = v / fn(wp);
        out[i + c] = clamp(v);
      }
      out[i + 3] = data[i + 3];
    }
    return out;
  }

  _uncharted2(x) {
    const A = 0.15, B = 0.50, C = 0.10, D = 0.20, E = 0.02, F = 0.30;
    return ((x * (A * x + C * B) + D * E) / (x * (A * x + B) + D * F)) - E / F;
  }

  _khronosPbrNeutral(x) {
    const a = 0.2, b = 0.3, c = 0.1, d = 0.2, e = 0.02, f = 0.3;
    return (x * (a * x + c * b) + d * e) / (x * (a * x + b) + d * f) - e / f;
  }

  _hejlRichard(x) {
    const A = 0.22, B = 0.3, C = 0.1, D = 0.2, E = 0.01, F = 0.3;
    return ((x * (A * x + C * B) + D * E) / (x * (A * x + B) + D * F)) - E / F;
  }

  // ── Color Grading ──────────────────────────────────────────────────────────

  _colorGrading(data, w, h, p) {
    const len = w * h * 4;
    const out = alloc(len);

    const lift = p.lift ?? [0, 0, 0];
    const gamma = p.gamma ?? [1, 1, 1];
    const gain = p.gain ?? [1, 1, 1];
    const shadows = p.shadows ?? [0, 0, 0];
    const midtones = p.midtones ?? [0, 0, 0];
    const highlights = p.highlights ?? [0, 0, 0];
    const contrast = p.contrast ?? 1;
    const saturation = p.saturation ?? 1;
    const rgbCurves = p.rgbCurves ?? null;
    const hueVsHue = p.hueVsHue ?? null;
    const hueVsSat = p.hueVsSat ?? null;
    const lumVsSat = p.lumVsSat ?? null;

    for (let i = 0; i < len; i += 4) {
      let r = data[i], g = data[i + 1], b = data[i + 2];

      // lift/gamma/gain
      r = r + lift[0];
      g = g + lift[1];
      b = b + lift[2];
      r = Math.pow(r, 1 / Math.max(gamma[0], 0.001));
      g = Math.pow(g, 1 / Math.max(gamma[1], 0.001));
      b = Math.pow(b, 1 / Math.max(gamma[2], 0.001));
      r = r * gain[0];
      g = g * gain[1];
      b = b * gain[2];

      // contrast
      r = (r - 0.5) * contrast + 0.5;
      g = (g - 0.5) * contrast + 0.5;
      b = (b - 0.5) * contrast + 0.5;

      // saturation
      const l = lum(r, g, b);
      r = l + (r - l) * saturation;
      g = l + (g - l) * saturation;
      b = l + (b - l) * saturation;

      // shadows / midtones / highlights wheels
      const lf = clamp(l);
      const shadowW = clamp(1 - lf * 2);
      const highlightW = clamp((lf - 0.5) * 2);
      const midtoneW = clamp(1 - Math.abs(lf - 0.5) * 2);
      r += shadows[0] * shadowW + midtones[0] * midtoneW + highlights[0] * highlightW;
      g += shadows[1] * shadowW + midtones[1] * midtoneW + highlights[1] * highlightW;
      b += shadows[2] * shadowW + midtones[2] * midtoneW + highlights[2] * highlightW;

      // RGB curves (simple spline evaluation)
      if (rgbCurves) {
        r = this._evalCurve(rgbCurves.r || rgbCurves, r);
        g = this._evalCurve(rgbCurves.g || rgbCurves, g);
        b = this._evalCurve(rgbCurves.b || rgbCurves, b);
      }

      // hue vs hue / hue vs sat / lum vs sat
      if (hueVsHue || hueVsSat || lumVsSat) {
        let h = this._rgbToHue(r, g, b);
        let s = this._rgbToSat(r, g, b);

        if (hueVsHue) {
          const shift = this._evalCurve(hueVsHue, h / 360);
          h = (h + shift * 360) % 360;
          const rgb = this._hslToRgb(h, s, l);
          r = rgb[0]; g = rgb[1]; b = rgb[2];
        }

        if (hueVsSat) {
          const satMul = this._evalCurve(hueVsSat, h / 360);
          s = clamp(s * satMul);
          const rgb = this._hslToRgb(h, s, l);
          r = rgb[0]; g = rgb[1]; b = rgb[2];
        }

        if (lumVsSat) {
          const satMul2 = this._evalCurve(lumVsSat, l);
          s = clamp(s * satMul2);
          const rgb = this._hslToRgb(h, s, l);
          r = rgb[0]; g = rgb[1]; b = rgb[2];
        }
      }

      // LUT 3D
      if (p.lut && this._lut3d) {
        const lutSize = 32;
        const rIdx = clamp(r, 0, 1) * (lutSize - 1);
        const gIdx = clamp(g, 0, 1) * (lutSize - 1);
        const bIdx = clamp(b, 0, 1) * (lutSize - 1);
        const ri = Math.floor(rIdx), gi = Math.floor(gIdx), bi = Math.floor(bIdx);
        const rf = rIdx - ri, gf = gIdx - gi, bf = bIdx - bi;
        const lutData = this._lut3d;
        const trilerp = (ri2, gi2, bi2) => {
          const idx = (bi2 * lutSize + gi2) * lutSize + ri2;
          return lutData[idx] || [0, 0, 0];
        };
        const c000 = trilerp(ri, gi, bi);
        const c100 = trilerp(Math.min(ri + 1, lutSize - 1), gi, bi);
        const c010 = trilerp(ri, Math.min(gi + 1, lutSize - 1), bi);
        const c110 = trilerp(Math.min(ri + 1, lutSize - 1), Math.min(gi + 1, lutSize - 1), bi);
        const c001 = trilerp(ri, gi, Math.min(bi + 1, lutSize - 1));
        const c101 = trilerp(Math.min(ri + 1, lutSize - 1), gi, Math.min(bi + 1, lutSize - 1));
        const c011 = trilerp(ri, Math.min(gi + 1, lutSize - 1), Math.min(bi + 1, lutSize - 1));
        const c111 = trilerp(Math.min(ri + 1, lutSize - 1), Math.min(gi + 1, lutSize - 1), Math.min(bi + 1, lutSize - 1));
        const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
        const c00 = lerp3(c000, c100, rf);
        const c01 = lerp3(c001, c101, rf);
        const c10 = lerp3(c010, c110, rf);
        const c11 = lerp3(c011, c111, rf);
        const c0 = lerp3(c00, c10, gf);
        const c1 = lerp3(c01, c11, gf);
        const result = lerp3(c0, c1, bf);
        r = result[0]; g = result[1]; b = result[2];
      }

      out[i] = clamp(r);
      out[i + 1] = clamp(g);
      out[i + 2] = clamp(b);
      out[i + 3] = data[i + 3];
    }
    return out;
  }

  setLUT(lutData, size = 32) {
    this._lut3d = lutData;
    this._lutSize = size;
    return this;
  }

  _evalCurve(curve, x) {
    if (!curve || !curve.length) return x;
    const clamped = clamp(x);
    const pos = clamped * (curve.length - 1);
    const lo = Math.floor(pos);
    const hi = Math.min(lo + 1, curve.length - 1);
    const frac = pos - lo;
    return lerp(curve[lo], curve[hi], frac);
  }

  _rgbToHue(r, g, b) {
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    const d = max - min;
    if (d === 0) return 0;
    let h;
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0));
    else if (max === g) h = ((b - r) / d + 2);
    else h = ((r - g) / d + 4);
    return h * 60;
  }

  _rgbToSat(r, g, b) {
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    const l = (max + min) * 0.5;
    if (l === 0 || l === 1) return 0;
    return (max - min) / (1 - Math.abs(2 * l - 1));
  }

  _hslToRgb(h, s, l) {
    h = ((h % 360) + 360) % 360;
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = l - c * 0.5;
    let r, g, b;
    if (h < 60) { r = c; g = x; b = 0; }
    else if (h < 120) { r = x; g = c; b = 0; }
    else if (h < 180) { r = 0; g = c; b = x; }
    else if (h < 240) { r = 0; g = x; b = c; }
    else if (h < 300) { r = x; g = 0; b = c; }
    else { r = c; g = 0; b = x; }
    return [r + m, g + m, b + m];
  }

  // ── Vignette ───────────────────────────────────────────────────────────────

  _vignette(data, w, h, p, t) {
    const inner = p.innerRadius ?? 0.2;
    const outer = p.outerRadius ?? 0.8;
    const roundness = p.roundness ?? 1;
    const feather = p.feather ?? 0.5;
    const color = p.color ?? [0, 0, 0];
    const pulse = p.pulse ?? 0;
    const len = w * h * 4;
    const out = alloc(len);
    const cx = w * 0.5, cy = h * 0.5;
    const maxDist = Math.sqrt(cx * cx + cy * cy);

    const pulseOffset = pulse > 0 ? 0.5 + 0.5 * Math.sin(t * pulse) : 1;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = (x - cx) / (cx * roundness + cx * (1 - roundness));
        const dy = (y - cy) / cy;
        let d = Math.sqrt(dx * dx + dy * dy) / (outer * pulseOffset);
        const i = clamp((d - inner) / Math.max(feather, 0.001));
        const vi = 1 - i;
        const idx = (y * w + x) * 4;
        for (let c = 0; c < 3; c++) {
          out[idx + c] = lerp(data[idx + c], color[c], vi);
        }
        out[idx + 3] = data[idx + 3];
      }
    }
    return out;
  }

  // ── Lens Flare ─────────────────────────────────────────────────────────────

  _lensFlare(data, w, h, p, t) {
    const ghosts = p.ghostCount ?? 5;
    const spread = p.ghostSpread ?? 0.3;
    const distortion = p.distortion ?? 0.2;
    const intensity = p.intensity ?? 0.1;
    const chromatic = p.chromaticAberration ?? 0.002;
    const anamorphic = p.anamorphicStreak ?? 0;
    const len = w * h * 4;
    const out = alloc(len);
    for (let i = 0; i < len; i++) out[i] = data[i];

    const cx = w * 0.5, cy = h * 0.5;
    this._lensSeed += 0.1;

    // find brightest pixel as flare source
    let maxLum = 0, bx = cx, by = cy;
    for (let y = 0; y < h; y += 4) {
      for (let x = 0; x < w; x += 4) {
        const idx = (y * w + x) * 4;
        const l = lum(data[idx], data[idx + 1], data[idx + 2]);
        if (l > maxLum) { maxLum = l; bx = x; by = y; }
      }
    }

    if (maxLum < 0.3) return out;

    const dx = cx - bx, dy = cy - by;
    let accumulated = alloc(len);

    for (let g = 0; g < ghosts; g++) {
      const t2 = (g + 1) / (ghosts + 1);
      const posX = bx + dx * t2 * spread;
      const posY = by + dy * t2 * spread;
      const scale = 1 - t2;
      const ghostIntensity = intensity * scale * maxLum;
      const distort = Math.sin(t * this._lensSeed + g) * distortion;

      for (let y = 0; y < h; y += 2) {
        for (let x = 0; x < w; x += 2) {
          const srcX = (x - posX) / (scale + 0.001) + posX + distort * (y - posY);
          const srcY = (y - posY) / (scale + 0.001) + posY;
          const sx = Math.round(srcX);
          const sy = Math.round(srcY);
          if (sx < 0 || sx >= w || sy < 0 || sy >= h) continue;
          const si = (sy * w + sx) * 4;
          const idx = (y * w + x) * 4;

          // chromatic aberration on ghost
          const crx = clamp(sx + Math.round(chromatic * w * t2), 0, w - 1);
          const cgx = sx;
          const cbx = clamp(sx - Math.round(chromatic * w * t2), 0, w - 1);

          const cri = (sy * w + crx) * 4;
          const cbi = (sy * w + cbx) * 4;

          accumulated[idx] += data[cri] * ghostIntensity;
          accumulated[idx + 1] += data[si + 1] * ghostIntensity;
          accumulated[idx + 2] += data[cbi + 2] * ghostIntensity;
        }
      }

      // anamorphic streak
      if (anamorphic > 0) {
        const streakLen = anamorphic * w * 0.2;
        for (let y = Math.round(cy - streakLen); y <= Math.round(cy + streakLen); y++) {
          const si = (clamp(y, 0, h - 1) * w + Math.round(posX)) * 4;
          const idx = (Math.round(cy) * w + Math.round(posX)) * 4;
          const fade2 = 1 - Math.abs(y - cy) / streakLen;
          accumulated[idx] += data[si] * intensity * 0.3 * fade2;
          accumulated[idx + 1] += data[si + 1] * intensity * 0.3 * fade2;
          accumulated[idx + 2] += data[si + 2] * intensity * 0.3 * fade2;
        }
      }
    }

    for (let i = 0; i < len; i++) {
      out[i] = clamp(out[i] + accumulated[i]);
    }
    return out;
  }

  // ── Chromatic Aberration ───────────────────────────────────────────────────

  _chromaticAberration(data, w, h, p) {
    const radial = p.radial ?? true;
    const redOffset = p.redOffset ?? 0.003;
    const blueOffset = p.blueOffset ?? -0.003;
    const len = w * h * 4;
    const out = alloc(len);
    const cx = w * 0.5, cy = h * 0.5;
    const maxDist = Math.sqrt(cx * cx + cy * cy);

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;

        let rOffX = redOffset * w, rOffY = redOffset * h;
        let bOffX = blueOffset * w, bOffY = blueOffset * h;

        if (radial) {
          const dx = (x - cx) / cx;
          const dy = (y - cy) / cy;
          const dist = Math.sqrt(dx * dx + dy * dy);
          const rScale = dist * redOffset * maxDist;
          const bScale = dist * (-blueOffset) * maxDist;
          const angle = Math.atan2(dy, dx);
          rOffX = Math.cos(angle) * rScale;
          rOffY = Math.sin(angle) * rScale;
          bOffX = Math.cos(angle) * bScale;
          bOffY = Math.sin(angle) * bScale;
        }

        const rx = clamp(x + Math.round(rOffX), 0, w - 1);
        const ry = clamp(y + Math.round(rOffY), 0, h - 1);
        const bx = clamp(x + Math.round(bOffX), 0, w - 1);
        const by = clamp(y + Math.round(bOffY), 0, h - 1);

        out[idx] = data[(ry * w + rx) * 4];
        out[idx + 1] = data[idx + 1];
        out[idx + 2] = data[(by * w + bx) * 4 + 2];
        out[idx + 3] = data[idx + 3];
      }
    }
    return out;
  }

  // ── Film Grain ─────────────────────────────────────────────────────────────

  _filmGrain(data, w, h, p, t) {
    const intensity = p.intensity ?? 0.02;
    const grainSize = p.grainSize ?? 1;
    const luminanceDependent = p.luminanceDependent ?? true;
    const rgbIndependent = p.rgbIndependent ?? false;
    const animated = p.animated ?? true;
    const len = w * h * 4;
    const out = alloc(len);

    // pre-generate noise
    const noiseData = new Float32Array(len);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        // grain structure: overlap of sub-pixel patterns
        const seed = animated ? (x * 12.9898 + y * 78.233 + t * 100) : (x * 12.9898 + y * 78.233);
        const n1 = Math.sin(seed) * 43758.5453;
        const noise = n1 - Math.floor(n1);

        for (let c = 0; c < 3; c++) {
          let n = (noise - 0.5) * 2;
          if (rgbIndependent) {
            const cSeed = seed + c * 17.17;
            const cn = Math.sin(cSeed) * 43758.5453;
            n = (cn - Math.floor(cn) - 0.5) * 2;
          }
          noiseData[idx + c] = n;
        }
      }
    }

    // grain size blur: if grainSize > 1, blur the noise
    let finalNoise = noiseData;
    if (grainSize > 1) {
      finalNoise = separableBlur(noiseData, w, h, Math.round(grainSize));
    }

    for (let i = 0; i < len; i += 4) {
      let grainIntensity = intensity;
      if (luminanceDependent) {
        const l = lum(data[i], data[i + 1], data[i + 2]);
        grainIntensity *= (0.5 + l * 0.5);
      }
      for (let c = 0; c < 3; c++) {
        out[i + c] = clamp(data[i + c] + finalNoise[i + c] * grainIntensity);
      }
      out[i + 3] = data[i + 3];
    }
    return out;
  }

  // ── Sharpening (Unsharp Mask + FidelityFX CAS) ─────────────────────────────

  _sharpening(data, w, h, p) {
    const mode = p.mode ?? 'cas';
    const intensity = p.intensity ?? 0.5;
    const len = w * h * 4;
    const out = alloc(len);

    if (mode === 'unsharp') {
      const radius = p.radius ?? 1;
      const amount = p.amount ?? 1.0;
      const threshold = p.threshold ?? 0.02;
      const blurred = separableBlur(data, w, h, radius);
      for (let i = 0; i < len; i += 4) {
        for (let c = 0; c < 3; c++) {
          const diff = data[i + c] - blurred[i + c];
          if (Math.abs(diff) > threshold) {
            out[i + c] = clamp(data[i + c] + diff * amount);
          } else {
            out[i + c] = data[i + c];
          }
        }
        out[i + 3] = data[i + 3];
      }
      return out;
    }

    // AMD FidelityFX Contrast Adaptive Sharpening
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;

        // fetch 3x3 neighborhood luma
        const getLum = (ox, oy) => {
          const sx = clamp(x + ox, 0, w - 1);
          const sy = clamp(y + oy, 0, h - 1);
          const si = (sy * w + sx) * 4;
          return lum(data[si], data[si + 1], data[si + 2]);
        };

        const cL = getLum(0, 0);
        const n = getLum(0, -1), s = getLum(0, 1);
        const e = getLum(1, 0), w2 = getLum(-1, 0);
        const nw = getLum(-1, -1), ne = getLum(1, -1);
        const sw = getLum(-1, 1), se = getLum(1, 1);

        // min/max of 4 diagonal neighbors
        const minDiagonal = Math.min(nw, ne, sw, se);
        const maxDiagonal = Math.max(nw, ne, sw, se);

        // min/max of 4 cross neighbors
        const minCross = Math.min(n, s, e, w2);
        const maxCross = Math.max(n, s, e, w2);

        // local contrast
        const minAll = Math.min(minDiagonal, minCross);
        const maxAll = Math.max(maxDiagonal, maxCross);
        const localContrast = maxAll - minAll;

        // CAS formula
        const sharpening = 0.5 + intensity * 0.5;
        const clampVal = sharpening * 0.25;
        let a = clamp((localContrast - 0.5) * 2, -clampVal, clampVal);

        // apply per pixel
        const r = data[idx], g = data[idx + 1], b = data[idx + 2];
        const l = lum(r, g, b);
        const scale = 1 + a;
        out[idx] = clamp(lerp(r, r * scale, intensity));
        out[idx + 1] = clamp(lerp(g, g * scale, intensity));
        out[idx + 2] = clamp(lerp(b, b * scale, intensity));
        out[idx + 3] = data[idx + 3];
      }
    }
    return out;
  }

  // ── FXAA ───────────────────────────────────────────────────────────────────

  _fxaa(data, w, h, p) {
    const subpixQuality = p.subpixelQuality ?? 0.75;
    const edgeThreshold = p.edgeThreshold ?? 0.166;
    const edgeThresholdMin = p.edgeThresholdMin ?? 0.0833;
    const len = w * h * 4;
    const out = alloc(len);

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;

        // luma of current pixel and neighbors
        const luma = (ox, oy) => {
          const sx = clamp(x + ox, 0, w - 1);
          const sy = clamp(y + oy, 0, h - 1);
          const si = (sy * w + sx) * 4;
          return lum(data[si], data[si + 1], data[si + 2]);
        };

        const l = luma(0, 0);
        const lN = luma(0, -1), lS = luma(0, 1);
        const lE = luma(1, 0), lW = luma(-1, 0);
        const lNE = luma(1, -1), lNW = luma(-1, -1);
        const lSE = luma(1, 1), lSW = luma(-1, 1);

        // edge detection
        const lMax = Math.max(lN, lS, lE, lW, lNE, lNW, lSE, lSW);
        const lMin = Math.min(lN, lS, lE, lW, lNE, lNW, lSE, lSW);
        const lRange = lMax - lMin;

        if (lRange > Math.max(edgeThresholdMin, lMax * edgeThreshold)) {
          // edge direction: horizontal vs vertical
          const hDir = Math.abs(lW + lE - 2 * l) + Math.abs(lNW + lNE - 2 * lN) + Math.abs(lSW + lSE - 2 * lS);
          const vDir = Math.abs(lN + lS - 2 * l) + Math.abs(lNW + lSW - 2 * lW) + Math.abs(lNE + lSE - 2 * lE);

          if (hDir > vDir) {
            // horizontal edge: blend vertically
            const t = clamp((l - lN) / (lS - lN + 0.0001) * 0.5 + 0.25, 0, 0.5);
            const sy0 = clamp(y - 1, 0, h - 1);
            const sy1 = clamp(y + 1, 0, h - 1);
            const idx0 = (sy0 * w + x) * 4;
            const idx1 = (sy1 * w + x) * 4;
            for (let c = 0; c < 3; c++) {
              out[idx + c] = lerp(data[idx0 + c], data[idx1 + c], t);
            }
          } else {
            // vertical edge: blend horizontally
            const t = clamp((l - lW) / (lE - lW + 0.0001) * 0.5 + 0.25, 0, 0.5);
            const sx0 = clamp(x - 1, 0, w - 1);
            const sx1 = clamp(x + 1, 0, w - 1);
            const idx0 = (y * w + sx0) * 4;
            const idx1 = (y * w + sx1) * 4;
            for (let c = 0; c < 3; c++) {
              out[idx + c] = lerp(data[idx0 + c], data[idx1 + c], t);
            }
          }
        } else {
          // subpixel quality: blend with neighbors for aliased subpixel detail
          if (subpixQuality > 0) {
            const avgL = (lN + lS + lE + lW + lNE + lNW + lSE + lSW) * 0.125;
            const subpix = Math.abs(l - avgL);
            if (subpix < lRange * 0.1) {
              const avgR = (data[(clamp(y - 1, 0, h - 1) * w + clamp(x - 1, 0, w - 1)) * 4] +
                            data[(clamp(y + 1, 0, h - 1) * w + clamp(x + 1, 0, w - 1)) * 4] +
                            data[(clamp(y - 1, 0, h - 1) * w + clamp(x + 1, 0, w - 1)) * 4] +
                            data[(clamp(y + 1, 0, h - 1) * w + clamp(x - 1, 0, w - 1)) * 4]) * 0.25;
              const avgG = (data[(clamp(y - 1, 0, h - 1) * w + clamp(x - 1, 0, w - 1)) * 4 + 1] +
                            data[(clamp(y + 1, 0, h - 1) * w + clamp(x + 1, 0, w - 1)) * 4 + 1] +
                            data[(clamp(y - 1, 0, h - 1) * w + clamp(x + 1, 0, w - 1)) * 4 + 1] +
                            data[(clamp(y + 1, 0, h - 1) * w + clamp(x - 1, 0, w - 1)) * 4 + 1]) * 0.25;
              const avgB = (data[(clamp(y - 1, 0, h - 1) * w + clamp(x - 1, 0, w - 1)) * 4 + 2] +
                            data[(clamp(y + 1, 0, h - 1) * w + clamp(x + 1, 0, w - 1)) * 4 + 2] +
                            data[(clamp(y - 1, 0, h - 1) * w + clamp(x + 1, 0, w - 1)) * 4 + 2] +
                            data[(clamp(y + 1, 0, h - 1) * w + clamp(x - 1, 0, w - 1)) * 4 + 2]) * 0.25;
              const blendT = subpixQuality * 0.5;
              out[idx] = lerp(data[idx], avgR, blendT);
              out[idx + 1] = lerp(data[idx + 1], avgG, blendT);
              out[idx + 2] = lerp(data[idx + 2], avgB, blendT);
            } else {
              for (let c = 0; c < 4; c++) out[idx + c] = data[idx + c];
            }
          } else {
            for (let c = 0; c < 4; c++) out[idx + c] = data[idx + c];
          }
        }
        out[idx + 3] = data[idx + 3];
      }
    }
    return out;
  }

  // ── Presets ────────────────────────────────────────────────────────────────

  createDefaultStack() {
    return [
      { name: 'ssao', enabled: true, params: { radius: 2.0, bias: 0.01, power: 1.5, samples: 16, bilateralBlur: true } },
      { name: 'ssr', enabled: false, params: { maxSteps: 64, stepSize: 0.5, binarySearch: true, roughnessBlur: true, fadeDistance: 50 } },
      { name: 'dof', enabled: false, params: { focalDistance: 5.0, aperture: 0.15, maxBlurRadius: 8, bokehShape: 'hexagon', foregroundBlur: true, backgroundBlur: true } },
      { name: 'motionBlur', enabled: false, params: { samples: 8, maxLength: 16 } },
      { name: 'taa', enabled: true, params: { feedback: 0.9, motionRejection: true } },
      { name: 'bloom', enabled: true, params: { threshold: 0.7, intensity: 0.3, radius: 4, mode: 'kawase', adaptive: false } },
      { name: 'lensFlare', enabled: false, params: { ghostCount: 5, ghostSpread: 0.3, distortion: 0.2, intensity: 0.1, chromaticAberration: 0.002, anamorphicStreak: 0 } },
      { name: 'colorGrading', enabled: true, params: { lift: [0, 0, 0], gamma: [1, 1, 1], gain: [1, 1, 1], shadows: [0, 0, 0], midtones: [0, 0, 0], highlights: [0, 0, 0], contrast: 1, saturation: 1 } },
      { name: 'toneMap', enabled: true, params: { type: 'aces', exposure: 1.0, whitePoint: 1.0 } },
      { name: 'vignette', enabled: true, params: { innerRadius: 0.2, outerRadius: 0.8, roundness: 1, feather: 0.5, color: [0, 0, 0], pulse: 0 } },
      { name: 'chromaticAberration', enabled: true, params: { radial: true, redOffset: 0.002, blueOffset: -0.002 } },
      { name: 'filmGrain', enabled: false, params: { intensity: 0.015, grainSize: 1, luminanceDependent: true, rgbIndependent: false, animated: true } },
      { name: 'sharpening', enabled: true, params: { mode: 'cas', intensity: 0.5, radius: 1, amount: 1, threshold: 0.02 } },
      { name: 'fxaa', enabled: false, params: { subpixelQuality: 0.75, edgeThreshold: 0.166, edgeThresholdMin: 0.0833 } }
    ];
  }

  createPerformanceStack() {
    return [
      { name: 'taa', enabled: true, params: { feedback: 0.9, motionRejection: true } },
      { name: 'bloom', enabled: true, params: { threshold: 0.7, intensity: 0.2, radius: 3, mode: 'kawase', adaptive: false } },
      { name: 'toneMap', enabled: true, params: { type: 'aces', exposure: 1.0, whitePoint: 1.0 } },
      { name: 'sharpening', enabled: true, params: { mode: 'cas', intensity: 0.3 } }
    ];
  }

  createCinematicStack() {
    return [
      { name: 'dof', enabled: true, params: { focalDistance: 5.0, aperture: 0.2, maxBlurRadius: 10, bokehShape: 'hexagon', foregroundBlur: true, backgroundBlur: true } },
      { name: 'bloom', enabled: true, params: { threshold: 0.6, intensity: 0.5, radius: 5, mode: 'kawase', adaptive: false } },
      { name: 'colorGrading', enabled: true, params: { lift: [0.02, 0.01, -0.02], gamma: [0.95, 1.0, 1.05], gain: [1.0, 0.98, 0.95], shadows: [0.05, 0.02, -0.02], midtones: [0, 0, 0], highlights: [-0.02, 0, 0.02], contrast: 1.1, saturation: 0.9 } },
      { name: 'toneMap', enabled: true, params: { type: 'filmic', exposure: 0.9, whitePoint: 1.0 } },
      { name: 'vignette', enabled: true, params: { innerRadius: 0.1, outerRadius: 0.7, roundness: 1, feather: 0.6, color: [0, 0, 0], pulse: 0 } },
      { name: 'filmGrain', enabled: true, params: { intensity: 0.01, grainSize: 1.5, luminanceDependent: true, rgbIndependent: false, animated: true } },
      { name: 'chromaticAberration', enabled: true, params: { radial: true, redOffset: 0.001, blueOffset: -0.001 } }
    ];
  }

  createGameStack() {
    return [
      { name: 'ssao', enabled: true, params: { radius: 1.5, bias: 0.01, power: 1.2, samples: 8, bilateralBlur: true } },
      { name: 'motionBlur', enabled: true, params: { samples: 6, maxLength: 12 } },
      { name: 'taa', enabled: true, params: { feedback: 0.93, motionRejection: true } },
      { name: 'bloom', enabled: true, params: { threshold: 0.75, intensity: 0.25, radius: 3, mode: 'kawase', adaptive: false } },
      { name: 'toneMap', enabled: true, params: { type: 'aces', exposure: 1.1, whitePoint: 1.0 } },
      { name: 'sharpening', enabled: true, params: { mode: 'cas', intensity: 0.6 } }
    ];
  }

  // ── Utility ────────────────────────────────────────────────────────────────

  clone() {
    const pp = new VENGIANCE_PostProcess();
    pp.stack = this.stack.map(e => ({ ...e, params: { ...e.params } }));
    pp._histW = this._histW;
    pp._histH = this._histH;
    if (this._history) {
      pp._history = alloc(this._history.length);
      for (let i = 0; i < this._history.length; i++) pp._history[i] = this._history[i];
    }
    return pp;
  }

  toJSON() {
    return {
      stack: this.stack.map(e => ({ name: e.name, enabled: e.enabled, params: { ...e.params } }))
    };
  }

  fromJSON(json) {
    this.clear();
    for (const item of json.stack) {
      this.add({ name: item.name, enabled: item.enabled, params: item.params });
    }
    return this;
  }
}

export default VENGIANCE_PostProcess;
