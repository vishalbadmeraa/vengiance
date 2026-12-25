import { Vec3 } from './math.js';

export class MorphTargetEngine {
  constructor(options = {}) {
    this.basePositions = [];
    this.baseNormals = [];
    this.targets = [];
    this.weights = [];
    this.active = false;
    this._cache = {};
    this.lerpSpeed = options.lerpSpeed || 5;
    this._time = 0;
  }

  loadBase(positions, normals) {
    this.basePositions = new Float32Array(positions);
    this.baseNormals = normals ? new Float32Array(normals) : null;
    this._invalidateCache();
  }

  addTarget(name, positions, normals = null) {
    this.targets.push({
      name,
      positions: new Float32Array(positions),
      normals: normals ? new Float32Array(normals) : null
    });
    this.weights.push(0);
    return this.targets.length - 1;
  }

  setWeight(targetIndex, weight) {
    if (targetIndex >= 0 && targetIndex < this.weights.length) {
      this.weights[targetIndex] = Math.max(0, Math.min(1, weight));
      this._invalidateCache();
    }
  }

  setWeights(weights) {
    for (let i = 0; i < Math.min(weights.length, this.weights.length); i++) {
      this.weights[i] = Math.max(0, Math.min(1, weights[i]));
    }
    this._invalidateCache();
  }

  setWeightLerp(targetIndex, targetWeight, dt) {
    if (targetIndex >= 0 && targetIndex < this.weights.length) {
      const current = this.weights[targetIndex];
      const diff = targetWeight - current;
      if (Math.abs(diff) > 0.001) {
        const step = this.lerpSpeed * dt;
        this.weights[targetIndex] = current + Math.sign(diff) * Math.min(Math.abs(diff), step);
      } else {
        this.weights[targetIndex] = targetWeight;
      }
      this._invalidateCache();
    }
  }

  setWeightLerps(targetWeights, dt) {
    const indices = Object.keys(targetWeights).map(Number);
    for (const idx of indices) {
      this.setWeightLerp(idx, targetWeights[idx], dt);
    }
  }

  getVertexCount() {
    return this.basePositions.length / 3;
  }

  getTargetCount() {
    return this.targets.length;
  }

  evaluate() {
    const vertexCount = this.getVertexCount();
    if (vertexCount === 0) return { positions: null, normals: null };
    const cacheKey = this.weights.join(',');
    if (this._cache[cacheKey]) return this._cache[cacheKey];

    const resultPos = new Float32Array(this.basePositions);
    let resultNorm = this.baseNormals ? new Float32Array(this.baseNormals) : null;

    const hasActiveTargets = this.weights.some(w => Math.abs(w) > 0.001);
    if (!hasActiveTargets) {
      const result = { positions: resultPos, normals: resultNorm };
      this._cache[cacheKey] = result;
      return result;
    }

    for (let ti = 0; ti < this.targets.length; ti++) {
      const w = this.weights[ti];
      if (Math.abs(w) < 0.001) continue;
      const target = this.targets[ti];
      const delta = target.positions;
      for (let i = 0; i < resultPos.length; i++) {
        resultPos[i] += delta[i] * w;
      }
      if (resultNorm && target.normals) {
        for (let i = 0; i < resultNorm.length; i++) {
          resultNorm[i] += target.normals[i] * w;
        }
      }
    }

    if (resultNorm) {
      for (let i = 0; i < vertexCount; i++) {
        const off = i * 3;
        const nx = resultNorm[off], ny = resultNorm[off + 1], nz = resultNorm[off + 2];
        const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
        if (len > 1e-10) {
          resultNorm[off] /= len;
          resultNorm[off + 1] /= len;
          resultNorm[off + 2] /= len;
        } else {
          resultNorm[off] = 0; resultNorm[off + 1] = 1; resultNorm[off + 2] = 0;
        }
      }
    }

    const result = { positions: resultPos, normals: resultNorm };
    this._cache[cacheKey] = result;
    return result;
  }

  update(dt) {
    this._time += dt;
  }

  playBlendShapeClip(clip, dt) {
    if (!clip || !clip.keyframes) return;
    let currentTime = this._time % clip.duration;
    for (const keyframe of clip.keyframes) {
      const keyTime = keyframe.time;
      const nextTime = keyframe.nextTime || clip.duration;
      if (currentTime >= keyTime && currentTime < nextTime) {
        const t = (currentTime - keyTime) / (nextTime - keyTime);
        if (keyframe.curve === 'easeInOut') {
          const smoothT = t * t * (3 - 2 * t);
          for (const [targetIdx, value] of Object.entries(keyframe.weights)) {
            this.setWeightLerp(parseInt(targetIdx), value * smoothT, dt);
          }
        } else if (keyframe.curve === 'linear') {
          for (const [targetIdx, value] of Object.entries(keyframe.weights)) {
            this.setWeightLerp(parseInt(targetIdx), value * t, dt);
          }
        } else {
          for (const [targetIdx, value] of Object.entries(keyframe.weights)) {
            this.setWeightLerp(parseInt(targetIdx), value, dt * 2);
          }
        }
      }
    }
  }

  createBlendShapeClip(name, duration, keyframes) {
    return { name, duration, keyframes };
  }

  addBlendShapeKeyframe(clip, time, weights, curve = 'linear') {
    if (!clip.keyframes) clip.keyframes = [];
    clip.keyframes.push({ time, weights, curve, nextTime: clip.duration });
    clip.keyframes.sort((a, b) => a.time - b.time);
    for (let i = 0; i < clip.keyframes.length - 1; i++) {
      clip.keyframes[i].nextTime = clip.keyframes[i + 1].time;
    }
    return clip;
  }

  reset() {
    this.weights.fill(0);
    this._invalidateCache();
    this._time = 0;
  }

  _invalidateCache() {
    this._cache = {};
  }

  dispose() {
    this.basePositions = null;
    this.baseNormals = null;
    this.targets.length = 0;
    this.weights.length = 0;
    this._cache = {};
  }
}

export class MorphTargetBuilder {
  constructor(engine) {
    this.engine = engine || new MorphTargetEngine();
  }

  fromGlTFTargets(basePositions, baseNormals, gltfTargets) {
    this.engine.loadBase(basePositions, baseNormals);
    for (const target of gltfTargets) {
      if (target.POSITION) {
        const normals = target.NORMAL || null;
        this.engine.addTarget(target.name || 'morph', target.POSITION, normals);
      }
    }
    return this.engine;
  }

  createExpressionTarget(name, basePositions, deformFn) {
    const deformed = new Float32Array(basePositions);
    const vertexCount = basePositions.length / 3;
    for (let i = 0; i < vertexCount; i++) {
      const off = i * 3;
      const pos = new Vec3(basePositions[off], basePositions[off + 1], basePositions[off + 2]);
      const delta = deformFn(pos, i, vertexCount);
      deformed[off] += delta.x;
      deformed[off + 1] += delta.y;
      deformed[off + 2] += delta.z;
    }
    const delta = new Float32Array(basePositions.length);
    for (let i = 0; i < basePositions.length; i++) {
      delta[i] = deformed[i] - basePositions[i];
    }
    return this.engine.addTarget(name, delta);
  }

  createSmileTarget(basePositions) {
    return this.createExpressionTarget('smile', basePositions, (pos) => {
      const mouthY = -0.3;
      const distFromMouth = Math.abs(pos.y - mouthY);
      if (distFromMouth < 0.2 && Math.abs(pos.x) < 0.2) {
        const strength = Math.max(0, 1 - distFromMouth / 0.2);
        return new Vec3(0, 0, strength * 0.05 * (1 - Math.abs(pos.x) / 0.2));
      }
      const cheekDist = Math.sqrt((pos.x - 0.15) ** 2 + (pos.y + 0.1) ** 2);
      if (cheekDist < 0.12) {
        const strength = Math.max(0, 1 - cheekDist / 0.12);
        return new Vec3(strength * 0.03, strength * 0.02, 0);
      }
      return new Vec3();
    });
  }

  createBlinkTarget(basePositions) {
    return this.createExpressionTarget('blink', basePositions, (pos) => {
      if (pos.y > 0.1 && Math.abs(pos.x) < 0.15 && Math.abs(pos.z) < 0.1) {
        const distFromEye = Math.sqrt((pos.x) ** 2 + (pos.y - 0.2) ** 2);
        if (distFromEye < 0.08) {
          const strength = Math.max(0, 1 - distFromEye / 0.08);
          return new Vec3(0, -strength * 0.06, 0);
        }
      }
      return new Vec3();
    });
  }
}

export default MorphTargetEngine;
