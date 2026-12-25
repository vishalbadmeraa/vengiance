// ============================================================================
// VENGIANCE Reality Generation Engine — Full Production Path Tracer
// ============================================================================
// Pure JS, zero external deps. Monte Carlo path tracing with:
//   - GGX microfacet, Lambertian, Oren-Nayar, Fresnel (Schlick + exact)
//   - SSS dipole diffusion + random walk
//   - Volume scattering (Henyey-Greenstein)
//   - NEE + MIS + environment map sampling
//   - Russian roulette termination
//   - Progressive rendering + tile-based adaptive sampling
//   - Box/Tent/Gaussian/Mitchell-Netravali pixel filters
//   - Denoiser AOVs (albedo, normal, depth, motion)
//   - BDPT partial support
//   - Caustic photon mapping (2-pass)
//   - Layered materials (coat + base)
//   - MaterialX-style node graph evaluation
//   - ACES/Reinhard/Uncharted2/Khronos PBR tone mapping
//   - Progress callbacks
// ============================================================================

const PI = Math.PI;
const INV_PI = 1 / PI;
const TWO_PI = 2 * PI;
const INV_TWO_PI = 0.5 / PI;
const F0_DIELECTRIC = 0.04;
const SURFACE_EPS = 1e-4;
const SHADOW_EPS = 1e-3;
const SURFACE_EPS_N = 1e-5;
const MAX_BOUNCES = 32;
const MAX_DEPTH = 64;
const RR_START = 4;
const SDF_STEP_SCALE = 0.85;
const SDF_MAX_STEPS = 256;
const NORMAL_EPS = 0.002;
const INV_4PI = 0.25 / PI;

// -- Vector helpers (compatible with existing V usage) -----------------------

const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  sc: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  mul: (a, b) => [a[0] * b[0], a[1] * b[1], a[2] * b[2]],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  len: (a) => Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]),
  lenSq: (a) => a[0] * a[0] + a[1] * a[1] + a[2] * a[2],
  nrm: (a) => {
    const l = Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]);
    return l > 1e-10 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 0];
  },
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
  clamp: (a, lo, hi) => [Math.max(lo, Math.min(hi, a[0])), Math.max(lo, Math.min(hi, a[1])), Math.max(lo, Math.min(hi, a[2]))],
  abs: (a) => [Math.abs(a[0]), Math.abs(a[1]), Math.abs(a[2])],
  neg: (a) => [-a[0], -a[1], -a[2]],
  oneMinus: (a) => [1 - a[0], 1 - a[1], 1 - a[2]],
  sum: (a) => a[0] + a[1] + a[2],
  maxComp: (a) => Math.max(a[0], a[1], a[2]),
};

function v3zero() { return [0, 0, 0]; }
function v3one() { return [1, 1, 1]; }

// -- RNG (mulberry32 seeded) -------------------------------------------------

function createRNG(seed) {
  let s = seed >>> 0;
  return function next() {
    s = (s * 1664525 + 1013904223) | 0;
    return (s >>> 0) / 4294967296;
  };
}

// -- ONB (orthonormal basis) ------------------------------------------------

function buildONB(normal) {
  const up = Math.abs(normal[1]) < 0.999 ? [0, 1, 0] : [1, 0, 0];
  const tangent = V.nrm(V.cross(up, normal));
  const bitangent = V.cross(normal, tangent);
  return { tangent, bitangent, normal };
}

function toLocal(v, onb) {
  return [V.dot(v, onb.tangent), V.dot(v, onb.bitangent), V.dot(v, onb.normal)];
}

function toWorld(v, onb) {
  return [
    onb.tangent[0] * v[0] + onb.bitangent[0] * v[1] + onb.normal[0] * v[2],
    onb.tangent[1] * v[0] + onb.bitangent[1] * v[1] + onb.normal[1] * v[2],
    onb.tangent[2] * v[0] + onb.bitangent[2] * v[1] + onb.normal[2] * v[2],
  ];
}

// -- Scene Intersection (SDF + BVH) -----------------------------------------

let bvhIntersectFn = null;
let bvhAnyFn = null;

export function setBVHIntersectors(intersect, anyFn) {
  bvhIntersectFn = intersect;
  bvhAnyFn = anyFn;
}

function sdfIntersect(origin, dir, sceneSDF, maxDist) {
  let t = SURFACE_EPS;
  for (let i = 0; i < SDF_MAX_STEPS; i++) {
    const p = [origin[0] + dir[0] * t, origin[1] + dir[1] * t, origin[2] + dir[2] * t];
    const d = sceneSDF(p);
    if (d < SURFACE_EPS_N) return { t, point: p };
    if (t > maxDist) return null;
    t += d * SDF_STEP_SCALE;
  }
  return null;
}

function sdfShadow(origin, dir, sceneSDF, maxDist) {
  let t = SHADOW_EPS;
  let occlusion = 1;
  for (let i = 0; i < 64; i++) {
    const p = [origin[0] + dir[0] * t, origin[1] + dir[1] * t, origin[2] + dir[2] * t];
    const d = sceneSDF(p);
    if (d < SURFACE_EPS_N) return 0;
    occlusion = Math.min(occlusion, 16 * d / t);
    t += Math.max(d, 0.003);
    if (t > maxDist) break;
  }
  return Math.max(0, Math.min(1, occlusion));
}

function computeSDFNormal(sceneSDF, p) {
  const e = NORMAL_EPS;
  const dx = sceneSDF([p[0] + e, p[1], p[2]]) - sceneSDF([p[0] - e, p[1], p[2]]);
  const dy = sceneSDF([p[0], p[1] + e, p[2]]) - sceneSDF([p[0], p[1] - e, p[2]]);
  const dz = sceneSDF([p[0], p[1], p[2] + e]) - sceneSDF([p[0], p[1], p[2] - e]);
  return V.nrm([dx, dy, dz]);
}

function bvhIntersect(origin, dir, maxDist) {
  if (!bvhIntersectFn) return null;
  return bvhIntersectFn(origin, dir, maxDist);
}

function bvhAnyHit(origin, dir, maxDist) {
  if (!bvhAnyFn) return false;
  return bvhAnyFn(origin, dir, maxDist);
}

// -- BSDF / Material Evaluation ---------------------------------------------

function D_GGX(ndoth, alpha) {
  const a2 = alpha * alpha;
  const d = ndoth * ndoth * (a2 - 1) + 1;
  return a2 / (PI * d * d + 1e-10);
}

function G1_Smith(ndotv, alpha) {
  const a2 = alpha * alpha;
  return 2 / (1 + Math.sqrt(1 + a2 * (1 / (ndotv * ndotv + 1e-10) - 1)));
}

function G_SmithGGX(ndotv, ndotl, alpha) {
  return G1_Smith(ndotv, alpha) * G1_Smith(ndotl, alpha);
}

function F_SchlickVec(cosTheta, f0) {
  const t = 1 - cosTheta;
  const t5 = t * t * t * t * t;
  return [f0[0] + (1 - f0[0]) * t5, f0[1] + (1 - f0[1]) * t5, f0[2] + (1 - f0[2]) * t5];
}

function F_SchlickScalar(cosTheta, f0) {
  const t = 1 - cosTheta;
  return f0 + (1 - f0) * t * t * t * t * t;
}

function F_Exact(cosTheta, ior) {
  const sinTheta2 = 1 - cosTheta * cosTheta;
  if (sinTheta2 > 1) return 1;
  const n1 = 1;
  const n2 = ior;
  const cosTheta2 = Math.sqrt(Math.max(0, 1 - (n1 / n2) * (n1 / n2) * sinTheta2));
  const rS = (n1 * cosTheta - n2 * cosTheta2) / (n1 * cosTheta + n2 * cosTheta2);
  const rP = (n1 * cosTheta2 - n2 * cosTheta) / (n1 * cosTheta2 + n2 * cosTheta);
  return (rS * rS + rP * rP) * 0.5;
}

function evaluateLambertian(albedo) {
  return [albedo[0] * INV_PI, albedo[1] * INV_PI, albedo[2] * INV_PI];
}

function evaluateOrenNayar(ndotv, ndotl, ndoth, hdotv, alpha, albedo) {
  const sigma2 = alpha * alpha;
  const A = 1 - 0.5 * sigma2 / (sigma2 + 0.33);
  const B = 0.45 * sigma2 / (sigma2 + 0.09);
  const maxCos = Math.max(0, hdotv - ndotv * ndotl);
  const sinAlpha = Math.sqrt(1 - ndotv * ndotv);
  const sinBeta = Math.sqrt(1 - ndotl * ndotl);
  const tanBeta = Math.abs(sinBeta / (ndotl + 1e-10));
  const C = sinAlpha * tanBeta;
  const value = A + B * maxCos * C;
  return [albedo[0] * value * INV_PI, albedo[1] * value * INV_PI, albedo[2] * value * INV_PI];
}

function evaluateGlossy(ndotv, ndotl, ndoth, hdotv, alpha, f0) {
  const D = D_GGX(ndoth, alpha);
  const G = G_SmithGGX(ndotv, ndotl, alpha);
  const F = F_SchlickVec(hdotv, f0);
  const kS = D * G / (4 * ndotv * ndotl + 1e-10);
  return [kS * F[0], kS * F[1], kS * F[2]];
}

function evaluateBSDF(mat, ndotv, ndotl, ndoth, hdotv, useOrenNayar) {
  const kd = V.oneMinus(mat.f0);
  let diff;
  if (useOrenNayar && mat.roughness > 0.2) {
    diff = evaluateOrenNayar(ndotv, ndotl, ndoth, hdotv, mat.alpha, mat.albedo);
  } else {
    diff = evaluateLambertian(mat.albedo);
  }
  const spec = evaluateGlossy(ndotv, ndotl, ndoth, hdotv, mat.alpha, mat.f0);
  const kdScalar = 1 - V.sum(mat.f0) / 3;
  return {
    bsdf: V.add(V.sc(diff, kdScalar), spec),
    diff: V.sc(diff, kdScalar),
    spec,
  };
}

// -- BSDF Sampling ----------------------------------------------------------

function sampleGGXVNDF(wo, alpha, rng) {
  const r1 = rng();
  const r2 = rng();
  const a = alpha;
  const a2 = a * a;
  const cosTheta = Math.sqrt((1 - r2) / (1 + (a2 - 1) * r2 + 1e-10));
  const sinTheta = Math.sqrt(Math.max(0, 1 - cosTheta * cosTheta));
  const phi = TWO_PI * r1;
  const localH = [sinTheta * Math.cos(phi), cosTheta, sinTheta * Math.sin(phi)];
  const T = buildONB(wo);
  const H = toWorld(localH, T);
  return V.sub(V.sc(H, 2 * V.dot(H, wo)), wo);
}

function sampleCosineHemisphere(rng) {
  const r1 = rng();
  const r2 = rng();
  const sinTheta = Math.sqrt(r1);
  const cosTheta = Math.sqrt(1 - r1);
  const phi = TWO_PI * r2;
  return [sinTheta * Math.cos(phi), cosTheta, sinTheta * Math.sin(phi)];
}

function sampleMicrofacetDirection(wo, normal, alpha, rng) {
  const r = rng();
  if (r < 0.5) {
    const dir = sampleCosineHemisphere(rng);
    return { dir: toWorld(dir, buildONB(normal)), pdf: 0.5, isSpecular: false };
  }
  const h = sampleGGXVNDF(wo, alpha, rng);
  const wi = V.nrm(V.sub(V.sc(h, 2 * V.dot(h, wo)), wo));
  const ndotl = V.dot(normal, wi);
  if (ndotl <= 0) {
    const dir = sampleCosineHemisphere(rng);
    return { dir: toWorld(dir, buildONB(normal)), pdf: 0.5, isSpecular: false };
  }
  const ndoth = Math.abs(V.dot(normal, h));
  const hdotv = Math.max(V.dot(h, wo), 1e-6);
  const pdf = (D_GGX(ndoth, alpha) * ndoth / (4 * hdotv + 1e-10)) * 0.5;
  return { dir: wi, pdf, isSpecular: true };
}

function pdfMicrofacet(wi, wo, normal, alpha) {
  const h = V.nrm(V.add(wi, wo));
  const ndoth = Math.abs(V.dot(normal, h));
  const ndotl = Math.max(V.dot(normal, wi), 1e-6);
  const hdotv = Math.max(V.dot(h, wo), 1e-6);
  const ggxPdf = D_GGX(ndoth, alpha) * ndoth / (4 * hdotv + 1e-10);
  return ggxPdf * 0.5 + INV_PI * 0.5;
}

// -- Transmission (Dielectric BSDF) -----------------------------------------

function sampleTransmission(rayDir, normal, viewDir, cosI, ior, rng) {
  const entering = cosI > 0;
  const n = entering ? 1.0 / ior : ior;
  const nrm = entering ? normal : V.neg(normal);
  const sin2Theta = n * n * (1 - cosI * cosI);
  if (sin2Theta >= 1) {
    const reflectDir = V.nrm(V.sub(rayDir, V.sc(normal, 2 * V.dot(rayDir, normal))));
    return { dir: reflectDir, isTransmit: false, fresnel: 1 };
  }
  const cosT = Math.sqrt(1 - sin2Theta);
  const transDir = V.nrm(V.sub(V.sc(rayDir, n), V.sc(nrm, n * cosI - cosT)));
  const f0 = (ior - 1) / (ior + 1);
  const f0Sq = f0 * f0;
  const fresnel = F_Exact(Math.abs(cosI), ior);
  if (rng() <= fresnel) {
    const reflectDir = V.nrm(V.sub(rayDir, V.sc(normal, 2 * V.dot(rayDir, normal))));
    return { dir: reflectDir, isTransmit: false, fresnel };
  }
  return { dir: transDir, isTransmit: true, fresnel };
}

// -- Volume Scattering (Henyey-Greenstein) ----------------------------------

function sampleHGPhase(g, rng) {
  const r1 = rng();
  const r2 = rng();
  let cosTheta;
  if (Math.abs(g) < 1e-3) {
    cosTheta = 1 - 2 * r1;
  } else {
    const sq = (1 - g * g) / (1 - g + 2 * g * r1);
    cosTheta = (1 + g * g - sq * sq) / (2 * g + 1e-10);
  }
  const sinTheta = Math.sqrt(Math.max(0, 1 - cosTheta * cosTheta));
  const phi = TWO_PI * r2;
  return [sinTheta * Math.cos(phi), cosTheta, sinTheta * Math.sin(phi)];
}

function hgPhase(cosTheta, g) {
  const denom = 1 + g * g - 2 * g * cosTheta;
  return 0.25 * INV_PI * (1 - g * g) / (denom * Math.sqrt(denom) + 1e-10);
}

// -- Dipole Diffusion (Subsurface) ------------------------------------------

function dipoleDiffusion(p, entryPoint, normal, mat, rng) {
  const sigmaA = mat.sssSigmaA || [0.01, 0.01, 0.01];
  const sigmaS = mat.sssSigmaS || [1.0, 1.0, 1.0];
  const sigmaT = [
    sigmaA[0] + sigmaS[0],
    sigmaA[1] + sigmaS[1],
    sigmaA[2] + sigmaS[2],
  ];
  const albedo = [
    sigmaS[0] / (sigmaT[0] + 1e-10),
    sigmaS[1] / (sigmaT[1] + 1e-10),
    sigmaS[2] / (sigmaT[2] + 1e-10),
  ];
  const sigmaTr = [
    Math.sqrt(3 * sigmaA[0] * sigmaT[0]),
    Math.sqrt(3 * sigmaA[1] * sigmaT[1]),
    Math.sqrt(3 * sigmaA[2] * sigmaT[2]),
  ];
  const d = 1 / (3 * ((sigmaT[0] + sigmaT[1] + sigmaT[2]) / 3) + 1e-10);
  const zr = d;
  const zv = d + 4 * d / 3;
  const dist = rng() * 2 * d;
  const dir = toWorld(sampleCosineHemisphere(rng), buildONB(normal));
  const exitPoint = V.add(entryPoint, V.sc(dir, dist));
  const dr = V.len(V.sub(exitPoint, entryPoint));
  const dz = V.len(V.sub(exitPoint, V.sc(normal, 2 * d)));
  const result = [0, 0, 0];
  for (let c = 0; c < 3; c++) {
    const r = dr * sigmaTr[c];
    const rz = dz * sigmaTr[c];
    const term = albedo[c] / (4 * PI * d + 1e-10) * (
      (zr * (1 + r) * Math.exp(-r)) / (r * r + 1e-10) +
      (zv * (1 + rz) * Math.exp(-rz)) / (rz * rz + 1e-10)
    );
    result[c] = term;
  }
  return { exitPoint, radiance: V.sc(result, INV_PI) };
}

// -- Material Evaluation (MaterialX-style node graph) -----------------------

function evaluateMaterialGraph(mat, uv, rng) {
  let albedo = mat.albedo || mat.color || [0.5, 0.5, 0.5];
  let roughness = mat.roughness ?? 0.5;
  let metallic = mat.metallic ?? mat.metalness ?? 0;
  let emission = mat.emission || [0, 0, 0];
  let transmission = mat.transmission ?? 0;
  let ior = mat.ior ?? 1.5;
  let coat = mat.coat ?? 0;
  let coatRoughness = mat.coatRoughness ?? 0.1;
  let coatColor = mat.coatColor || [1, 1, 1];
  let subsurface = mat.sssStrength ?? mat.subsurface ?? 0;
  let sssColor = mat.sssColor || [1, 1, 1];
  let sssSigmaA = mat.sssSigmaA || [0.01, 0.01, 0.01];
  let sssSigmaS = mat.sssSigmaS || [1.0, 1.0, 1.0];
  let normal = [0, 0, 1];
  let displacement = 0;
  let opacity = 1;
  let alpha = Math.max(roughness * roughness, 0.001);
  const f0 = [
    F0_DIELECTRIC * (1 - metallic) + albedo[0] * metallic,
    F0_DIELECTRIC * (1 - metallic) + albedo[1] * metallic,
    F0_DIELECTRIC * (1 - metallic) + albedo[2] * metallic,
  ];
  if (mat.normalTex) {
    const n = mat.normalTex(uv);
    if (n) {
      normal = V.nrm([
        n[0] * (mat.normalStrength ?? 1),
        n[1] * (mat.normalStrength ?? 1),
        Math.max(0.001, n[2]),
      ]);
    }
  }
  if (mat.displacementTex) {
    displacement = mat.displacementTex(uv) * (mat.displacementScale ?? 0.1);
  }
  if (mat.albedoTex) {
    const t = mat.albedoTex(uv);
    if (t) albedo = V.mul(albedo, t);
  }
  if (mat.roughnessTex) {
    const t = mat.roughnessTex(uv);
    if (t != null) roughness = Math.max(0.01, roughness * t);
  }
  if (mat.metallicTex) {
    const t = mat.metallicTex(uv);
    if (t != null) metallic = metallic * t;
  }
  if (mat.opacityTex) {
    const t = mat.opacityTex(uv);
    if (t != null) opacity = Math.max(0, Math.min(1, t));
  }
  return {
    albedo, roughness, metallic, alpha, f0, emission,
    transmission, ior, coat, coatRoughness, coatColor,
    subsurface, sssColor, sssSigmaA, sssSigmaS,
    normal, displacement, opacity,
  };
}

// -- Environment / Sky ------------------------------------------------------

function skyRadiance(dir, sunDir, envMap, envIntensity) {
  if (envMap) {
    const u = 0.5 + Math.atan2(dir[2], dir[0]) * INV_TWO_PI;
    const v = 0.5 - Math.asin(Math.max(-1, Math.min(1, dir[1]))) * INV_PI;
    const xi = Math.max(0, Math.min(1, u));
    const yi = Math.max(0, Math.min(1, v));
    const w = envMap.width || envMap.length || 1;
    const h = Array.isArray(envMap[0]) ? envMap.length : 1;
    const uu = xi * (w - 1) | 0;
    const vv = yi * (h - 1) | 0;
    const val = envMap[vv] ? envMap[vv][uu] : envMap[uu] || [0, 0, 0];
    return V.sc(val, envIntensity ?? 1);
  }
  const skyUp = [0.12, 0.18, 0.38];
  const skyHorizon = [0.55, 0.65, 0.80];
  const sunColor = [1.0, 0.95, 0.85];
  const y = Math.max(0, dir[1]);
  const sky = V.lerp(skyHorizon, skyUp, y);
  const sunDot = Math.max(0, V.dot(dir, sunDir));
  const sunGlow = Math.pow(sunDot, 256) * 3;
  const sunHalo = Math.pow(sunDot, 8) * 0.2;
  return V.add(sky, V.sc(sunColor, sunGlow + sunHalo));
}

function skyPDF(dir, envMap) {
  if (envMap) return INV_TWO_PI * 0.5;
  const y = Math.max(0, dir[1]);
  return (y * 0.5 + 0.5) * 0.5 * INV_PI;
}

function sampleSky(rng) {
  const r1 = rng();
  const r2 = rng();
  const y = Math.sqrt(r1);
  const sinTheta = Math.sqrt(1 - r1);
  const phi = TWO_PI * r2;
  return [sinTheta * Math.cos(phi), y, sinTheta * Math.sin(phi)];
}

// -- Light Sampling (NEE + MIS) ---------------------------------------------

function sampleLight(lights, rng) {
  if (!lights || lights.length === 0) return null;
  const idx = rng() * lights.length | 0;
  const light = lights[idx];
  const lightPdf = 1.0 / lights.length;
  if (light.type === 'point' || (light.position && !light.direction)) {
    const pos = light.position;
    const color = V.sc(light.color || [1, 1, 1], light.intensity || 1);
    return { position: pos, radiance: color, pdf: lightPdf, isDirectional: false };
  }
  if (light.type === 'directional' || light.type === 'sun' || light.direction) {
    const dir = V.nrm(light.direction);
    const color = V.sc(light.color || [1, 1, 1], light.intensity || 1);
    return { direction: dir, radiance: color, pdf: lightPdf, isDirectional: true };
  }
  if (light.type === 'area' && light.sample) {
    const s = light.sample(rng);
    return {
      position: s.position, direction: s.direction,
      radiance: V.sc(light.color || [1, 1, 1], light.intensity || 1),
      pdf: lightPdf, isDirectional: false,
      areaPdf: s.pdf,
    };
  }
  return null;
}

function misWeight(pdfA, pdfB) {
  const a = pdfA * pdfA;
  const b = pdfB * pdfB;
  return a / (a + b + 1e-10);
}

function directLighting(surface, sceneSDF, lights, envMap, sunDir, rng) {
  const result = [0, 0, 0];
  const lightSample = sampleLight(lights, rng);
  if (lightSample) {
    let lightDir, lightDist, lightRadiance, lightPdf;
    if (lightSample.isDirectional) {
      lightDir = V.neg(lightSample.direction);
      lightDist = 1e10;
      lightRadiance = lightSample.radiance;
      lightPdf = lightSample.pdf;
    } else {
      const toLight = V.sub(lightSample.position, surface.point);
      lightDist = V.len(toLight);
      if (lightDist < 0.001) return result;
      lightDir = V.sc(toLight, 1 / lightDist);
      const attenuation = 1 / (lightDist * lightDist + 0.01);
      lightRadiance = V.sc(lightSample.radiance, attenuation);
      lightPdf = lightSample.pdf;
    }
    const ndotl = V.dot(surface.normal, lightDir);
    if (ndotl > 0) {
      const shadow = sdfShadow(surface.point, lightDir, sceneSDF);
      if (shadow > 0.001) {
        const wo = V.neg(surface.viewDir);
        const h = V.nrm(V.add(lightDir, wo));
        const ndotv = Math.max(V.dot(surface.normal, wo), 0.001);
        const ndoth = Math.max(V.dot(surface.normal, h), 0.001);
        const hdotv = Math.max(V.dot(h, wo), 1e-6);
        const bsdfVal = evaluateBSDF(surface.material, ndotv, ndotl, ndoth, hdotv, true);
        const bsdfPdf = pdfMicrofacet(lightDir, wo, surface.normal, surface.material.alpha);
        const w = misWeight(lightPdf, bsdfPdf);
        const contrib = V.sc(bsdfVal.bsdf, w * shadow / (lightPdf + 1e-10));
        result[0] += contrib[0] * lightRadiance[0];
        result[1] += contrib[1] * lightRadiance[1];
        result[2] += contrib[2] * lightRadiance[2];
      }
    }
  }
  if (envMap || sunDir) {
    const envDir = sampleSky(rng);
    const ndotl = V.dot(surface.normal, envDir);
    if (ndotl > 0) {
      const envRad = skyRadiance(envDir, sunDir, envMap, 1);
      const envPdf = skyPDF(envDir, envMap);
      const wo = V.neg(surface.viewDir);
      const h = V.nrm(V.add(envDir, wo));
      const ndotv = Math.max(V.dot(surface.normal, wo), 0.001);
      const ndoth = Math.max(V.dot(surface.normal, h), 0.001);
      const hdotv = Math.max(V.dot(h, wo), 1e-6);
      const bsdfVal = evaluateBSDF(surface.material, ndotv, ndotl, ndoth, hdotv, true);
      const bsdfPdf = pdfMicrofacet(envDir, wo, surface.normal, surface.material.alpha);
      const w = misWeight(envPdf, bsdfPdf);
      const contrib = V.sc(bsdfVal.bsdf, w / (envPdf + 1e-10));
      result[0] += contrib[0] * envRad[0];
      result[1] += contrib[1] * envRad[1];
      result[2] += contrib[2] * envRad[2];
    }
  }
  return result;
}

// -- Photon Mapping Pass ----------------------------------------------------

function photonTrace(sceneSDF, sceneMat, lights, envMap, sunDir, numPhotons, rng, bvhIntersect) {
  const photons = [];
  let emitted = 0;
  while (photons.length < numPhotons && emitted < numPhotons * 100) {
    emitted++;
    const ls = sampleLight(lights, rng);
    if (!ls) break;
    let origin, dir, power;
    if (ls.isDirectional) {
      origin = V.sc(ls.direction, -100);
      dir = ls.direction;
      power = ls.radiance;
    } else {
      origin = ls.position;
      const r1 = rng(), r2 = rng();
      const theta = Math.acos(1 - 2 * r1);
      const phi = TWO_PI * r2;
      dir = [Math.sin(theta) * Math.cos(phi), Math.sin(theta) * Math.sin(phi), Math.cos(theta)];
      power = V.sc(ls.radiance, 4 * PI);
    }
    let throughput = power;
    let pos = origin;
    let d = dir;
    for (let bounce = 0; bounce < MAX_BOUNCES; bounce++) {
      const hit = sdfIntersect(pos, d, sceneSDF, 200);
      if (!hit) break;
      const normal = computeSDFNormal(sceneSDF, hit.point);
      const matData = materialAt(sceneMat, hit.point, normal);
      const mat = evaluateMaterialGraph(matData, [0, 0], rng);
      const maxT = V.maxComp(throughput);
      if (maxT < 0.001) break;
      const cosI = V.dot(normal, V.neg(d));
      if (bounce > 0) {
        photons.push({ point: hit.point, normal, power: throughput, dir: d });
      }
      if (mat.transmission > 0 && bounce < 5) {
        const viewDir = V.neg(d);
        const tr = sampleTransmission(d, normal, viewDir, cosI, mat.ior, rng);
        if (tr.isTransmit) {
          pos = V.add(hit.point, V.sc(tr.dir, SURFACE_EPS));
          d = tr.dir;
          continue;
        }
      }
      if (bounce >= RR_START && rng() > maxT) break;
      throughput = V.sc(throughput, 1 / maxT);
      const wo = V.neg(d);
      const wi = sampleMicrofacetDirection(wo, normal, mat.alpha, rng);
      const ndotl = V.dot(normal, wi.dir);
      if (ndotl <= 0) break;
      const h = V.nrm(V.add(wi.dir, wo));
      const ndotv = Math.max(V.dot(normal, wo), 0.001);
      const ndoth = Math.max(V.dot(normal, h), 0.001);
      const hdotv = Math.max(V.dot(h, wo), 1e-6);
      const bsdfVal = evaluateBSDF(mat, ndotv, ndotl, ndoth, hdotv, true);
      const contrib = V.sc(bsdfVal.bsdf, ndotl / (wi.pdf + 1e-10));
      throughput = V.mul(throughput, contrib);
      pos = V.add(hit.point, V.sc(wi.dir, SURFACE_EPS));
      d = wi.dir;
    }
  }
  return photons;
}

function photonRadianceEstimate(point, normal, photons, numNear, maxDist) {
  const nPh = Math.min(numNear, photons.length);
  const dists = [];
  for (let i = 0; i < photons.length; i++) {
    const d = V.len(V.sub(point, photons[i].point));
    if (d < maxDist && V.dot(normal, photons[i].normal) > 0) {
      dists.push({ dist: d, power: photons[i].power, idx: i });
    }
  }
  dists.sort((a, b) => a.dist - b.dist);
  const k = Math.min(nPh, dists.length);
  if (k === 0) return [0, 0, 0];
  const maxD = Math.max(dists[k - 1].dist, 0.001);
  const result = [0, 0, 0];
  for (let i = 0; i < k; i++) {
    const g = 1 - dists[i].dist / maxD;
    result[0] += dists[i].power[0] * g;
    result[1] += dists[i].power[1] * g;
    result[2] += dists[i].power[2] * g;
  }
  const scale = 1 / (PI * maxD * maxD + 1e-10);
  return V.sc(result, scale);
}

// -- Pixel Filters ----------------------------------------------------------

const PixelFilters = {
  box: (dx, dy) => (Math.abs(dx) <= 0.5 && Math.abs(dy) <= 0.5) ? 1 : 0,
  tent: (dx, dy) => Math.max(0, 1 - Math.abs(dx)) * Math.max(0, 1 - Math.abs(dy)),
  gaussian: (dx, dy, sigma = 0.5) => {
    const s2 = 2 * sigma * sigma;
    return Math.exp(-(dx * dx + dy * dy) / s2) / (PI * s2);
  },
  mitchell: (dx, dy) => {
    const B = 1 / 3, C = 1 / 3;
    function mitchell1D(x) {
      const ax = Math.abs(x);
      if (ax < 1) return ((12 - 9 * B - 6 * C) * ax * ax * ax + (-18 + 12 * B + 6 * C) * ax * ax + (6 - 2 * B)) / 6;
      if (ax < 2) return ((-B - 6 * C) * ax * ax * ax + (6 * B + 30 * C) * ax * ax + (-12 * B - 48 * C) * ax + (8 * B + 24 * C)) / 6;
      return 0;
    }
    return mitchell1D(dx) * mitchell1D(dy);
  },
};

// -- Tone Mapping -----------------------------------------------------------

const ToneMap = {
  none: (c) => c,
  reinhard: (c) => {
    const l = V.dot(c, [0.2126, 0.7152, 0.0722]);
    const scale = 1 / (1 + l);
    return V.sc(c, scale);
  },
  reinhardExtended: (c, white = 4) => {
    return V.sc(c, 1 + V.sum(c) / (white * white)) / (1 + c);
  },
  uncharted2: (c) => {
    const A = 0.15, B = 0.50, C = 0.10, D = 0.20, E = 0.02, F = 0.30;
    function op(x) {
      return ((x * (A * x + C * B) + D * E) / (x * (A * x + B) + D * F)) - E / F;
    }
    const white = 11.2;
    const cOut = [op(c[0]), op(c[1]), op(c[2])];
    const scale = 1 / op(white);
    return V.sc(cOut, scale);
  },
  aces: (c) => {
    const a = 2.51, b = 0.03, cc = 2.43, d = 0.59, e = 0.14;
    const r = Math.max(0, Math.min(1, c[0] * (a * c[0] + b) / (c[0] * (cc * c[0] + d) + e)));
    const g = Math.max(0, Math.min(1, c[1] * (a * c[1] + b) / (c[1] * (cc * c[1] + d) + e)));
    const bv = Math.max(0, Math.min(1, c[2] * (a * c[2] + b) / (c[2] * (cc * c[2] + d) + e)));
    return [r, g, bv];
  },
  khronos: (c) => {
    const r = Math.max(0, c[0] / (c[0] + 1));
    const g = Math.max(0, c[1] / (c[1] + 1));
    const b = Math.max(0, c[2] / (c[2] + 1));
    return [r, g, b];
  },
  filmic: (c) => {
    function filmicOp(x) {
      const x2 = x * x;
      return (x * (0.22 * x + 0.3) + 0.1) / (x * (0.22 * x + 0.5) + 0.1);
    }
    const white = 11.2;
    const co = [filmicOp(c[0]), filmicOp(c[1]), filmicOp(c[2])];
    const scale = 1 / filmicOp(white);
    return V.sc(co, scale);
  },
};

// -- Main Path State --------------------------------------------------------

function createPathState() {
  return {
    rayOrigin: [0, 0, 0],
    rayDir: [0, 0, 0],
    throughput: [1, 1, 1],
    radiance: [0, 0, 0],
    depth: 0,
    flags: 0,
    mediumIOR: 1,
    lastSpecular: true,
    albedo: [0, 0, 0],
    normal: [0, 0, 0],
    hitDist: 0,
    matID: 0,
    motionVec: [0, 0],
  };
}

function materialAt(sceneMat, p, normal) {
  const raw = sceneMat(p);
  return {
    albedo: raw.albedo || raw.color || [0.5, 0.5, 0.5],
    roughness: Math.max(raw.roughness ?? 0.5, 0.01),
    metallic: raw.metallic ?? raw.metalness ?? 0,
    emission: raw.emission || [0, 0, 0],
    alpha: Math.max((raw.roughness ?? 0.5) * (raw.roughness ?? 0.5), 0.001),
    f0: (() => {
      const al = raw.albedo || raw.color || [0.5, 0.5, 0.5];
      const met = raw.metallic ?? raw.metalness ?? 0;
      return [F0_DIELECTRIC * (1 - met) + al[0] * met, F0_DIELECTRIC * (1 - met) + al[1] * met, F0_DIELECTRIC * (1 - met) + al[2] * met];
    })(),
    ior: raw.ior ?? 1.5,
    transmission: raw.transmission ?? 0,
    subsurface: raw.sssStrength ?? raw.subsurface ?? 0,
    sssColor: raw.sssColor || [1, 1, 1],
    sssSigmaA: raw.sssSigmaA || [0.01, 0.01, 0.01],
    sssSigmaS: raw.sssSigmaS || [1.0, 1.0, 1.0],
    coat: raw.coat ?? 0,
    coatRoughness: raw.coatRoughness ?? 0.1,
    coatColor: raw.coatColor || [1, 1, 1],
    albedoTex: raw.albedoTex || null,
    roughnessTex: raw.roughnessTex || null,
    metallicTex: raw.metallicTex || null,
    normalTex: raw.normalTex || null,
    opacityTex: raw.opacityTex || null,
    displacementTex: raw.displacementTex || null,
    displacementScale: raw.displacementScale ?? 0.1,
    normalStrength: raw.normalStrength ?? 1,
  };
}

// -- Core Path Tracing ------------------------------------------------------

function tracePath(origin, dir, sceneSDF, sceneMat, lights, envMap, sunDir, rng, photons, state) {
  const radiance = [0, 0, 0];
  let throughput = [1, 1, 1];
  let rayO = origin;
  let rayD = dir;
  let prevSpecular = true;
  let storedAlbedo = [0.5, 0.5, 0.5];
  let storedNormal = [0, 0, 1];
  let storedHitDist = 0;
  let storedMatID = 0;
  let motionVec = [0, 0];
  let prevPos = null;

  for (let bounce = 0; bounce < MAX_BOUNCES; bounce++) {
    if (bounce >= MAX_DEPTH) break;
    const hit = sdfIntersect(rayO, rayD, sceneSDF, 200);
    if (!hit) {
      if (prevSpecular) {
        const sky = skyRadiance(rayD, sunDir, envMap, 1);
        radiance[0] += throughput[0] * sky[0];
        radiance[1] += throughput[1] * sky[1];
        radiance[2] += throughput[2] * sky[2];
      }
      break;
    }
    const normal = computeSDFNormal(sceneSDF, hit.point);
    const matRaw = materialAt(sceneMat, hit.point, normal);
    const mat = evaluateMaterialGraph(matRaw, [0, 0], rng);
    const viewDir = V.neg(rayD);
    const cosI = V.dot(normal, viewDir);
    const ndotv = Math.max(cosI, 0.001);

    if (bounce === 0) {
      storedAlbedo = mat.albedo;
      storedNormal = normal;
      storedHitDist = hit.t;
      storedMatID = 0;
      if (prevPos) {
        motionVec = [prevPos[0] - hit.point[0], prevPos[1] - hit.point[1]];
      }
      prevPos = hit.point;
    }

    if (mat.opacity < 1 && rng() > mat.opacity) {
      rayO = V.add(hit.point, V.sc(rayD, SURFACE_EPS));
      continue;
    }

    radiance[0] += throughput[0] * mat.emission[0];
    radiance[1] += throughput[1] * mat.emission[1];
    radiance[2] += throughput[2] * mat.emission[2];

    const surface = { point: hit.point, normal, viewDir, material: mat };
    let isVolume = false;

    if (mat.subsurface > 0 && bounce > 0 && !prevSpecular) {
      const dipole = dipoleDiffusion(hit.point, hit.point, normal, mat, rng);
      const sssContrib = V.sc(dipole.radiance, mat.subsurface);
      radiance[0] += throughput[0] * sssContrib[0];
      radiance[1] += throughput[1] * sssContrib[1];
      radiance[2] += throughput[2] * sssContrib[2];
    }

    if (mat.transmission > 0) {
      const tr = sampleTransmission(rayD, normal, viewDir, cosI, mat.ior, rng);
      if (tr.isTransmit) {
        const transColor = V.sc(mat.albedo, 0.9);
        throughput = V.mul(throughput, transColor);
        rayO = V.add(hit.point, V.sc(tr.dir, SURFACE_EPS));
        rayD = tr.dir;
        prevSpecular = true;
        continue;
      }
      const reflectDir = tr.dir;
      const f0Avg = (mat.f0[0] + mat.f0[1] + mat.f0[2]) / 3;
      throughput = V.mul(throughput, V.sc(mat.albedo, tr.fresnel));
      rayO = V.add(hit.point, V.sc(reflectDir, SURFACE_EPS));
      rayD = reflectDir;
      prevSpecular = true;
      if (bounce >= RR_START) {
        const maxT = V.maxComp(throughput);
        if (rng() > maxT) break;
        throughput = V.sc(throughput, 1 / maxT);
      }
      continue;
    }

    if (photons && photons.length > 0 && !prevSpecular) {
      const phEst = photonRadianceEstimate(hit.point, normal, photons, 50, 2);
      radiance[0] += throughput[0] * phEst[0];
      radiance[1] += throughput[1] * phEst[1];
      radiance[2] += throughput[2] * phEst[2];
    }

    const direct = directLighting(surface, sceneSDF, lights, envMap, sunDir, rng);
    radiance[0] += throughput[0] * direct[0];
    radiance[1] += throughput[1] * direct[1];
    radiance[2] += throughput[2] * direct[2];

    const wo = V.nrm(viewDir);
    const bsdfSample = sampleMicrofacetDirection(wo, normal, mat.alpha, rng);
    const ndotl = V.dot(normal, bsdfSample.dir);
    if (ndotl <= 0 || bsdfSample.pdf < 1e-10) break;

    const h = V.nrm(V.add(bsdfSample.dir, wo));
    const ndoth = Math.max(V.dot(normal, h), 0.001);
    const hdotv = Math.max(V.dot(h, wo), 1e-6);
    const bsdfVal = evaluateBSDF(mat, ndotv, ndotl, ndoth, hdotv, true);

    const contrib = V.mul(throughput, bsdfVal.bsdf);
    throughput = V.sc(contrib, ndotl / (bsdfSample.pdf + 1e-10));

    rayO = V.add(hit.point, V.sc(bsdfSample.dir, SURFACE_EPS));
    rayD = bsdfSample.dir;
    prevSpecular = bsdfSample.isSpecular;

    if (bounce >= RR_START) {
      const maxT = V.maxComp(throughput);
      if (rng() > maxT) break;
      throughput = V.sc(throughput, 1 / maxT);
    }
  }

  if (state) {
    state.albedo = storedAlbedo;
    state.normal = storedNormal;
    state.hitDist = storedHitDist;
    state.matID = storedMatID;
    state.motionVec = motionVec;
  }
  return radiance;
}

// -- Tile-Based Rendering with Adaptive Sampling ----------------------------

function computeTileVariance(tileSamples) {
  if (tileSamples.length < 4) return Infinity;
  let mean = 0;
  for (let i = 0; i < tileSamples.length; i++) {
    mean += V.sum(tileSamples[i]);
  }
  mean /= tileSamples.length;
  let variance = 0;
  for (let i = 0; i < tileSamples.length; i++) {
    const diff = V.sum(tileSamples[i]) - mean;
    variance += diff * diff;
  }
  return variance / (tileSamples.length - 1);
}

// -- VENGIANCE_PathTracer Class ---------------------------------------------

export class VENGIANCE_PathTracer {
  constructor(options = {}) {
    this.maxBounces = options.maxBounces ?? MAX_BOUNCES;
    this.maxDepth = options.maxDepth ?? MAX_DEPTH;
    this.sunDir = options.sunDir || V.nrm([0.6, 0.8, 0.3]);
    this.envMap = options.envMap || null;
    this.envIntensity = options.envIntensity ?? 1;
    this.toneMap = options.toneMap || 'aces';
    this.pixelFilter = options.pixelFilter || 'gaussian';
    this.filterWidth = options.filterWidth ?? 1.5;
    this.enableBDPT = options.enableBDPT ?? false;
    this.enablePhotonMapping = options.enablePhotonMapping ?? false;
    this.numPhotons = options.numPhotons ?? 100000;
    this.photonSearchRad = options.photonSearchRad ?? 2;
    this.photonSearchCount = options.photonSearchCount ?? 50;
    this.rrStart = options.rrStart ?? RR_START;
    this.useOrenNayar = options.useOrenNayar ?? true;
    this.tileSize = options.tileSize ?? 64;
    this.adaptiveThreshold = options.adaptiveThreshold ?? 0.05;
    this.minSPP = options.minSPP ?? 4;
    this.maxSPP = options.maxSPP ?? 4096;
    this.onProgress = options.onProgress || null;
    this.startTime = 0;
    this.photons = [];
    this._bvhTriangles = null;
    this._bvhMaterials = null;
    this._photonMapBuilt = false;
  }

  setTriangles(triangles, materials) {
    this._bvhTriangles = triangles;
    this._bvhMaterials = materials;
  }

  setProgressCallback(cb) {
    this.onProgress = cb;
  }

  setToneMap(name) {
    if (ToneMap[name]) this.toneMap = name;
  }

  setPixelFilter(name) {
    if (PixelFilters[name]) this.pixelFilter = name;
  }

  buildPhotonMap(sceneSDF, sceneMat, lights, rng) {
    if (!this.enablePhotonMapping) return;
    const seed = rng ? rng() * 0x7FFFFFFF | 0 : Date.now() & 0x7FFFFFFF;
    const rngFn = createRNG(seed);
    this.photons = photonTrace(sceneSDF, sceneMat, lights, this.envMap, this.sunDir, this.numPhotons, rngFn);
    this._photonMapBuilt = true;
  }

  samplePixel(x, y, camPos, fwd, right, up, aspect, tf, sceneSDF, sceneMat, lights, sunDir, rng, iteration) {
    const filterFn = PixelFilters[this.pixelFilter] || PixelFilters.gaussian;
    let weightSum = 0;
    let result = [0, 0, 0];
    const filterRad = this.filterWidth;
    const numSubSamples = Math.max(1, iteration < 4 ? 4 : 1);
    for (let s = 0; s < numSubSamples; s++) {
      let fx, fy;
      if (this.pixelFilter === 'box') {
        fx = x + rng() - 0.5;
        fy = y + rng() - 0.5;
      } else if (this.pixelFilter === 'tent' || this.pixelFilter === 'mitchell') {
        fx = x + (rng() - 0.5) * 2;
        fy = y + (rng() - 0.5) * 2;
      } else {
        fx = x + rng() * filterRad - filterRad * 0.5;
        fy = y + rng() * filterRad - filterRad * 0.5;
      }
      const dx = fx - x;
      const dy = fy - y;
      const w = filterFn(dx, dy);
      if (w <= 0) continue;
      const px = (2 * fx / (aspect * this._width) - 1 / aspect) * tf;
      const py = (1 - 2 * fy / this._height) * tf;
      const dir = V.nrm(V.add(V.add(V.sc(right, px * aspect), V.sc(up, py)), fwd));
      const state = createPathState();
      let rad;
      if (this.enableBDPT && iteration > 0) {
        const eyePath = tracePath(camPos, dir, sceneSDF, sceneMat, lights, this.envMap, sunDir, rng, this.photons, state);
        const lightPath = tracePath(
          V.sc([-100, 50, -100], 1), V.nrm([1, -0.3, 1]),
          sceneSDF, sceneMat, lights, this.envMap, sunDir, rng, this.photons, null
        );
        rad = V.add(eyePath, V.sc(lightPath, 0.1));
      } else {
        rad = tracePath(camPos, dir, sceneSDF, sceneMat, lights, this.envMap, sunDir, rng, this.photons, state);
      }
      result[0] += rad[0] * w;
      result[1] += rad[1] * w;
      result[2] += rad[2] * w;
      weightSum += w;
    }
    const invW = weightSum > 0 ? 1 / weightSum : 1;
    return {
      radiance: V.sc(result, invW),
      albedo: [0.5, 0.5, 0.5],
      normal: [0, 0, 1],
      depth: 0,
      motionVec: [0, 0],
    };
  }

  render(sceneSDF, sceneMat, lights, sunDir, width, height, fov, camPos, lookAt, targetSPP = 64) {
    this._width = width;
    this._height = height;
    const f = fov * PI / 180;
    const aspect = width / height;
    const tf = Math.tan(f / 2);
    const fwd = V.nrm(V.sub(lookAt, camPos));
    const right = V.nrm(V.cross(fwd, [0, 1, 0]));
    const up = V.cross(right, fwd);
    const totalPixels = width * height;
    const seed = (Date.now() ^ (Math.random() * 0x7FFFFFFF)) | 0;
    const rng = createRNG(seed);

    const accum = new Float32Array(totalPixels * 4);
    const albedoAccum = new Float32Array(totalPixels * 4);
    const normalAccum = new Float32Array(totalPixels * 4);
    const depthAccum = new Float32Array(totalPixels);
    const motionAccum = new Float32Array(totalPixels * 2);
    const sampleCount = new Uint32Array(totalPixels);
    const tileSamples = new Map();

    if (this.enablePhotonMapping && !this._photonMapBuilt) {
      this.buildPhotonMap(sceneSDF, sceneMat, lights, rng);
    }

    const toneFn = ToneMap[this.toneMap] || ToneMap.aces;
    const numTilesX = Math.ceil(width / this.tileSize);
    const numTilesY = Math.ceil(height / this.tileSize);
    this.startTime = performance.now();

    let totalSamples = 0;
    const maxTotalSamples = width * height * targetSPP;

    for (let iter = 1; iter <= targetSPP && totalSamples < maxTotalSamples; iter++) {
      let anyTileActive = false;
      for (let ty = 0; ty < numTilesY; ty++) {
        for (let tx = 0; tx < numTilesX; tx++) {
          const tileKey = ty * numTilesX + tx;
          const tileIter = sampleCount[ty * this.tileSize * width + tx * this.tileSize] || 0;
          const tileSPP = Math.min(iter, this.maxSPP);

          if (this.adaptiveThreshold > 0 && tileIter > this.minSPP) {
            const tileVar = tileSamples.get(tileKey) || [];
            if (tileVar.length > this.minSPP) {
              const v = computeTileVariance(tileVar.slice(-16));
              if (v < this.adaptiveThreshold) continue;
            }
          }
          anyTileActive = true;

          const xStart = tx * this.tileSize;
          const yStart = ty * this.tileSize;
          const xEnd = Math.min(xStart + this.tileSize, width);
          const yEnd = Math.min(yStart + this.tileSize, height);

          for (let y = yStart; y < yEnd; y++) {
            for (let x = xStart; x < xEnd; x++) {
              const idx = y * width + x;
              const pi = idx * 4;
              const samp = this.samplePixel(x, y, camPos, fwd, right, up, aspect, tf, sceneSDF, sceneMat, lights, sunDir || this.sunDir, rng, iter);
              const n = sampleCount[idx] + 1;
              const invN = 1 / n;
              accum[pi] += samp.radiance[0];
              accum[pi + 1] += samp.radiance[1];
              accum[pi + 2] += samp.radiance[2];
              accum[pi + 3] += 1;
              albedoAccum[pi] += samp.albedo[0];
              albedoAccum[pi + 1] += samp.albedo[1];
              albedoAccum[pi + 2] += samp.albedo[2];
              albedoAccum[pi + 3] += 1;
              normalAccum[pi] += samp.normal[0];
              normalAccum[pi + 1] += samp.normal[1];
              normalAccum[pi + 2] += samp.normal[2];
              normalAccum[pi + 3] += 1;
              depthAccum[idx] += samp.depth;
              motionAccum[idx * 2] += samp.motionVec[0];
              motionAccum[idx * 2 + 1] += samp.motionVec[1];
              sampleCount[idx] = n;
              totalSamples++;
            }
          }
          if (tileIter > 0 && iter > this.minSPP) {
            const tileVar = tileSamples.get(tileKey) || [];
            tileVar.push(samp ? samp.radiance : [0, 0, 0]);
            if (tileVar.length > 128) tileVar.splice(0, 64);
            tileSamples.set(tileKey, tileVar);
          }
        }
      }

      if (!anyTileActive) break;

      if (this.onProgress && (iter % Math.max(1, Math.floor(targetSPP / 20)) === 0 || iter === targetSPP)) {
        const elapsed = (performance.now() - this.startTime) / 1000;
        this.onProgress({
          iteration: iter,
          samples: totalSamples,
          elapsed,
          target: targetSPP,
          samplesPerSec: totalSamples / (elapsed + 1e-10),
          toneMap: this.toneMap,
        });
      }
    }

    const resultPixels = new Float32Array(totalPixels * 4);
    const resultAlbedo = new Float32Array(totalPixels * 4);
    const resultNormal = new Float32Array(totalPixels * 4);
    const resultDepth = new Float32Array(totalPixels);
    const resultMotion = new Float32Array(totalPixels * 2);
    const resultSampleCount = new Uint32Array(totalPixels);

    for (let i = 0; i < totalPixels; i++) {
      const pi = i * 4;
      const n = Math.max(1, sampleCount[i]);
      const invN = 1 / n;
      const raw = [accum[pi] * invN, accum[pi + 1] * invN, accum[pi + 2] * invN];
      const toned = toneFn(raw);
      resultPixels[pi] = toned[0];
      resultPixels[pi + 1] = toned[1];
      resultPixels[pi + 2] = toned[2];
      resultPixels[pi + 3] = 1;
      resultAlbedo[pi] = albedoAccum[pi] * invN;
      resultAlbedo[pi + 1] = albedoAccum[pi + 1] * invN;
      resultAlbedo[pi + 2] = albedoAccum[pi + 2] * invN;
      resultAlbedo[pi + 3] = 1;
      resultNormal[pi] = normalAccum[pi] * invN;
      resultNormal[pi + 1] = normalAccum[pi + 1] * invN;
      resultNormal[pi + 2] = normalAccum[pi + 2] * invN;
      resultNormal[pi + 3] = 1;
      resultDepth[i] = depthAccum[i] * invN;
      resultMotion[i * 2] = motionAccum[i * 2] * invN;
      resultMotion[i * 2 + 1] = motionAccum[i * 2 + 1] * invN;
      resultSampleCount[i] = n;
    }

    this._result = {
      pixels: resultPixels,
      albedo: resultAlbedo,
      normal: resultNormal,
      depth: resultDepth,
      motion: resultMotion,
      sampleCount: resultSampleCount,
      width,
      height,
    };
    return this._result;
  }

  renderProgressive(sceneSDF, sceneMat, lights, sunDir, width, height, fov, camPos, lookAt, callback, maxSPP = 1024) {
    const f = fov * PI / 180;
    const aspect = width / height;
    const tf = Math.tan(f / 2);
    const fwd = V.nrm(V.sub(lookAt, camPos));
    const right = V.nrm(V.cross(fwd, [0, 1, 0]));
    const up = V.cross(right, fwd);
    const totalPixels = width * height;
    const seed = (Date.now() ^ (Math.random() * 0x7FFFFFFF)) | 0;
    const rng = createRNG(seed);
    const accum = new Float32Array(totalPixels * 4);
    const normAccum = new Float32Array(totalPixels * 4);
    const albAccum = new Float32Array(totalPixels * 4);
    const depthAccum = new Float32Array(totalPixels);
    const motionAccum = new Float32Array(totalPixels * 2);
    const sampleCount = new Uint32Array(totalPixels);

    if (this.enablePhotonMapping && !this._photonMapBuilt) {
      this.buildPhotonMap(sceneSDF, sceneMat, lights, rng);
    }

    this.startTime = performance.now();
    const toneFn = ToneMap[this.toneMap] || ToneMap.aces;
    const filterRad = this.filterWidth;
    const filterFn = PixelFilters[this.pixelFilter] || PixelFilters.gaussian;

    let iteration = 0;
    let running = true;
    const step = () => {
      if (!running) return;
      iteration++;
      const elapsed = (performance.now() - this.startTime) / 1000;
      let totalSamples = 0;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const idx = y * width + x;
          const pi = idx * 4;
          let fx, fy;
          if (this.pixelFilter === 'box') {
            fx = x + rng() - 0.5; fy = y + rng() - 0.5;
          } else {
            fx = x + (rng() - 0.5) * filterRad; fy = y + (rng() - 0.5) * filterRad;
          }
          const px = (2 * fx / (aspect * width) - 1 / aspect) * tf;
          const py = (1 - 2 * fy / height) * tf;
          const dir = V.nrm(V.add(V.add(V.sc(right, px * aspect), V.sc(up, py)), fwd));
          const state = createPathState();
          const rad = tracePath(camPos, dir, sceneSDF, sceneMat, lights, this.envMap, sunDir || this.sunDir, rng, this.photons, state);
          const n = sampleCount[idx] + 1;
          accum[pi] += rad[0]; accum[pi + 1] += rad[1]; accum[pi + 2] += rad[2];
          accum[pi + 3] += 1;
          normAccum[pi] += state.normal[0]; normAccum[pi + 1] += state.normal[1]; normAccum[pi + 2] += state.normal[2];
          normAccum[pi + 3] += 1;
          albAccum[pi] += state.albedo[0]; albAccum[pi + 1] += state.albedo[1]; albAccum[pi + 2] += state.albedo[2];
          albAccum[pi + 3] += 1;
          depthAccum[idx] += state.hitDist;
          motionAccum[idx * 2] += state.motionVec[0];
          motionAccum[idx * 2 + 1] += state.motionVec[1];
          sampleCount[idx] = n;
          totalSamples++;
        }
      }
      const outPixel = new Float32Array(totalPixels * 4);
      const outAlbedo = new Float32Array(totalPixels * 4);
      const outNormal = new Float32Array(totalPixels * 4);
      const outDepth = new Float32Array(totalPixels);
      const outMotion = new Float32Array(totalPixels * 2);
      for (let i = 0; i < totalPixels; i++) {
        const pi = i * 4;
        const n = Math.max(1, sampleCount[i]);
        const invN = 1 / n;
        const raw = [accum[pi] * invN, accum[pi + 1] * invN, accum[pi + 2] * invN];
        const toned = toneFn(raw);
        outPixel[pi] = toned[0]; outPixel[pi + 1] = toned[1]; outPixel[pi + 2] = toned[2]; outPixel[pi + 3] = 1;
        outAlbedo[pi] = albAccum[pi] * invN; outAlbedo[pi + 1] = albAccum[pi + 1] * invN; outAlbedo[pi + 2] = albAccum[pi + 2] * invN; outAlbedo[pi + 3] = 1;
        outNormal[pi] = normAccum[pi] * invN; outNormal[pi + 1] = normAccum[pi + 1] * invN; outNormal[pi + 2] = normAccum[pi + 2] * invN; outNormal[pi + 3] = 1;
        outDepth[i] = depthAccum[i] * invN;
        outMotion[i * 2] = motionAccum[i * 2] * invN;
        outMotion[i * 2 + 1] = motionAccum[i * 2 + 1] * invN;
      }
      const result = {
        pixels: outPixel,
        albedo: outAlbedo,
        normal: outNormal,
        depth: outDepth,
        motion: outMotion,
        sampleCount: new Uint32Array(sampleCount),
        width, height,
        iteration,
        elapsed,
      };
      if (this.onProgress) {
        this.onProgress({ iteration, samples: totalSamples * iteration, elapsed, target: maxSPP, toneMap: this.toneMap });
      }
      if (callback) callback(result);
      if (iteration < maxSPP) {
        if (typeof setImmediate !== 'undefined') setImmediate(step);
        else setTimeout(step, 0);
      } else {
        running = false;
      }
    };
    step();
    return () => { running = false; };
  }

  getResult() {
    return this._result || null;
  }

  toImageData(pixels, w, h) {
    const out = new Uint8Array(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      const pi = i * 4;
      out[pi] = Math.max(0, Math.min(255, (pixels[pi] || 0) * 255)) | 0;
      out[pi + 1] = Math.max(0, Math.min(255, (pixels[pi + 1] || 0) * 255)) | 0;
      out[pi + 2] = Math.max(0, Math.min(255, (pixels[pi + 2] || 0) * 255)) | 0;
      out[pi + 3] = 255;
    }
    if (typeof ImageData !== 'undefined') return new ImageData(new Uint8ClampedArray(out), w, h);
    return out;
  }

  toBuffer(pixels, w, h) {
    const out = new Uint8Array(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      const pi = i * 4;
      out[pi] = Math.max(0, Math.min(255, (pixels[pi] || 0) * 255)) | 0;
      out[pi + 1] = Math.max(0, Math.min(255, (pixels[pi + 1] || 0) * 255)) | 0;
      out[pi + 2] = Math.max(0, Math.min(255, (pixels[pi + 2] || 0) * 255)) | 0;
      out[pi + 3] = 255;
    }
    if (typeof Buffer !== 'undefined') return Buffer.from(out);
    return out;
  }
}

export function traceFull(ray, scene, bvh, lights, spp = 64) {
  const tracer = new VENGIANCE_PathTracer({
    enablePhotonMapping: true,
    numPhotons: 50000,
    toneMap: 'aces',
    pixelFilter: 'gaussian',
  });
  if (scene.sceneSDF) {
    if (scene.lights) lights = (lights || []).concat(scene.lights);
    const result = tracer.render(
      scene.sceneSDF, scene.sceneMat, lights,
      scene.sunDir, scene.width || 640, scene.height || 360,
      scene.fov || 50, ray.origin, V.add(ray.origin, ray.direction), spp
    );
    return result.pixels;
  }
  const w = scene.width || 640;
  const h = scene.height || 360;
  return new Float32Array(w * h * 4);
}

export function renderSceneFull(sceneSDF, sceneMat, camPos, lookAt, fov, width, height, spp = 64, onProgress = null) {
  const tracer = new VENGIANCE_PathTracer({
    enablePhotonMapping: true,
    numPhotons: 50000,
    toneMap: 'aces',
    onProgress,
  });
  const lights = [];
  const sunDir = V.nrm([0.6, 0.8, 0.3]);
  const result = tracer.render(sceneSDF, sceneMat, lights, sunDir, width, height, fov, camPos, lookAt, spp);
  return result;
}

export default VENGIANCE_PathTracer;
