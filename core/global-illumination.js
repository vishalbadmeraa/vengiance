import { Vec3, Mat4 } from './math.js';

const SDF_GI_STEPS = 64;
const SDF_GI_MAX_DIST = 30;
const SDF_GI_SURFACE_DIST = 0.01;
const SDF_GI_OCCLUSION_FALLOFF = 4;
const VCT_STEPS = 32;
const VCT_CONE_ANGLE = 0.577;

export class SDFGI {
  constructor(options = {}) {
    this.steps = options.steps || SDF_GI_STEPS;
    this.maxDist = options.maxDist || SDF_GI_MAX_DIST;
    this.surfaceDist = options.surfaceDist || SDF_GI_SURFACE_DIST;
    this.occlusionFalloff = options.occlusionFalloff || SDF_GI_OCCLUSION_FALLOFF;
    this.bounceCount = options.bounceCount || 2;
    this.bounceStrength = options.bounceStrength ?? 0.4;
    this.ambientStrength = options.ambientStrength ?? 0.3;
    this.sdfScene = options.sdfScene || null;
    this._sdfEval = null;
    this.aoTexture = null;
    this.irradianceTexture = null;
    this._initialized = false;
  }

  setSDFScene(evalFn) {
    this._sdfEval = evalFn;
  }

  traceAO(origin, normal, sceneSDF) {
    let ao = 0;
    const scale = 1;
    for (let i = 1; i <= 5; i++) {
      const dist = scale * i * 0.2;
      const p = origin.clone().add(normal.clone().scale(dist));
      const d = sceneSDF(p);
      ao += Math.max(0, (dist - d) / dist);
    }
    return Math.max(0, 1 - ao * 0.5);
  }

  traceOcclusion(origin, normal, evalSDF) {
    const dirs = [
      new Vec3(1, 0, 0), new Vec3(-1, 0, 0),
      new Vec3(0, 1, 0), new Vec3(0, -1, 0),
      new Vec3(0, 0, 1), new Vec3(0, 0, -1)
    ];
    let occlusion = 0;
    for (const dir of dirs) {
      if (normal.dot(dir) < 0.01) continue;
      let t = 0.1;
      let hit = false;
      while (t < this.maxDist) {
        const p = origin.clone().add(dir.clone().scale(t));
        const d = evalSDF(p);
        if (d < this.surfaceDist) { hit = true; break; }
        t += Math.max(d * 0.5, 0.05);
        if (t > this.maxDist) break;
      }
      if (hit) {
        const falloff = Math.max(0, 1 - t / this.maxDist);
        occlusion += falloff * falloff;
      }
    }
    return Math.min(occlusion / dirs.length, 1);
  }

  computeIndirect(origin, normal, albedo, evalSDF, rng) {
    if (!evalSDF) return [0, 0, 0];
    const n = normal.clone().normalize();
    const up = Math.abs(n.y) < 0.9 ? new Vec3(0, 1, 0) : new Vec3(1, 0, 0);
    const tangent = up.clone().cross(n).normalize();
    const bitangent = n.clone().cross(tangent);
    let indirect = new Vec3();
    let validSamples = 0;
    for (let bounce = 0; bounce < this.bounceCount; bounce++) {
      const samples = bounce === 0 ? 8 : 4;
      for (let i = 0; i < samples; i++) {
        const theta = 2 * Math.PI * (rng ? rng() : Math.random());
        const phi = Math.acos(Math.sqrt(rng ? rng() : Math.random()));
        const dir = tangent.clone().scale(Math.sin(phi) * Math.cos(theta))
          .add(bitangent.clone().scale(Math.sin(phi) * Math.sin(theta)))
          .add(n.clone().scale(Math.cos(phi)));
        if (dir.dot(n) < 0) continue;
        let t = 0.1;
        let hit = false;
        let hitColor = new Vec3();
        while (t < this.maxDist) {
          const p = origin.clone().add(dir.clone().scale(t));
          const d = evalSDF(p);
          if (d < this.surfaceDist) {
            hit = true;
            if (bounce < this.bounceCount - 1) {
              const hitNormal = this._estimateNormal(p, evalSDF);
              const hitAlbedo = this._sampleAlbedo(p);
              const bounceEnergy = hitAlbedo.clone().scale(this.bounceStrength / (1 + bounce));
              hitColor = bounceEnergy;
            } else {
              hitColor = new Vec3(this.ambientStrength, this.ambientStrength, this.ambientStrength);
            }
            break;
          }
          t += Math.max(d * 0.5, 0.05);
          if (t > this.maxDist) break;
        }
        if (hit) {
          indirect.add(hitColor);
          validSamples++;
        } else {
          indirect.add(new Vec3(this.ambientStrength, this.ambientStrength, this.ambientStrength));
          validSamples++;
        }
      }
    }
    if (validSamples > 0) indirect.scale(1 / validSamples);
    indirect.x *= albedo[0];
    indirect.y *= albedo[1];
    indirect.z *= albedo[2];
    return [indirect.x, indirect.y, indirect.z];
  }

  _estimateNormal(p, evalSDF) {
    const e = 0.001;
    const d = evalSDF(p);
    const nx = evalSDF([p.x + e, p.y, p.z]) - d;
    const ny = evalSDF([p.x, p.y + e, p.z]) - d;
    const nz = evalSDF([p.x, p.y, p.z + e]) - d;
    const n = new Vec3(nx, ny, nz);
    const len = n.length();
    return len > 1e-8 ? n.scale(1 / len) : new Vec3(0, 1, 0);
  }

  _sampleAlbedo(p) {
    const checker = (Math.floor(p.x * 2) + Math.floor(p.y * 2) + Math.floor(p.z * 2)) % 2;
    return checker === 0 ? new Vec3(0.9, 0.9, 0.9) : new Vec3(0.7, 0.7, 0.7);
  }

  dispose() {
    if (this.aoTexture) { this.aoTexture = null; }
    if (this.irradianceTexture) { this.irradianceTexture = null; }
    this._initialized = false;
  }
}

export class VoxelConeTracing {
  constructor(options = {}) {
    this.voxelRes = options.voxelRes || 128;
    this.voxelSize = options.voxelSize || 0.1;
    this.maxDist = options.maxDist || 20;
    this.coneAngle = options.coneAngle || VCT_CONE_ANGLE;
    this.steps = options.steps || VCT_STEPS;
    this.aoStrength = options.aoStrength ?? 0.5;
    this.indirectStrength = options.indirectStrength ?? 0.3;
    this.voxels = null;
    this.voxelColors = null;
    this._dirty = true;
  }

  allocate() {
    const total = this.voxelRes ** 3;
    this.voxels = new Float32Array(total);
    this.voxelColors = new Float32Array(total * 3);
    this._dirty = true;
  }

  clear() {
    if (!this.voxels) return;
    this.voxels.fill(0);
    this.voxelColors.fill(0);
    this._dirty = true;
  }

  voxelize(sceneSDF, colorFn, bounds) {
    if (!this.voxels) this.allocate();
    const res = this.voxelRes;
    const size = this.voxelSize;
    const half = res * size * 0.5;
    const cx = (bounds.min.x + bounds.max.x) * 0.5;
    const cy = (bounds.min.y + bounds.max.y) * 0.5;
    const cz = (bounds.min.z + bounds.max.z) * 0.5;
    for (let iz = 0; iz < res; iz++) {
      for (let iy = 0; iy < res; iy++) {
        for (let ix = 0; ix < res; ix++) {
          const px = cx - half + (ix + 0.5) * size;
          const py = cy - half + (iy + 0.5) * size;
          const pz = cz - half + (iz + 0.5) * size;
          const d = sceneSDF([px, py, pz]);
          const idx = (iz * res + iy) * res + ix;
          if (d < 0) {
            this.voxels[idx] = 1;
            if (colorFn) {
              const c = colorFn([px, py, pz]);
              this.voxelColors[idx * 3] = c[0];
              this.voxelColors[idx * 3 + 1] = c[1];
              this.voxelColors[idx * 3 + 2] = c[2];
            }
          } else {
            this.voxels[idx] = 0;
          }
        }
      }
    }
    this._dirty = false;
    this._buildMipmap();
  }

  _buildMipmap() {
    if (!this.voxels) return;
    this._mipLevels = [];
    let level = 0;
    let res = this.voxelRes;
    let data = this.voxels;
    let colorData = this.voxelColors;
    while (res > 1) {
      this._mipLevels[level] = { res, data, colorData };
      const nextRes = Math.max(1, res >> 1);
      const nextData = new Float32Array(nextRes ** 3);
      const nextColor = new Float32Array(nextRes ** 3 * 3);
      for (let iz = 0; iz < nextRes; iz++) {
        for (let iy = 0; iy < nextRes; iy++) {
          for (let ix = 0; ix < nextRes; ix++) {
            let sum = 0, count = 0;
            let rSum = 0, gSum = 0, bSum = 0;
            for (let dz = 0; dz < 2; dz++) {
              for (let dy = 0; dy < 2; dy++) {
                for (let dx = 0; dx < 2; dx++) {
                  const sx = ix * 2 + dx, sy = iy * 2 + dy, sz = iz * 2 + dz;
                  if (sx < res && sy < res && sz < res) {
                    const idx = (sz * res + sy) * res + sx;
                    sum += data[idx];
                    rSum += colorData[idx * 3];
                    gSum += colorData[idx * 3 + 1];
                    bSum += colorData[idx * 3 + 2];
                    count++;
                  }
                }
              }
            }
            const nidx = (iz * nextRes + iy) * nextRes + ix;
            nextData[nidx] = count > 0 ? sum / count : 0;
            if (count > 0) {
              nextColor[nidx * 3] = rSum / count;
              nextColor[nidx * 3 + 1] = gSum / count;
              nextColor[nidx * 3 + 2] = bSum / count;
            }
          }
        }
      }
      res = nextRes;
      data = nextData;
      colorData = nextColor;
      level++;
    }
    this._mipLevels[level] = { res, data, colorData };
  }

  coneTrace(origin, direction, coneAngle) {
    if (!this.voxels || this._dirty) return { occlusion: 0, color: [0, 0, 0] };
    const angle = coneAngle || this.coneAngle;
    let t = this.voxelSize;
    let occlusion = 0;
    let r = 0, g = 0, b = 0;
    let totalWeight = 0;
    for (let i = 0; i < this.steps; i++) {
      const diameter = 2 * t * Math.tan(angle);
      const level = Math.max(0, Math.round(Math.log2(diameter / this.voxelSize)));
      const offset = origin.clone().add(direction.clone().scale(t));
      const voxel = this._sampleVoxel(offset, level);
      if (voxel.occupied) {
        const weight = 1 / (1 + i);
        occlusion += weight;
        r += voxel.color[0] * weight;
        g += voxel.color[1] * weight;
        b += voxel.color[2] * weight;
        totalWeight += weight;
      }
      t += diameter * 0.5;
      if (t > this.maxDist) break;
    }
    if (totalWeight > 0) {
      r /= totalWeight; g /= totalWeight; b /= totalWeight;
    }
    const ao = Math.max(0, 1 - occlusion / this.steps * this.aoStrength);
    return {
      occlusion: ao,
      color: [r * this.indirectStrength, g * this.indirectStrength, b * this.indirectStrength]
    };
  }

  _sampleVoxel(point, level) {
    if (!this.voxels) return { occupied: false, color: [0, 0, 0] };
    const mip = this._mipLevels ? this._mipLevels[Math.min(level, this._mipLevels.length - 1)] : null;
    if (!mip) return { occupied: false, color: [0, 0, 0] };
    const res = mip.res;
    const size = this.voxelSize * (this.voxelRes / res);
    const half = res * size * 0.5;
    const cx = 0, cy = 0, cz = 0;
    const ix = Math.floor((point.x - cx + half) / size);
    const iy = Math.floor((point.y - cy + half) / size);
    const iz = Math.floor((point.z - cz + half) / size);
    if (ix < 0 || ix >= res || iy < 0 || iy >= res || iz < 0 || iz >= res) {
      return { occupied: false, color: [0, 0, 0] };
    }
    const idx = (iz * res + iy) * res + ix;
    const occupied = mip.data[idx] > 0.5;
    return {
      occupied,
      color: occupied ? [mip.colorData[idx * 3], mip.colorData[idx * 3 + 1], mip.colorData[idx * 3 + 2]] : [0, 0, 0]
    };
  }

  dispose() {
    this.voxels = null;
    this.voxelColors = null;
    this._mipLevels = null;
  }
}

export default { SDFGI, VoxelConeTracing };
