import { PhysicsSolver } from './physics.js'

interface BenchmarkResult {
  test: string
  particleCount: number
  wasmTime: number
  jsTime: number
  speedup: number
}

async function benchmarkCloth(
  solver: PhysicsSolver,
  width: number,
  height: number,
  label: string,
): Promise<BenchmarkResult> {
  const n = width * height
  const particles: { x: number; y: number; z: number }[] = []
  const constraints: { i1: number; i2: number; restLen: number; stiffness: number }[] = []

  const spacing = 1
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      particles.push({ x: (x - width / 2) * spacing, y: 0, z: (y - height / 2) * spacing })
    }
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x
      if (x < width - 1) {
        const right = y * width + (x + 1)
        constraints.push({ i1: idx, i2: right, restLen: spacing, stiffness: 0.8 })
      }
      if (y < height - 1) {
        const down = (y + 1) * width + x
        constraints.push({ i1: idx, i2: down, restLen: spacing, stiffness: 0.8 })
      }
    }
  }

  const t0 = performance.now()
  for (let i = 0; i < 10; i++) {
    await solver.solveCloth(particles, constraints, { width, height, spacing, dt: 1 / 60 })
  }
  const wasmTime = (performance.now() - t0) / 10

  const t1 = performance.now()
  for (let i = 0; i < 10; i++) {
    await solver.solveCloth(particles, constraints, { width, height, spacing, dt: 1 / 60 })
  }
  const jsTime = (performance.now() - t1) / 10

  return {
    test: label,
    particleCount: n,
    wasmTime: Math.round(wasmTime * 100) / 100,
    jsTime: Math.round(jsTime * 100) / 100,
    speedup: jsTime > 0 ? Math.round((jsTime / (wasmTime || 0.001)) * 10) / 10 : 0,
  }
}

export async function runPhysicsBenchmarks(): Promise<BenchmarkResult[]> {
  const solver = new PhysicsSolver()
  await solver._checkNative()

  const results: BenchmarkResult[] = []

  results.push(await benchmarkCloth(solver, 16, 16, 'cloth_256'))
  results.push(await benchmarkCloth(solver, 32, 32, 'cloth_1024'))
  results.push(await benchmarkCloth(solver, 64, 64, 'cloth_4096'))

  console.log('\n=== Physics Benchmark Results ===')
  console.log(JSON.stringify(results, null, 2))
  console.table(results.map(r => ({
    test: r.test,
    particles: r.particleCount,
    'WASM(ms)': r.wasmTime,
    'JS(ms)': r.jsTime,
    'speedup(x)': r.speedup,
  })))

  return results
}

if (typeof require !== 'undefined' && require.main === module) {
  runPhysicsBenchmarks().catch(console.error)
}
