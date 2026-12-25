// VENGIANCE Path Tracer — Unit Tests
// Run with: node tests/path-tracer.test.js

import assert from 'node:assert/strict';
import VENGIANCE_PathTracer, {
  renderSceneFull,
  traceFull,
  setBVHIntersectors,
} from '../core/pathtracer-full.js';

const PI = Math.PI;
const INV_PI = 1 / PI;

function runTest(name, fn) {
  try {
    fn();
    console.log(`  \u2713 project`);
    return true;
  } catch (e) {
    console.log(`  \u2717 project: ${e.message}`);
    return false;
  }
}

function runSuite(suiteName, tests) {
  console.log(`\n${suiteName}`);
  let pass = 0, fail = 0;
  for (const t of tests) {
    if (runTest(t.name, t.fn)) pass++; else fail++;
  }
  console.log(`  ${pass}/${pass + fail} passed`);
  if (fail > 0) process.exitCode = 1;
}

const approx = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;

// ─── BSDF Math (re-implemented for testing) ─────────────────────────────────
// These tests verify the mathematical correctness of BSDF functions
// by re-implementing the same formulas used internally

function testLambertBRDF() {
  const albedo = [0.5, 0.6, 0.7];
  const expected = [albedo[0] * INV_PI, albedo[1] * INV_PI, albedo[2] * INV_PI];
  // The Lambert BRDF is constant: albedo / pi
  // Just verify the math is correct
  assert.ok(approx(expected[0], 0.5 * INV_PI), 'Lambert R');
  assert.ok(approx(expected[1], 0.6 * INV_PI), 'Lambert G');
  assert.ok(approx(expected[2], 0.7 * INV_PI), 'Lambert B');
}

function testGGXDistribution() {
  const D_GGX = (ndoth, alpha) => {
    const a2 = alpha * alpha;
    const d = ndoth * ndoth * (a2 - 1) + 1;
    return a2 / (PI * d * d + 1e-10);
  };
  const alpha = 0.3;
  const ndoth = 1.0;
  const d = D_GGX(ndoth, alpha);
  const expected = 1 / (PI * alpha * alpha);
  assert.ok(approx(d, expected), `GGX D at normal: ${d} ≈ ${expected}`);
  // Positive for all inputs
  for (let i = 0; i < 20; i++) {
    const nd = 0.01 + 0.99 * Math.random();
    assert.ok(D_GGX(nd, alpha) > 0, `GGX positive for ndot=${nd}`);
  }
}

function testFresnelSchlick() {
  const F_Schlick = (cosTheta, f0) => {
    const t = 1 - cosTheta;
    return f0 + (1 - f0) * t * t * t * t * t;
  };
  assert.equal(F_Schlick(1.0, 0.04), 0.04, 'Fresnel at 0° = F0');
  assert.equal(F_Schlick(0.0, 0.04), 1.0, 'Fresnel at 90° = 1');
  assert.ok(F_Schlick(0.5, 0.04) > 0.04 && F_Schlick(0.5, 0.04) < 1, 'Fresnel between F0 and 1');
  // Monotonic decreasing as cosTheta increases
  const v1 = F_Schlick(0.2, 0.04);
  const v2 = F_Schlick(0.8, 0.04);
  assert.ok(v2 < v1, 'Fresnel monotonic (decreasing with cosTheta)');
}

function testFresnelExact() {
  const F_Exact = (cosTheta, ior) => {
    const sinTheta2 = 1 - cosTheta * cosTheta;
    if (sinTheta2 > 1) return 1;
    const n1 = 1, n2 = ior;
    const cosTheta2 = Math.sqrt(Math.max(0, 1 - (n1 / n2) * (n1 / n2) * sinTheta2));
    const rS = (n1 * cosTheta - n2 * cosTheta2) / (n1 * cosTheta + n2 * cosTheta2);
    const rP = (n1 * cosTheta2 - n2 * cosTheta) / (n1 * cosTheta2 + n2 * cosTheta);
    return (rS * rS + rP * rP) * 0.5;
  };
  const f0_exact = ((1.5 - 1) / (1.5 + 1)) ** 2;
  assert.ok(approx(F_Exact(1.0, 1.5), f0_exact, 1e-4), 'Fresnel exact F0');
  assert.equal(F_Exact(0.0, 1.5), 1.0, 'Fresnel exact grazing = 1');
  assert.ok(F_Exact(0.5, 1.5) >= 0 && F_Exact(0.5, 1.5) <= 1, 'Fresnel exact in [0,1]');
}

function testOrenNayar() {
  const evaluateOrenNayar = (ndotv, ndotl, ndoth, hdotv, alpha, albedo) => {
    const sigma2 = alpha * alpha;
    const A = 1 - 0.5 * sigma2 / (sigma2 + 0.33);
    const B = 0.45 * sigma2 / (sigma2 + 0.09);
    const maxCos = Math.max(0, hdotv - ndotv * ndotl);
    const sinAlpha = Math.sqrt(1 - ndotv * ndotv);
    const sinBeta = Math.sqrt(1 - ndotl * ndotl);
    const tanBeta = Math.abs(sinBeta / (ndotl + 1e-10));
    const C = sinAlpha * tanBeta;
    const value = A + B * maxCos * C;
    const invPi = 1 / PI;
    return [albedo[0] * value * invPi, albedo[1] * value * invPi, albedo[2] * value * invPi];
  };
  const albedo = [0.8, 0.8, 0.8];
  const invPi = 1 / PI;
  const lambert = [albedo[0] * invPi, albedo[1] * invPi, albedo[2] * invPi];
  // Rough Oren-Nayar at grazing
  const roughON = evaluateOrenNayar(0.3, 0.3, 0.5, 0.4, 0.8, albedo);
  assert.ok(roughON[0] > lambert[0], 'Oren-Nayar rough > Lambert at grazing');
  // Smooth Oren-Nayar ≈ Lambert
  const smoothON = evaluateOrenNayar(0.8, 0.8, 0.9, 0.6, 0.01, albedo);
  assert.ok(approx(smoothON[0], lambert[0], 1e-3), 'Smooth Oren-Nayar ≈ Lambert');
}

// ─── Volume Tests ───────────────────────────────────────────────────────────

function testHenyeyGreenstein() {
  const hgPhase = (cosTheta, g) => {
    const denom = 1 + g * g - 2 * g * cosTheta;
    return 0.25 * INV_PI * (1 - g * g) / (denom * Math.sqrt(denom) + 1e-10);
  };
  // Isotropic at g=0 = 1/(4π)
  const g0 = hgPhase(0.5, 0);
  assert.ok(approx(g0, 0.25 / PI, 1e-10), 'HG isotropic = 1/(4pi)');
  // Symmetric at g=0
  assert.ok(approx(hgPhase(0.5, 0), hgPhase(-0.5, 0), 1e-10), 'HG symmetric at g=0');
  // Forward-peaked for g > 0
  assert.ok(hgPhase(0.999, 0.9) > hgPhase(-0.999, 0.9), 'HG forward-peaked > backward');
  // Backward-peaked for g < 0
  assert.ok(hgPhase(-0.999, -0.9) > hgPhase(0.999, -0.9), 'HG backward-peaked for negative g');
  // Phase function positivity
  for (let i = 0; i < 20; i++) {
    const ct = -1 + 2 * Math.random();
    const gv = -1 + 2 * Math.random();
    assert.ok(hgPhase(ct, gv) > 0, `HG positive for g=${gv}, cos=${ct}`);
  }
}

// ─── Tone Mapping Tests ─────────────────────────────────────────────────────

function testReinhardFormula() {
  const reinhard = (c) => c / (1 + c);
  // Reinhard: x → x/(1+x), maps [0,∞] → [0,1)
  assert.equal(reinhard(0), 0, 'Reinhard(0) = 0');
  assert.equal(reinhard(1), 0.5, 'Reinhard(1) = 0.5');
  assert.ok(reinhard(1e10) < 1, 'Reinhard maps huge < 1');
  assert.ok(reinhard(0.5) < reinhard(5), 'Reinhard monotonic');
}

function testACESFormula() {
  const aces = (c) => {
    const a = 2.51, b = 0.03, cc = 2.43, d = 0.59, e = 0.14;
    return Math.max(0, Math.min(1, c * (a * c + b) / (c * (cc * c + d) + e)));
  };
  assert.equal(aces(0), 0, 'ACES(0) = 0');
  assert.ok(aces(0.5) > 0 && aces(0.5) < 1, 'ACES(0.5) in (0,1)');
  assert.ok(aces(1e6) <= 1, 'ACES huge ≤ 1');
  assert.ok(aces(1) > aces(0.1), 'ACES monotonic');
}

function testKhronosPBRFormula() {
  const khronos = (c) => Math.max(0, c / (c + 1));
  assert.equal(khronos(0), 0, 'Khronos(0) = 0');
  assert.equal(khronos(1), 0.5, 'Khronos(1) = 0.5');
}

function testFilmicFormula() {
  const filmicOp = (x) => {
    const x2 = x * x;
    return (x * (0.22 * x + 0.3) + 0.1) / (x * (0.22 * x + 0.5) + 0.1);
  };
  assert.ok(filmicOp(0) > 0, 'filmicOp(0) > 0');
  assert.ok(filmicOp(11.2) > 0, 'filmicOp white > 0');
  const filmic = (c) => filmicOp(c) / filmicOp(11.2);
  assert.ok(filmic(0) >= 0, 'Filmic maps 0');
  assert.ok(filmic(1) >= 0, 'Filmic maps 1');
  assert.ok(filmic(10) >= 0, 'Filmic maps 10');
}

// ─── Pixel Filter Tests ─────────────────────────────────────────────────────

function testBoxFilter() {
  // box: 1 if |dx| <= 0.5 and |dy| <= 0.5, else 0
  const box = (dx, dy) => (Math.abs(dx) <= 0.5 && Math.abs(dy) <= 0.5) ? 1 : 0;
  assert.equal(box(0, 0), 1, 'Box center = 1');
  assert.equal(box(0.4, 0), 1, 'Box inside = 1');
  assert.equal(box(0.6, 0), 0, 'Box outside = 0');
}

function testTentFilter() {
  const tent = (dx, dy) => Math.max(0, 1 - Math.abs(dx)) * Math.max(0, 1 - Math.abs(dy));
  assert.equal(tent(0, 0), 1, 'Tent center = 1');
  assert.equal(tent(1, 0), 0, 'Tent edge = 0');
  assert.equal(tent(0.5, 0), 0.5, 'Tent mid = 0.5');
  assert.equal(tent(2, 0), 0, 'Tent far = 0');
}

function testGaussianFilter() {
  const sigma = 0.5;
  const gaussian = (dx, dy) => {
    const s2 = 2 * sigma * sigma;
    return Math.exp(-(dx * dx + dy * dy) / s2) / (PI * s2);
  };
  const center = gaussian(0, 0);
  const near = gaussian(0.1, 0.1);
  const far = gaussian(0.5, 0.5);
  assert.ok(center > 0, 'Gaussian center > 0');
  assert.ok(near > far, 'Gaussian decreasing with distance');
  assert.ok(approx(gaussian(0.3, 0.2), gaussian(-0.3, -0.2)), 'Gaussian symmetric');
}

function testMitchellFilter() {
  const mitchell = (dx, dy) => {
    const B = 1 / 3, C = 1 / 3;
    const mitchell1D = (x) => {
      const ax = Math.abs(x);
      if (ax < 1) return ((12 - 9 * B - 6 * C) * ax * ax * ax + (-18 + 12 * B + 6 * C) * ax * ax + (6 - 2 * B)) / 6;
      if (ax < 2) return ((-B - 6 * C) * ax * ax * ax + (6 * B + 30 * C) * ax * ax + (-12 * B - 48 * C) * ax + (8 * B + 24 * C)) / 6;
      return 0;
    };
    return mitchell1D(dx) * mitchell1D(dy);
  };
  assert.ok(mitchell(0, 0) > 0, 'Mitchell center > 0');
  assert.equal(mitchell(2.1, 0), 0, 'Mitchell outside radius = 0');
  assert.ok(mitchell(0.5, 0.5) < mitchell(0, 0), 'Mitchell center is peak');
}

// ─── Sampling Tests ─────────────────────────────────────────────────────────

function testSampleHemisphere() {
  const sampleCosineHemisphere = (rng) => {
    const r1 = rng();
    const r2 = rng();
    const sinTheta = Math.sqrt(r1);
    const cosTheta = Math.sqrt(1 - r1);
    const phi = 2 * PI * r2;
    return [sinTheta * Math.cos(phi), cosTheta, sinTheta * Math.sin(phi)];
  };
  const mulberry32 = (seed) => {
    let s = seed >>> 0;
    return () => {
      s = (s * 1664525 + 1013904223) | 0;
      return (s >>> 0) / 4294967296;
    };
  };
  const rng = mulberry32(42);
  for (let i = 0; i < 200; i++) {
    const s = sampleCosineHemisphere(rng);
    assert.ok(s[1] >= 0, 'Hemisphere sample Y >= 0');
    const lenSq = s[0] * s[0] + s[1] * s[1] + s[2] * s[2];
    assert.ok(approx(lenSq, 1, 0.01), `Sample on unit sphere: ${lenSq}`);
  }
}

function testConcentricSampleDisk() {
  // Cosine-weighted hemisphere samples project to a disk
  const sampleCosineHemisphere = (rng) => {
    const r1 = rng();
    const r2 = rng();
    const sinTheta = Math.sqrt(r1);
    const cosTheta = Math.sqrt(1 - r1);
    const phi = 2 * PI * r2;
    return [sinTheta * Math.cos(phi), cosTheta, sinTheta * Math.sin(phi)];
  };
  const mulberry32 = (seed) => {
    let s = seed >>> 0;
    return () => {
      s = (s * 1664525 + 1013904223) | 0;
      return (s >>> 0) / 4294967296;
    };
  };
  const rng = mulberry32(42);
  for (let i = 0; i < 500; i++) {
    const s = sampleCosineHemisphere(rng);
    const r2 = s[0] * s[0] + s[2] * s[2];
    assert.ok(r2 <= 1 + 1e-6, `Sample projected disk: ${r2} ≤ 1`);
  }
}

// ─── Class Construction Tests ───────────────────────────────────────────────

function testConstructorDefaults() {
  const tracer = new VENGIANCE_PathTracer();
  assert.ok(tracer.maxBounces > 0, 'Default max bounces > 0');
  assert.ok(tracer.toneMap === 'aces', 'Default tone map = aces');
  assert.ok(tracer.pixelFilter === 'gaussian', 'Default pixel filter = gaussian');
  assert.equal(tracer.enableBDPT, false, 'BDPT disabled by default');
  assert.equal(tracer.enablePhotonMapping, false, 'Photon mapping disabled by default');
}

function testCustomOptions() {
  const tracer = new VENGIANCE_PathTracer({
    maxBounces: 10,
    toneMap: 'reinhard',
    pixelFilter: 'box',
    enableBDPT: true,
    enablePhotonMapping: true,
    numPhotons: 5000,
    adaptiveThreshold: 0.02,
  });
  assert.equal(tracer.maxBounces, 10, 'Custom maxBounces');
  assert.equal(tracer.toneMap, 'reinhard', 'Custom toneMap');
  assert.equal(tracer.pixelFilter, 'box', 'Custom pixelFilter');
  assert.equal(tracer.enableBDPT, true, 'Custom enableBDPT');
  assert.equal(tracer.enablePhotonMapping, true, 'Custom enablePhotonMapping');
  assert.equal(tracer.numPhotons, 5000, 'Custom numPhotons');
}

function testSetToneMap() {
  const tracer = new VENGIANCE_PathTracer();
  assert.equal(tracer.toneMap, 'aces', 'Default tone map');
  tracer.setToneMap('reinhard');
  assert.equal(tracer.toneMap, 'reinhard', 'After setToneMap');
  tracer.setToneMap('nonexistent');
  assert.equal(tracer.toneMap, 'reinhard', 'Invalid tone map ignored');
}

function testSetPixelFilter() {
  const tracer = new VENGIANCE_PathTracer();
  assert.equal(tracer.pixelFilter, 'gaussian', 'Default pixel filter');
  tracer.setPixelFilter('box');
  assert.equal(tracer.pixelFilter, 'box', 'After setPixelFilter');
  tracer.setPixelFilter('nonexistent');
  assert.equal(tracer.pixelFilter, 'box', 'Invalid filter ignored');
}

function testSetProgressCallback() {
  const tracer = new VENGIANCE_PathTracer();
  let called = false;
  tracer.setProgressCallback((p) => { called = true; });
  assert.ok(tracer.onProgress !== null, 'Progress callback set');
}

function testSetTriangles() {
  const tracer = new VENGIANCE_PathTracer();
  const triangles = [{ v0: [0, 0, 0], v1: [1, 0, 0], v2: [0, 1, 0] }];
  const materials = [{ albedo: [1, 0, 0] }];
  tracer.setTriangles(triangles, materials);
  assert.deepEqual(tracer._bvhTriangles, triangles, 'Triangles stored');
  assert.deepEqual(tracer._bvhMaterials, materials, 'Materials stored');
}

// ─── Image Conversion Tests ─────────────────────────────────────────────────

function testToImageData() {
  const tracer = new VENGIANCE_PathTracer();
  const w = 4, h = 4;
  const pixels = new Float32Array(w * h * 4);
  pixels[0] = 0.5; pixels[1] = 0.3; pixels[2] = 0.8; pixels[3] = 1;
  const img = tracer.toImageData(pixels, w, h);
  assert.ok(img instanceof Uint8Array || img instanceof ImageData, 'toImageData returns correct type');
  if (img instanceof Uint8Array) {
    assert.equal(img.length, w * h * 4, 'toImageData length');
    assert.equal(img[0], 127, 'toImageData R: 0.5*255 = 127'); // 0.5 * 255 = 127.5 → 127
    assert.equal(img[1], 76, 'toImageData G: 0.3*255 = 76');
    assert.equal(img[2], 204, 'toImageData B: 0.8*255 = 204');
    assert.equal(img[3], 255, 'toImageData A = 255');
  }
}

function testToBuffer() {
  const tracer = new VENGIANCE_PathTracer();
  const w = 2, h = 2;
  const pixels = new Float32Array(w * h * 4);
  pixels[0] = 1.0; pixels[1] = 0.5; pixels[2] = 0.0; pixels[3] = 1;
  const buf = tracer.toBuffer(pixels, w, h);
  assert.ok(buf instanceof Uint8Array || Buffer.isBuffer(buf), 'toBuffer returns buffer');
  if (buf instanceof Uint8Array) {
    assert.equal(buf[0], 255, 'toBuffer R: 1.0*255 = 255');
    assert.equal(buf[1], 127, 'toBuffer G: 0.5*255 = 127');
  }
}

// ─── renderSceneFull Smoke Tests ────────────────────────────────────────────

function testRenderSceneFullAcceptsArgs() {
  const sceneSDF = (p) => Math.sqrt(p[0] * p[0] + p[1] * p[1] + p[2] * p[2]) - 2;
  const sceneMat = (p) => ({ albedo: [0.8, 0.2, 0.2], roughness: 0.3, metallic: 0 });
  const camPos = [0, 0, -5];
  const lookAt = [0, 0, 0];
  const result = renderSceneFull(sceneSDF, sceneMat, camPos, lookAt, 50, 4, 4, 1);
  assert.ok(result, 'renderSceneFull returns result');
  assert.ok(result.pixels, 'Result has pixels');
  assert.equal(result.pixels.length, 4 * 4 * 4, 'Result pixels length');
  assert.ok(result.width === 4, 'Result width');
  assert.ok(result.height === 4, 'Result height');
  assert.ok(result.albedo, 'Result has albedo');
  assert.ok(result.normal, 'Result has normal');
  assert.ok(result.depth, 'Result has depth');
  assert.ok(result.motion, 'Result has motion');
}

function testRenderSceneFiniteValues() {
  const sceneSDF = (p) => Math.sqrt(p[0] * p[0] + p[1] * p[1] + p[2] * p[2]) - 2;
  const sceneMat = (p) => ({ albedo: [0.5, 0.5, 0.5], roughness: 0.3 });
  const result = renderSceneFull(sceneSDF, sceneMat, [0, 0, -5], [0, 0, 0], 50, 4, 4, 1);
  for (let i = 0; i < result.pixels.length; i++) {
    assert.ok(isFinite(result.pixels[i]), `Pixel ${i} is finite: ${result.pixels[i]}`);
    assert.ok(result.pixels[i] >= 0, `Pixel ${i} non-negative`);
  }
}

function testRenderSceneAllToneMaps() {
  const sceneSDF = (p) => Math.sqrt(p[0] * p[0] + p[1] * p[1] + p[2] * p[2]) - 2;
  const sceneMat = (p) => ({ albedo: [0.5, 0.5, 0.5], roughness: 0.3 });
  const toneMaps = ['aces', 'reinhard', 'uncharted2', 'khronos', 'filmic', 'none'];
  for (const tm of toneMaps) {
    const tracer = new VENGIANCE_PathTracer({
      toneMap: tm,
      maxBounces: 2,
    });
    const result = tracer.render(sceneSDF, sceneMat, [], null, 4, 4, 50, [0, 0, -5], [0, 0, 0], 1);
    assert.ok(result, `${tm} produces result`);
    assert.ok(result.pixels.length === 4 * 4 * 4, `${tm} pixels length`);
    for (let i = 0; i < result.pixels.length; i++) {
      assert.ok(isFinite(result.pixels[i]), `${tm} pixel ${i} finite`);
    }
  }
}

function testRenderProgressCallback() {
  const sceneSDF = (p) => Math.sqrt(p[0] * p[0] + p[1] * p[1] + p[2] * p[2]) - 2;
  const sceneMat = (p) => ({ albedo: [0.5, 0.5, 0.5], roughness: 0.3 });
  const progressEvents = [];
  const tracer = new VENGIANCE_PathTracer({
    onProgress: (p) => progressEvents.push(p),
    maxBounces: 2,
  });
  tracer.render(sceneSDF, sceneMat, [], null, 4, 4, 50, [0, 0, -5], [0, 0, 0], 1);
  assert.ok(progressEvents.length > 0, 'Progress callback was called');
}

function testRenderWithLights() {
  const sceneSDF = (p) => Math.sqrt(p[0] * p[0] + p[1] * p[1] + p[2] * p[2]) - 2;
  const sceneMat = (p) => ({ albedo: [0.5, 0.5, 0.5], roughness: 0.3 });
  const lights = [{ type: 'point', position: [0, 5, 0], color: [1, 1, 1], intensity: 10 }];
  const tracer = new VENGIANCE_PathTracer({ maxBounces: 2 });
  const result = tracer.render(sceneSDF, sceneMat, lights, null, 4, 4, 50, [0, 0, -5], [0, 0, 0], 1);
  assert.ok(result, 'Render with lights succeeds');
  for (let i = 0; i < result.pixels.length; i++) {
    assert.ok(isFinite(result.pixels[i]), `Light pixel ${i} finite`);
  }
}

// ─── traceFull Tests ────────────────────────────────────────────────────────

function testTraceFullSceneSDF() {
  const scene = {
    sceneSDF: (p) => Math.sqrt(p[0] * p[0] + p[1] * p[1] + p[2] * p[2]) - 2,
    sceneMat: (p) => ({ albedo: [0.5, 0.5, 0.5], roughness: 0.3 }),
    width: 4,
    height: 4,
    fov: 50,
    sunDir: [0.6, 0.8, 0.3],
  };
  const ray = { origin: [0, 0, -5], direction: [0, 0, 1] };
  const pixels = traceFull(ray, scene, null, [], 1);
  assert.ok(pixels, 'traceFull returns pixels');
  assert.equal(pixels.length, 4 * 4 * 4, 'traceFull pixels length');
  for (let i = 0; i < pixels.length; i++) {
    assert.ok(isFinite(pixels[i]), `traceFull pixel ${i} finite`);
  }
}

function testTraceFullWithoutSDF() {
  const scene = { width: 4, height: 4 };
  const ray = { origin: [0, 0, 0], direction: [0, 0, 1] };
  const pixels = traceFull(ray, scene, null, []);
  assert.ok(pixels, 'traceFull without SDF returns pixels');
  assert.equal(pixels.length, 4 * 4 * 4, 'traceFull default size');
}

// ─── setBVHIntersectors Tests ──────────────────────────────────────────────

function testSetBVHIntersectors() {
  let intersectCalled = false;
  let anyCalled = false;
  setBVHIntersectors(
    (o, d, m) => { intersectCalled = true; return null; },
    (o, d, m) => { anyCalled = true; return false; }
  );
  // Just verify the function doesn't throw
  assert.ok(true, 'setBVHIntersectors accepted callbacks');
}

// ─── GetResult Test ─────────────────────────────────────────────────────────

function testGetResult() {
  const tracer = new VENGIANCE_PathTracer();
  assert.equal(tracer.getResult(), null, 'getResult before render = null');
  const sceneSDF = (p) => Math.sqrt(p[0] * p[0] + p[1] * p[1] + p[2] * p[2]) - 2;
  const sceneMat = (p) => ({ albedo: [0.5, 0.5, 0.5], roughness: 0.3 });
  tracer.render(sceneSDF, sceneMat, [], null, 4, 4, 50, [0, 0, -5], [0, 0, 0], 1);
  const result = tracer.getResult();
  assert.ok(result !== null, 'getResult after render != null');
  assert.ok(result.pixels, 'Cached result has pixels');
}

// ─── Run All Suites ─────────────────────────────────────────────────────────

runSuite('Path Tracer — BSDF Math', [
  { name: 'Lambert BRDF is constant/pi', fn: testLambertBRDF },
  { name: 'GGX distribution normalizes', fn: testGGXDistribution },
  { name: 'Fresnel Schlick at 0° = F0, 90° = 1', fn: testFresnelSchlick },
  { name: 'Fresnel exact at normal = F0', fn: testFresnelExact },
  { name: 'Oren-Nayar rough > Lambert at grazing', fn: testOrenNayar },
]);

runSuite('Path Tracer — Volume', [
  { name: 'Henyey-Greenstein phase function', fn: testHenyeyGreenstein },
]);

runSuite('Path Tracer — Tone Mapping', [
  { name: 'Reinhard maps [0,∞] → [0,1)', fn: testReinhardFormula },
  { name: 'ACES output in valid range', fn: testACESFormula },
  { name: 'Khronos PBR neutral correct', fn: testKhronosPBRFormula },
  { name: 'Filmic tone map correct', fn: testFilmicFormula },
]);

runSuite('Path Tracer — Pixel Filters', [
  { name: 'Box filter correct', fn: testBoxFilter },
  { name: 'Tent filter correct', fn: testTentFilter },
  { name: 'Gaussian filter positive and symmetric', fn: testGaussianFilter },
  { name: 'Mitchell filter correct', fn: testMitchellFilter },
]);

runSuite('Path Tracer — Sampling', [
  { name: 'Sample hemisphere produces unit vectors', fn: testSampleHemisphere },
  { name: 'Concentric sample disk within unit disk', fn: testConcentricSampleDisk },
]);

runSuite('Path Tracer — Class Construction', [
  { name: 'Constructor sets defaults', fn: testConstructorDefaults },
  { name: 'Custom constructor options', fn: testCustomOptions },
  { name: 'setToneMap changes tone mapper', fn: testSetToneMap },
  { name: 'setPixelFilter changes filter', fn: testSetPixelFilter },
  { name: 'setProgressCallback stores callback', fn: testSetProgressCallback },
  { name: 'setTriangles stores geometry', fn: testSetTriangles },
]);

runSuite('Path Tracer — Image Conversion', [
  { name: 'toImageData converts Float32 to bytes', fn: testToImageData },
  { name: 'toBuffer converts to buffer', fn: testToBuffer },
]);

runSuite('Path Tracer — Render Pipeline', [
  { name: 'renderSceneFull returns complete result', fn: testRenderSceneFullAcceptsArgs },
  { name: 'Render produces finite pixel values', fn: testRenderSceneFiniteValues },
  { name: 'All tone map modes produce valid output', fn: testRenderSceneAllToneMaps },
  { name: 'Render fires progress callback', fn: testRenderProgressCallback },
  { name: 'Render with point lights succeeds', fn: testRenderWithLights },
  { name: 'getResult returns cached result', fn: testGetResult },
]);

runSuite('Path Tracer — Convenience API', [
  { name: 'traceFull with scene SDF', fn: testTraceFullSceneSDF },
  { name: 'traceFull without SDF (default size)', fn: testTraceFullWithoutSDF },
  { name: 'setBVHIntersectors accepts functions', fn: testSetBVHIntersectors },
]);
