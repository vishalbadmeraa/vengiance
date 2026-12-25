/**
 * VENGIANCE — Morph Target / Blend Shape Animation Engine
 * 
 * Standard for ARKit, FACS, and GLTF morph targets.
 * Stores delta offsets + weight-based interpolation,
 * supports multi-target stacking, and can blend with skeletal animation.
 */

export class MorphTarget {
  constructor(name = '') {
    this.name = name;
    this.deltaPositions = null;   // Float32Array of vertex deltas (dx,dy,dz per vertex)
    this.deltaNormals = null;     // Float32Array of normal deltas
    this.deltaTangents = null;    // Float32Array of tangent deltas (optional)
  }

  /** Number of vertices this morph target affects. */
  get vertexCount() {
    return this.deltaPositions ? this.deltaPositions.length / 3 : 0;
  }

  /** Build morph target from base geometry vertices and target vertices. */
  static fromTarget(name, baseVerts, targetVerts) {
    const mt = new MorphTarget(name);
    const n = baseVerts.length;
    mt.deltaPositions = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      mt.deltaPositions[i] = targetVerts[i] - baseVerts[i];
    }
    return mt;
  }

  /** Build from explicit delta array. */
  static fromDeltas(name, deltaPositions, deltaNormals = null, deltaTangents = null) {
    const mt = new MorphTarget(name);
    mt.deltaPositions = deltaPositions;
    mt.deltaNormals = deltaNormals;
    mt.deltaTangents = deltaTangents;
    return mt;
  }
}

export class MorphAnimation {
  /**
   * @param {number} vertexCount - Number of base-mesh vertices
   */
  constructor(vertexCount) {
    this.vertexCount = vertexCount;
    this.targets = [];           // Array<MorphTarget>
    this.weights = [];           // Float32Array parallel to targets
    this.basePositions = null;   // Float32Array — base mesh positions
    this.baseNormals = null;     // Float32Array — base mesh normals
    this.baseTangents = null;    // Float32Array — base mesh tangents (optional)
    this._targetMap = new Map();
  }

  /**
   * Register a morph target. Does NOT reset weights.
   */
  addTarget(target) {
    const idx = this.targets.length;
    this.targets.push(target);
    this.weights.push(0);
    this._targetMap.set(target.name, idx);
    return this;
  }

  /**
   * Set weight for a target by name or index.
   */
  setWeight(nameOrIdx, weight) {
    const idx = typeof nameOrIdx === 'number' ? nameOrIdx : this._targetMap.get(nameOrIdx);
    if (idx !== undefined && idx >= 0 && idx < this.targets.length) {
      this.weights[idx] = Math.max(0, Math.min(1, weight));
    }
    return this;
  }

  /**
   * Get current weight for a target.
   */
  getWeight(nameOrIdx) {
    const idx = typeof nameOrIdx === 'number' ? nameOrIdx : this._targetMap.get(nameOrIdx);
    return idx !== undefined ? this.weights[idx] : 0;
  }

  /**
   * Set multiple weights at once from { name: weight } map.
   */
  setWeights(weightMap) {
    for (const [name, w] of Object.entries(weightMap)) {
      this.setWeight(name, w);
    }
    return this;
  }

  /**
   * Reset all weights to zero.
   */
  resetWeights() {
    this.weights.fill(0);
    return this;
  }

  /**
   * Apply morph targets to produce deformed vertex arrays.
   * @param {Float32Array} [outPositions] - Optional output buffer (reused)
   * @param {Float32Array} [outNormals]   - Optional output normal buffer
   * @returns {{ positions: Float32Array, normals: Float32Array | null }}
   */
  apply(outPositions, outNormals) {
    if (!this.basePositions) throw new Error('MorphAnimation: basePositions not set');

    const n = this.basePositions.length;
    const pos = outPositions || new Float32Array(n);
    const nrm = outNormals && this.baseNormals ? outNormals : null;

    // Copy base positions
    for (let i = 0; i < n; i++) {
      pos[i] = this.basePositions[i];
    }

    // Accumulate deltas from each active target
    for (let t = 0; t < this.targets.length; t++) {
      const w = this.weights[t];
      if (Math.abs(w) < 1e-6) continue;

      const target = this.targets[t];
      if (!target.deltaPositions) continue;

      const dp = target.deltaPositions;
      const dn = target.deltaNormals;
      const dtan = target.deltaTangents;

      for (let i = 0; i < n; i++) {
        pos[i] += dp[i] * w;
      }

      if (nrm && dn) {
        for (let i = 0; i < n; i++) {
          nrm[i] += dn[i] * w;
        }
      }

      // Re-normalize normals after deformation
      if (nrm) {
        for (let i = 0; i < n; i += 3) {
          const nx = nrm[i], ny = nrm[i + 1], nz = nrm[i + 2];
          const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
          if (len > 1e-10) {
            nrm[i] = nx / len;
            nrm[i + 1] = ny / len;
            nrm[i + 2] = nz / len;
          }
        }
      }
    }

    return { positions: pos, normals: nrm };
  }

  /**
   * Clear all targets and reset weights.
   */
  clear() {
    this.targets = [];
    this.weights = [];
    this._targetMap.clear();
    return this;
  }

  /**
   * Number of registered morph targets.
   */
  get targetCount() {
    return this.targets.length;
  }

  /**
   * Get target by name.
   */
  getTarget(name) {
    const idx = this._targetMap.get(name);
    return idx !== undefined ? this.targets[idx] : null;
  }
}

export default MorphAnimation;
