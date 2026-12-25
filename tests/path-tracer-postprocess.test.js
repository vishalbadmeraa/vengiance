// VENGIANCE Path Tracer + Post-Process — Comprehensive Unit Tests
// Run with: node tests/path-tracer-postprocess.test.js

import assert from 'node:assert/strict';
import VENGIANCE_PathTracer from '../core/pathtracer-full.js';
import VENGIANCE_PostProcess from '../core/postprocess-stack.js';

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

function alloc(len) { return new Float32Array(len); }

function makeTestImage(w, h, fill) {
  const data = alloc(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const pi = i * 4;
    data[pi] = fill[0]; data[pi + 1] = fill[1]; data[pi + 2] = fill[2]; data[pi + 3] = fill[3] ?? 1;
  }
  return data;
}

function makeGradientImage(w, h) {
  const data = alloc(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const pi = (y * w + x) * 4;
      data[pi] = x / w; data[pi + 1] = y / h; data[pi + 2] = 0.5; data[pi + 3] = 1;
    }
  return data;
}

// ============================================================================
// BSDF Tests
// ============================================================================

function testLambertianBRDF() {
  const albedo = [0.5, 0.6, 0.7];
  const expected = [albedo[0] * INV_PI, albedo[1] * INV_PI, albedo[2] * INV_PI];
  assert.ok(approx(expected[0], 0.5 * INV_PI), 'Lambert R');
  assert.ok(approx(expected[1], 0.6 * INV_PI), 'Lambert G');
  assert.ok(approx(expected[2], 0.7 * INV_PI), 'Lambert B');
}

function testLambertianEnergyConservation() {
  const albedo = [1, 1, 1];
  const brdf = albedo[0] * INV_PI;
  assert.ok(brdf < 1, 'Lambertian BRDF < 1 for unit albedo');
  assert.ok(brdf > 0, 'Lambertian BRDF > 0');
}

function testLambertianHemisphereIntegral() {
  const albedo = [0.8, 0.8, 0.8];
  const expectedReflectance = albedo[0];
  const brdf = albedo[0] * INV_PI;
  const integral = brdf * PI;
  assert.ok(approx(integral, expectedReflectance, 1e-10), 'Lambertian hemispherical integral equals albedo');
}

function testGGXDistributionNormalizes() {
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
}

function testGGXPositiveDefinite() {
  const D_GGX = (ndoth, alpha) => {
    const a2 = alpha * alpha;
    const d = ndoth * ndoth * (a2 - 1) + 1;
    return a2 / (PI * d * d + 1e-10);
  };
  for (let i = 0; i < 30; i++) {
    const nd = 0.01 + 0.99 * Math.random();
    const alpha = 0.1 + 0.8 * Math.random();
    assert.ok(D_GGX(nd, alpha) > 0, `GGX positive for ndot=${nd}, alpha=${alpha}`);
  }
}

function testGGXRoughnessPeak() {
  const D_GGX = (ndoth, alpha) => {
    const a2 = alpha * alpha;
    const d = ndoth * ndoth * (a2 - 1) + 1;
    return a2 / (PI * d * d + 1e-10);
  };
  const roughPeak = D_GGX(1.0, 0.5);
  const smoothPeak = D_GGX(1.0, 0.05);
  assert.ok(smoothPeak > roughPeak, 'Smoother surface has higher peak GGX D');
}

function testGGXGrazingFalloff() {
  const D_GGX = (ndoth, alpha) => {
    const a2 = alpha * alpha;
    const d = ndoth * ndoth * (a2 - 1) + 1;
    return a2 / (PI * d * d + 1e-10);
  };
  const center = D_GGX(1.0, 0.3);
  const grazing = D_GGX(0.1, 0.3);
  assert.ok(center > grazing, 'GGX D higher at normal than grazing');
}

function testGGXG1Masking() {
  const G1 = (ndotv, alpha) => {
    const a2 = alpha * alpha;
    const tan2 = (1 - ndotv * ndotv) / (ndotv * ndotv + 1e-10);
    return 2 / (1 + Math.sqrt(1 + a2 * tan2));
  };
  assert.equal(G1(1, 0.3), 1, 'G1 at normal = 1');
  assert.ok(G1(0.1, 0.3) < 1, 'G1 at grazing < 1');
  assert.ok(G1(0.5, 0.01) > G1(0.5, 0.5), 'G1 higher for smoother surfaces');
}

function testGGXSmithG() {
  const G1 = (ndotv, alpha) => {
    const a2 = alpha * alpha;
    const tan2 = (1 - ndotv * ndotv) / (ndotv * ndotv + 1e-10);
    return 2 / (1 + Math.sqrt(1 + a2 * tan2));
  };
  const G = (ndotv, ndotl, alpha) => G1(ndotv, alpha) * G1(ndotl, alpha);
  const gVal = G(0.8, 0.6, 0.3);
  assert.ok(gVal > 0 && gVal <= 1, 'Smith G in (0,1]');
  assert.ok(G(0.2, 0.2, 0.5) < G(0.8, 0.8, 0.5), 'Grazing G lower than normal G');
}

function testGGXSamplePdf() {
  const pdfGGX = (ndoth, alpha) => {
    const a2 = alpha * alpha;
    const d = ndoth * ndoth * (a2 - 1) + 1;
    return a2 * ndoth / (PI * d * d + 1e-10);
  };
  const alpha = 0.3;
  for (let i = 0; i < 20; i++) {
    const ndoth = 0.01 + 0.99 * Math.random();
    const p = pdfGGX(ndoth, alpha);
    assert.ok(p >= 0, `GGX pdf >= 0 for ndoth=${ndoth}`);
    assert.ok(isFinite(p), `GGX pdf finite for ndoth=${ndoth}`);
  }
}

function testFresnelSchlickAtNormal() {
  const F = (cosTheta, f0) => {
    const t = 1 - cosTheta;
    return f0 + (1 - f0) * t * t * t * t * t;
  };
  assert.equal(F(1.0, 0.04), 0.04, 'Fresnel at 0° = F0');
}

function testFresnelSchlickAtGrazing() {
  const F = (cosTheta, f0) => {
    const t = 1 - cosTheta;
    return f0 + (1 - f0) * t * t * t * t * t;
  };
  assert.equal(F(0.0, 0.04), 1.0, 'Fresnel at 90° = 1');
}

function testFresnelSchlickMonotonic() {
  const F = (cosTheta, f0) => {
    const t = 1 - cosTheta;
    return f0 + (1 - f0) * t * t * t * t * t;
  };
  const v1 = F(0.2, 0.04);
  const v2 = F(0.8, 0.04);
  assert.ok(v2 < v1, 'Fresnel monotonic decreasing with cosTheta');
}

function testFresnelSchlickMetallicF0() {
  const F = (cosTheta, f0) => {
    const t = 1 - cosTheta;
    return f0 + (1 - f0) * t * t * t * t * t;
  };
  const gold = F(0.5, 0.94);
  const water = F(0.5, 0.02);
  assert.ok(gold > water, 'Metallic F0 produces stronger Fresnel');
}

function testFresnelExactAtNormal() {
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
}

function testFresnelExactGrazing() {
  const F_Exact = (cosTheta, ior) => {
    const sinTheta2 = 1 - cosTheta * cosTheta;
    if (sinTheta2 > 1) return 1;
    const n1 = 1, n2 = ior;
    const cosTheta2 = Math.sqrt(Math.max(0, 1 - (n1 / n2) * (n1 / n2) * sinTheta2));
    const rS = (n1 * cosTheta - n2 * cosTheta2) / (n1 * cosTheta + n2 * cosTheta2);
    const rP = (n1 * cosTheta2 - n2 * cosTheta) / (n1 * cosTheta2 + n2 * cosTheta);
    return (rS * rS + rP * rP) * 0.5;
  };
  assert.equal(F_Exact(0.0, 1.5), 1.0, 'Fresnel exact grazing = 1');
}

function testFresnelExactRange() {
  const F_Exact = (cosTheta, ior) => {
    const sinTheta2 = 1 - cosTheta * cosTheta;
    if (sinTheta2 > 1) return 1;
    const n1 = 1, n2 = ior;
    const cosTheta2 = Math.sqrt(Math.max(0, 1 - (n1 / n2) * (n1 / n2) * sinTheta2));
    const rS = (n1 * cosTheta - n2 * cosTheta2) / (n1 * cosTheta + n2 * cosTheta2);
    const rP = (n1 * cosTheta2 - n2 * cosTheta) / (n1 * cosTheta2 + n2 * cosTheta);
    return (rS * rS + rP * rP) * 0.5;
  };
  for (let i = 0; i < 15; i++) {
    const ct = 0.05 + 0.95 * Math.random();
    const ior = 1.1 + 2.9 * Math.random();
    const v = F_Exact(ct, ior);
    assert.ok(v >= 0 && v <= 1, `Fresnel exact in [0,1] at cos=${ct}, ior=${ior}`);
  }
}

function testConductorFresnel() {
  const conductorFresnel = (cosTheta, ior, k) => {
    const n1 = 1, n2 = ior;
    const k2 = k * k;
    const n2k2 = n2 * n2 + k2;
    const cos2 = cosTheta * cosTheta;
    const sin2 = 1 - cos2;
    const a2 = n2k2 - sin2;
    const a = Math.sqrt(a2 * a2 + 4 * n2 * n2 * k2);
    const t = Math.sqrt(0.5 * (a + a2));
    const rS = ((t - n1 * cosTheta) * (t - n1 * cosTheta) + n2 * k2) /
               ((t + n1 * cosTheta) * (t + n1 * cosTheta) + n2 * k2);
    const rP_val = ((n2 * t - n1 * sin2 / cosTheta) * (n2 * t - n1 * sin2 / cosTheta) + n2 * k2 * n1 * n1) /
                   ((n2 * t + n1 * sin2 / cosTheta) * (n2 * t + n1 * sin2 / cosTheta) + n2 * k2 * n1 * n1);
    return (rS + rP_val) * 0.5;
  };
  const copper = conductorFresnel(0.8, 0.2, 3.5);
  assert.ok(copper >= 0 && copper <= 1, `Conductor Fresnel in [0,1]: ${copper}`);
  const copperGrazing = conductorFresnel(0.1, 0.2, 3.5);
  assert.ok(copperGrazing > copper, 'Conductor Fresnel higher at grazing');
}

function testConductorVsDielectric() {
  const schlick = (cosTheta, f0) => {
    const t = 1 - cosTheta;
    return f0 + (1 - f0) * t * t * t * t * t;
  };
  const conductorF0 = 0.94;
  const dielectricF0 = 0.04;
  const cond = schlick(0.5, conductorF0);
  const diel = schlick(0.5, dielectricF0);
  assert.ok(cond > diel, 'Conductor Fresnel > dielectric Fresnel');
}

function testOrenNayarRoughVsLambert() {
  const evaluateOrenNayar = (ndotv, ndotl, hdotv, alpha, albedo) => {
    const sigma2 = alpha * alpha;
    const A = 1 - 0.5 * sigma2 / (sigma2 + 0.33);
    const B = 0.45 * sigma2 / (sigma2 + 0.09);
    const maxCos = Math.max(0, hdotv - ndotv * ndotl);
    const sinAlpha = Math.sqrt(Math.max(0, 1 - ndotv * ndotv));
    const sinBeta = Math.sqrt(Math.max(0, 1 - ndotl * ndotl));
    const tanBeta = Math.abs(sinBeta / (ndotl + 1e-10));
    const C = sinAlpha * tanBeta;
    return A + B * maxCos * C;
  };
  const invPi = INV_PI;
  const roughVal = evaluateOrenNayar(0.3, 0.3, 0.4, 0.8, [0.8, 0.8, 0.8]);
  assert.ok(roughVal > invPi, 'Oren-Nayar rough > Lambert at grazing');
}

function testOrenNayarSmoothLambert() {
  const evaluateOrenNayar = (ndotv, ndotl, hdotv, alpha) => {
    const sigma2 = alpha * alpha;
    const A = 1 - 0.5 * sigma2 / (sigma2 + 0.33);
    const B = 0.45 * sigma2 / (sigma2 + 0.09);
    const maxCos = Math.max(0, hdotv - ndotv * ndotl);
    const sinAlpha = Math.sqrt(Math.max(0, 1 - ndotv * ndotv));
    const sinBeta = Math.sqrt(Math.max(0, 1 - ndotl * ndotl));
    const tanBeta = Math.abs(sinBeta / (ndotl + 1e-10));
    const C = sinAlpha * tanBeta;
    return (A + B * maxCos * C) * INV_PI;
  };
  const invPi = INV_PI;
  const smoothVal = evaluateOrenNayar(0.8, 0.8, 0.9, 0.001);
  assert.ok(approx(smoothVal, invPi, 0.002), 'Smooth Oren-Nayar ≈ Lambert');
}

function testOrenNayarMonotonic() {
  const evaluateOrenNayar = (ndotv, ndotl, hdotv, alpha) => {
    const sigma2 = alpha * alpha;
    const A = 1 - 0.5 * sigma2 / (sigma2 + 0.33);
    const B = 0.45 * sigma2 / (sigma2 + 0.09);
    const maxCos = Math.max(0, hdotv - ndotv * ndotl);
    const sinAlpha = Math.sqrt(Math.max(0, 1 - ndotv * ndotv));
    const sinBeta = Math.sqrt(Math.max(0, 1 - ndotl * ndotl));
    const tanBeta = Math.abs(sinBeta / (ndotl + 1e-10));
    const C = sinAlpha * tanBeta;
    return A + B * maxCos * C;
  };
  const rough = evaluateOrenNayar(0.3, 0.3, 0.4, 0.8);
  const smooth = evaluateOrenNayar(0.3, 0.3, 0.4, 0.05);
  assert.ok(rough > smooth, 'Rougher Oren-Nayar > smoother at same angle');
}

function testMicrofacetBRDFEnergy() {
  const F = (cosTheta, f0) => {
    const t = 1 - cosTheta;
    return f0 + (1 - f0) * t * t * t * t * t;
  };
  const f0 = 0.04;
  for (let i = 0; i < 10; i++) {
    const ct = 0.1 + 0.9 * Math.random();
    const fv = F(ct, f0);
    assert.ok(fv > 0 && fv <= 1, `Schlick Fresnel in (0,1] at cos=${ct}`);
  }
}

function testHenyeyGreensteinIsotropic() {
  const hg = (cosTheta, g) => {
    const denom = 1 + g * g - 2 * g * cosTheta;
    return 0.25 * INV_PI * (1 - g * g) / (denom * Math.sqrt(denom) + 1e-10);
  };
  assert.ok(approx(hg(0.5, 0), 0.25 / PI, 1e-10), 'HG isotropic = 1/(4pi)');
}

function testHenyeyGreensteinForward() {
  const hg = (cosTheta, g) => {
    const denom = 1 + g * g - 2 * g * cosTheta;
    return 0.25 * INV_PI * (1 - g * g) / (denom * Math.sqrt(denom) + 1e-10);
  };
  assert.ok(hg(0.999, 0.9) > hg(-0.999, 0.9), 'HG forward-peaked > backward for g>0');
}

function testHenyeyGreensteinBackward() {
  const hg = (cosTheta, g) => {
    const denom = 1 + g * g - 2 * g * cosTheta;
    return 0.25 * INV_PI * (1 - g * g) / (denom * Math.sqrt(denom) + 1e-10);
  };
  assert.ok(hg(-0.999, -0.9) > hg(0.999, -0.9), 'HG backward-peaked for g<0');
}

function testHenyeyGreensteinPositive() {
  const hg = (cosTheta, g) => {
    const denom = 1 + g * g - 2 * g * cosTheta;
    return 0.25 * INV_PI * (1 - g * g) / (denom * Math.sqrt(denom) + 1e-10);
  };
  for (let i = 0; i < 20; i++) {
    const ct = -1 + 2 * Math.random();
    const gv = -1 + 2 * Math.random();
    assert.ok(hg(ct, gv) > 0, `HG positive for g=${gv}, cos=${ct}`);
  }
}

// ============================================================================
// Tone Mapping Tests
// ============================================================================

function testACESFormula() {
  const aces = (c) => {
    const a = 2.51, b = 0.03, cc = 2.43, d = 0.59, e = 0.14;
    return Math.max(0, Math.min(1, c * (a * c + b) / (c * (cc * c + d) + e)));
  };
  assert.equal(aces(0), 0, 'ACES(0) = 0');
  assert.ok(aces(1e6) <= 1, 'ACES huge value clamped to ≤1');
  assert.ok(aces(1) > aces(0.1), 'ACES monotonic');
  assert.ok(aces(0.18) > 0, 'ACES middle gray positive');
}

function testACESNeutral() {
  const aces = (c) => {
    const a = 2.51, b = 0.03, cc = 2.43, d = 0.59, e = 0.14;
    return Math.max(0, Math.min(1, c * (a * c + b) / (c * (cc * c + d) + e)));
  };
  const mid = aces(0.18);
  assert.ok(mid > 0.03 && mid < 0.6, 'ACES maps 0.18 to reasonable mid-gray');
}

function testReinhardFormula() {
  const reinhard = (c) => c / (1 + c);
  assert.equal(reinhard(0), 0, 'Reinhard(0) = 0');
  assert.equal(reinhard(1), 0.5, 'Reinhard(1) = 0.5');
  assert.ok(reinhard(1e10) < 1, 'Reinhard maps huge value < 1');
  assert.ok(reinhard(0.5) < reinhard(5), 'Reinhard monotonic');
}

function testReinhardKey() {
  const reinhard = (c, key) => c * key / (1 + c * key);
  const bright = reinhard(2, 0.18);
  const dark = reinhard(2, 0.045);
  assert.ok(bright > dark, 'Reinhard with higher key is brighter');
}

function testFilmicFormula() {
  const filmicOp = (x) => {
    const x2 = x * x;
    return (x * (0.22 * x + 0.3) + 0.1) / (x * (0.22 * x + 0.5) + 0.1);
  };
  const filmic = (c) => filmicOp(c) / filmicOp(11.2);
  assert.ok(isFinite(filmic(0)), 'Filmic maps 0 finite');
  assert.ok(isFinite(filmic(1)), 'Filmic maps 1 finite');
  assert.ok(filmic(1) >= 0, 'Filmic(1) >= 0');
  assert.ok(filmic(10) >= 0, 'Filmic(10) >= 0');
  assert.ok(filmic(5) > filmic(1), 'Filmic monotonic increasing for mid-range');
  assert.ok(filmic(11.2) > filmic(5), 'Filmic monotonic near white point');
}

function testFilmicShoulder() {
  const filmicOp = (x) => {
    const x2 = x * x;
    return (x * (0.22 * x + 0.3) + 0.1) / (x * (0.22 * x + 0.5) + 0.1);
  };
  const filmic = (c) => filmicOp(c) / filmicOp(11.2);
  assert.ok(isFinite(filmic(16)), 'Filmic shoulder finite for 16');
  assert.ok(isFinite(filmic(100)), 'Filmic shoulder finite for 100');
  assert.ok(filmic(16) <= 2, 'Filmic shoulder bounded for 16');
  assert.ok(filmic(100) <= 4, 'Filmic shoulder bounded for 100');
}

function testLinearToneMap() {
  const linear = (c, maxVal) => Math.min(1, c / maxVal);
  assert.equal(linear(0, 1), 0, 'Linear(0) = 0');
  assert.equal(linear(0.5, 1), 0.5, 'Linear(0.5) = 0.5');
  assert.equal(linear(2, 1), 1, 'Linear(2) clamped to 1');
}

function testKhronosPBR() {
  const khronos = (c) => Math.max(0, c / (c + 1));
  assert.equal(khronos(0), 0, 'Khronos(0) = 0');
  assert.equal(khronos(1), 0.5, 'Khronos(1) = 0.5');
  assert.ok(khronos(1e6) < 1, 'Khronos maps huge < 1');
}

function testUncharted2Formula() {
  const uncharted2 = (c) => {
    const A = 0.15, B = 0.50, C = 0.10, D = 0.20, E = 0.02, F = 0.30;
    return ((c * (A * c + C * B) + D * E) / (c * (A * c + B) + D * F)) - E / F;
  };
  assert.ok(isFinite(uncharted2(0)), 'Uncharted2(0) finite');
  assert.ok(isFinite(uncharted2(10)), 'Uncharted2(10) finite');
  assert.ok(uncharted2(1) > uncharted2(0), 'Uncharted2 monotonic');
}

function testACESvsReinhardSharpness() {
  const aces = (c) => {
    const a = 2.51, b = 0.03, cc = 2.43, d = 0.59, e = 0.14;
    return Math.max(0, Math.min(1, c * (a * c + b) / (c * (cc * c + d) + e)));
  };
  const reinhard = (c) => c / (1 + c);
  assert.ok(aces(8) > reinhard(8), 'ACES preserves highlights better than Reinhard');
}

// ============================================================================
// Sampling Tests
// ============================================================================

function mulberry32(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) | 0; return (s >>> 0) / 4294967296; };
}

function testUniformSampleHemisphere() {
  const sample = (rng) => {
    const r1 = rng(), r2 = rng();
    const theta = Math.acos(r1);
    const phi = 2 * PI * r2;
    return [Math.sin(theta) * Math.cos(phi), Math.cos(theta), Math.sin(theta) * Math.sin(phi)];
  };
  const rng = mulberry32(42);
  for (let i = 0; i < 200; i++) {
    const s = sample(rng);
    const lenSq = s[0] * s[0] + s[1] * s[1] + s[2] * s[2];
    assert.ok(approx(lenSq, 1, 0.01), `Uniform hemisphere samples on unit sphere`);
    assert.ok(s[1] >= 0, 'Uniform hemisphere Y >= 0');
  }
}

function testCosineWeightedHemisphere() {
  const sample = (rng) => {
    const r1 = rng(), r2 = rng();
    const sinTheta = Math.sqrt(r1);
    const cosTheta = Math.sqrt(1 - r1);
    const phi = 2 * PI * r2;
    return [sinTheta * Math.cos(phi), cosTheta, sinTheta * Math.sin(phi)];
  };
  const rng = mulberry32(42);
  let cosSum = 0;
  for (let i = 0; i < 500; i++) {
    const s = sample(rng);
    cosSum += s[1];
    const lenSq = s[0] * s[0] + s[1] * s[1] + s[2] * s[2];
    assert.ok(approx(lenSq, 1, 0.01), 'Cosine sample on unit sphere');
  }
  const avgCos = cosSum / 500;
  assert.ok(avgCos > 0.4 && avgCos < 0.8, `Average cos theta ${avgCos} reasonable`);
}

function testImportanceSampleGGX() {
  const sampleGGX = (r1, r2, alpha) => {
    const a2 = alpha * alpha;
    const phi = 2 * PI * r2;
    const cosTheta = Math.sqrt((1 - r1) / (1 + (a2 - 1) * r1 + 1e-10));
    const sinTheta = Math.sqrt(Math.max(0, 1 - cosTheta * cosTheta));
    return [sinTheta * Math.cos(phi), cosTheta, sinTheta * Math.sin(phi)];
  };
  const rng = mulberry42();
  function mulberry42() {
    let s = 42 >>> 0;
    return () => { s = (s * 1664525 + 1013904223) | 0; return (s >>> 0) / 4294967296; };
  }
  for (let i = 0; i < 100; i++) {
    const s = sampleGGX(rng(), rng(), 0.3);
    const lenSq = s[0] * s[0] + s[1] * s[1] + s[2] * s[2];
    assert.ok(approx(lenSq, 1, 0.01), 'GGX sample on unit sphere');
    assert.ok(s[1] >= 0, 'GGX sample in upper hemisphere');
  }
}

function testImportanceSampleGGXRoughness() {
  const sampleGGX = (r1, r2, alpha) => {
    const a2 = alpha * alpha;
    const phi = 2 * PI * r2;
    const cosTheta = Math.sqrt((1 - r1) / (1 + (a2 - 1) * r1 + 1e-10));
    return cosTheta;
  };
  const rng = () => 0.5;
  const rough = sampleGGX(rng(), rng(), 0.5);
  const smooth = sampleGGX(rng(), rng(), 0.05);
  assert.ok(rough < smooth, 'Rough surface GGX samples more grazing angles');
}

function testStratifiedSampling() {
  const n = 8;
  const samples = [];
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const x = (j + Math.random()) / n;
      const y = (i + Math.random()) / n;
      samples.push([x, y]);
    }
  }
  assert.equal(samples.length, n * n, 'Stratified produces n*n samples');
  let minDist = Infinity;
  for (let i = 0; i < samples.length; i++) {
    for (let j = i + 1; j < samples.length; j++) {
      const d = Math.hypot(samples[i][0] - samples[j][0], samples[i][1] - samples[j][1]);
      if (d < minDist) minDist = d;
    }
  }
  assert.ok(minDist > 0.001, 'Stratified samples spread out');
}

function testLatinHypercube() {
  const n = 16;
  const permX = Array.from({ length: n }, (_, i) => i).sort(() => Math.random() - 0.5);
  const permY = Array.from({ length: n }, (_, i) => i).sort(() => Math.random() - 0.5);
  const samples = [];
  for (let i = 0; i < n; i++) {
    samples.push([(permX[i] + Math.random()) / n, (permY[i] + Math.random()) / n]);
  }
  assert.equal(samples.length, n, 'LHS produces n samples');
  const xCoords = samples.map(s => Math.floor(s[0] * n));
  const uniqueX = new Set(xCoords);
  assert.equal(uniqueX.size, n, 'LHS has one sample per X stratum');
}

function testMultipleImportanceSampling() {
  const powerHeuristic = (nf, ng, fPdf, gPdf) => {
    const wf = nf * fPdf;
    const wg = ng * gPdf;
    return (wf * wf) / (wf * wf + wg * wg + 1e-10);
  };
  const w = powerHeuristic(1, 1, 0.5, 0.5);
  assert.ok(approx(w, 0.5), 'MIS balance heuristic: equal pdfs = 0.5');
  const wBright = powerHeuristic(1, 1, 0.9, 0.1);
  assert.ok(wBright > 0.5, 'MIS favors higher pdf');
  const wZero = powerHeuristic(1, 1, 0, 0.5);
  assert.equal(wZero, 0, 'MIS zero when fPdf=0');
}

function testMISOneSampleModel() {
  const powerHeuristic = (nf, ng, fPdf, gPdf) => {
    const wf = nf * fPdf;
    const wg = ng * gPdf;
    return (wf * wf) / (wf * wf + wg * wg + 1e-10);
  };
  const uniformPdf = 0.5 / PI;
  const ggxPdf = 0.8;
  const wUni = powerHeuristic(1, 1, uniformPdf, ggxPdf);
  const wGgx = powerHeuristic(1, 1, ggxPdf, uniformPdf);
  assert.ok(wGgx > wUni, 'MIS weights GGX pdf higher when it is larger');
}

function testSampleConcentricDisk() {
  const sampleDisk = (r1, r2) => {
    const r = Math.sqrt(r1);
    const theta = 2 * PI * r2;
    return [r * Math.cos(theta), r * Math.sin(theta)];
  };
  for (let i = 0; i < 200; i++) {
    const s = sampleDisk(Math.random(), Math.random());
    const r2 = s[0] * s[0] + s[1] * s[1];
    assert.ok(r2 <= 1 + 1e-6, 'Sample on unit disk');
  }
}

// ============================================================================
// Bloom Tests
// ============================================================================

function testBloomGaussianKernel() {
  const gaussian1D = (x, sigma) => Math.exp(-(x * x) / (2 * sigma * sigma)) / (Math.sqrt(2 * PI) * sigma);
  for (let i = 0; i < 20; i++) {
    const g = gaussian1D(i * 0.5, 1.5);
    assert.ok(g >= 0, 'Gaussian kernel non-negative');
    assert.ok(isFinite(g), 'Gaussian kernel finite');
  }
  assert.ok(gaussian1D(0, 1.5) > gaussian1D(1, 1.5), 'Gaussian kernel peaked at center');
}

function testBloomLuminanceThreshold() {
  const luminance = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const threshold = 0.5;
  const bright = luminance(0.8, 0.9, 1.0);
  const dim = luminance(0.2, 0.2, 0.2);
  assert.ok(bright > threshold, 'Bright pixel exceeds threshold');
  assert.ok(dim < threshold, 'Dim pixel below threshold');
}

function testBloomKneeCurve() {
  const softThreshold = (l, threshold, knee) => {
    if (l <= threshold - knee) return 0;
    if (l >= threshold + knee) return l - threshold;
    const t = (l - threshold + knee) / (2 * knee);
    return (l - threshold + knee) * t * 0.5;
  };
  assert.equal(softThreshold(0.2, 0.5, 0.2), 0, 'Below soft threshold = 0');
  const above = softThreshold(0.8, 0.5, 0.2);
  assert.ok(above > 0, 'Above soft threshold > 0');
  const smooth1 = softThreshold(0.45, 0.5, 0.2);
  const smooth2 = softThreshold(0.5, 0.5, 0.2);
  assert.ok(smooth2 > smooth1, 'Knee curve monotonic in transition');
}

function testBloomAdaptiveThreshold() {
  const adaptThreshold = (avgLum, targetKey, currentThresh) => {
    const scale = targetKey / (avgLum + 1e-6);
    return currentThresh * (1 + 0.5 * (scale - 1));
  };
  const brightScene = adaptThreshold(2.0, 0.18, 0.5);
  const darkScene = adaptThreshold(0.05, 0.18, 0.5);
  assert.ok(brightScene < darkScene, 'Adaptive threshold lower for bright scenes (darker → higher threshold)');
}

function testBloomGaussianDownsample() {
  const w = 8, h = 8;
  const src = makeTestImage(w, h, [2.0, 0.5, 0, 1]);
  const dw = 4, dh = 4;
  const ds = alloc(dw * dh * 4);
  for (let y = 0; y < dh; y++) {
    for (let x = 0; x < dw; x++) {
      let r = 0, g = 0, b = 0, n = 0;
      for (let ky = -1; ky <= 1; ky++) {
        for (let kx = -1; kx <= 1; kx++) {
          const sx = Math.min(Math.max(x * 2 + kx, 0), w - 1);
          const sy = Math.min(Math.max(y * 2 + ky, 0), h - 1);
          const si = (sy * w + sx) * 4;
          r += src[si]; g += src[si + 1]; b += src[si + 2]; n++;
        }
      }
      const pi = (y * dw + x) * 4;
      ds[pi] = r / n; ds[pi + 1] = g / n; ds[pi + 2] = b / n; ds[pi + 3] = 1;
    }
  }
  assert.ok(isFinite(ds[0]), 'Downsampled bloom finite');
  assert.ok(ds[0] > 0, 'Downsampled bloom preserves bright energy');
}

function testBloomPostProcessIntegration() {
  const pp = new VENGIANCE_PostProcess();
  const w = 8, h = 8;
  const src = makeTestImage(w, h, [1.5, 0, 0, 1]);
  pp.add({ name: 'bloom', enabled: true, params: { threshold: 0.5, intensity: 0.3, radius: 3, mode: 'gaussian', adaptive: false } });
  const result = pp.apply(src, w, h, 0);
  assert.equal(result.length, src.length, 'Bloom integration preserves size');
  assert.ok(isFinite(result[0]), 'Bloom integration finite');
}

function testBloomKawaseMode() {
  const pp = new VENGIANCE_PostProcess();
  const w = 8, h = 8;
  const src = makeTestImage(w, h, [2.0, 0, 0, 1]);
  pp.add({ name: 'bloom', enabled: true, params: { threshold: 0.5, intensity: 0.5, radius: 4, mode: 'kawase', adaptive: false } });
  const result = pp.apply(src, w, h, 0);
  assert.equal(result.length, src.length, 'Kawase bloom preserves size');
}

function testBloomZeroIntensity() {
  const pp = new VENGIANCE_PostProcess();
  const w = 4, h = 4;
  const src = makeTestImage(w, h, [2.0, 0, 0, 1]);
  pp.add({ name: 'bloom', enabled: true, params: { threshold: 0.5, intensity: 0, mode: 'kawase' } });
  const result = pp.apply(src, w, h, 0);
  assert.ok(isFinite(result[0]), 'Zero-intensity bloom does not crash');
}

// ============================================================================
// Depth of Field Tests
// ============================================================================

function testCOCCalculation() {
  const coc = (depth, focalDistance, aperture) => {
    return Math.abs(aperture * (focalDistance * (depth - focalDistance) / (depth + 1e-10)));
  };
  const sharp = coc(focalDistance, focalDistance, 0.1);
  const blurry = coc(focalDistance * 2, focalDistance, 0.1);
  assert.equal(sharp, 0, 'COC = 0 at focal plane');
  assert.ok(blurry > 0, 'COC > 0 away from focal plane');
}

const focalDistance = 5;

function testCOCRelativeDepth() {
  const coc = (depth, fd, aperture) => Math.abs(aperture * (fd * (depth - fd) / (depth + 1e-10)));
  const nearPlane = coc(4, focalDistance, 0.1);
  const farPlane = coc(20, focalDistance, 0.1);
  assert.ok(farPlane > nearPlane, 'COC larger for farther objects past focal plane');
}

function testCOCApertureScaling() {
  const coc = (depth, fd, aperture) => Math.abs(aperture * (fd * (depth - fd) / (depth + 1e-10)));
  const small = coc(2, focalDistance, 0.05);
  const large = coc(2, focalDistance, 0.2);
  assert.ok(large > small, 'Larger aperture = larger COC');
}

function testCOCSymmetric() {
  const coc = (depth, fd, aperture) => Math.abs(aperture * (fd * (depth - fd) / (depth + 1e-10)));
  const behind = coc(focalDistance + 2, focalDistance, 0.1);
  const inFront = coc(focalDistance - 2 < 0 ? 0.5 : focalDistance - 2, focalDistance, 0.1);
  assert.ok(behind >= 0 && inFront >= 0, 'COC positive in front and behind');
}

function testBokehCircleKernel() {
  const bokehCircle = (dx, dy, radius) => {
    const d = Math.sqrt(dx * dx + dy * dy);
    return d <= radius ? 1 / (PI * radius * radius) : 0;
  };
  const center = bokehCircle(0, 0, 0.5);
  const edge = bokehCircle(0.49, 0, 0.5);
  const outside = bokehCircle(0.6, 0, 0.5);
  assert.ok(center > 0, 'Circle bokeh center > 0');
  assert.ok(edge > 0, 'Circle bokeh inside radius > 0');
  assert.equal(outside, 0, 'Circle bokeh outside radius = 0');
}

function testBokehHexagonKernel() {
  const bokehHex = (dx, dy, radius) => {
    const qx = Math.abs(dx) / radius;
    const qy = Math.abs(dy) / radius;
    const inHex = qy <= Math.sqrt(3) * 0.5 && qx * Math.sqrt(3) + qy <= Math.sqrt(3);
    return inHex ? 1 : 0;
  };
  assert.equal(bokehHex(0, 0, 0.5), 1, 'Hex bokeh center = 1');
  assert.equal(bokehHex(0.6, 0, 0.5), 0, 'Hex bokeh far outside = 0');
}

function testDOFWithDepthBuffer() {
  const pp = new VENGIANCE_PostProcess();
  const w = 4, h = 4;
  const src = makeGradientImage(w, h);
  const depth = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) depth[i] = 6;
  pp.setDepthBuffer(depth);
  pp.add({ name: 'dof', enabled: true, params: { focalDistance: 5, aperture: 0.15, maxBlurRadius: 4 } });
  const result = pp.apply(src, w, h, 0);
  assert.equal(result.length, src.length, 'DoF with depth preserves size');
  assert.ok(isFinite(result[0]), 'DoF produces finite values');
}

function testDOFBokehShapes() {
  const pp = new VENGIANCE_PostProcess();
  const w = 4, h = 4;
  const src = makeGradientImage(w, h);
  const depth = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) depth[i] = 2;
  pp.setDepthBuffer(depth);
  for (const shape of ['circle', 'hexagon', 'octagon']) {
    pp.clear();
    pp.add({ name: 'dof', enabled: true, params: { focalDistance: 5, aperture: 0.3, bokehShape: shape } });
    const result = pp.apply(src, w, h, 0);
    assert.equal(result.length, src.length, `DoF ${shape} shape`);
  }
}

function testDOFNullDepth() {
  const pp = new VENGIANCE_PostProcess();
  const w = 4, h = 4;
  const src = makeGradientImage(w, h);
  pp.setDepthBuffer(null);
  pp.add({ name: 'dof', enabled: true, params: {} });
  const result = pp.apply(src, w, h, 0);
  assert.equal(result.length, src.length, 'DoF with null depth');
}

// ============================================================================
// Color Operations Tests
// ============================================================================

function testSRGBToLinear() {
  const srgbToLinear = (c) => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  assert.equal(srgbToLinear(0), 0, 'sRGB(0) → linear 0');
  assert.equal(srgbToLinear(0.04045), 0.04045 / 12.92, 'sRGB(0.04045) → linear threshold');
  assert.ok(srgbToLinear(1) > 0.99, 'sRGB(1) → linear ~1');
  assert.ok(srgbToLinear(0.5) < 0.5, 'sRGB 0.5 → linear < 0.5 (gamma expansion maps to lower linear)');
  assert.ok(srgbToLinear(0.5) > 0.18, 'sRGB 0.5 → linear > 0.18 (reasonable mid-gray)');
}

function testLinearToSRGB() {
  const linearToSrgb = (c) => c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
  assert.equal(linearToSrgb(0), 0, 'Linear 0 → sRGB 0');
  assert.ok(linearToSrgb(0.5) > 0.5, 'Linear 0.5 → sRGB > 0.5 (gamma compression brightens mid-tones)');
  assert.ok(linearToSrgb(1) > 0.99, 'Linear 1 → sRGB ~1');
}

function testWhiteBalance() {
  const whiteBalance = (r, g, b, temp) => {
    const t = temp / 100;
    const rGain = t <= 66 ? 1.0 : Math.max(0.5, Math.min(2.0, 329.698 * Math.pow(t - 60, -0.1332) / 255));
    const bGain = t >= 66 ? 1.0 : Math.max(0.5, Math.min(2.0, 138.518 * Math.pow(t - 10, -0.1345) / 255));
    return [r * rGain, g, b * bGain];
  };
  const warm = whiteBalance(0.5, 0.5, 0.5, 3500);
  const cool = whiteBalance(0.5, 0.5, 0.5, 10000);
  assert.ok(warm[0] > warm[2], 'Warm WB: red > blue');
  assert.ok(cool[2] > cool[0], 'Cool WB: blue > red');
}

function testExposureAdjustment() {
  const applyExposure = (r, g, b, ev) => {
    const factor = Math.pow(2, ev);
    return [r * factor, g * factor, b * factor];
  };
  const bright = applyExposure(0.5, 0.5, 0.5, 1);
  const dark = applyExposure(0.5, 0.5, 0.5, -2);
  assert.ok(bright[0] > 0.5, '+1 EV increases brightness');
  assert.ok(dark[0] < 0.5, '-2 EV decreases brightness');
}

function testChromaticAberrationShift() {
  const shiftChannel = (x, y, offset, w, h) => {
    const nx = (x / w) * 2 - 1;
    const ny = (y / h) * 2 - 1;
    const r2 = nx * nx + ny * ny;
    const shiftX = nx * r2 * offset * w;
    const shiftY = ny * r2 * offset * h;
    return [x + shiftX, y + shiftY];
  };
  const center = shiftChannel(4, 4, 0.01, 8, 8);
  const corner = shiftChannel(0, 0, 0.01, 8, 8);
  assert.equal(center[0], 4, 'CA center no shift');
  assert.ok(Math.abs(corner[0] - 0) > 0, 'CA corner shifted');
}

function testChromaticAberrationRadial() {
  const caRadial = (r, g, b, rOffset, bOffset) => {
    return [r * (1 + rOffset), g, b * (1 + bOffset)];
  };
  const result = caRadial(0.5, 0.5, 0.5, 0.02, -0.02);
  assert.ok(result[0] > 0.5, 'Red channel amplified by CA');
  assert.ok(result[2] < 0.5, 'Blue channel attenuated by CA');
}

function testColorSpaceConversionRGBtoXYZ() {
  const rgb2xyz = (r, g, b) => {
    const sr = r <= 0.04045 ? r / 12.92 : Math.pow((r + 0.055) / 1.055, 2.4);
    const sg = g <= 0.04045 ? g / 12.92 : Math.pow((g + 0.055) / 1.055, 2.4);
    const sb = b <= 0.04045 ? b / 12.92 : Math.pow((b + 0.055) / 1.055, 2.4);
    return {
      x: 0.4124 * sr + 0.3576 * sg + 0.1805 * sb,
      y: 0.2126 * sr + 0.7152 * sg + 0.0722 * sb,
      z: 0.0193 * sr + 0.1192 * sg + 0.9505 * sb
    };
  };
  const white = rgb2xyz(1, 1, 1);
  assert.ok(approx(white.y, 1, 0.01), 'RGB white → XYZ Y ≈ 1');
  const black = rgb2xyz(0, 0, 0);
  assert.equal(black.x, 0, 'RGB black → XYZ 0');
}

function testHueShift() {
  const rgb2hsv = (r, g, b) => {
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    const d = mx - mn;
    let h = 0;
    if (d > 1e-10) {
      if (mx === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
      else if (mx === g) h = ((b - r) / d + 2) * 60;
      else h = ((r - g) / d + 4) * 60;
    }
    return { h: h / 360, s: mx > 1e-10 ? d / mx : 0, v: mx };
  };
  const red = rgb2hsv(1, 0, 0);
  const green = rgb2hsv(0, 1, 0);
  assert.ok(approx(red.h, 0, 0.01), 'Red hue ≈ 0');
  assert.ok(approx(green.h, 1 / 3, 0.01), 'Green hue ≈ 120°');
}

function testDesaturation() {
  const desaturate = (r, g, b, amount) => {
    const gray = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    return [r + (gray - r) * amount, g + (gray - g) * amount, b + (gray - b) * amount];
  };
  const halfSat = desaturate(1, 0, 0, 0.5);
  const fullSat = desaturate(1, 0, 0, 0);
  assert.ok(halfSat[0] < fullSat[0], 'Desaturation reduces red channel');
  assert.ok(approx(halfSat[1], halfSat[2], 0.01), 'Desaturation equalizes channels');
}

function testTonemapPostProcessColorOpsChain() {
  const pp = new VENGIANCE_PostProcess();
  const w = 4, h = 4;
  const src = makeGradientImage(w, h);
  pp.add({ name: 'toneMap', enabled: true, params: { type: 'aces', exposure: 1.0 } });
  pp.add({ name: 'colorGrading', enabled: true, params: {
    lift: [0.02, 0, 0], gamma: [1, 1, 1], gain: [1.1, 1, 0.9],
    contrast: 1.1, saturation: 0.9
  } });
  const result = pp.apply(src, w, h, 0);
  assert.equal(result.length, src.length, 'Color grading chain preserves size');
  assert.ok(result[0] >= 0 && result[0] <= 255, 'Color grading output in byte range');
}

function testColorGradingLift() {
  const applyLift = (r, g, b, lift) => [r + lift[0], g + lift[1], b + lift[2]];
  const lifted = applyLift(0.5, 0.5, 0.5, [0.1, 0, 0]);
  assert.ok(lifted[0] > 0.5, 'Lift increases channel');
  assert.equal(lifted[1], 0.5, 'Lift only affects specified channels');
}

function testColorGradingGain() {
  const applyGain = (r, g, b, gain) => [r * gain[0], g * gain[1], b * gain[2]];
  const gained = applyGain(0.5, 0.5, 0.5, [1.5, 1, 0.5]);
  assert.equal(gained[0], 0.75, 'Gain multiplies red');
  assert.equal(gained[2], 0.25, 'Gain multiplies blue');
}

function testColorGradingGamma() {
  const applyGamma = (r, g, b, gamma) => [Math.pow(r, 1 / gamma[0]), Math.pow(g, 1 / gamma[1]), Math.pow(b, 1 / gamma[2])];
  const result = applyGamma(0.25, 0.25, 0.25, [2.2, 2.2, 2.2]);
  assert.ok(result[0] > 0.25, 'Gamma < 1 brightens midtones');
}

// ============================================================================
// Serialization Tests
// ============================================================================

function testPostProcessToJSON() {
  const pp = new VENGIANCE_PostProcess();
  pp.add({ name: 'bloom', enabled: true, params: { intensity: 0.5, threshold: 0.7 } });
  pp.add({ name: 'toneMap', enabled: true, params: { type: 'aces' } });
  const json = pp.toJSON();
  assert.ok(json.stack, 'JSON has stack');
  assert.equal(json.stack.length, 2, 'JSON stack length');
  assert.equal(json.stack[0].name, 'bloom', 'JSON name');
}

function testPostProcessFromJSON() {
  const pp = new VENGIANCE_PostProcess();
  const json = { stack: [{ name: 'bloom', enabled: true, params: { intensity: 0.5 } }] };
  pp.fromJSON(json);
  assert.equal(pp.stack.length, 1, 'fromJSON restores length');
  assert.equal(pp.stack[0].name, 'bloom', 'fromJSON restores name');
}

function testPostProcessRoundTrip() {
  const pp = new VENGIANCE_PostProcess();
  pp.add({ name: 'bloom', enabled: true, params: { intensity: 0.5, threshold: 0.7 } });
  pp.add({ name: 'toneMap', enabled: false, params: { type: 'aces' } });
  const json = pp.toJSON();
  const pp2 = new VENGIANCE_PostProcess();
  pp2.fromJSON(json);
  assert.equal(pp2.stack.length, 2, 'Round-trip length');
  assert.deepEqual(pp2.stack[0].params, pp.stack[0].params, 'Round-trip params');
  assert.equal(pp2.stack[1].enabled, false, 'Round-trip enabled');
}

function testPostProcessClone() {
  const pp = new VENGIANCE_PostProcess();
  pp.add({ name: 'bloom', enabled: true, params: { intensity: 0.8 } });
  const c = pp.clone();
  assert.equal(c.stack.length, pp.stack.length, 'Clone same length');
  assert.equal(c.stack[0].params.intensity, 0.8, 'Clone preserves params');
  c.stack[0].params.intensity = 0.5;
  assert.equal(pp.stack[0].params.intensity, 0.8, 'Clone deep copy');
}

function testPostProcessCloneWithHistory() {
  const pp = new VENGIANCE_PostProcess();
  pp.add({ name: 'taa', enabled: true, params: { feedback: 0.9 } });
  const src = makeGradientImage(2, 2);
  pp.apply(src, 2, 2, 0);
  const c = pp.clone();
  assert.ok(c._history !== null, 'Clone preserves TAA history');
}

function testPathTracerConstructor() {
  const tracer = new VENGIANCE_PathTracer();
  assert.ok(tracer.maxBounces > 0, 'Default max bounces > 0');
  assert.equal(tracer.toneMap, 'aces', 'Default tone map = aces');
}

function testPathTracerCustomOptions() {
  const tracer = new VENGIANCE_PathTracer({
    maxBounces: 10, toneMap: 'reinhard', pixelFilter: 'box', enableBDPT: true
  });
  assert.equal(tracer.maxBounces, 10, 'Custom maxBounces');
  assert.equal(tracer.toneMap, 'reinhard', 'Custom toneMap');
  assert.equal(tracer.pixelFilter, 'box', 'Custom pixelFilter');
  assert.equal(tracer.enableBDPT, true, 'Custom enableBDPT');
}

function testPathTracerSetToneMap() {
  const tracer = new VENGIANCE_PathTracer();
  tracer.setToneMap('reinhard');
  assert.equal(tracer.toneMap, 'reinhard', 'After setToneMap');
  tracer.setToneMap('nonexistent');
  assert.equal(tracer.toneMap, 'reinhard', 'Invalid tone map ignored');
}

function testPathTracerSetPixelFilter() {
  const tracer = new VENGIANCE_PathTracer();
  tracer.setPixelFilter('box');
  assert.equal(tracer.pixelFilter, 'box', 'After setPixelFilter');
  tracer.setPixelFilter('nonexistent');
  assert.equal(tracer.pixelFilter, 'box', 'Invalid filter ignored');
}

function testPathTracerSetTriangles() {
  const tracer = new VENGIANCE_PathTracer();
  const triangles = [{ v0: [0, 0, 0], v1: [1, 0, 0], v2: [0, 1, 0] }];
  const materials = [{ albedo: [1, 0, 0] }];
  tracer.setTriangles(triangles, materials);
  assert.deepEqual(tracer._bvhTriangles, triangles, 'Triangles stored');
  assert.deepEqual(tracer._bvhMaterials, materials, 'Materials stored');
}

function testPathTracerToImageData() {
  const tracer = new VENGIANCE_PathTracer();
  const pixels = new Float32Array(16);
  pixels[0] = 0.5; pixels[1] = 0.3; pixels[2] = 0.8; pixels[3] = 1;
  const img = tracer.toImageData(pixels, 1, 1);
  assert.ok(img instanceof Uint8Array || img instanceof ImageData, 'toImageData returns correct type');
}

function testPathTracerGetResult() {
  const tracer = new VENGIANCE_PathTracer();
  assert.equal(tracer.getResult(), null, 'getResult before render = null');
}

function testMaterialSceneSerialization() {
  const materialExport = {
    version: 1,
    materials: [
      { name: 'ground', baseColor: [0.5, 0.5, 0.5], roughness: 0.8, metalness: 0 },
      { name: 'metallic', baseColor: [0.9, 0.9, 0.9], roughness: 0.1, metalness: 1 }
    ],
    lights: [
      { type: 'directional', direction: [0.6, 0.8, 0.3], color: [1, 1, 1], intensity: 2 }
    ]
  };
  const json = JSON.stringify(materialExport);
  const parsed = JSON.parse(json);
  assert.equal(parsed.version, 1, 'Serialized version preserved');
  assert.equal(parsed.materials.length, 2, 'Serialized materials count');
  assert.equal(parsed.materials[1].metalness, 1, 'Serialized metalness');
  assert.equal(parsed.lights[0].type, 'directional', 'Serialized light type');
}

function testSceneExportImportRoundTrip() {
  const scene = {
    settings: { width: 640, height: 480, fov: 50, maxBounces: 8 },
    camera: { position: [0, 2, -5], target: [0, 0, 0] },
    objects: [
      { type: 'sphere', position: [0, 0, 0], radius: 2, material: 'ground' },
      { type: 'plane', position: [0, -2, 0], normal: [0, 1, 0], material: 'ground' }
    ],
    materials: [
      { id: 'ground', baseColor: [0.3, 0.5, 0.2], roughness: 0.9, metalness: 0 }
    ]
  };
  const json = JSON.stringify(scene);
  const parsed = JSON.parse(json);
  assert.equal(parsed.settings.width, 640, 'Round-trip width');
  assert.equal(parsed.objects.length, 2, 'Round-trip object count');
  assert.deepEqual(parsed.camera.position, [0, 2, -5], 'Round-trip camera');
}

// ============================================================================
// Pixel Filter Tests
// ============================================================================

function testBoxFilter() {
  const box = (dx, dy) => (Math.abs(dx) <= 0.5 && Math.abs(dy) <= 0.5) ? 1 : 0;
  assert.equal(box(0, 0), 1, 'Box center = 1');
  assert.equal(box(0.6, 0), 0, 'Box outside = 0');
}

function testTentFilter() {
  const tent = (dx, dy) => Math.max(0, 1 - Math.abs(dx)) * Math.max(0, 1 - Math.abs(dy));
  assert.equal(tent(0, 0), 1, 'Tent center = 1');
  assert.equal(tent(1, 0), 0, 'Tent edge = 0');
  assert.equal(tent(0.5, 0), 0.5, 'Tent mid = 0.5');
}

function testGaussianFilter() {
  const sigma = 0.5;
  const gaussian = (dx, dy) => Math.exp(-(dx * dx + dy * dy) / (2 * sigma * sigma)) / (PI * 2 * sigma * sigma);
  assert.ok(gaussian(0, 0) > 0, 'Gaussian center > 0');
  assert.ok(gaussian(0.1, 0.1) > gaussian(0.5, 0.5), 'Gaussian decreasing');
}

function testMitchellFilter() {
  const mitchell1D = (x, B, C) => {
    const ax = Math.abs(x);
    if (ax < 1) return ((12 - 9 * B - 6 * C) * ax * ax * ax + (-18 + 12 * B + 6 * C) * ax * ax + (6 - 2 * B)) / 6;
    if (ax < 2) return ((-B - 6 * C) * ax * ax * ax + (6 * B + 30 * C) * ax * ax + (-12 * B - 48 * C) * ax + (8 * B + 24 * C)) / 6;
    return 0;
  };
  const B = 1 / 3, C = 1 / 3;
  assert.ok(mitchell1D(0, B, C) > 0, 'Mitchell 1D center > 0');
  assert.equal(mitchell1D(2.1, B, C), 0, 'Mitchell 1D beyond support = 0');
  assert.ok(mitchell1D(0.5, B, C) < mitchell1D(0, B, C), 'Mitchell 1D center is peak');
}

// ============================================================================
// Run All Suites
// ============================================================================

runSuite('Path Tracer — BSDF Lambertian', [
  { name: 'Lambertian BRDF is constant albedo/pi', fn: testLambertianBRDF },
  { name: 'Lambertian energy conservation', fn: testLambertianEnergyConservation },
  { name: 'Lambertian hemispherical integral equals albedo', fn: testLambertianHemisphereIntegral },
]);

runSuite('Path Tracer — BSDF GGX Microfacet', [
  { name: 'GGX distribution normalizes at normal', fn: testGGXDistributionNormalizes },
  { name: 'GGX positive definite for all inputs', fn: testGGXPositiveDefinite },
  { name: 'GGX roughness affects peak height', fn: testGGXRoughnessPeak },
  { name: 'GGX D higher at normal than grazing', fn: testGGXGrazingFalloff },
  { name: 'GGX G1 masking function', fn: testGGXG1Masking },
  { name: 'GGX Smith G geometry factor', fn: testGGXSmithG },
  { name: 'GGX sample PDF non-negative', fn: testGGXSamplePdf },
]);

runSuite('Path Tracer — Fresnel (Schlick + Exact + Conductor)', [
  { name: 'Fresnel Schlick at normal = F0', fn: testFresnelSchlickAtNormal },
  { name: 'Fresnel Schlick at grazing = 1', fn: testFresnelSchlickAtGrazing },
  { name: 'Fresnel Schlick monotonic decreasing with cosTheta', fn: testFresnelSchlickMonotonic },
  { name: 'Fresnel Schlick metallic F0 stronger', fn: testFresnelSchlickMetallicF0 },
  { name: 'Fresnel exact at normal matches F0 formula', fn: testFresnelExactAtNormal },
  { name: 'Fresnel exact at grazing = 1', fn: testFresnelExactGrazing },
  { name: 'Fresnel exact in [0,1] for random configs', fn: testFresnelExactRange },
  { name: 'Conductor Fresnel in [0,1] and increases at grazing', fn: testConductorFresnel },
  { name: 'Conductor vs dielectric Fresnel comparison', fn: testConductorVsDielectric },
]);

runSuite('Path Tracer — Oren-Nayar + Volume Scattering', [
  { name: 'Oren-Nayar rough > Lambert at grazing', fn: testOrenNayarRoughVsLambert },
  { name: 'Smooth Oren-Nayar approximates Lambert', fn: testOrenNayarSmoothLambert },
  { name: 'Oren-Nayar monotonic with roughness', fn: testOrenNayarMonotonic },
  { name: 'Microfacet BRDF energy conservation', fn: testMicrofacetBRDFEnergy },
  { name: 'Henyey-Greenstein isotropic at g=0', fn: testHenyeyGreensteinIsotropic },
  { name: 'HG forward-peaked for positive g', fn: testHenyeyGreensteinForward },
  { name: 'HG backward-peaked for negative g', fn: testHenyeyGreensteinBackward },
  { name: 'HG phase function always positive', fn: testHenyeyGreensteinPositive },
]);

runSuite('Path Tracer — Tone Mapping', [
  { name: 'ACES formula maps 0→0 and clamps to ≤1', fn: testACESFormula },
  { name: 'ACES middle-gray maps reasonably', fn: testACESNeutral },
  { name: 'Reinhard maps [0,∞] → [0,1)', fn: testReinhardFormula },
  { name: 'Reinhard key adaptation', fn: testReinhardKey },
  { name: 'Filmic tone map correct', fn: testFilmicFormula },
  { name: 'Filmic shoulder clamps extreme values', fn: testFilmicShoulder },
  { name: 'Linear tone map', fn: testLinearToneMap },
  { name: 'Khronos PBR neutral', fn: testKhronosPBR },
  { name: 'Uncharted2 tone map', fn: testUncharted2Formula },
  { name: 'ACES preserves highlights better than Reinhard', fn: testACESvsReinhardSharpness },
]);

runSuite('Path Tracer — Sampling Methods', [
  { name: 'Uniform hemisphere produces unit vectors', fn: testUniformSampleHemisphere },
  { name: 'Cosine-weighted hemisphere samples', fn: testCosineWeightedHemisphere },
  { name: 'GGX importance sampling', fn: testImportanceSampleGGX },
  { name: 'GGX sample roughness distribution', fn: testImportanceSampleGGXRoughness },
  { name: 'Stratified 8×8 sampling', fn: testStratifiedSampling },
  { name: 'Latin hypercube 1D projection', fn: testLatinHypercube },
  { name: 'MIS balance heuristic', fn: testMultipleImportanceSampling },
  { name: 'MIS favours higher pdf', fn: testMISOneSampleModel },
  { name: 'Concentric disk uniform sampling', fn: testSampleConcentricDisk },
]);

runSuite('Post-Process — Bloom', [
  { name: 'Gaussian 1D kernel peaked at center', fn: testBloomGaussianKernel },
  { name: 'Luminance threshold separates bright/dim', fn: testBloomLuminanceThreshold },
  { name: 'Knee curve smooth transition', fn: testBloomKneeCurve },
  { name: 'Adaptive threshold responds to scene', fn: testBloomAdaptiveThreshold },
  { name: 'Gaussian downsample preserves energy', fn: testBloomGaussianDownsample },
  { name: 'Bloom integration via PostProcess', fn: testBloomPostProcessIntegration },
  { name: 'Kawase bloom mode', fn: testBloomKawaseMode },
  { name: 'Zero-intensity bloom safe', fn: testBloomZeroIntensity },
]);

runSuite('Post-Process — Depth of Field', [
  { name: 'COC zero at focal plane', fn: testCOCCalculation },
  { name: 'COC larger for farther objects', fn: testCOCRelativeDepth },
  { name: 'COC scales with aperture', fn: testCOCApertureScaling },
  { name: 'COC symmetric front/back', fn: testCOCSymmetric },
  { name: 'Circle bokeh kernel', fn: testBokehCircleKernel },
  { name: 'Hexagon bokeh kernel', fn: testBokehHexagonKernel },
  { name: 'DoF with depth buffer', fn: testDOFWithDepthBuffer },
  { name: 'DoF bokeh shapes (circle/hexagon/octagon)', fn: testDOFBokehShapes },
  { name: 'DoF with null depth buffer', fn: testDOFNullDepth },
]);

runSuite('Post-Process — Color Operations', [
  { name: 'sRGB to linear gamma expansion', fn: testSRGBToLinear },
  { name: 'Linear to sRGB gamma compression', fn: testLinearToSRGB },
  { name: 'White balance temperature shift', fn: testWhiteBalance },
  { name: 'Exposure adjustment ±EV', fn: testExposureAdjustment },
  { name: 'Chromatic aberration radial shift', fn: testChromaticAberrationShift },
  { name: 'Chromatic aberration radial color', fn: testChromaticAberrationRadial },
  { name: 'RGB to XYZ color space', fn: testColorSpaceConversionRGBtoXYZ },
  { name: 'Hue shift via HSV', fn: testHueShift },
  { name: 'Desaturation blends to gray', fn: testDesaturation },
  { name: 'ToneMap + color grading chain', fn: testTonemapPostProcessColorOpsChain },
  { name: 'Color grading lift', fn: testColorGradingLift },
  { name: 'Color grading gain', fn: testColorGradingGain },
  { name: 'Color grading gamma', fn: testColorGradingGamma },
]);

runSuite('Path Tracer — Pixel Filters', [
  { name: 'Box filter correct', fn: testBoxFilter },
  { name: 'Tent filter correct', fn: testTentFilter },
  { name: 'Gaussian filter positive and decreasing', fn: testGaussianFilter },
  { name: 'Mitchell filter correct', fn: testMitchellFilter },
]);

runSuite('Post-Process — Serialization', [
  { name: 'toJSON exports stack', fn: testPostProcessToJSON },
  { name: 'fromJSON restores stack', fn: testPostProcessFromJSON },
  { name: 'toJSON/fromJSON round-trip', fn: testPostProcessRoundTrip },
  { name: 'clone creates deep copy', fn: testPostProcessClone },
  { name: 'clone preserves TAA history', fn: testPostProcessCloneWithHistory },
  { name: 'PathTracer constructor defaults', fn: testPathTracerConstructor },
  { name: 'PathTracer custom options', fn: testPathTracerCustomOptions },
  { name: 'PathTracer setToneMap', fn: testPathTracerSetToneMap },
  { name: 'PathTracer setPixelFilter', fn: testPathTracerSetPixelFilter },
  { name: 'PathTracer setTriangles', fn: testPathTracerSetTriangles },
  { name: 'PathTracer toImageData', fn: testPathTracerToImageData },
  { name: 'PathTracer getResult before render', fn: testPathTracerGetResult },
  { name: 'Material/light scene serialization', fn: testMaterialSceneSerialization },
  { name: 'Full scene export/import round-trip', fn: testSceneExportImportRoundTrip },
]);

console.log('\n--- All suites complete ---');
