import { V } from '../core/math.js';

const PI = Math.PI;
const INV_PI = 1 / PI;
const F0_DIELECTRIC = 0.04;

const SHADOW_MAX_ITER = 40;
const SHADOW_EXTRA_ITER = 10;
const SHADOW_MAX_DIST = 20;
const SHADOW_STEP_EPS = 0.005;
const SHADOW_HIT_DIST = 0.001;
const _QP = [0, 0, 0];

export class SunLight {
  constructor(direction, color = [1, 0.95, 0.8], intensity = 1) {
    this.direction = V.nrm(direction);
    this.color = color;
    this.intensity = intensity;
  }
}

export class SkyLight {
  constructor(color = [0.4, 0.6, 1], intensity = 0.4) {
    this.color = color;
    this.intensity = intensity;
  }
}

export class PointLight {
  constructor(position, color = [1, 1, 1], intensity = 1, radius = 0) {
    this.position = position;
    this.color = color;
    this.intensity = intensity;
    this.radius = radius;
  }
}

function D_GGX(ndoth, a) {
  const a2 = a * a;
  const d = ndoth * ndoth * (a2 - 1) + 1;
  return a2 / (PI * d * d);
}

function G_Smith(ndotv, ndotl, a) {
  const k = a * 0.5;
  const g1 = ndotv / (ndotv * (1 - k) + k);
  const g2 = ndotl / (ndotl * (1 - k) + k);
  return g1 * g2;
}

export function computeLighting(position, normal, viewDir, material, lights, sunDir, skyColor, sunIntensity, ambientIntensity) {
  let nx = normal[0], ny = normal[1], nz = normal[2];
  const nls = nx * nx + ny * ny + nz * nz;
  const nInv = nls > 1e-20 ? 1 / Math.sqrt(nls) : 0;
  nx *= nInv; ny *= nInv; nz *= nInv;

  let vx = viewDir[0], vy = viewDir[1], vz = viewDir[2];
  const vls = vx * vx + vy * vy + vz * vz;
  const vInv = vls > 1e-20 ? 1 / Math.sqrt(vls) : 0;
  vx *= vInv; vy *= vInv; vz *= vInv;

  const albedo = material.albedo || [0.5, 0.5, 0.5];
  const roughness = material.roughness || 0.4;
  const metallic = material.metallic || 0;
  const subsurface = material.subsurface || 0;
  const alpha = Math.max(roughness * roughness, 0.001);
  const f0r = F0_DIELECTRIC + (albedo[0] - F0_DIELECTRIC) * metallic;
  const f0g = F0_DIELECTRIC + (albedo[1] - F0_DIELECTRIC) * metallic;
  const f0b = F0_DIELECTRIC + (albedo[2] - F0_DIELECTRIC) * metallic;
  const sky = skyColor || [0.4, 0.6, 1];
  const si = sunIntensity || 2.5;
  const ai = ambientIntensity || 1.0;

  const hemi = ny * 0.5 + 0.5;
  let r = (0.12 + (sky[0] - 0.12) * hemi) * ai;
  let g = (0.12 + (sky[1] - 0.12) * hemi) * ai;
  let b = (0.15 + (sky[2] - 0.15) * hemi) * ai;

  let sdx = sunDir[0], sdy = sunDir[1], sdz = sunDir[2];
  const sls = sdx * sdx + sdy * sdy + sdz * sdz;
  const sInv = sls > 1e-20 ? 1 / Math.sqrt(sls) : 0;
  sdx *= sInv; sdy *= sInv; sdz *= sInv;

  const ndotv = Math.max(nx * vx + ny * vy + nz * vz, 0.001);
  const ndotl = nx * sdx + ny * sdy + nz * sdz;

  if (ndotl > 0) {
    const hx = sdx + vx, hy = sdy + vy, hz = sdz + vz;
    const hls = hx * hx + hy * hy + hz * hz;
    const hInv = hls > 1e-20 ? 1 / Math.sqrt(hls) : 0;
    const gx = hx * hInv, gy = hy * hInv, gz = hz * hInv;
    const ndoth = Math.max(nx * gx + ny * gy + nz * gz, 0.001);
    const hdotv = gx * vx + gy * vy + gz * vz;
    const D = D_GGX(ndoth, alpha);
    const G = G_Smith(ndotv, ndotl, alpha);
    const e = 1 - hdotv;
    const p2 = e * e;
    const p = p2 * p2 * e;
    const k = D * G / (4 * ndotv * ndotl + 0.0001);
    const dl = ndotl * INV_PI;
    r += (albedo[0] * dl + k * (f0r + (1 - f0r) * p)) * si;
    g += (albedo[1] * dl + k * (f0g + (1 - f0g) * p)) * si;
    b += (albedo[2] * dl + k * (f0b + (1 - f0b) * p)) * si;
  }

  if (material.foliage) {
    const wrap = Math.max(0, (ndotl + 0.3) / 1.3);
    const fw = wrap * INV_PI * 0.4;
    r += albedo[0] * fw;
    g += albedo[1] * fw;
    b += albedo[2] * fw;
  }

  if (subsurface > 0 && ndotl < 0) {
    const trans = -ndotl * subsurface * 0.3;
    const ar = albedo[0] + (1 - albedo[0]) * 0.2;
    const ag = albedo[1] + (1 - albedo[1]) * 0.2;
    const ab = albedo[2] + (1 - albedo[2]) * 0.2;
    r += ar * trans;
    g += ag * trans;
    b += ab * trans;
  }

  for (let li = 0; li < lights.length; li++) {
    const light = lights[li];
    const lp = light.position;
    if (!lp) continue;
    const ldx = lp[0] - position[0];
    const ldy = lp[1] - position[1];
    const ldz = lp[2] - position[2];
    const dds = ldx * ldx + ldy * ldy + ldz * ldz;
    const dist = Math.sqrt(dds);
    if (dist < 0.001) continue;
    const inv = 1 / dist;
    const lx = ldx * inv, ly = ldy * inv, lz = ldz * inv;
    const atten = 1 / (dds + 0.01);
    const radiusAtten = light.radius > 0 ? Math.max(0, 1 - dist / light.radius) : 1;
    const totalAtten = atten * radiusAtten * light.intensity;
    if (totalAtten < 0.001) continue;
    const lndotl = nx * lx + ny * ly + nz * lz;
    if (lndotl <= 0) continue;
    const lc = light.color;
    const hx = lx + vx, hy = ly + vy, hz = lz + vz;
    const hls = hx * hx + hy * hy + hz * hz;
    const hInv = hls > 1e-20 ? 1 / Math.sqrt(hls) : 0;
    const gx = hx * hInv, gy = hy * hInv, gz = hz * hInv;
    const ndoth = Math.max(nx * gx + ny * gy + nz * gz, 0.001);
    const hdotv = gx * vx + gy * vy + gz * vz;
    const D = D_GGX(ndoth, alpha);
    const G = G_Smith(ndotv, lndotl, alpha);
    const e = 1 - hdotv;
    const p2 = e * e;
    const p = p2 * p2 * e;
    const k = D * G / (4 * ndotv * lndotl + 0.0001);
    const dl = lndotl * INV_PI;
    r += (albedo[0] * dl * lc[0] + k * (f0r + (1 - f0r) * p)) * totalAtten;
    g += (albedo[1] * dl * lc[1] + k * (f0g + (1 - f0g) * p)) * totalAtten;
    b += (albedo[2] * dl * lc[2] + k * (f0b + (1 - f0b) * p)) * totalAtten;
  }

  return [r, g, b];
}

export function computeShadow(position, lightDir, sceneSDF) {
  let dx = lightDir[0], dy = lightDir[1], dz = lightDir[2];
  const dls = dx * dx + dy * dy + dz * dz;
  const dInv = dls > 1e-20 ? 1 / Math.sqrt(dls) : 0;
  dx *= dInv; dy *= dInv; dz *= dInv;
  if (dInv === 0) return 1;

  const ox = position[0], oy = position[1], oz = position[2];
  const q = _QP;
  const maxDist = SHADOW_MAX_DIST;
  let t = 0.05;
  let shadow = 1;
  let budget = SHADOW_MAX_ITER;
  for (let i = 0; i < budget; i++) {
    q[0] = ox + dx * t;
    q[1] = oy + dy * t;
    q[2] = oz + dz * t;
    const d = sceneSDF(q);
    if (d < SHADOW_HIT_DIST) return 0;
    const k = 16 * d / t;
    if (k < shadow) shadow = k;
    if (d > maxDist - t) break;
    t += d > SHADOW_STEP_EPS ? d : SHADOW_STEP_EPS;
    if (t > maxDist) break;
    if (i === SHADOW_MAX_ITER - 1 && shadow < 0.8) budget += SHADOW_EXTRA_ITER;
  }
  return shadow > 0 ? shadow : 0;
}
