import { VENGIANCE_Cloth } from '../physics/cloth.js'
import { VENGIANCE_Fluid } from '../physics/fluid.js'
import { PhysicsWorld } from '../physics/rigid.js'
import { Vec3 } from './math.js'
import { solveClothCPP, solveFluidCPP, solveRigidCPP, isNativeAvailable } from './physics-native.ts'

let _perfLogs: { label: string; nativeMs: number; jsMs: number; speedup: number }[] = []
let _perfEnabled = true

export function setPhysicsPerfLogging(enabled: boolean) {
  _perfEnabled = enabled
}

export function getPhysicsPerfLogs() {
  return _perfLogs
}

export function clearPhysicsPerfLogs() {
  _perfLogs = []
}

function _logPerf(label: string, nativeMs: number, jsMs: number) {
  const speedup = jsMs > 0 ? jsMs / nativeMs : 0
  _perfLogs.push({ label, nativeMs, jsMs, speedup })
  if (_perfEnabled) {
    console.log(`[Physics] ${label}: WASM=${nativeMs.toFixed(3)}ms JS=${jsMs.toFixed(3)}ms speedup=${speedup.toFixed(1)}x`)
  }
}

export class PhysicsSolver {
  _nativeTried = false
  _nativeWorks = false

  constructor() {
    this._checkNative()
  }

  async _checkNative() {
    this._nativeWorks = isNativeAvailable()
    this._nativeTried = true
  }

  async solveCloth(
    particles: { x: number; y: number; z: number }[],
    constraints: { i1: number; i2: number; restLen: number; stiffness: number }[],
    options: { width?: number; height?: number; spacing?: number; dt?: number } = {},
  ): Promise<{ x: number; y: number; z: number }[]> {
    const width = options.width || 10
    const height = options.height || 10
    const spacing = options.spacing || 1
    const dt = options.dt || 1 / 60

    const particlesFlat = new Float32Array(particles.length * 3)
    for (let i = 0; i < particles.length; i++) {
      particlesFlat[i * 3] = particles[i].x
      particlesFlat[i * 3 + 1] = particles[i].y
      particlesFlat[i * 3 + 2] = particles[i].z
    }

    let nativeResult: Float32Array | null = null
    let nativeTime = 0
    let jsTime = 0

    if (this._nativeWorks) {
      const t0 = performance.now()
      try {
        nativeResult = await solveClothCPP(particlesFlat, constraints, width, height, spacing, dt)
        nativeTime = performance.now() - t0
      } catch {
        this._nativeWorks = false
      }
    }

    const jsResult: { x: number; y: number; z: number }[] = []
    const t1 = performance.now()
    {
      const cloth = new VENGIANCE_Cloth({ gravity: new Vec3(0, -9.81, 0) })
      cloth.createFromGrid(width, height, spacing, spacing)
      cloth.setUniformMass(1)
      cloth.simulate(dt)
      for (const p of cloth.particles) {
        jsResult.push({ x: p.position.x, y: p.position.y, z: p.position.z })
      }
    }
    jsTime = performance.now() - t1

    _logPerf('solveCloth', nativeTime, jsTime)

    if (nativeResult) {
      const out: { x: number; y: number; z: number }[] = []
      for (let i = 0; i < nativeResult.length / 3; i++) {
        out.push({ x: nativeResult[i * 3], y: nativeResult[i * 3 + 1], z: nativeResult[i * 3 + 2] })
      }
      return out
    }

    return jsResult
  }

  async solveFluid(
    particles: { x: number; y: number; z: number }[],
    grid: { radius?: number } = {},
    dt: number = 1 / 60,
  ): Promise<{ x: number; y: number; z: number }[]> {
    const radius = grid.radius || 0.12

    let nativeResult: { x: number; y: number; z: number }[] | null = null
    let nativeTime = 0
    let jsTime = 0

    if (this._nativeWorks) {
      const t0 = performance.now()
      try {
        nativeResult = await solveFluidCPP(particles, radius, dt)
        nativeTime = performance.now() - t0
      } catch {
        this._nativeWorks = false
      }
    }

    const jsResult: { x: number; y: number; z: number }[] = []
    const t1 = performance.now()
    {
      const fluid = new VENGIANCE_Fluid({
        particleRadius: radius / 4,
        restDensity: 1000,
        dimensions: 3,
      })
      for (const p of particles) {
        fluid.addParticle(p.x, p.y, p.z, 0, 0, 0)
      }
      fluid.simulate(dt, 'sph')
      for (let i = 0; i < fluid.particles.length; i++) {
        const fp = fluid.particles[i]
        jsResult.push({ x: fp[0], y: fp[1], z: fp[2] || 0 })
      }
    }
    jsTime = performance.now() - t1

    _logPerf('solveFluid', nativeTime, jsTime)

    if (nativeResult) return nativeResult
    return jsResult
  }

  async solveRigid(
    bodies: { radius: number; mass: number }[],
    collisions: any[] = [],
    dt: number = 1 / 60,
  ): Promise<Float32Array> {
    let nativeResult: Float32Array | null = null
    let nativeTime = 0
    let jsTime = 0

    if (this._nativeWorks) {
      const t0 = performance.now()
      try {
        nativeResult = await solveRigidCPP(bodies, dt)
        nativeTime = performance.now() - t0
      } catch {
        this._nativeWorks = false
      }
    }

    const t1 = performance.now()
    {
      const world = new PhysicsWorld()
      for (const b of bodies) {
        world.addSphere(b.radius, { mass: b.mass })
      }
      world.step(dt)
    }
    jsTime = performance.now() - t1

    _logPerf('solveRigid', nativeTime, jsTime)

    if (nativeResult) return nativeResult
    return new Float32Array()
  }
}

let _defaultSolver: PhysicsSolver | null = null

export function getPhysicsSolver(): PhysicsSolver {
  if (!_defaultSolver) {
    _defaultSolver = new PhysicsSolver()
  }
  return _defaultSolver
}
