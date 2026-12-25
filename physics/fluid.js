// VENGIANCE Fluid Simulation Engine
// SPH (Smoothed Particle Hydrodynamics) + FLIP (Fluid-Implicit Particle)
// Pure JavaScript — no dependencies

class VENGIANCE_Fluid {
  constructor(config = {}) {
    this.gravity = config.gravity ?? 9.81
    this.viscosity = config.viscosity ?? 0.02
    this.restDensity = config.restDensity ?? 1000
    this.particleRadius = config.particleRadius ?? 0.025
    this.kernelRadius = this.particleRadius * 4
    this.maxParticles = config.maxParticles ?? 8000
    this.particleMass = config.particleMass ?? 0.02
    this.gasConstant = config.gasConstant ?? 200
    this.surfaceTension = config.surfaceTension ?? 0.007
    this.flipRatio = config.flipRatio ?? 0.95
    this.picRatio = 1 - this.flipRatio
    this.substeps = config.substeps ?? 3
    this.particleLifetime = config.particleLifetime ?? 8
    this.respawnRate = config.respawnRate ?? 0

    this.bounds = config.bounds ?? { xMin: 0, xMax: 1, yMin: 0, yMax: 1, zMin: -0.5, zMax: 0.5 }
    this.dimensions = config.dimensions ?? 2

    this.performanceStats = { particleCount: 0, substepTime: 0, totalSimTime: 0 }
    this.simTime = 0

    this.particles = []
    this.velocities = []
    this.densities = []
    this.pressures = []
    this.lifetimes = []
    this.volumes = []

    this.dt = 1 / 60

    this._initGrid()
    this._initFLIPGrid()
  }

  // ─── SPH Kernels ────────────────────────────────────────────────────────────

  _poly6(r, h) {
    if (r <= 0 || r >= h) return 0
    const h2 = h * h
    const diff = h2 - r * r
    return (315 / (64 * Math.PI * h * h * h * h * h * h * h * h * h)) * diff * diff * diff
  }

  _poly6Grad(r, h) {
    if (r <= 0 || r >= h) return 0
    const h2 = h * h
    const diff = h2 - r * r
    const C = 315 / (64 * Math.PI * h * h * h * h * h * h * h * h * h)
    return -6 * C * diff * diff * r
  }

  _spikyGrad(r, h) {
    if (r <= 0 || r >= h) return 0
    const diff = h - r
    const C = -45 / (Math.PI * h * h * h * h * h * h)
    return C * diff * diff
  }

  _viscosityLaplacian(r, h) {
    if (r <= 0 || r >= h) return 0
    const diff = h - r
    const C = 45 / (Math.PI * h * h * h * h * h * h)
    return C * diff
  }

  // ─── Spatial Hash Grid ──────────────────────────────────────────────────────

  _initGrid() {
    this.grid = new Map()
    this.cellSize = this.kernelRadius
  }

  _hashCell(cx, cy, cz) {
    const p1 = 73856093, p2 = 19349663, p3 = 83492791
    return ((cx * p1) ^ (cy * p2) ^ (cz * p3)) >>> 0
  }

  _getCellCoords(x, y, z) {
    const cs = this.cellSize
    return [Math.floor(x / cs), Math.floor(y / cs), this.dimensions === 3 ? Math.floor(z / cs) : 0]
  }

  _buildGrid() {
    this.grid.clear()
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i]
      const key = this._hashCell(...this._getCellCoords(p[0], p[1], p[2] || 0))
      if (!this.grid.has(key)) this.grid.set(key, [])
      this.grid.get(key).push(i)
    }
  }

  _getNeighborIndices(idx) {
    const p = this.particles[idx]
    const cx = Math.floor(p[0] / this.cellSize)
    const cy = Math.floor(p[1] / this.cellSize)
    const cz = this.dimensions === 3 ? Math.floor((p[2] || 0) / this.cellSize) : 0
    const neighbors = []
    const range = this.dimensions === 3 ? 1 : 1
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const dzLimit = this.dimensions === 3 ? 1 : 0
        for (let dz = -1; dz <= dzLimit; dz++) {
          const key = this._hashCell(cx + dx, cy + dy, cz + dz)
          const cell = this.grid.get(key)
          if (cell) {
            for (const ni of cell) {
              if (ni !== idx) neighbors.push(ni)
            }
          }
        }
      }
    }
    return neighbors
  }

  // ─── SPH Core ───────────────────────────────────────────────────────────────

  addParticle(x, y, z, vx, vy, vz) {
    if (this.particles.length >= this.maxParticles) return
    this.particles.push([x, y, z ?? 0])
    this.velocities.push([vx ?? 0, vy ?? 0, vz ?? 0])
    this.densities.push(0)
    this.pressures.push(0)
    this.lifetimes.push(this.particleLifetime)
    this.volumes.push(1)
  }

  addParticles(count, x, y, w, h) {
    const spacing = this.particleRadius * 2.2
    for (let i = 0; i < count; i++) {
      const px = x + (i % Math.floor(w / spacing)) * spacing + Math.random() * 0.001
      const py = y + Math.floor(i / Math.floor(w / spacing)) * spacing + Math.random() * 0.001
      if (px < this.bounds.xMax && py < this.bounds.yMax && this.particles.length < this.maxParticles) {
        this.addParticle(px, py, 0, 0, 0, 0)
      }
    }
  }

  removeParticle(idx) {
    const last = this.particles.length - 1
    this.particles[idx] = this.particles[last]
    this.velocities[idx] = this.velocities[last]
    this.densities[idx] = this.densities[last]
    this.pressures[idx] = this.pressures[last]
    this.lifetimes[idx] = this.lifetimes[last]
    this.volumes[idx] = this.volumes[last]
    this.particles.pop()
    this.velocities.pop()
    this.densities.pop()
    this.pressures.pop()
    this.lifetimes.pop()
    this.volumes.pop()
  }

  _computeDensityAndPressure() {
    const h = this.kernelRadius
    for (let i = 0; i < this.particles.length; i++) {
      let rho = 0
      const neighbors = this._getNeighborIndices(i)
      for (const j of neighbors) {
        const dx = this.particles[i][0] - this.particles[j][0]
        const dy = this.particles[i][1] - this.particles[j][1]
        const dz = (this.dimensions === 3 ? this.particles[i][2] - this.particles[j][2] : 0)
        const r = Math.sqrt(dx * dx + dy * dy + dz * dz)
        rho += this.particleMass * this._poly6(r, h)
      }
      rho += this._poly6(0, h) * this.particleMass
      this.densities[i] = Math.max(rho, 0.001)
      this.pressures[i] = this.gasConstant * (this.densities[i] - this.restDensity)
    }
  }

  _computeForces() {
    const h = this.kernelRadius
    const forces = new Array(this.particles.length)
    for (let i = 0; i < this.particles.length; i++) {
      forces[i] = [0, 0, 0]
    }

    for (let i = 0; i < this.particles.length; i++) {
      const neighbors = this._getNeighborIndices(i)
      const pi = this.pressures[i]
      const rhoi = this.densities[i]

      for (const j of neighbors) {
        const dx = this.particles[i][0] - this.particles[j][0]
        const dy = this.particles[i][1] - this.particles[j][1]
        const dz = (this.dimensions === 3 ? this.particles[i][2] - this.particles[j][2] : 0)
        const r = Math.sqrt(dx * dx + dy * dy + dz * dz)
        if (r >= h || r < 1e-12) continue

        const rhoj = this.densities[j]

        const pGrad = this._spikyGrad(r, h)
        const pForce = (pi / (rhoi * rhoi) + this.pressures[j] / (rhoj * rhoj)) * pGrad
        const invR = 1 / r
        forces[i][0] -= this.particleMass * pForce * dx * invR
        forces[i][1] -= this.particleMass * pForce * dy * invR
        if (this.dimensions === 3) forces[i][2] -= this.particleMass * pForce * dz * invR

        const viscLapl = this._viscosityLaplacian(r, h)
        const viscTerm = this.viscosity * this.particleMass * viscLapl / (rhoj + rhoi) * 0.5
        forces[i][0] += viscTerm * (this.velocities[j][0] - this.velocities[i][0])
        forces[i][1] += viscTerm * (this.velocities[j][1] - this.velocities[i][1])
        if (this.dimensions === 3) forces[i][2] += viscTerm * (this.velocities[j][2] - this.velocities[i][2])
      }
    }

    for (let i = 0; i < this.particles.length; i++) {
      forces[i][1] -= this.gravity * this.densities[i]
    }

    this._addSurfaceTension(forces)
    this._forces = forces
  }

  _addSurfaceTension(forces) {
    const h = this.kernelRadius
    const C = this.surfaceTension
    for (let i = 0; i < this.particles.length; i++) {
      const neighbors = this._getNeighborIndices(i)
      let nx = 0, ny = 0, nz = 0
      for (const j of neighbors) {
        const dx = this.particles[i][0] - this.particles[j][0]
        const dy = this.particles[i][1] - this.particles[j][1]
        const dz = (this.dimensions === 3 ? this.particles[i][2] - this.particles[j][2] : 0)
        const r = Math.sqrt(dx * dx + dy * dy + dz * dz)
        if (r >= h || r < 1e-12) continue
        const grad = this._poly6Grad(r, h)
        const invR = 1 / r
        nx += grad * dx * invR
        ny += grad * dy * invR
        if (this.dimensions === 3) nz += grad * dz * invR
      }
      const nmag = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1
      const stMag = C * nmag
      forces[i][0] -= stMag * (nx / nmag)
      forces[i][1] -= stMag * (ny / nmag)
      if (this.dimensions === 3) forces[i][2] -= stMag * (nz / nmag)
    }
  }

  _integrateSPH(dt) {
    for (let i = 0; i < this.particles.length; i++) {
      const invRho = 1 / this.densities[i]
      this.velocities[i][0] += this._forces[i][0] * invRho * dt
      this.velocities[i][1] += this._forces[i][1] * invRho * dt
      if (this.dimensions === 3) this.velocities[i][2] += this._forces[i][2] * invRho * dt
      this.particles[i][0] += this.velocities[i][0] * dt
      this.particles[i][1] += this.velocities[i][1] * dt
      if (this.dimensions === 3) this.particles[i][2] += this.velocities[i][2] * dt
    }
  }

  _enforceBoundaries() {
    const b = this.bounds
    const r = this.particleRadius
    for (let i = 0; i < this.particles.length; i++) {
      if (this.particles[i][0] - r < b.xMin) {
        this.particles[i][0] = b.xMin + r
        this.velocities[i][0] *= -0.3
      }
      if (this.particles[i][0] + r > b.xMax) {
        this.particles[i][0] = b.xMax - r
        this.velocities[i][0] *= -0.3
      }
      if (this.particles[i][1] - r < b.yMin) {
        this.particles[i][1] = b.yMin + r
        this.velocities[i][1] *= -0.3
      }
      if (this.particles[i][1] + r > b.yMax) {
        this.particles[i][1] = b.yMax - r
        this.velocities[i][1] *= -0.3
      }
      if (this.dimensions === 3) {
        if (this.particles[i][2] - r < b.zMin) {
          this.particles[i][2] = b.zMin + r
          this.velocities[i][2] *= -0.3
        }
        if (this.particles[i][2] + r > b.zMax) {
          this.particles[i][2] = b.zMax - r
          this.velocities[i][2] *= -0.3
        }
      }
    }
  }

  _updateLifetimes(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      this.lifetimes[i] -= dt
      if (this.lifetimes[i] <= 0) {
        this.removeParticle(i)
      }
    }
  }

  _respawnParticles(dt) {
    if (this.respawnRate <= 0) return
    const count = Math.floor(this.respawnRate * dt)
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= this.maxParticles) break
      const x = this.bounds.xMin + Math.random() * (this.bounds.xMax - this.bounds.xMin) * 0.3
      const y = this.bounds.yMin + Math.random() * (this.bounds.yMax - this.bounds.yMin) * 0.5
      this.addParticle(x, y, 0, 0, 0, 0)
    }
  }

  // ─── FLIP Grid ──────────────────────────────────────────────────────────────

  _initFLIPGrid() {
    this.fg = {
      nx: 0, ny: 0, nz: 0,
      u: null, v: null, w: null,
      p: null, div: null,
      cellSize: this.particleRadius * 2,
      solid: null
    }
    this._resizeFLIPGrid()
  }

  _resizeFLIPGrid() {
    const b = this.bounds
    const cs = this.fg.cellSize
    this.fg.nx = Math.ceil((b.xMax - b.xMin) / cs) + 2
    this.fg.ny = Math.ceil((b.yMax - b.yMin) / cs) + 2
    this.fg.nz = this.dimensions === 3 ? Math.ceil((b.zMax - b.zMin) / cs) + 2 : 1
    const nxy = this.fg.nx * this.fg.ny
    this.fg.u = new Float64Array((this.fg.nx + 1) * this.fg.ny * this.fg.nz)
    this.fg.v = new Float64Array(this.fg.nx * (this.fg.ny + 1) * this.fg.nz)
    this.fg.w = this.dimensions === 3 ? new Float64Array(this.fg.nx * this.fg.ny * (this.fg.nz + 1)) : null
    this.fg.p = new Float64Array(nxy * this.fg.nz)
    this.fg.div = new Float64Array(nxy * this.fg.nz)
    this.fg.solid = new Uint8Array(nxy * this.fg.nz)
  }

  _gridIdx(i, j, k) {
    return i + j * this.fg.nx + k * this.fg.nx * this.fg.ny
  }

  _sampleU(x, y, z) {
    const cs = this.fg.cellSize
    const gx = (x - this.bounds.xMin) / cs, gy = (y - this.bounds.yMin) / cs, gz = this.dimensions === 3 ? (z - this.bounds.zMin) / cs : 0
    const i = Math.floor(gx), j = Math.floor(gy), k = Math.floor(gz)
    const fx = gx - i, fy = gy - j, fz = gz - k
    const nx = this.fg.nx
    const i0 = Math.max(0, Math.min(nx, i - 1)), i1 = Math.max(0, Math.min(nx, i))
    const j0 = Math.max(0, Math.min(this.fg.ny - 1, j)), j1 = Math.max(0, Math.min(this.fg.ny - 1, j + 1))
    const k0 = Math.max(0, Math.min(this.fg.nz - 1, k)), k1 = Math.max(0, Math.min(this.fg.nz - 1, k + 1))
    const v00 = this.fg.u[i0 + j0 * nx] * (1 - fx) + this.fg.u[i1 + j0 * nx] * fx
    const v01 = this.fg.u[i0 + j1 * nx] * (1 - fx) + this.fg.u[i1 + j1 * nx] * fx
    const v0 = v00 * (1 - fy) + v01 * fy
    if (this.dimensions === 3) {
      const v10 = this.fg.u[i0 + j0 * nx + k1 * nx * this.fg.ny] * (1 - fx) + this.fg.u[i1 + j0 * nx + k1 * nx * this.fg.ny] * fx
      const v11 = this.fg.u[i0 + j1 * nx + k1 * nx * this.fg.ny] * (1 - fx) + this.fg.u[i1 + j1 * nx + k1 * nx * this.fg.ny] * fx
      const v1 = v10 * (1 - fy) + v11 * fy
      return v0 * (1 - fz) + v1 * fz
    }
    return v0
  }

  _sampleV(x, y, z) {
    const cs = this.fg.cellSize
    const gx = (x - this.bounds.xMin) / cs, gy = (y - this.bounds.yMin) / cs, gz = this.dimensions === 3 ? (z - this.bounds.zMin) / cs : 0
    const i = Math.floor(gx), j = Math.floor(gy), k = Math.floor(gz)
    const fx = gx - i, fy = gy - j, fz = gz - k
    const nx = this.fg.nx
    const i0 = Math.max(0, Math.min(nx - 1, i)), i1 = Math.max(0, Math.min(nx - 1, i + 1))
    const j0 = Math.max(0, Math.min(this.fg.ny, j - 1)), j1 = Math.max(0, Math.min(this.fg.ny, j))
    const k0 = Math.max(0, Math.min(this.fg.nz - 1, k)), k1 = Math.max(0, Math.min(this.fg.nz - 1, k + 1))
    const v00 = this.fg.v[i0 + j0 * nx] * (1 - fx) + this.fg.v[i1 + j0 * nx] * fx
    const v01 = this.fg.v[i0 + j1 * nx] * (1 - fx) + this.fg.v[i1 + j1 * nx] * fx
    const v0 = v00 * (1 - fy) + v01 * fy
    if (this.dimensions === 3) {
      const v10 = this.fg.v[i0 + j0 * nx + k1 * nx * this.fg.ny] * (1 - fx) + this.fg.v[i1 + j0 * nx + k1 * nx * this.fg.ny] * fx
      const v11 = this.fg.v[i0 + j1 * nx + k1 * nx * this.fg.ny] * (1 - fx) + this.fg.v[i1 + j1 * nx + k1 * nx * this.fg.ny] * fx
      const v1 = v10 * (1 - fy) + v11 * fy
      return v0 * (1 - fz) + v1 * fz
    }
    return v0
  }

  _sampleW(x, y, z) {
    if (this.dimensions !== 3 || !this.fg.w) return 0
    const cs = this.fg.cellSize
    const gx = (x - this.bounds.xMin) / cs, gy = (y - this.bounds.yMin) / cs, gz = (z - this.bounds.zMin) / cs
    const i = Math.floor(gx), j = Math.floor(gy), k = Math.floor(gz)
    const fx = gx - i, fy = gy - j, fz = gz - k
    const nx = this.fg.nx, ny = this.fg.ny
    const i0 = Math.max(0, Math.min(nx - 1, i)), i1 = Math.max(0, Math.min(nx - 1, i + 1))
    const j0 = Math.max(0, Math.min(ny - 1, j)), j1 = Math.max(0, Math.min(ny - 1, j + 1))
    const k0 = Math.max(0, Math.min(this.fg.nz, k - 1)), k1 = Math.max(0, Math.min(this.fg.nz, k))
    const v00 = this.fg.w[i0 + j0 * nx + k0 * nx * ny] * (1 - fx) + this.fg.w[i1 + j0 * nx + k0 * nx * ny] * fx
    const v01 = this.fg.w[i0 + j1 * nx + k0 * nx * ny] * (1 - fx) + this.fg.w[i1 + j1 * nx + k0 * nx * ny] * fx
    const v0 = v00 * (1 - fy) + v01 * fy
    const v10 = this.fg.w[i0 + j0 * nx + k1 * nx * ny] * (1 - fx) + this.fg.w[i1 + j0 * nx + k1 * nx * ny] * fx
    const v11 = this.fg.w[i0 + j1 * nx + k1 * nx * ny] * (1 - fx) + this.fg.w[i1 + j1 * nx + k1 * nx * ny] * fx
    const v1 = v10 * (1 - fy) + v11 * fy
    return v0 * (1 - fz) + v1 * fz
  }

  _particlesToGrid() {
    const cs = this.fg.cellSize
    const nx = this.fg.nx, ny = this.fg.ny, nz = this.fg.nz
    const uCount = new Float64Array((nx + 1) * ny * nz)
    const vCount = new Float64Array(nx * (ny + 1) * nz)
    let wCount = null
    if (this.dimensions === 3) wCount = new Float64Array(nx * ny * (nz + 1))
    this.fg.u.fill(0)
    this.fg.v.fill(0)
    if (this.fg.w) this.fg.w.fill(0)

    const hx = cs, hy = cs, hz = cs
    for (let i = 0; i < this.particles.length; i++) {
      const px = this.particles[i][0], py = this.particles[i][1], pz = this.particles[i][2] || 0
      const vol = this.volumes[i]

      const gxU = (px - this.bounds.xMin) / hx
      const iu = Math.floor(gxU), fu = gxU - iu
      const gyU = (py - this.bounds.yMin) / hy - 0.5
      const ju = Math.floor(gyU), fuy = gyU - ju

      for (let di = 0; di <= 1; di++) {
        for (let dj = 0; dj <= 1; dj++) {
          const ii = iu + di, jj = ju + dj
          if (ii < 0 || ii > nx || jj < 0 || jj >= ny) continue
          const wx = di === 0 ? 1 - fu : fu
          const wy = dj === 0 ? 1 - fuy : fuy
          const w = wx * wy
          const idx = ii + jj * (nx + 1)
          this.fg.u[idx] += w * this.velocities[i][0] * vol
          uCount[idx] += w
        }
      }

      const gxV = (px - this.bounds.xMin) / hx - 0.5
      const iv = Math.floor(gxV), fvx = gxV - iv
      const gyV = (py - this.bounds.yMin) / hy
      const jv = Math.floor(gyV), fvy = gyV - jv

      for (let di = 0; di <= 1; di++) {
        for (let dj = 0; dj <= 1; dj++) {
          const ii = iv + di, jj = jv + dj
          if (ii < 0 || ii >= nx || jj < 0 || jj > ny) continue
          const wx = di === 0 ? 1 - fvx : fvx
          const wy = dj === 0 ? 1 - fvy : fvy
          const w = wx * wy
          const idx = ii + jj * nx
          this.fg.v[idx] += w * this.velocities[i][1] * vol
          vCount[idx] += w
        }
      }

      if (this.dimensions === 3 && this.fg.w) {
        const gzW = (pz - this.bounds.zMin) / hz
        const kw = Math.floor(gzW), fwz = gzW - kw
        const gxW = (px - this.bounds.xMin) / hx - 0.5
        const iw = Math.floor(gxW), fwx = gxW - iw
        const gyW = (py - this.bounds.yMin) / hy - 0.5
        const jw = Math.floor(gyW), fwy = gyW - jw
        for (let di = 0; di <= 1; di++) {
          for (let dj = 0; dj <= 1; dj++) {
            for (let dk = 0; dk <= 1; dk++) {
              const ii = iw + di, jj = jw + dj, kk = kw + dk
              if (ii < 0 || ii >= nx || jj < 0 || jj >= ny || kk < 0 || kk > nz) continue
              const wx = di === 0 ? 1 - fwx : fwx
              const wy = dj === 0 ? 1 - fwy : fwy
              const wz = dk === 0 ? 1 - fwz : fwz
              const w = wx * wy * wz
              const idx = ii + jj * nx + kk * nx * ny
              this.fg.w[idx] += w * this.velocities[i][2] * vol
              wCount[idx] += w
            }
          }
        }
      }
    }

    for (let i = 0; i < this.fg.u.length; i++) {
      if (uCount[i] > 0) this.fg.u[i] /= uCount[i]
    }
    for (let i = 0; i < this.fg.v.length; i++) {
      if (vCount[i] > 0) this.fg.v[i] /= vCount[i]
    }
    if (wCount) {
      for (let i = 0; i < this.fg.w.length; i++) {
        if (wCount[i] > 0) this.fg.w[i] /= wCount[i]
      }
    }
  }

  _computeDivergence() {
    const cs = this.fg.cellSize
    const nx = this.fg.nx, ny = this.fg.ny, nz = this.fg.nz
    for (let k = 0; k < nz; k++) {
      for (let j = 0; j < ny; j++) {
        for (let i = 0; i < nx; i++) {
          const idx = this._gridIdx(i, j, k)
          const du = (this.fg.u[i + 1 + j * (nx + 1) + k * (nx + 1) * ny] - this.fg.u[i + j * (nx + 1) + k * (nx + 1) * ny]) / cs
          const dv = (this.fg.v[i + (j + 1) * nx + k * nx * ny] - this.fg.v[i + j * nx + k * nx * ny]) / cs
          let dw = 0
          if (this.dimensions === 3 && this.fg.w) {
            dw = (this.fg.w[i + j * nx + (k + 1) * nx * ny] - this.fg.w[i + j * nx + k * nx * ny]) / cs
          }
          this.fg.div[idx] = -(du + dv + dw)
          this.fg.p[idx] = 0
        }
      }
    }
  }

  _solvePressure(iterations = 50, tolerance = 1e-6) {
    const nx = this.fg.nx, ny = this.fg.ny, nz = this.fg.nz
    const cs = this.fg.cellSize
    const invCs2 = 1 / (cs * cs)
    const diag = 2 * (this.dimensions === 3 ? 3 : 2) * invCs2

    for (let iter = 0; iter < iterations; iter++) {
      let maxRes = 0
      for (let k = 0; k < nz; k++) {
        for (let j = 0; j < ny; j++) {
          for (let i = 0; i < nx; i++) {
            const idx = this._gridIdx(i, j, k)
            if (this.fg.solid[idx]) continue

            let sumN = 0
            let stencil = 0
            const uR = this.fg.u[i + 1 + j * (nx + 1) + k * (nx + 1) * ny]
            const uL = this.fg.u[i + j * (nx + 1) + k * (nx + 1) * ny]
            const vT = this.fg.v[i + (j + 1) * nx + k * nx * ny]
            const vB = this.fg.v[i + j * nx + k * nx * ny]

            if (i > 0 && !this.fg.solid[this._gridIdx(i - 1, j, k)]) {
              sumN += this.fg.p[this._gridIdx(i - 1, j, k)]
              stencil++
            }
            if (i < nx - 1 && !this.fg.solid[this._gridIdx(i + 1, j, k)]) {
              sumN += this.fg.p[this._gridIdx(i + 1, j, k)]
              stencil++
            }
            if (j > 0 && !this.fg.solid[this._gridIdx(i, j - 1, k)]) {
              sumN += this.fg.p[this._gridIdx(i, j - 1, k)]
              stencil++
            }
            if (j < ny - 1 && !this.fg.solid[this._gridIdx(i, j + 1, k)]) {
              sumN += this.fg.p[this._gridIdx(i, j + 1, k)]
              stencil++
            }
            if (this.dimensions === 3) {
              if (k > 0 && !this.fg.solid[this._gridIdx(i, j, k - 1)]) {
                sumN += this.fg.p[this._gridIdx(i, j, k - 1)]
                stencil++
              }
              if (k < nz - 1 && !this.fg.solid[this._gridIdx(i, j, k + 1)]) {
                sumN += this.fg.p[this._gridIdx(i, j, k + 1)]
                stencil++
              }
            }

            const res = sumN - stencil * this.fg.p[idx] - this.fg.div[idx]
            maxRes = Math.max(maxRes, Math.abs(res))

            if (stencil > 0) {
              this.fg.p[idx] += 1.5 * res / (stencil * invCs2 * (this.dimensions === 3 ? 3 : 2))
            }
          }
        }
      }
      if (maxRes < tolerance) break
    }
  }

  _projectVelocity() {
    const cs = this.fg.cellSize
    const nx = this.fg.nx, ny = this.fg.ny, nz = this.fg.nz
    for (let k = 0; k < nz; k++) {
      for (let j = 0; j < ny; j++) {
        for (let i = 0; i <= nx; i++) {
          const pL = i > 0 ? this.fg.p[this._gridIdx(i - 1, j, k)] : 0
          const pR = i < nx ? this.fg.p[this._gridIdx(i, j, k)] : 0
          this.fg.u[i + j * (nx + 1) + k * (nx + 1) * ny] -= (pR - pL) / cs
        }
      }
    }
    for (let k = 0; k < nz; k++) {
      for (let j = 0; j <= ny; j++) {
        for (let i = 0; i < nx; i++) {
          const pB = j > 0 ? this.fg.p[this._gridIdx(i, j - 1, k)] : 0
          const pT = j < ny ? this.fg.p[this._gridIdx(i, j, k)] : 0
          this.fg.v[i + j * nx + k * nx * ny] -= (pT - pB) / cs
        }
      }
    }
    if (this.dimensions === 3 && this.fg.w) {
      for (let k = 0; k <= nz; k++) {
        for (let j = 0; j < ny; j++) {
          for (let i = 0; i < nx; i++) {
            const pB = k > 0 ? this.fg.p[this._gridIdx(i, j, k - 1)] : 0
            const pT = k < nz ? this.fg.p[this._gridIdx(i, j, k)] : 0
            this.fg.w[i + j * nx + k * nx * ny] -= (pT - pB) / cs
          }
        }
      }
    }
  }

  _gridToParticles() {
    for (let i = 0; i < this.particles.length; i++) {
      const px = this.particles[i][0], py = this.particles[i][1], pz = this.particles[i][2] || 0
      const oldVx = this.velocities[i][0]
      const oldVy = this.velocities[i][1]
      const oldVz = this.velocities[i][2] || 0

      const newVx = this._sampleU(px, py, pz)
      const newVy = this._sampleV(px, py, pz)
      const newVz = this.dimensions === 3 ? this._sampleW(px, py, pz) : 0

      this.velocities[i][0] = newVx + this.flipRatio * (oldVx - newVx) + this.picRatio * (newVx - oldVx)
      this.velocities[i][1] = newVy + this.flipRatio * (oldVy - newVy) + this.picRatio * (newVy - oldVy)
      if (this.dimensions === 3) {
        this.velocities[i][2] = newVz + this.flipRatio * (oldVz - newVz) + this.picRatio * (newVz - oldVz)
      }
    }
  }

  _applyGravityFLIP(dt) {
    for (let i = 0; i < this.particles.length; i++) {
      this.velocities[i][1] -= this.gravity * dt
    }
  }

  _advectParticlesFLIP(dt) {
    for (let i = 0; i < this.particles.length; i++) {
      this.particles[i][0] += this.velocities[i][0] * dt
      this.particles[i][1] += this.velocities[i][1] * dt
      if (this.dimensions === 3) this.particles[i][2] += this.velocities[i][2] * dt
    }
  }

  _enforceBoundariesFLIP() {
    const b = this.bounds
    const r = this.particleRadius
    for (let i = 0; i < this.particles.length; i++) {
      if (this.particles[i][0] - r < b.xMin) {
        this.particles[i][0] = b.xMin + r
        this.velocities[i][0] *= -0.1
      }
      if (this.particles[i][0] + r > b.xMax) {
        this.particles[i][0] = b.xMax - r
        this.velocities[i][0] *= -0.1
      }
      if (this.particles[i][1] - r < b.yMin) {
        this.particles[i][1] = b.yMin + r
        this.velocities[i][1] *= -0.1
      }
      if (this.particles[i][1] + r > b.yMax) {
        this.particles[i][1] = b.yMax - r
        this.velocities[i][1] *= -0.1
      }
      if (this.dimensions === 3) {
        if (this.particles[i][2] - r < b.zMin) {
          this.particles[i][2] = b.zMin + r
          this.velocities[i][2] *= -0.1
        }
        if (this.particles[i][2] + r > b.zMax) {
          this.particles[i][2] = b.zMax - r
          this.velocities[i][2] *= -0.1
        }
      }
    }
  }

  _checkObstacleCollision(sdfFunc) {
    if (!sdfFunc) return
    const r = this.particleRadius
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i]
      const dist = sdfFunc(p[0], p[1], p[2] || 0)
      if (dist < r) {
        const eps = 0.001
        const nx = sdfFunc(p[0] + eps, p[1], p[2] || 0) - sdfFunc(p[0] - eps, p[1], p[2] || 0)
        const ny = sdfFunc(p[0], p[1] + eps, p[2] || 0) - sdfFunc(p[0], p[1] - eps, p[2] || 0)
        const nz = this.dimensions === 3
          ? sdfFunc(p[0], p[1], (p[2] || 0) + eps) - sdfFunc(p[0], p[1], (p[2] || 0) - eps)
          : 0
        const nlen = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1
        const pen = r - dist
        p[0] += (nx / nlen) * pen
        p[1] += (ny / nlen) * pen
        if (this.dimensions === 3) p[2] += (nz / nlen) * pen
        const vn = (this.velocities[i][0] * nx + this.velocities[i][1] * ny + this.velocities[i][2] * nz) / nlen
        if (vn < 0) {
          this.velocities[i][0] -= (nx / nlen) * vn * 1.2
          this.velocities[i][1] -= (ny / nlen) * vn * 1.2
          if (this.dimensions === 3) this.velocities[i][2] -= (nz / nlen) * vn * 1.2
        }
      }
    }
  }

  _markSolidCells(sdfFunc) {
    const cs = this.fg.cellSize
    const nx = this.fg.nx, ny = this.fg.ny, nz = this.fg.nz
    this.fg.solid.fill(0)
    if (!sdfFunc) return
    for (let k = 0; k < nz; k++) {
      for (let j = 0; j < ny; j++) {
        for (let i = 0; i < nx; i++) {
          const cx = this.bounds.xMin + (i + 0.5) * cs
          const cy = this.bounds.yMin + (j + 0.5) * cs
          const cz = this.dimensions === 3 ? this.bounds.zMin + (k + 0.5) * cs : 0
          if (sdfFunc(cx, cy, cz) < 0) {
            this.fg.solid[this._gridIdx(i, j, k)] = 1
          }
        }
      }
    }
  }

  // ─── Surface Reconstruction (algorithmic outline) ──────────────────────────

  reconstructSurface(resolution = 0.05) {
    if (this.particles.length < 4) return { vertices: [], triangles: [] }

    const pts = this.particles
    const h = this.kernelRadius * 0.8
    const b = this.bounds
    const nx = Math.max(4, Math.ceil((b.xMax - b.xMin) / resolution))
    const ny = Math.max(4, Math.ceil((b.yMax - b.yMin) / resolution))
    const nz = this.dimensions === 3 ? Math.max(4, Math.ceil((b.zMax - b.zMin) / resolution)) : 1

    const densityField = new Float32Array(nx * ny * nz)

    for (let k = 0; k < nz; k++) {
      for (let j = 0; j < ny; j++) {
        for (let i = 0; i < nx; i++) {
          const gx = b.xMin + (i + 0.5) * resolution
          const gy = b.yMin + (j + 0.5) * resolution
          const gz = this.dimensions === 3 ? b.zMin + (k + 0.5) * resolution : 0
          let sum = 0
          for (let pi = 0; pi < pts.length; pi++) {
            const dx = gx - pts[pi][0]
            const dy = gy - pts[pi][1]
            const dz = gz - (pts[pi][2] || 0)
            const r2 = dx * dx + dy * dy + dz * dz
            if (r2 < h * h) {
              sum += this.particleMass * this._poly6(Math.sqrt(r2), h)
            }
          }
          densityField[i + j * nx + k * nx * ny] = sum
        }
      }
    }

    const threshold = this.restDensity * 0.5
    const vertices = []
    const triangles = []
    const vertMap = new Map()

    const edgeKey = (i1, j1, k1, i2, j2, k2) => {
      const a = i1 + j1 * nx + k1 * nx * ny
      const b = i2 + j2 * nx + k2 * nx * ny
      return a < b ? `${a}_${b}` : `${b}_${a}`
    }

    const getEdgeVertex = (i1, j1, k1, i2, j2, k2) => {
      const key = edgeKey(i1, j1, k1, i2, j2, k2)
      if (vertMap.has(key)) return vertMap.get(key)
      const d1 = densityField[i1 + j1 * nx + k1 * nx * ny]
      const d2 = densityField[i2 + j2 * nx + k2 * nx * ny]
      const t = (threshold - d1) / (d2 - d1 + 1e-10)
      const x = (b.xMin + (i1 + 0.5 + t * (i2 - i1)) * resolution)
      const y = (b.yMin + (j1 + 0.5 + t * (j2 - j1)) * resolution)
      const z = this.dimensions === 3
        ? (b.zMin + (k1 + 0.5 + t * (k2 - k1)) * resolution)
        : 0
      const idx = vertices.length / 3
      vertices.push(x, y, z)
      vertMap.set(key, idx)
      return idx
    }

    for (let k = 0; k < nz - 1; k++) {
      for (let j = 0; j < ny - 1; j++) {
        for (let i = 0; i < nx - 1; i++) {
          const corners = [
            densityField[i + j * nx + k * nx * ny],
            densityField[i + 1 + j * nx + k * nx * ny],
            densityField[i + 1 + (j + 1) * nx + k * nx * ny],
            densityField[i + (j + 1) * nx + k * nx * ny],
            densityField[i + j * nx + (k + 1) * nx * ny],
            densityField[i + 1 + j * nx + (k + 1) * nx * ny],
            densityField[i + 1 + (j + 1) * nx + (k + 1) * nx * ny],
            densityField[i + (j + 1) * nx + (k + 1) * nx * ny]
          ]

          let config = 0
          for (let ci = 0; ci < 8; ci++) {
            if (corners[ci] >= threshold) config |= (1 << ci)
          }
          if (config === 0 || config === 255) continue

          const edges = [
            [0, 1], [1, 2], [2, 3], [3, 0],
            [4, 5], [5, 6], [6, 7], [7, 4],
            [0, 4], [1, 5], [2, 6], [3, 7]
          ]

          const verts = new Array(12).fill(-1)
          for (let ei = 0; ei < 12; ei++) {
            const c1 = edges[ei][0], c2 = edges[ei][1]
            const v1c = corners[c1] >= threshold, v2c = corners[c2] >= threshold
            if (v1c !== v2c) {
              const offset = [
                [0,0,0],[1,0,0],[1,1,0],[0,1,0],
                [0,0,1],[1,0,1],[1,1,1],[0,1,1]
              ]
              const o1 = offset[c1], o2 = offset[c2]
              verts[ei] = getEdgeVertex(
                i + o1[0], j + o1[1], k + o1[2],
                i + o2[0], j + o2[1], k + o2[2]
              )
            }
          }

          const triTable = [
            [],[0,8,3],[0,1,9],[1,8,3,9,8,1],[1,2,10],[0,8,3,1,2,10],
            [9,2,10,0,2,9,0,8,2,8,10,2],[2,3,10,3,8,10,8,9,10,9,10,2],
            [3,11,2],[0,11,3,0,9,11,9,10,11,9,11,2],[10,11,1,11,3,1,3,0,1,0,1,11],
            [1,2,10,0,8,3],[9,11,8,11,3,8,9,10,11,10,11,2],
            [8,9,10,8,10,2,8,2,3],[11,1,10,11,0,1,11,3,0],[11,3,10,3,8,10,8,9,10,9,10,11],
            [4,7,8],[4,3,0,4,7,3,7,3,8],[0,1,9,8,4,7],[4,1,9,4,7,1,7,3,1,3,1,7],
            [1,2,10,5,8,4],[3,0,4,3,4,7,3,7,2,2,7,10,10,7,4,10,5,4,5,4,1,1,2,10],
            [9,5,4,0,8,4,0,4,5,0,5,9,0,9,1],[9,5,4,9,4,2,4,7,2,2,7,3,9,2,10],
            [2,10,5,3,11,2,3,8,4,4,8,7],[0,11,3,0,4,11,4,5,11,5,11,2],
            [2,10,5,0,1,9,8,4,7],[4,5,9,4,9,0,4,0,3,3,0,1,3,1,2,3,2,10,3,10,5,3,5,4,3,4,7],
            [11,5,2,11,8,5,8,4,5,8,7,11],[4,5,9,4,9,11,9,2,11,2,11,3],
            [1,10,5,1,5,11,5,4,11,11,4,8,1,11,0],
            [10,5,4,10,4,2,4,7,2,2,7,3,10,2,1],[0,9,4,0,4,8,8,4,5,8,5,10,8,10,2,8,2,3],
            [2,5,10,3,8,4,11,7,4,11,4,3,11,3,2]
          ]

          const triEdges = triTable[config]
          if (!triEdges) continue
          for (let ti = 0; ti + 2 < triEdges.length; ti += 3) {
            const v0 = verts[triEdges[ti]]
            const v1 = verts[triEdges[ti + 1]]
            const v2 = verts[triEdges[ti + 2]]
            if (v0 >= 0 && v1 >= 0 && v2 >= 0) {
              triangles.push(v0, v1, v2)
            }
          }
        }
      }
    }

    return { vertices: new Float32Array(vertices), triangles: new Uint32Array(triangles) }
  }

  // ─── Public API ─────────────────────────────────────────────────────────────

  simulate(dt, method = 'sph', obstacleSDF = null) {
    const t0 = performance.now()
    this.dt = dt
    this.simTime += dt

    if (method === 'flip') {
      this._simulateFLIP(dt, obstacleSDF)
    } else {
      this._simulateSPH(dt)
    }

    this.performanceStats.totalSimTime = performance.now() - t0
    this.performanceStats.particleCount = this.particles.length
  }

  _simulateSPH(dt) {
    const substepDt = dt / this.substeps
    for (let s = 0; s < this.substeps; s++) {
      const tSub = performance.now()
      this._buildGrid()
      this._computeDensityAndPressure()
      this._computeForces()
      this._integrateSPH(substepDt)
      this._enforceBoundaries()
      this._updateLifetimes(substepDt)
      this._respawnParticles(substepDt)
      this.performanceStats.substepTime += performance.now() - tSub
    }
  }

  _simulateFLIP(dt, obstacleSDF) {
    const substepDt = dt / this.substeps
    this._resizeFLIPGrid()
    if (obstacleSDF) this._markSolidCells(obstacleSDF)
    for (let s = 0; s < this.substeps; s++) {
      const tSub = performance.now()
      this._particlesToGrid()
      this._computeDivergence()
      this._solvePressure(50)
      this._projectVelocity()
      this._gridToParticles()
      this._applyGravityFLIP(substepDt)
      this._advectParticlesFLIP(substepDt)
      this._enforceBoundariesFLIP()
      this._checkObstacleCollision(obstacleSDF)
      this._updateLifetimes(substepDt)
      this._respawnParticles(substepDt)
      this.performanceStats.substepTime += performance.now() - tSub
    }
  }

  getParticles() {
    return {
      positions: this.particles,
      velocities: this.velocities,
      densities: this.densities,
      pressures: this.pressures,
      lifetimes: this.lifetimes
    }
  }

  getGridVelocities() {
    return {
      u: this.fg.u,
      v: this.fg.v,
      w: this.fg.w,
      nx: this.fg.nx,
      ny: this.fg.ny,
      nz: this.fg.nz,
      cellSize: this.fg.cellSize,
      pressure: this.fg.p,
      solid: this.fg.solid
    }
  }

  getPerformanceStats() {
    return { ...this.performanceStats }
  }

  reset() {
    this.particles = []
    this.velocities = []
    this.densities = []
    this.pressures = []
    this.lifetimes = []
    this.volumes = []
    this._initGrid()
    this._initFLIPGrid()
    this.simTime = 0
    this.performanceStats = { particleCount: 0, substepTime: 0, totalSimTime: 0 }
  }

  setBounds(bounds) {
    this.bounds = bounds
    this._resizeFLIPGrid()
  }

  setGravity(g) {
    this.gravity = g
  }

  setViscosity(v) {
    this.viscosity = v
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { VENGIANCE_Fluid }
}
export { VENGIANCE_Fluid }
