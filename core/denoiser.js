/**
 * VENGIANCE Path Tracer — Denoiser
 *
 * Spatial bilateral filter with edge-stopping (normals + depth),
 * temporal SVGF-style reprojection, A-trous wavelet (5 levels),
 * per-pixel variance estimation, HDR-aware luminance processing.
 */

const LOG_EPS = 1e-6;
const MIN_VARIANCE = 1e-6;
const MAX_TEMPORAL_ALPHA = 0.95;
const MIN_TEMPORAL_ALPHA = 0.2;

function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

function luminance(r, g, b) {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function logLum(r, g, b) {
  return Math.log(luminance(r, g, b) + LOG_EPS);
}

/** Spatial bilateral filter kernel (Gaussian in spatial + range). */
function bilateralWeight(
  dx, dy, spatialSigma,
  colorDiff, rangeSigma,
  depthA, depthB, depthGrad,
  normA, normB,
  edgeStop
) {
  const spatialFalloff = -0.5 / (spatialSigma * spatialSigma);
  const spatialDist = dx * dx + dy * dy;
  const spatialWeight = Math.exp(spatialDist * spatialFalloff);

  const rangeFalloff = -0.5 / (rangeSigma * rangeSigma);
  const rangeDist = colorDiff * colorDiff;
  const rangeWeight = Math.exp(rangeDist * rangeFalloff);

  let edgeW = 1.0;
  if (edgeStop) {
    const depthDiff = Math.abs(depthA - depthB);
    const depthEdge = Math.exp(-depthDiff / (depthGrad + 1e-6) * 5.0);

    const normalDot = clamp01(
      normA[0] * normB[0] + normA[1] * normB[1] + normA[2] * normB[2]
    );
    const normalEdge = Math.pow(normalDot, 16.0);

    edgeW = depthEdge * normalEdge;
  }

  return spatialWeight * rangeWeight * edgeW;
}

/** A-trous wavelet edge-stopping weight. */
function edgeStoppingWeight(
  dx, dy, spatialSigma,
  lumCenter, lumSample,
  depthCenter, depthSample,
  normCenter, normSample,
  edgeStop
) {
  const spatialFalloff = -0.5 / (spatialSigma * spatialSigma);
  const spatialDist = dx * dx + dy * dy;
  const spatial = Math.exp(spatialDist * spatialFalloff);

  const rangeDiff = lumCenter - lumSample;
  const range = Math.exp(-rangeDiff * rangeDiff * 2.0);

  let edge = 1.0;
  if (edgeStop) {
    const depthDiff = Math.abs(depthCenter - depthSample);
    const depthW = Math.exp(-depthDiff * 10.0);

    const dot = clamp01(
      normCenter[0] * normSample[0] +
      normCenter[1] * normSample[1] +
      normCenter[2] * normSample[2]
    );
    const normalW = Math.pow(dot, 16.0);

    edge = depthW * normalW;
  }

  return spatial * range * edge;
}

/**
 * A-trous wavelet transform — 5 levels.
 * Each level applies a bilateral filter with growing kernel.
 * Returns detail coefficients at each level for variance estimation.
 */
function aTrousDenoise(
  srcR, srcG, srcB,
  depth, normals, width, height,
  spatialSigma, rangeSigma, strength, edgeStop
) {
  const totalPixels = width * height;

  let curR = new Float32Array(srcR);
  let curG = new Float32Array(srcG);
  let curB = new Float32Array(srcB);

  const prevR = new Float32Array(totalPixels);
  const prevG = new Float32Array(totalPixels);
  const prevB = new Float32Array(totalPixels);

  const varianceMap = new Float32Array(totalPixels);

  const stepSizes = [1, 2, 4, 8, 16];

  for (let level = 0; level < 5; level++) {
    const step = stepSizes[level];
    const sigma = spatialSigma * step * 1.5;

    prevR.set(curR);
    prevG.set(curG);
    prevB.set(curB);

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        const cLum = logLum(curR[idx], curG[idx], curB[idx]);

        const cDepth = depth[idx];
        const cn = normals;
        const cNorm = [cn[idx * 3], cn[idx * 3 + 1], cn[idx * 3 + 2]];

        let sumR = 0, sumG = 0, sumB = 0;
        let sumW = 0;

        const radius = step * 3;
        for (let ky = -radius; ky <= radius; ky += step) {
          for (let kx = -radius; kx <= radius; kx += step) {
            const sx = x + kx;
            const sy = y + ky;
            if (sx < 0 || sx >= width || sy < 0 || sy >= height) continue;

            const si = sy * width + sx;

            const sLum = logLum(curR[si], curG[si], curB[si]);
            const sDepth = depth[si];
            const sNorm = [cn[si * 3], cn[si * 3 + 1], cn[si * 3 + 2]];

            const w = edgeStoppingWeight(
              kx, ky, sigma,
              cLum, sLum,
              cDepth, sDepth,
              cNorm, sNorm,
              edgeStop
            );

            sumR += curR[si] * w;
            sumG += curG[si] * w;
            sumB += curB[si] * w;
            sumW += w;
          }
        }

        if (sumW > 1e-8) {
          const oneOverW = 1.0 / sumW;
          const filteredR = sumR * oneOverW;
          const filteredG = sumG * oneOverW;
          const filteredB = sumB * oneOverW;

          const detailR = prevR[idx] - filteredR;
          const detailG = prevG[idx] - filteredG;
          const detailB = prevB[idx] - filteredB;

          const detailLum = luminance(detailR, detailG, detailB);
          varianceMap[idx] += detailLum * detailLum;

          const s = strength;
          curR[idx] = filteredR + detailR * s;
          curG[idx] = filteredG + detailG * s;
          curB[idx] = filteredB + detailB * s;
        }
      }
    }
  }

  varianceMap.forEach((v, i) => {
    varianceMap[i] = Math.sqrt(Math.max(v / 5.0, MIN_VARIANCE));
  });

  return { filteredR: curR, filteredG: curG, filteredB: curB, varianceMap };
}

/**
 * Build a 3x3 normal of the pixel from the normals buffer.
 */
function getNormal(normals, idx) {
  return [normals[idx * 3], normals[idx * 3 + 1], normals[idx * 3 + 2]];
}

/**
 * Temporal reprojection — SVGF-style.
 * Reprojects previous frame pixels using motion vectors,
 * then blends with current frame using exponential moving average
 * weighted by variance.
 */
function temporalReproject(
  curR, curG, curB,
  depth, normals,
  prevR, prevG, prevB,
  prevDepth,
  motionR, motionG,
  varianceMap,
  width, height,
  spatialSigma, rangeSigma, strength, edgeStop
) {
  const totalPixels = width * height;
  const outR = new Float32Array(totalPixels);
  const outG = new Float32Array(totalPixels);
  const outB = new Float32Array(totalPixels);

  const temporalHistory = new Float32Array(totalPixels);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;

      const mvX = motionR[idx] * width;
      const mvY = motionG[idx] * height;

      let prevSX = Math.round(x - mvX);
      let prevSY = Math.round(y - mvY);

      let temporalAlpha = MIN_TEMPORAL_ALPHA;
      let reprojected = false;

      if (prevSX >= 0 && prevSX < width && prevSY >= 0 && prevSY < height) {
        const prevIdx = prevSY * width + prevSX;

        const depthDiff = Math.abs(depth[idx] - prevDepth[prevIdx]);
        const depthMatch = Math.exp(-depthDiff * 10.0);

        const curNorm = getNormal(normals, idx);
        const prevNorm = [0, 0, 1];

        const dot = clamp01(
          curNorm[0] * prevNorm[0] +
          curNorm[1] * prevNorm[1] +
          curNorm[2] * prevNorm[2]
        );
        const normalMatch = Math.pow(dot, 8.0);

        const confidence = depthMatch * normalMatch;

        if (confidence > 0.5) {
          const cLum = logLum(curR[idx], curG[idx], curB[idx]);
          const pLum = logLum(prevR[prevIdx], prevG[prevIdx], prevB[prevIdx]);
          const lumDiff = Math.abs(cLum - pLum);
          const lumMatch = Math.exp(-lumDiff * 2.0);

          temporalAlpha = clamp01(
            MIN_TEMPORAL_ALPHA +
            (MAX_TEMPORAL_ALPHA - MIN_TEMPORAL_ALPHA) * confidence * lumMatch
          );

          const varScale = 1.0 / (1.0 + varianceMap[idx] * 100.0);
          temporalAlpha *= varScale;

          temporalAlpha = clamp01(temporalAlpha);

          outR[idx] = curR[idx] * (1.0 - temporalAlpha) + prevR[prevIdx] * temporalAlpha;
          outG[idx] = curG[idx] * (1.0 - temporalAlpha) + prevG[prevIdx] * temporalAlpha;
          outB[idx] = curB[idx] * (1.0 - temporalAlpha) + prevB[prevIdx] * temporalAlpha;

          temporalHistory[idx] = temporalAlpha;
          reprojected = true;
        }
      }

      if (!reprojected) {
        outR[idx] = curR[idx];
        outG[idx] = curG[idx];
        outB[idx] = curB[idx];
      }
    }
  }

  const spatialFiltered = aTrousDenoise(
    outR, outG, outB,
    depth, normals, width, height,
    spatialSigma, rangeSigma, strength, edgeStop
  );

  for (let i = 0; i < totalPixels; i++) {
    const ta = temporalHistory[i];
    const sf = 1.0 - ta;
    outR[i] = spatialFiltered.filteredR[i] * sf + outR[i] * ta;
    outG[i] = spatialFiltered.filteredG[i] * sf + outG[i] * ta;
    outB[i] = spatialFiltered.filteredB[i] * sf + outB[i] * ta;
  }

  return { outR, outG, outB, varianceMap: spatialFiltered.varianceMap };
}

/**
 * Apply highlight preservation — compresses very bright pixels
 * to avoid HDR blowout during denoising.
 */
function preserveHighlights(r, g, b, threshold = 10.0) {
  const lum = luminance(r, g, b);
  if (lum > threshold) {
    const scale = threshold / lum;
    const compressedLum = threshold * Math.log(1.0 + lum / threshold);
    const ratio = compressedLum / (lum + LOG_EPS);
    return [r * ratio, g * ratio, b * ratio];
  }
  return [r, g, b];
}

/**
 * Re-apply highlights after denoising — restores original brightness
 * for pixels that were above the threshold.
 */
function restoreHighlights(denoisedR, denoisedG, denoisedB, origR, origG, origB, threshold = 10.0) {
  const origLum = luminance(origR, origG, origB);
  if (origLum > threshold) {
    const denoisedLum = luminance(denoisedR, denoisedG, denoisedB);
    if (denoisedLum > 1e-6) {
      const scale = origLum / denoisedLum;
      return [denoisedR * scale, denoisedG * scale, denoisedB * scale];
    }
  }
  return [denoisedR, denoisedG, denoisedB];
}

/**
 * Denoiser for VENGIANCE path tracer.
 *
 * Supports:
 * - Single-frame spatial denoising (A-trous wavelet bilateral)
 * - Temporal SVGF-style reprojection + spatial denoising
 * - Per-pixel variance estimation
 * - Edge-stopping: depth gradient, normal similarity, luminance difference
 * - HDR-aware: highlight preservation in luminance space
 */
export class Denoiser {
  /**
   * @param {number} width — framebuffer width
   * @param {number} height — framebuffer height
   */
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.totalPixels = width * height;

    this.prevR = null;
    this.prevG = null;
    this.prevB = null;
    this.prevDepth = null;

    this.varianceMap = new Float32Array(this.totalPixels);
  }

  /**
   * Denoise a single frame.
   *
   * @param {Float32Array} pixels — HDR RGB (R,G,B interleaved)
   * @param {Float32Array} depth — per-pixel linear depth
   * @param {Float32Array} normals — per-pixel world normals (X,Y,Z interleaved)
   * @param {object} params
   * @param {number} [params.strength=1.0] — denoise strength (0–2, 1 = full)
   * @param {number} [params.spatialSigma=4.0] — spatial kernel sigma (pixels)
   * @param {number} [params.rangeSigma=0.5] — range/luminance kernel sigma
   * @param {boolean} [params.edgeStop=true] — enable depth/normal edge stopping
   * @returns {Float32Array} denoised HDR RGB
   */
  denoise(pixels, depth, normals, params = {}) {
    const {
      strength = 1.0,
      spatialSigma = 4.0,
      rangeSigma = 0.5,
      edgeStop = true,
    } = params;

    const W = this.width;
    const H = this.height;
    const N = this.totalPixels;

    const srcR = new Float32Array(N);
    const srcG = new Float32Array(N);
    const srcB = new Float32Array(N);

    const compR = new Float32Array(N);
    const compG = new Float32Array(N);
    const compB = new Float32Array(N);

    for (let i = 0; i < N; i++) {
      const r = pixels[i * 3];
      const g = pixels[i * 3 + 1];
      const b = pixels[i * 3 + 2];

      srcR[i] = r;
      srcG[i] = g;
      srcB[i] = b;

      const [cr, cg, cb] = preserveHighlights(r, g, b);
      compR[i] = cr;
      compG[i] = cg;
      compB[i] = cb;
    }

    const result = aTrousDenoise(
      compR, compG, compB,
      depth, normals, W, H,
      spatialSigma, rangeSigma, strength, edgeStop
    );

    this.varianceMap = result.varianceMap;

    const out = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const [fr, fg, fb] = restoreHighlights(
        result.filteredR[i], result.filteredG[i], result.filteredB[i],
        srcR[i], srcG[i], srcB[i]
      );
      out[i * 3] = fr;
      out[i * 3 + 1] = fg;
      out[i * 3 + 2] = fb;
    }

    this.prevR = srcR;
    this.prevG = srcG;
    this.prevB = srcB;
    this.prevDepth = depth;

    return out;
  }

  /**
   * Denoise with temporal reprojection from previous frame.
   *
   * @param {Float32Array} pixels — current HDR RGB
   * @param {Float32Array} depth — current depth
   * @param {Float32Array} normals — current normals
   * @param {Float32Array} prevPixels — previous frame HDR RGB
   * @param {Float32Array} prevDepth — previous frame depth
   * @param {Float32Array} motionVectors — per-pixel motion (RG displacement)
   * @param {object} params
   * @param {number} [params.strength=1.0]
   * @param {number} [params.spatialSigma=4.0]
   * @param {number} [params.rangeSigma=0.5]
   * @param {boolean} [params.edgeStop=true]
   * @returns {Float32Array} temporally filtered HDR RGB
   */
  denoiseTemporal(
    pixels, depth, normals,
    prevPixels, prevDepth, motionVectors,
    params = {}
  ) {
    const {
      strength = 1.0,
      spatialSigma = 4.0,
      rangeSigma = 0.5,
      edgeStop = true,
    } = params;

    const W = this.width;
    const H = this.height;
    const N = this.totalPixels;

    const curR = new Float32Array(N);
    const curG = new Float32Array(N);
    const curB = new Float32Array(N);

    const prevR = new Float32Array(N);
    const prevG = new Float32Array(N);
    const prevB = new Float32Array(N);

    const motionR = new Float32Array(N);
    const motionG = new Float32Array(N);

    for (let i = 0; i < N; i++) {
      const r = pixels[i * 3];
      const g = pixels[i * 3 + 1];
      const b = pixels[i * 3 + 2];

      const [cr, cg, cb] = preserveHighlights(r, g, b);
      curR[i] = cr;
      curG[i] = cg;
      curB[i] = cb;

      if (prevPixels) {
        const pr = prevPixels[i * 3];
        const pg = prevPixels[i * 3 + 1];
        const pb = prevPixels[i * 3 + 2];
        const [pcr, pcg, pcb] = preserveHighlights(pr, pg, pb);
        prevR[i] = pcr;
        prevG[i] = pcg;
        prevB[i] = pcb;
      }

      if (motionVectors) {
        motionR[i] = motionVectors[i * 2];
        motionG[i] = motionVectors[i * 2 + 1];
      }
    }

    const result = temporalReproject(
      curR, curG, curB,
      depth, normals,
      prevR, prevG, prevB,
      prevDepth || depth,
      motionR, motionG,
      this.varianceMap,
      W, H,
      spatialSigma, rangeSigma, strength, edgeStop
    );

    this.varianceMap = result.varianceMap;

    const out = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const origR = pixels[i * 3];
      const origG = pixels[i * 3 + 1];
      const origB = pixels[i * 3 + 2];

      const [fr, fg, fb] = restoreHighlights(
        result.outR[i], result.outG[i], result.outB[i],
        origR, origG, origB
      );
      out[i * 3] = fr;
      out[i * 3 + 1] = fg;
      out[i * 3 + 2] = fb;
    }

    this.prevR = curR;
    this.prevG = curG;
    this.prevB = curB;
    this.prevDepth = depth;

    return out;
  }
}
