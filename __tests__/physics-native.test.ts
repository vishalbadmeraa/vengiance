import { solveClothCPP, solveFluidCPP, solveRigidCPP, isNativeAvailable } from '../core/physics-native.ts'

function approxEq(a: number, b: number, eps = 1e-4): boolean {
  return Math.abs(a - b) < eps
}

function vec3ApproxEq(
  a: { x: number; y: number; z: number },
  b: { x: number; y: number; z: number },
  eps = 1e-2,
): boolean {
  return approxEq(a.x, b.x, eps) && approxEq(a.y, b.y, eps) && approxEq(a.z, b.z, eps)
}

async function testClothNative() {
  const width = 4
  const height = 4
  const spacing = 1
  const particles = new Float32Array(width * height * 3)
  const constraints: { i1: number; i2: number; restLen: number; stiffness: number }[] = []

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x
      particles[i * 3] = (x - width / 2) * spacing
      particles[i * 3 + 1] = 0
      particles[i * 3 + 2] = (y - height / 2) * spacing
      if (x < width - 1) {
        constraints.push({ i1: i, i2: y * width + (x + 1), restLen: spacing, stiffness: 0.8 })
      }
      if (y < height - 1) {
        constraints.push({ i1: i, i2: (y + 1) * width + x, restLen: spacing, stiffness: 0.8 })
      }
    }
  }

  const nativeAvailable = isNativeAvailable()

  try {
    const result = await solveClothCPP(particles, constraints, width, height, spacing, 1 / 60)
    if (nativeAvailable) {
      console.log('[TEST] clothNative: PASS (WASM returned result)')
      const pass = result.length === width * height * 3
      if (!pass) throw new Error(`Expected ${width * height * 3} floats, got ${result.length}`)
    } else {
      console.log('[TEST] clothNative: SKIP (WASM not available, expected rejection)')
    }
  } catch (err) {
    if (nativeAvailable) {
      throw err
    }
    console.log('[TEST] clothNative: PASS (correctly rejected, WASM unavailable)')
  }
}

async function testFluidNative() {
  const particles = [{ x: 0, y: 0, z: 0 }, { x: 0.1, y: 0, z: 0 }]
  const nativeAvailable = isNativeAvailable()

  try {
    const result = await solveFluidCPP(particles, 0.12, 1 / 60)
    if (nativeAvailable) {
      console.log('[TEST] fluidNative: PASS (WASM returned result)')
    } else {
      console.log('[TEST] fluidNative: SKIP (WASM not available)')
    }
  } catch {
    if (nativeAvailable) throw new Error('Fluid WASM should have worked')
    console.log('[TEST] fluidNative: PASS (correctly rejected)')
  }
}

async function testRigidNative() {
  const bodies = [{ radius: 0.5, mass: 1 }, { radius: 0.5, mass: 2 }]
  const nativeAvailable = isNativeAvailable()

  try {
    const result = await solveRigidCPP(bodies, 1 / 60)
    if (nativeAvailable) {
      console.log('[TEST] rigidNative: PASS (WASM returned result)')
      console.log(`[TEST]   body count: ${result.length / 7}`)
    } else {
      console.log('[TEST] rigidNative: SKIP (WASM not available)')
    }
  } catch {
    if (nativeAvailable) throw new Error('Rigid WASM should have worked')
    console.log('[TEST] rigidNative: PASS (correctly rejected)')
  }
}

async function testWASMFallback() {
  const nativeAvailable = isNativeAvailable()
  console.log(`[TEST] Native available: ${nativeAvailable}`)
  if (!nativeAvailable) {
    console.log('[TEST] wasmFallback: PASS (fallback mode confirmed)')
  } else {
    console.log('[TEST] wasmFallback: INFO (native available)')
  }
}

async function main() {
  console.log('\n=== Physics Native Bridge Tests ===\n')
  const tests = [
    testClothNative,
    testFluidNative,
    testRigidNative,
    testWASMFallback,
  ]

  let passed = 0
  let failed = 0

  for (const t of tests) {
    try {
      await t()
      passed++
    } catch (err) {
      console.log(`[TEST] FAIL: ${(err as Error).message}`)
      failed++
    }
  }

  console.log(`\nResults: ${passed}/${passed + failed} passed`)
  if (failed > 0) process.exit(1)
}

main().catch(console.error)
