import { V } from './math.js';
import { computeLighting } from './lighting.js';

const PI = Math.PI;
const INV_PI = 1 / PI;
const MAX_BOUNCES = 8;
const MAX_DEPTH = 16;
const RR_START = 3;
const F0_DIELECTRIC = 0.04;
const SURFACE_EPS = 0.001;
const SHADOW_EPS = 0.01;
const SHADOW_MAX_DIST = 60;
const SDF_STEP_SCALE = 0.85;
const SDF_MAX_STEPS = 128;
const NORMAL_EPS = 0.002;

// --- BSDF Functions (Cook-Torrance microfacet model) ---

function D_GGX(ndoth, a) {
  const a2 = a * a;
  const d = ndoth * ndoth * (a2 - 1) + 1;
  return a2 / (PI * d * d + 1e-10);
}

function G_SmithGGX(ndotv, ndotl, a) {
  const a2 = a * a;
  const g1 = ndotv * Math.sqrt(a2 + (1 - a2) * ndotv * ndotv + 1e-10);
  const g2 = ndotl * Math.sqrt(a2 + (1 - a2) * ndotl * ndotl + 1e-10);
  return (2 * ndotv * ndotl) / (g1 + g2 + 1e-10);
}

function F_Schlick(cosTheta, f0) {
  const t = 1 - cosTheta;
  const t2 = t * t;
  const t5 = t2 * t2 * t;
  return [
    f0[0] + (1 - f0[0]) * t5,
    f0[1] + (1 - f0[1]) * t5,
    f0[2] + (1 - f0[2]) * t5,
  ];
}

function F_SchlickScalar(cosTheta, f0) {
  const t = 1 - cosTheta;
  return f0 + (1 - f0) * t * t * t * t * t;
}

// --- Material Evaluation ---

function evalDiffuseBSDF(albedo, ndotl) {
  return [albedo[0] * INV_PI * ndotl, albedo[1] * INV_PI * ndotl, albedo[2] * INV_PI * ndotl];
}

function evalGlossyBSDF(albedo, alpha, f0, ndotv, ndotl, ndoth, hdotv) {
  const D = D_GGX(ndoth, alpha);
  const G = G_SmithGGX(ndotv, ndotl, alpha);
  const F = F_Schlick(hdotv, f0);
  const kS = (D * G) / (4 * ndotv * ndotl + 1e-10);
  return [kS * F[0], kS * F[1], kS * F[2]];
}

function sampleGGXHalfVector(alpha, rng) {
  const r1 = rng();
  const r2 = rng();
  const a2 = alpha * alpha;
  const cosTheta = Math.sqrt((1 - r2) / (1 + (a2 - 1) * r2 + 1e-10));
  const sinTheta = Math.sqrt(Math.max(0, 1 - cosTheta * cosTheta));
  const phi = 2 * PI * r1;
  return [sinTheta * Math.cos(phi), cosTheta, sinTheta * Math.sin(phi)];
}

function sampleCosineHemisphere(normal, rng) {
  const r1 = rng();
  const r2 = rng();
  const sinTheta = Math.sqrt(r1);
  const cosTheta = Math.sqrt(1 - r1);
  const phi = 2 * PI * r2;
  const localDir = [sinTheta * Math.cos(phi), cosTheta, sinTheta * Math.sin(phi)];
  return localToWorld(localDir, normal);
}

function sampleGGXVNDF(wo, alpha, rng) {
  const r1 = rng();
  const r2 = rng();
  const a = alpha;
  const a2 = a * a;
  const cosTheta = Math.sqrt((1 - r2) / (1 + (a2 - 1) * r2 + 1e-10));
  const sinTheta = Math.sqrt(Math.max(0, 1 - cosTheta * cosTheta));
  const phi = 2 * PI * r1;
  const localH = [sinTheta * Math.cos(phi), cosTheta, sinTheta * Math.sin(phi)];
  const T = buildTangentFrame(wo);
  const H = [
    T[0] * localH[0] + T[1] * localH[1] + T[2] * localH[2],
    T[3] * localH[0] + T[4] * localH[1] + T[5] * localH[2],
    T[6] * localH[0] + T[7] * localH[1] + T[8] * localH[2],
  ];
  return V.sub(V.sc(H, 2 * V.dot(H, wo)), wo);
}

function buildTangentFrame(normal) {
  const up = Math.abs(normal[1]) < 0.999 ? [0, 1, 0] : [1, 0, 0];
  const tangent = V.nrm(V.cross(up, normal));
  const bitangent = V.cross(normal, tangent);
  return [tangent[0], tangent[1], tangent[2], bitangent[0], bitangent[1], bitangent[2], normal[0], normal[1], normal[2]];
}

function localToWorld(local, normal) {
  const T = buildTangentFrame(normal);
  return [
    T[0] * local[0] + T[3] * local[1] + T[6] * local[2],
    T[1] * local[0] + T[4] * local[1] + T[7] * local[2],
    T[2] * local[0] + T[5] * local[1] + T[8] * local[2],
  ];
}

function cosineHemispherePDF() { return INV_PI; }

function ggxBsdfPDF(alpha, ndoth, ndotv, hdotv) {
  const D = D_GGX(ndoth, alpha);
  return (D * ndoth) / (4 * hdotv + 1e-10);
}

// --- Path State ---

function createPathState() {
  return {
    rayOrigin: [0, 0, 0],
    rayDir: [0, 0, 0],
    throughput: [1, 1, 1],
    radiance: [0, 0, 0],
    depth: 0,
    flags: 0,
    mediumIOR: 1.0,
    lastSpecular: true,
  };
}

// --- SDF Scene Intersector ---

function sceneIntersect(origin, dir, sceneSDF, maxDist = 120) {
  let t = SHADOW_EPS;
  for (let i = 0; i < SDF_MAX_STEPS; i++) {
    const p = [origin[0] + dir[0] * t, origin[1] + dir[1] * t, origin[2] + dir[2] * t];
    const d = sceneSDF(p);
    if (d < SURFACE_EPS) {
      return { t, point: p };
    }
    if (t > maxDist) return null;
    t += d * SDF_STEP_SCALE;
  }
  return null;
}

function sceneShadow(origin, dir, sceneSDF, maxDist = SHADOW_MAX_DIST) {
  let t = SHADOW_EPS;
  let occlusion = 1.0;
  for (let i = 0; i < 64; i++) {
    const p = [origin[0] + dir[0] * t, origin[1] + dir[1] * t, origin[2] + dir[2] * t];
    const d = sceneSDF(p);
    if (d < SURFACE_EPS) return 0;
    occlusion = Math.min(occlusion, 16 * d / t);
    t += Math.max(d, 0.003);
    if (t > maxDist) break;
  }
  return Math.max(0, Math.min(1, occlusion));
}

function computeNormal(sceneSDF, p) {
  const e = NORMAL_EPS;
  const dx = sceneSDF([p[0] + e, p[1], p[2]]) - sceneSDF([p[0] - e, p[1], p[2]]);
  const dy = sceneSDF([p[0], p[1] + e, p[2]]) - sceneSDF([p[0], p[1] - e, p[2]]);
  const dz = sceneSDF([p[0], p[1], p[2] + e]) - sceneSDF([p[0], p[1], p[2] - e]);
  return V.nrm([dx, dy, dz]);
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
      return [
        F0_DIELECTRIC * (1 - met) + al[0] * met,
        F0_DIELECTRIC * (1 - met) + al[1] * met,
        F0_DIELECTRIC * (1 - met) + al[2] * met,
      ];
    })(),
    ior: raw.ior ?? 1.5,
    transmission: raw.transmission ?? 0,
    subsurface: raw.sssStrength ?? raw.subsurface ?? 0,
    sssColor: raw.sssColor || [1, 1, 1],
  };
}

// --- BVH Intersector (for triangle meshes) ---

let bvhIntersectFn = null;
let bvhAnyFn = null;

export function setBVHIntersectors(intersect, anyFn) {
  bvhIntersectFn = intersect;
  bvhAnyFn = anyFn;
}

function bvhIntersect(origin, dir, maxDist) {
  if (!bvhIntersectFn) return null;
  return bvhIntersectFn(origin, dir, maxDist);
}

function bvhAny(origin, dir, maxDist) {
  if (!bvhAnyFn) return false;
  return bvhAnyFn(origin, dir, maxDist);
}

// --- Sky / Environment Lighting ---

function skyRadiance(dir, sunDir) {
  const skyUp = [0.12, 0.18, 0.38];
  const skyHorizon = [0.55, 0.65, 0.80];
  const sunColor = [1.0, 0.95, 0.85];
  const y = Math.max(0, dir[1]);
  const sky = V.lerp(skyHorizon, skyUp, y);
  const sunDot = Math.max(0, V.dot(dir, sunDir));
  const sunGlow = Math.pow(sunDot, 256) * 3.0;
  const sunHalo = Math.pow(sunDot, 8) * 0.2;
  return V.add(sky, V.sc(sunColor, sunGlow + sunHalo));
}

function skyPDF(dir) {
  const y = Math.max(0, dir[1]);
  return (y * 0.5 + 0.5) * 0.5 * INV_PI;
}

function sampleSkyDirection(rng) {
  const r1 = rng();
  const r2 = rng();
  const y = Math.sqrt(r1);
  const sinTheta = Math.sqrt(1 - r1);
  const phi = 2 * PI * r2;
  return [sinTheta * Math.cos(phi), y, sinTheta * Math.sin(phi)];
}

// --- Light Sampling (NEE + MIS) ---

function sampleLightSource(lights, sceneSDF, rng) {
  if (!lights || lights.length === 0) return null;
  const idx = rng() * lights.length | 0;
  const light = lights[idx];
  const lightPdf = 1.0 / lights.length;
  if (light.type === 'point' || light.position) {
    const pos = light.position;
    const color = V.sc(light.color || [1, 1, 1], light.intensity || 1.0);
    return { position: pos, radiance: color, pdf: lightPdf };
  }
  if (light.type === 'sun' || light.direction) {
    const dir = V.nrm(light.direction);
    const color = V.sc(light.color || [1, 1, 1], light.intensity || 1.0);
    return { direction: dir, radiance: color, pdf: lightPdf, isDirectional: true };
  }
  return null;
}

function misWeight(pdfA, pdfB) {
  const a = pdfA * pdfA;
  const b = pdfB * pdfB;
  return a / (a + b + 1e-10);
}

function directLighting(surface, sceneSDF, lights, sunDir, rng) {
  const result = [0, 0, 0];
  const lightSample = sampleLightSource(lights, sceneSDF, rng);
  if (!lightSample) return result;

  let lightDir, lightDist, lightRadiance, lightPdf;
  if (lightSample.isDirectional) {
    lightDir = V.sc(lightSample.direction, -1);
    lightDist = 1e10;
    lightRadiance = lightSample.radiance;
    lightPdf = lightSample.pdf;
  } else {
    const toLight = V.sub(lightSample.position, surface.point);
    lightDist = V.len(toLight);
    if (lightDist < 0.001) return result;
    lightDir = V.sc(toLight, 1 / lightDist);
    const attenuation = 1.0 / (lightDist * lightDist + 0.01);
    lightRadiance = V.sc(lightSample.radiance, attenuation);
    lightPdf = lightSample.pdf;
  }

  const ndotl = V.dot(surface.normal, lightDir);
  if (ndotl <= 0) return result;

  const shadow = sceneShadow(surface.point, lightDir, sceneSDF);
  if (shadow < 0.001) return result;

  const wo = V.sc(surface.viewDir, -1);
  const h = V.nrm(V.add(lightDir, wo));
  const ndotv = Math.max(V.dot(surface.normal, wo), 0.001);
  const ndoth = Math.max(V.dot(surface.normal, h), 0.001);
  const hdotv = Math.max(V.dot(h, wo), 0.0001);

  const mat = surface.material;
  const diffBSDF = evalDiffuseBSDF(mat.albedo, ndotl);
  const specBSDF = evalGlossyBSDF(mat.albedo, mat.alpha, mat.f0, ndotv, ndotl, ndoth, hdotv);
  const bsdf = V.add(diffBSDF, specBSDF);

  const bsdfPdf = ggxBsdfPDF(mat.alpha, ndoth, ndotv, hdotv) * 0.5 + cosineHemispherePDF() * 0.5;
  const w = misWeight(lightPdf, bsdfPdf);

  result[0] += bsdf[0] * lightRadiance[0] * w * shadow / (lightPdf + 1e-10);
  result[1] += bsdf[1] * lightRadiance[1] * w * shadow / (lightPdf + 1e-10);
  result[2] += bsdf[2] * lightRadiance[2] * w * shadow / (lightPdf + 1e-10);

  return result;
}

// --- BSDF Sampling ---

function sampleBSDF(surface, wo, rng) {
  const mat = surface.material;
  const r = rng();
  const specWeight = (1 - mat.metallic) > 0.5 ? 0.5 : 0.5;
  const isSpecular = r < specWeight;

  if (isSpecular) {
    const halfVec = sampleGGXVNDF(wo, mat.alpha, rng);
    const halfH = [
      halfVec[0] * halfVec[0] * halfVec[0],
      halfVec[1] * halfVec[1] * halfVec[1],
      halfVec[2] * halfVec[2] * halfVec[2],
    ];
    const ndoth = Math.abs(V.dot(surface.normal, halfVec));
    const hdotv = Math.max(V.dot(halfVec, wo), 0.0001);
    const pdf = ggxBsdfPDF(mat.alpha, ndoth, Math.abs(V.dot(surface.normal, wo)), hdotv);
    const fresnel = F_SchlickScalar(hdotv, mat.f0[0]);
    const reflectance = V.sc(mat.albedo, fresnel);
    return { dir: halfVec, pdf: pdf * specWeight, albedo: reflectance, isSpecular: true };
  } else {
    const dir = sampleCosineHemisphere(surface.normal, rng);
    const ndotl = Math.max(V.dot(surface.normal, dir), 0.001);
    const pdf = cosineHemispherePDF();
    return { dir, pdf: pdf * (1 - specWeight), albedo: mat.albedo, isSpecular: false };
  }
}

// --- Main Path Tracing ---

function tracePath(origin, dir, sceneSDF, sceneMat, lights, sunDir, rng) {
  const radiance = [0, 0, 0];
  let throughput = [1, 1, 1];
  let rayO = origin;
  let rayD = dir;
  let prevSpecular = true;

  for (let bounce = 0; bounce < MAX_BOUNCES; bounce++) {
    if (bounce >= MAX_DEPTH) break;

    const hit = sceneIntersect(rayO, rayD, sceneSDF);
    if (!hit) {
      if (prevSpecular) {
        const sky = skyRadiance(rayD, sunDir);
        radiance[0] += throughput[0] * sky[0];
        radiance[1] += throughput[1] * sky[1];
        radiance[2] += throughput[2] * sky[2];
      }
      break;
    }

    const normal = computeNormal(sceneSDF, hit.point);
    const mat = materialAt(sceneMat, hit.point, normal);
    const viewDir = V.sc(rayD, -1);

    const ndotv = Math.max(V.dot(normal, viewDir), 0.001);
    const surface = { point: hit.point, normal, viewDir, material: mat };

    radiance[0] += throughput[0] * mat.emission[0];
    radiance[1] += throughput[1] * mat.emission[1];
    radiance[2] += throughput[2] * mat.emission[2];

    if (mat.transmission > 0 && !prevSpecular) {
      const cosI = V.dot(normal, viewDir);
      const eta = cosI > 0 ? 1.0 / mat.ior : mat.ior;
      const normalRef = cosI > 0 ? normal : V.sc(normal, -1);
      const sin2Theta = eta * eta * (1 - cosI * cosI);
      if (sin2Theta < 1.0) {
        const cosT = Math.sqrt(1 - sin2Theta);
        const transDir = V.sub(V.sc(rayD, eta), V.sc(normalRef, eta * cosI - cosT));
        const fresnel = F_SchlickScalar(Math.abs(cosI), F0_DIELECTRIC);
        const doRefract = rng() > fresnel;
        if (doRefract) {
          throughput = V.sc(throughput, 1.0 / mat.transmission);
          rayO = V.add(hit.point, V.sc(transDir, -SURFACE_EPS));
          rayD = V.nrm(transDir);
          continue;
        }
      }
    }

    const direct = directLighting(surface, sceneSDF, lights, sunDir, rng);
    radiance[0] += throughput[0] * direct[0];
    radiance[1] += throughput[1] * direct[1];
    radiance[2] += throughput[2] * direct[2];

    const wo = V.nrm(viewDir);
    const bsdfSample = sampleBSDF(surface, wo, rng);
    const ndotl = V.dot(normal, bsdfSample.dir);
    if (ndotl <= 0 || bsdfSample.pdf < 1e-10) break;

    const contrib = V.mul(throughput, bsdfSample.albedo);
    const bsdfPdf = bsdfSample.pdf;
    const skyPdf = skyPDF(bsdfSample.dir);
    const misWeight = 1.0;

    throughput = [
      contrib[0] * ndotl / (bsdfPdf + 1e-10),
      contrib[1] * ndotl / (bsdfPdf + 1e-10),
      contrib[2] * ndotl / (bsdfPdf + 1e-10),
    ];

    rayO = V.add(hit.point, V.sc(bsdfSample.dir, SURFACE_EPS));
    rayD = bsdfSample.dir;
    prevSpecular = bsdfSample.isSpecular;

    if (bounce >= RR_START) {
      const maxT = Math.max(throughput[0], Math.max(throughput[1], throughput[2]));
      if (rng() > maxT) break;
      throughput = V.sc(throughput, 1.0 / maxT);
    }
  }

  return radiance;
}

// --- Public API ---

export class PathTracer {
  constructor() {
    this.maxBounces = MAX_BOUNCES;
    this.maxDepth = MAX_DEPTH;
    this.sunDir = V.nrm([0.6, 0.8, 0.3]);
    this.skyColor = [0.15, 0.25, 0.45];
    this._bvhTriangles = null;
  }

  setTriangles(triangles, materials) {
    this._bvhTriangles = triangles;
    this._bvhMaterials = materials;
  }

  buildBVHFromTriangles(triangles) {
    try {
      const { buildBVH } = require('./bvh.js');
      const bvh = buildBVH(triangles);
      setBVHIntersecters(
        (origin, dir, maxDist) => intersectBVH(bvh, origin, dir, maxDist),
        (origin, dir, maxDist) => intersectAnyBVH(bvh, origin, dir, maxDist)
      );
      this._bvh = bvh;
      return bvh;
    } catch (e) {
      return null;
    }
  }

  tracePath(origin, dir, sceneSDF, sceneMat, lights, sunDir, rng) {
    return tracePath(origin, dir, sceneSDF, sceneMat, lights, sunDir || this.sunDir, rng);
  }

  integrate(sceneSDF, sceneMat, lights, sunDir, width, height, fov, camPos, lookAt, spp, rng) {
    const f = fov * PI / 180;
    const aspect = width / height;
    const tf = Math.tan(f / 2);
    const fwd = V.nrm(V.sub(lookAt, camPos));
    const right = V.nrm(V.cross(fwd, [0, 1, 0]));
    const up = V.cross(right, fwd);
    const totalPixels = width * height;
    const pixels = new Float32Array(totalPixels * 3);
    const depth = new Float32Array(totalPixels);

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        const pi = idx * 3;
        let pixelRadiance = [0, 0, 0];

        for (let s = 0; s < spp; s++) {
          const jitterX = rng() - 0.5;
          const jitterY = rng() - 0.5;
          const px = (2 * (x + 0.5 + jitterX) / width - 1) * aspect * tf;
          const py = (1 - 2 * (y + 0.5 + jitterY) / height) * tf;
          const dir = V.nrm(V.add(V.add(V.sc(right, px), V.sc(up, py)), fwd));

          const sample = tracePath(camPos, dir, sceneSDF, sceneMat, lights, sunDir || this.sunDir, rng);
          pixelRadiance = V.add(pixelRadiance, sample);
        }

        const invSpp = 1.0 / spp;
        pixels[pi] = pixelRadiance[0] * invSpp;
        pixels[pi + 1] = pixelRadiance[1] * invSpp;
        pixels[pi + 2] = pixelRadiance[2] * invSpp;

        const hit = sceneIntersect(camPos, V.nrm(V.sub(V.add(V.add(V.sc(right, (2 * (x + 0.5) / width - 1) * aspect * tf), V.sc(up, (1 - 2 * (y + 0.5) / height) * tf)), fwd)), sceneSDF));
        depth[idx] = hit ? hit.t : 120;
      }
    }

    return { pixels, depth };
  }

  render(sceneSDF, sceneMat, lights, sunDir, width, height, fov, camPos, lookAt, spp = 16) {
    const seed = (Date.now() ^ (Math.random() * 0x7FFFFFFF)) | 0;
    let s = seed;
    const rng = () => {
      s = (s * 1664525 + 1013904223) | 0;
      return (s >>> 0) / 4294967296;
    };

    const f = fov * PI / 180;
    const aspect = width / height;
    const tf = Math.tan(f / 2);
    const fwd = V.nrm(V.sub(lookAt, camPos));
    const right = V.nrm(V.cross(fwd, [0, 1, 0]));
    const up = V.cross(right, fwd);
    const totalPixels = width * height;
    const pixels = new Float32Array(totalPixels * 3);
    const depth = new Float32Array(totalPixels);

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        const pi = idx * 3;
        let pixelRadiance = [0, 0, 0];

        for (let s = 0; s < spp; s++) {
          const jitterX = rng() - 0.5;
          const jitterY = rng() - 0.5;
          const px = (2 * (x + 0.5 + jitterX) / width - 1) * aspect * tf;
          const py = (1 - 2 * (y + 0.5 + jitterY) / height) * tf;
          const dir = V.nrm(V.add(V.add(V.sc(right, px), V.sc(up, py)), fwd));

          const sample = tracePath(camPos, dir, sceneSDF, sceneMat, lights, sunDir || this.sunDir, rng);
          pixelRadiance = V.add(pixelRadiance, sample);
        }

        const invSpp = 1.0 / spp;
        pixels[pi] = pixelRadiance[0] * invSpp;
        pixels[pi + 1] = pixelRadiance[1] * invSpp;
        pixels[pi + 2] = pixelRadiance[2] * invSpp;

        const hit = sceneIntersect(camPos, V.nrm(V.sub(V.add(V.add(V.sc(right, (2 * (x + 0.5) / width - 1) * aspect * tf), V.sc(up, (1 - 2 * (y + 0.5) / height) * tf)), fwd)), sceneSDF));
        depth[idx] = hit ? hit.t : 120;
      }
    }

    return { pixels, depth };
  }
}

export function trace(ray, scene, bvh, lights, spp = 16) {
  const tracer = new PathTracer();
  if (scene.sceneSDF) {
    const result = tracer.render(
      scene.sceneSDF,
      scene.sceneMat,
      lights,
      scene.sunDir,
      scene.width || 640,
      scene.height || 360,
      scene.fov || 50,
      ray.origin,
      V.add(ray.origin, ray.direction),
      spp
    );
    return result.pixels;
  }
  return new Float32Array(scene.width * scene.height * 3);
}

export function renderScene(sceneSDF, sceneMat, camPos, lookAt, fov, width, height, spp = 16) {
  const tracer = new PathTracer();
  const lights = [];
  const sunDir = V.nrm([0.6, 0.8, 0.3]);
  const result = tracer.render(sceneSDF, sceneMat, lights, sunDir, width, height, fov, camPos, lookAt, spp);
  return { pixels: result.pixels, depth: result.depth };
}

export default PathTracer;
