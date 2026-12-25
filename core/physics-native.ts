import { NativePhysics } from '../native/index.js'

let nativePhysics: NativePhysics | null = null
let initAttempted = false

async function getNativePhysics(): Promise<NativePhysics | null> {
  if (initAttempted) return nativePhysics
  initAttempted = true
  try {
    const np = new NativePhysics()
    await np.init()
    if (np.isAnyAvailable()) {
      nativePhysics = np
      console.log('[PhysicsNative] WASM native physics loaded')
    } else {
      console.warn('[PhysicsNative] No WASM modules available, using JS fallback')
    }
  } catch (err) {
    console.warn('[PhysicsNative] Failed to init native physics:', err)
  }
  return nativePhysics
}

export async function solveClothCPP(
  particles: Float32Array,
  constraints: { i1: number; i2: number; restLen: number; stiffness: number }[],
  width: number,
  height: number,
  spacing: number,
  dt: number,
): Promise<Float32Array> {
  const np = await getNativePhysics()
  if (!np || !np.isAvailable('cloth')) return Promise.reject(new Error('WASM not available'))

  const handle = np.clothCreate(width, height, spacing)
  if (!handle) return Promise.reject(new Error('Failed to create cloth solver'))

  np.clothSimulate(handle, dt)

  const result = new Float32Array(width * height * 3)
  const nativeParticles = np.clothGetParticles(handle)
  if (nativeParticles) {
    for (let i = 0; i < nativeParticles.length; i++) {
      result[i * 3] = nativeParticles[i].x
      result[i * 3 + 1] = nativeParticles[i].y
      result[i * 3 + 2] = nativeParticles[i].z
    }
  }

  np.clothDestroy(handle)
  return result
}

export async function solveFluidCPP(
  particles: { x: number; y: number; z: number }[],
  radius: number,
  dt: number,
): Promise<{ x: number; y: number; z: number }[]> {
  const np = await getNativePhysics()
  if (!np || !np.isAvailable('fluid')) return Promise.reject(new Error('WASM not available'))

  const handle = np.fluidCreate(radius)
  if (!handle) return Promise.reject(new Error('Failed to create fluid solver'))

  if (particles.length > 0) {
    np.fluidEmit(handle, particles[0].x, particles[0].y, particles[0].z, particles.length)
  }

  np.fluidSimulate(handle, dt)

  const result = np.fluidGetParticles(handle) || []
  np.fluidDestroy(handle)
  return result
}

export async function solveRigidCPP(
  bodies: { radius: number; mass: number }[],
  dt: number,
): Promise<Float32Array> {
  const np = await getNativePhysics()
  if (!np || !np.isAvailable('rigid')) return Promise.reject(new Error('WASM not available'))

  const handle = np.rigidCreate()
  if (!handle) return Promise.reject(new Error('Failed to create rigid solver'))

  const bodyIndices: number[] = []
  for (const b of bodies) {
    bodyIndices.push(np.rigidAddSphere(handle, b.radius, b.mass))
  }

  np.rigidSimulate(handle, dt)

  const count = bodyIndices.length
  const result = new Float32Array(count * 7)
  for (let i = 0; i < count; i++) {
    const x = handle.mod._rigid_get_x(handle.ptr, bodyIndices[i]) as number
    const y = handle.mod._rigid_get_y(handle.ptr, bodyIndices[i]) as number
    const z = handle.mod._rigid_get_z(handle.ptr, bodyIndices[i]) as number
    result[i * 7] = x
    result[i * 7 + 1] = y
    result[i * 7 + 2] = z
  }

  np.rigidDestroy(handle)
  return result
}

export function isNativeAvailable(): boolean {
  return nativePhysics !== null && nativePhysics.isAnyAvailable()
}
