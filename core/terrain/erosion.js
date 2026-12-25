/**
 * ErosionSimulator — Advanced hydraulic + thermal erosion for VENGIANCE terrain.
 *
 * Particle-based hydraulic erosion: thousands of raindrops flow downhill,
 * pick up sediment, deposit it in low-energy zones.
 *
 * Thermal erosion: material avalanches from oversteepened cells.
 */

export class ErosionSimulator {
  constructor(width, height, config = {}) {
    this.width = width;
    this.height = height;

    // Hydraulic parameters
    this.inertia = config.inertia ?? 0.3;
    this.gravity = config.gravity ?? 8.0;
    this.evaporationRate = config.evaporationRate ?? 0.02;
    this.depositionRate = config.depositionRate ?? 0.3;
    this.erosionRate = config.erosionRate ?? 0.01;
    this.minSedimentCapacity = config.minSedimentCapacity ?? 0.01;
    this.sedimentDepositSpeed = config.sedimentDepositSpeed ?? 0.3;
    this.maxDropletLifetime = config.maxDropletLifetime ?? 64;
    this.radius = config.radius ?? 3;
    this.brushIndexRadius = config.brushIndexRadius ?? 4;

    // Thermal parameters
    this.thermalRate = config.thermalRate ?? 0.02;

    // Internal brush lookup for hydraulic erosion brush
    this._brush = this._buildBrush();

    // Erosion statistics
    this.totalEroded = 0;
    this.totalDeposited = 0;
    this.maxDepth = 0;

    this._resetStats();
  }

  _resetStats() {
    this.totalEroded = 0;
    this.totalDeposited = 0;
    this.maxDepth = 0;
  }

  // ── Brush for hydraulic erosion erosion/deposition weights ──────────

  _buildBrush() {
    const b = [];
    const r = this.brushIndexRadius;
    const e = Math.exp(-1 / (2 * r * r));
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const len = Math.sqrt(dx * dx + dy * dy);
        if (len <= r) {
          b.push({ dx, dy, weight: Math.exp(-len * len / (2 * r * r)) / (e * Math.PI * r * r * 2) });
        }
      }
    }
    return b;
  }

  // ── Heightmap helpers ───────────────────────────────────────────────

  _idx(x, y) {
    return y * this.width + x;
  }

  _inBounds(x, y) {
    return x >= 0 && x < this.width && y >= 0 && y < this.height;
  }

  _getHeight(heightmap, x, y) {
    if (!this._inBounds(x, y)) return 0;
    return heightmap[this._idx(x, y)];
  }

  /**
   * Bilinear interpolation of heightmap at fractional position.
   */
  _interpolateHeight(heightmap, x, y) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;

    const h00 = this._getHeight(heightmap, ix, iy);
    const h10 = this._getHeight(heightmap, ix + 1, iy);
    const h01 = this._getHeight(heightmap, ix, iy + 1);
    const h11 = this._getHeight(heightmap, ix + 1, iy + 1);

    return h00 * (1 - fx) * (1 - fy)
         + h10 * fx * (1 - fy)
         + h01 * (1 - fx) * fy
         + h11 * fx * fy;
  }

  /**
   * Compute gradient at integer position using finite differences.
   * Returns { dx, dy } partial derivatives.
   */
  _gradient(heightmap, x, y) {
    const hl = this._getHeight(heightmap, x - 1, y);
    const hr = this._getHeight(heightmap, x + 1, y);
    const hd = this._getHeight(heightmap, x, y - 1);
    const hu = this._getHeight(heightmap, x, y + 1);
    return { dx: (hr - hl) * 0.5, dy: (hu - hd) * 0.5 };
  }

  // ── Particle spawning ───────────────────────────────────────────────

  /**
   * Generate random particle spawn positions.
   */
  _spawnRandom(count, heightmap) {
    const particles = [];
    for (let i = 0; i < count; i++) {
      particles.push({
        x: Math.random() * (this.width - 1),
        y: Math.random() * (this.height - 1),
        dx: 0,
        dy: 0,
        water: 1.0,
        sediment: 0,
        lifetime: 0,
      });
    }
    return particles;
  }

  /**
   * Generate Poisson disc distributed spawn positions.
   * minDist = minimum distance between points.
   */
  _spawnPoissonDisc(count, minDist = 8, maxAttempts = 30) {
    const cellSize = minDist / Math.sqrt(2);
    const cols = Math.ceil(this.width / cellSize);
    const rows = Math.ceil(this.height / cellSize);
    const grid = new Array(cols * rows).fill(-1);
    const points = [];
    const active = [];

    function gIdx(gx, gy) { return gy * cols + gx; }

    const first = { x: Math.random() * this.width, y: Math.random() * this.height };
    points.push(first);
    active.push(0);
    grid[gIdx(Math.floor(first.x / cellSize), Math.floor(first.y / cellSize))] = 0;

    while (active.length > 0 && points.length < count) {
      const ai = Math.floor(Math.random() * active.length);
      const pt = points[active[ai]];
      let found = false;

      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        const angle = Math.random() * Math.PI * 2;
        const dist = minDist + Math.random() * minDist;
        const nx = pt.x + Math.cos(angle) * dist;
        const ny = pt.y + Math.sin(angle) * dist;

        if (nx < 0 || nx >= this.width || ny < 0 || ny >= this.height) continue;

        const gx = Math.floor(nx / cellSize);
        const gy = Math.floor(ny / cellSize);
        let ok = true;

        for (let dy = -2; dy <= 2 && ok; dy++) {
          for (let dx = -2; dx <= 2 && ok; dx++) {
            const cx = gx + dx;
            const cy = gy + dy;
            if (cx < 0 || cx >= cols || cy < 0 || cy >= rows) continue;
            const idx = grid[gIdx(cx, cy)];
            if (idx !== -1) {
              const p = points[idx];
              const ddx = nx - p.x;
              const ddy = ny - p.y;
              if (ddx * ddx + ddy * ddy < minDist * minDist) ok = false;
            }
          }
        }

        if (ok) {
          const nIdx = points.length;
          points.push({ x: nx, y: ny });
          active.push(nIdx);
          grid[gIdx(gx, gy)] = nIdx;
          found = true;
          break;
        }
      }

      if (!found) {
        active.splice(ai, 1);
      }
    }

    return points.map(p => ({
      x: p.x,
      y: p.y,
      dx: 0,
      dy: 0,
      water: 1.0,
      sediment: 0,
      lifetime: 0,
    }));
  }

  /**
   * Height-biased spawn: prefer higher elevations.
   * Uses rejection sampling weighted by height.
   */
  _spawnHeightBiased(count, heightmap) {
    const particles = [];
    for (let i = 0; i < count; i++) {
      let x, y, h, r;
      let attempts = 0;
      do {
        x = Math.random() * (this.width - 1);
        y = Math.random() * (this.height - 1);
        h = this._getHeight(heightmap, Math.floor(x), Math.floor(y));
        r = Math.random();
        attempts++;
      } while (r > h && attempts < 64);

      particles.push({
        x,
        y,
        dx: 0,
        dy: 0,
        water: 1.0,
        sediment: 0,
        lifetime: 0,
      });
    }
    return particles;
  }

  // ── Hydraulic erosion ───────────────────────────────────────────────

  /**
   * Simulate hydraulic erosion via particle-based transport.
   *
   * @param {number} particles  Number of particles (raindrops) to simulate
   * @param {number} iterations Heightmap as Float32Array(width*height)
   * @returns {Float32Array} Modified heightmap
   */
  hydraulicErosion(particles = 50000, iterations = 1) {
    if (!this._heightmap) {
      throw new Error('No heightmap set. Call with a Float32Array or set this._heightmap first.');
    }

    for (let iter = 0; iter < iterations; iter++) {
      const spawnMode = 'random';
      const drops = this._spawnRandom(particles, this._heightmap);

      for (const drop of drops) {
        this._simulateDrop(drop, this._heightmap);
      }
    }

    return this._heightmap;
  }

  /**
   * Simulate a single water droplet flowing across the heightmap.
   */
  _simulateDrop(drop, heightmap) {
    let { x, y, dx, dy, water, sediment } = drop;
    let lifetime = 0;

    while (water > 0.01 && lifetime < this.maxDropletLifetime) {
      const ix = Math.floor(x);
      const iy = Math.floor(y);

      if (!this._inBounds(ix, iy)) break;

      // Compute gradient
      const grad = this._gradient(heightmap, ix, iy);

      // Update velocity (inertia carries old direction, gravity pulls downhill)
      dx = dx * this.inertia - grad.dx * (1 - this.inertia);
      dy = dy * this.inertia - grad.dy * (1 - this.inertia);

      // Normalize
      const len = Math.sqrt(dx * dx + dy * dy);
      if (len < 1e-8) {
        // Near-flat area — nudge randomly
        const angle = Math.random() * Math.PI * 2;
        dx = Math.cos(angle) * 0.01;
        dy = Math.sin(angle) * 0.01;
      } else {
        dx /= len;
        dy /= len;
      }

      const newX = x + dx;
      const newY = y + dy;

      // Check bounds
      if (!this._inBounds(Math.floor(newX), Math.floor(newY))) break;

      const oldH = this._interpolateHeight(heightmap, x, y);
      const newH = this._interpolateHeight(heightmap, newX, newY);
      const heightDiff = oldH - newH;

      // Sediment capacity — proportional to speed and steepness
      const speed = Math.sqrt(dx * dx + dy * dy);
      const capacity = Math.max(-heightDiff * speed * water * this.gravity, this.minSedimentCapacity);

      if (sediment > capacity || heightDiff < 0) {
        // Deposit sediment
        const deposit = (heightDiff < 0)
          ? Math.min(heightDiff, sediment)
          : (sediment - capacity) * this.sedimentDepositSpeed;
        sediment -= deposit;
        this._erosionBrush(heightmap, x, y, deposit);
        this.totalDeposited += Math.abs(deposit);
      } else {
        // Erode terrain
        const erode = Math.min((capacity - sediment) * this.erosionRate, -heightDiff);
        sediment += erode;
        this._erosionBrush(heightmap, x, y, -erode);
        this.totalEroded += Math.abs(erode);
      }

      // Evaporate
      water *= (1 - this.evaporationRate);

      // Update position
      x = newX;
      y = newY;

      lifetime++;
    }

    // Track max erosion depth
    for (const cell of this._brush) {
      const bx = Math.floor(x) + cell.dx;
      const by = Math.floor(y) + cell.dy;
      if (this._inBounds(bx, by)) {
        const h = heightmap[this._idx(bx, by)];
        if (h < this.maxDepth) this.maxDepth = h;
      }
    }
  }

  /**
   * Apply erosion or deposition brush at fractional position.
   * Positive = deposit (raise), Negative = erode (lower).
   */
  _erosionBrush(heightmap, x, y, amount) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;

    for (const cell of this._brush) {
      const bx = ix + cell.dx;
      const by = iy + cell.dy;
      if (!this._inBounds(bx, by)) continue;

      // Weight by distance from center of brush
      const distX = cell.dx + 1 - fx;
      const distY = cell.dy + 1 - fy;
      const dist = Math.sqrt(distX * distX + distY * distY);
      const w = Math.max(0, 1 - dist / (this.brushIndexRadius + 1));

      const idx = this._idx(bx, by);
      heightmap[idx] += amount * cell.weight * w;
    }
  }

  // ── Sediment transport ──────────────────────────────────────────────

  /**
   * Batch-simulate sediment carrying capacity across all particles.
   * Call this for large-scale sediment redistribution.
   *
   * @param {Array} particles  Array of particle objects
   * @returns {Float32Array} Modified heightmap with sediment redistribution
   */
  sedimentTransport(particles) {
    if (!this._heightmap) {
      throw new Error('No heightmap set.');
    }

    for (const p of particles) {
      const ix = Math.floor(p.x);
      const iy = Math.floor(p.y);
      if (!this._inBounds(ix, iy)) continue;

      const h = this._getHeight(this._heightmap, ix, iy);
      const capacity = this.minSedimentCapacity + Math.abs(h) * this.gravity;

      if (p.sediment > capacity) {
        const excess = p.sediment - capacity;
        const deposit = excess * this.sedimentDepositSpeed;
        p.sediment -= deposit;
        this._heightmap[this._idx(ix, iy)] += deposit;
        this.totalDeposited += deposit;
      } else if (p.sediment < -capacity) {
        const deficit = -capacity - p.sediment;
        const erode = deficit * this.erosionRate;
        p.sediment += erode;
        this._heightmap[this._idx(ix, iy)] -= erode;
        this.totalEroded += erode;
      }
    }

    return this._heightmap;
  }

  // ── Thermal erosion ─────────────────────────────────────────────────

  /**
   * Thermal erosion — material avalanches from oversteepened cells.
   *
   * For each cell, if the slope exceeds the talus angle, material flows
   * to the lowest neighbor. Multiple passes simulate geological time.
   *
   * @param {Float32Array} heightmap  Heightmap to modify in-place
   * @param {number} iterations       Number of thermal passes
   * @param {number} talusAngle       Max slope before avalanche (in height units per cell)
   * @returns {Float32Array} Modified heightmap
   */
  thermalErosion(heightmap, iterations = 10, talusAngle = 1.5) {
    this._heightmap = heightmap;
    const w = this.width;
    const h = this.height;
    const temp = new Float32Array(w * h);

    for (let iter = 0; iter < iterations; iter++) {
      // Copy heightmap
      temp.set(heightmap);

      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const idx = y * w + x;
          const center = temp[idx];
          let maxDiff = 0;
          let lowestNeighbor = -1;
          let lowestH = center;

          // 8-connected neighbors
          for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              if (dx === 0 && dy === 0) continue;
              const nx = x + dx;
              const ny = y + dy;
              if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;

              const nIdx = ny * w + nx;
              const diff = center - temp[nIdx];
              if (diff > maxDiff) {
                maxDiff = diff;
                lowestNeighbor = nIdx;
                lowestH = temp[nIdx];
              }
            }
          }

          if (maxDiff > talusAngle && lowestNeighbor !== -1) {
            const transfer = maxDiff * this.thermalRate;
            const clamped = Math.min(transfer, maxDiff - talusAngle);
            if (clamped > 0) {
              heightmap[idx] -= clamped;
              heightmap[lowestNeighbor] += clamped;
            }
          }
        }
      }
    }

    this._heightmap = heightmap;
    return heightmap;
  }

  // ── Public API ──────────────────────────────────────────────────────

  /**
   * Run full erosion simulation.
   *
   * @param {Float32Array} heightmap       Input heightmap (modified in-place)
   * @param {object}       options
   * @param {number}       options.particles     Number of hydraulic particles
   * @param {number}       options.iterations    Hydraulic iterations
   * @param {number}       options.thermalPasses Thermal erosion passes
   * @param {number}       options.talusAngle    Thermal talus angle
   * @param {string}       options.spawnMode     'random' | 'poisson' | 'height'
   * @returns {{ heightmap: Float32Array, stats: object }}
   */
  erodeHeightmap(heightmap, options = {}) {
    this._heightmap = heightmap;
    this._resetStats();

    const {
      particles = 50000,
      iterations = 1,
      thermalPasses = 10,
      talusAngle = 1.5,
      spawnMode = 'random',
    } = options;

    // Hydraulic erosion
    const drops = spawnMode === 'poisson'
      ? this._spawnPoissonDisc(particles)
      : spawnMode === 'height'
        ? this._spawnHeightBiased(particles, heightmap)
        : this._spawnRandom(particles, heightmap);

    for (let iter = 0; iter < iterations; iter++) {
      for (const drop of drops) {
        this._simulateDrop(drop, heightmap);
      }
    }

    // Thermal erosion
    this.thermalErosion(heightmap, thermalPasses, talusAngle);

    // Clamp to non-negative
    for (let i = 0; i < heightmap.length; i++) {
      if (heightmap[i] < 0) heightmap[i] = 0;
    }

    return {
      heightmap,
      stats: {
        totalEroded: this.totalEroded,
        totalDeposited: this.totalDeposited,
        maxDepth: this.maxDepth,
      },
    };
  }
}

// ── Named exports ───────────────────────────────────────────────────────

/**
 * Convenience: run hydraulic erosion on a heightmap.
 */
export function hydraulicErosion(heightmap, width, height, config = {}) {
  const sim = new ErosionSimulator(width, height, config);
  sim._heightmap = heightmap;
  const particles = config.particles ?? 50000;
  const iterations = config.iterations ?? 1;
  sim.hydraulicErosion(particles, iterations);
  return {
    heightmap,
    stats: {
      totalEroded: sim.totalEroded,
      totalDeposited: sim.totalDeposited,
      maxDepth: sim.maxDepth,
    },
  };
}

/**
 * Convenience: run thermal erosion on a heightmap.
 */
export function thermalErosion(heightmap, width, height, config = {}) {
  const sim = new ErosionSimulator(width, height, config);
  const passes = config.passes ?? 10;
  const talusAngle = config.talusAngle ?? 1.5;
  sim.thermalErosion(heightmap, passes, talusAngle);
  return heightmap;
}

/**
 * Convenience: full erosion pipeline.
 */
export function erodeHeightmap(heightmap, width, height, config = {}) {
  const sim = new ErosionSimulator(width, height, config);
  return sim.erodeHeightmap(heightmap, config);
}
