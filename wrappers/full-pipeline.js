// SKELETON → FILLED. M1 wrapper (Phase 10, checklist 5.1 / doc27 addendum 1).
//
// WHY THIS FILE EXISTS: cli.js:89 imports { applyFullPipeline, createDefaultPipeline }
// but the real pipeline is NOT in core/postprocess.js:594 (which exports only
// {SSAOPass, BloomPass, ColorGradingPass, PostProcessStack}) — it lives in
// core/postprocess-stack.js as the `VENGIANCE_PostProcess` registry
// (.apply(pixels, w, h, time) ~:189, 14-effect registry). This wrapper composes
// that REAL engine stack in the order cli.js:137 logs and createDefaultStack()
// prescribes: bloom → colorGrading → toneMap → vignette.
//
// PIXEL-FORMAT HAZARDS HANDLED (both engine renderers, neither edited):
//   • pathtracer returns RGB-only, length w·h·3 (core/pathtracer.js:482)
//   • raymarch renderer leaves alpha = 0 on sky pixels (core/renderer.js:267)
//   • renderers emit LINEAR float radiance (values may exceed 1; toneMap clamps)
//
// DECISIONS RECORDED (wrapper adapted, engine untouched):
//   1. shadows/highlights in the CLI config are GAIN-STYLE (multiplicative,
//      centered on 1.0 — see cli.js:132 shadows [0.95,0.95,1.0]), so they fold
//      multiplicatively into the engine colorGrading `gain` wheel together
//      with brightness: gain = brightness · shadows · highlights.
//   2. temperature (±1) maps to the engine's ADDITIVE split-tone wheels at
//      ±0.1·t: warm highlights vs cool shadows for t > 0.
//   3. gamma 2.2 → display-encode pow(v, 1/γ) applied AFTER the stack, because
//      the renderers emit linear light (default stack is display-referred).
//   4. VIGNETTE STAGE IS WRAPPER-SIDE: the engine's _vignette
//      (core/postprocess-stack.js:1039-1045) computes vi = 1 - i with i growing
//      with distance, i.e. it lerps TOWARD the vignette color at the CENTER
//      (verified empirically: uniform-white input → center=0, corner=255) and
//      no parameter set can invert that — `feather < 0` is blocked by
//      Math.max(feather, 0.001) (:1040), and any feasible (inner, feather)
//      leaves the center fully darkened. The engine's own test only asserts
//      center≠corner (postprocess.test.js:228), so this went unnoticed. The
//      chain still runs the four stages in the prescribed order; the vignette
//      stage keeps the engine's geometry (normalized radial distance,
//      innerRadius, radius/outer) but darkens OUTWARD as the name requires.

import { VENGIANCE_PostProcess } from '../core/postprocess-stack.js';

const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const wheel3 = (v, d) => (Array.isArray(v) && v.length >= 3 ? [num(v[0], d[0]), num(v[1], d[1]), num(v[2], d[2])] : d);

/**
 * Normalize any engine framebuffer to linear Float32 RGBA.
 *  • w·h·3 (pathtracer RGB)  → RGBA with alpha = 1 (opaque)
 *  · w·h·4 (raymarch RGBA)   → passed through; if EVERY alpha is 0 (fully
 *    zeroed buffers), alpha is forced opaque — never ship a fully transparent
 *    frame by accident.
 *  · byte buffers (Uint8/…)  → scaled to 0..1; floats pass through as linear.
 * Throws on lengths that match neither w·h·3 nor w·h·4 (fail-closed).
 */
export function toRGBAFloat(pixels, w, h) {
  if (!pixels || pixels.length === 0) throw new Error('toRGBAFloat: empty pixel buffer');
  const isFloat = pixels instanceof Float32Array;
  const px = w * h;
  if (pixels.length === px * 3) {
    const out = new Float32Array(px * 4);
    for (let i = 0, j = 0, k = 0; i < px; i++, j += 3, k += 4) {
      const s = isFloat ? 1 : 1 / 255;
      out[k] = pixels[j] * s;
      out[k + 1] = pixels[j + 1] * s;
      out[k + 2] = pixels[j + 2] * s;
      out[k + 3] = 1; // RGB-only → opaque
    }
    return out;
  }
  if (pixels.length === px * 4) {
    const out = new Float32Array(px * 4);
    if (isFloat) {
      out.set(pixels);
    } else {
      for (let i = 0; i < out.length; i++) out[i] = pixels[i] / 255;
    }
    let anyAlpha = false;
    for (let i = 3; i < out.length; i += 4) {
      if (out[i] !== 0) { anyAlpha = true; break; }
    }
    if (!anyAlpha) {
      for (let i = 3; i < out.length; i += 4) out[i] = 1; // all-zero alpha → opaque
    }
    return out;
  }
  throw new Error(`toRGBAFloat: buffer length ${pixels.length} matches neither w*h*3 (${px * 3}) nor w*h*4 (${px * 4})`);
}

/** Float RGBA (0..1) → Uint8 RGBA with output alpha FORCED to 255 (no transparency surprises). */
export function floatToUint8(data) {
  const out = new Uint8Array(data.length);
  for (let i = 0; i < data.length; i++) {
    const v = data[i];
    out[i] = Math.round(clamp01(v === v ? v : 0) * 255); // NaN → 0
  }
  for (let i = 3; i < out.length; i += 4) out[i] = 255; // output alpha forced opaque
  return out;
}

/**
 * Default pipeline config — exact shape cli.js:128-133 assigns and reads:
 * toneMap / gamma / bloom / colorGrade{contrast,saturation,brightness,
 * temperature,shadows,highlights} / vignette{intensity,radius}.
 */
export function createDefaultPipeline() {
  return {
    toneMap: 'aces',
    gamma: 2.2,
    bloom: { threshold: 0.6, intensity: 0.25, radius: 5 },
    colorGrade: { contrast: 1.15, saturation: 1.1, brightness: 1.0, temperature: 0.05, shadows: [0.95, 0.95, 1.0], highlights: [1.0, 0.98, 0.95] },
    vignette: { intensity: 0.25, radius: 0.85 },
  };
}

// Stage 4 — vignette (wrapper-side; see decision #4 in the header).
// Engine geometry kept: d = sqrt(((x-cx)/cx)^2 + ((y-cy)/cy)^2) / radius,
// darkening starts at innerRadius and reaches full strength at d = 1,
// scaled by intensity and lerped toward vig.color (default black).
function applyVignette(data, w, h, vig) {
  const intensity = clamp01(num(vig.intensity, 0.25));
  if (intensity <= 0) return;
  const radius = Math.max(num(vig.radius, 0.85), 1e-3);
  const inner = clamp01(num(vig.innerRadius, 0.2));
  const color = wheel3(vig.color, [0, 0, 0]);
  const cx = w * 0.5, cy = h * 0.5;
  const span = Math.max(1 - inner, 1e-3);
  for (let y = 0; y < h; y++) {
    const dy = (y + 0.5 - cy) / cy;
    for (let x = 0; x < w; x++) {
      const dx = (x + 0.5 - cx) / cx;
      const d = Math.sqrt(dx * dx + dy * dy) / radius;
      const strength = intensity * clamp01((d - inner) / span); // 0 at center → intensity at edges
      if (strength <= 0) continue;
      const i = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) data[i + c] = data[i + c] + (color[c] - data[i + c]) * strength;
    }
  }
}

/**
 * The M1 pipeline: bloom → colorGrading → toneMap → vignette, then gamma
 * display-encode, then Uint8 RGBA (alpha forced 255).
 *
 * @param {Float32Array|Uint8Array|number[]} pixels raw renderer output (RGB w·h·3 or RGBA w·h·4)
 * @param {number} w width
 * @param {number} h height
 * @param {object} cfg pipeline config (createDefaultPipeline() shape)
 * @param {number} time seconds, forwarded to the engine stack (film grain/pulse)
 * @returns {Uint8Array} RGBA bytes, length w*h*4
 */
export function applyFullPipeline(pixels, w, h, cfg = {}, time = 0) {
  const rgba = toRGBAFloat(pixels, w, h);

  const cg = cfg.colorGrade || {};
  const bloom = cfg.bloom || {};
  const vig = cfg.vignette || {};

  // Decision #1: gain-style shadows/highlights × brightness → engine `gain`.
  const brightness = num(cg.brightness, 1);
  const sh = wheel3(cg.shadows ?? cfg.shadows, [1, 1, 1]);
  const hi = wheel3(cg.highlights ?? cfg.highlights, [1, 1, 1]);
  const gain = [
    brightness * num(sh[0], 1) * num(hi[0], 1),
    brightness * num(sh[1], 1) * num(hi[1], 1),
    brightness * num(sh[2], 1) * num(hi[2], 1),
  ];

  // Decision #2: temperature → split-tone additive wheels at ±0.1·t.
  const t = num(cg.temperature ?? cfg.temperature, 0);
  const wheel = 0.1 * t;
  const splitShadows = [-wheel, -wheel * 0.25, wheel];
  const splitHighlights = [wheel, wheel * 0.25, -wheel];

  // Real engine stack, steps 1-3 in createDefaultStack()/cli.js:137 order.
  const pp = new VENGIANCE_PostProcess();
  pp.add({
    name: 'bloom',
    enabled: true,
    params: { threshold: num(bloom.threshold, 0.6), intensity: num(bloom.intensity, 0.25), radius: num(bloom.radius, 5), mode: 'kawase', adaptive: false },
  });
  pp.add({
    name: 'colorGrading',
    enabled: true,
    params: {
      lift: [0, 0, 0], gamma: [1, 1, 1], gain,
      shadows: splitShadows, midtones: [0, 0, 0], highlights: splitHighlights,
      contrast: num(cg.contrast, 1.15),
      saturation: num(cg.saturation, 1.1),
    },
  });
  const toneMap = typeof cfg.toneMap === 'string' ? cfg.toneMap : (cfg.toneMap && cfg.toneMap.type) || 'aces';
  pp.add({
    name: 'toneMap',
    enabled: true,
    params: { type: toneMap, exposure: num(cfg.exposure, 1), whitePoint: num(cfg.whitePoint, 1) },
  });

  const staged = pp.apply(rgba, w, h, time); // Uint8Array RGBA after bloom → colorGrading → toneMap

  // Step 4: vignette (wrapper-side, prescribed chain position).
  const out = new Float32Array(staged.length);
  for (let i = 0; i < staged.length; i++) out[i] = staged[i] / 255;
  applyVignette(out, w, h, vig);

  // Decision #3: gamma display-encode AFTER the stack (renderers emit linear).
  const g = num(cfg.gamma, 0);
  if (g > 0 && g !== 1) {
    const inv = 1 / g;
    for (let i = 0; i < out.length; i += 4) {
      out[i] = Math.pow(out[i], inv);
      out[i + 1] = Math.pow(out[i + 1], inv);
      out[i + 2] = Math.pow(out[i + 2], inv);
    }
  }

  return floatToUint8(out);
}

export default applyFullPipeline;
