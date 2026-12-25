import { runMatrixMultiply, runBatchMatrixMultiply, runLinearSolve } from '../../lib/webgpu/integration.ts'

async function detectBackend(): Promise<'webgpu' | 'cuda' | 'cpu'> {
  if (typeof navigator !== 'undefined' && 'gpu' in navigator) {
    try {
      const adapter = await (navigator.gpu as any).requestAdapter()
      if (adapter) return 'webgpu'
    } catch {}
  }
  if (typeof process !== 'undefined') {
    try {
      const { execSync } = await import('child_process')
      execSync('nvidia-smi', { stdio: 'ignore' })
      return 'cuda'
    } catch {}
  }
  return 'cpu'
}

function matMulCPU(A: Float32Array, B: Float32Array, M: number, N: number, K: number): Float32Array {
  const C = new Float32Array(M * N)
  for (let i = 0; i < M; i++) {
    for (let j = 0; j < N; j++) {
      let sum = 0
      for (let t = 0; t < K; t++) {
        sum += A[i * K + t] * B[t * N + j]
      }
      C[i * N + j] = sum
    }
  }
  return C
}

function matInvCPU(M: Float32Array, n: number): Float32Array {
  const a = new Float64Array(M)
  const inv = new Float64Array(n * n)
  for (let i = 0; i < n; i++) {
    inv[i * n + i] = 1
  }
  for (let col = 0; col < n; col++) {
    let pivot = col
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(a[row * n + col]) > Math.abs(a[pivot * n + col])) pivot = row
    }
    if (Math.abs(a[pivot * n + col]) < 1e-30) return new Float32Array()
    if (pivot !== col) {
      for (let j = 0; j < n; j++) {
        let t = a[col * n + j]; a[col * n + j] = a[pivot * n + j]; a[pivot * n + j] = t
        t = inv[col * n + j]; inv[col * n + j] = inv[pivot * n + j]; inv[pivot * n + j] = t
      }
    }
    const pivVal = a[col * n + col]
    for (let j = 0; j < n; j++) {
      a[col * n + j] /= pivVal
      inv[col * n + j] /= pivVal
    }
    for (let row = 0; row < n; row++) {
      if (row === col) continue
      const factor = a[row * n + col]
      for (let j = 0; j < n; j++) {
        a[row * n + j] -= factor * a[col * n + j]
        inv[row * n + j] -= factor * inv[col * n + j]
      }
    }
  }
  return new Float32Array(inv)
}

function solveLinearCPU(Ab: Float32Array, n: number): Float32Array {
  const a = new Float64Array(Ab)
  for (let col = 0; col < n; col++) {
    let pivot = col
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(a[row * (n + 1) + col]) > Math.abs(a[pivot * (n + 1) + col])) pivot = row
    }
    if (Math.abs(a[pivot * (n + 1) + col]) < 1e-30) return new Float32Array()
    if (pivot !== col) {
      for (let j = 0; j <= n; j++) {
        const t = a[col * (n + 1) + j]
        a[col * (n + 1) + j] = a[pivot * (n + 1) + j]
        a[pivot * (n + 1) + j] = t
      }
    }
    const pivVal = a[col * (n + 1) + col]
    for (let j = 0; j <= n; j++) a[col * (n + 1) + j] /= pivVal
    for (let row = 0; row < n; row++) {
      if (row === col) continue
      const factor = a[row * (n + 1) + col]
      for (let j = 0; j <= n; j++) a[row * (n + 1) + j] -= factor * a[col * (n + 1) + j]
    }
  }
  const x = new Float32Array(n)
  for (let i = 0; i < n; i++) x[i] = a[i * (n + 1) + n]
  return x
}

let _backend: Awaited<ReturnType<typeof detectBackend>> | null = null
let _backendPromise: Promise<typeof _backend> | null = null

async function getBackend() {
  if (!_backendPromise) {
    _backendPromise = detectBackend().then(b => { _backend = b; return b })
  }
  return _backendPromise
}

export async function matMulGPU(
  A: Float32Array,
  B: Float32Array,
  M: number,
  N: number,
  K: number,
): Promise<Float32Array> {
  const backend = await getBackend()

  if (backend === 'webgpu') {
    try {
      return await runMatrixMultiply(A, B, M, N, K)
    } catch {}
  }

  if (backend === 'cuda') {
    try {
      const { execSync } = await import('child_process')
      const input = JSON.stringify({ A: Array.from(A), B: Array.from(B), M, N, K })
      const base64 = Buffer.from(input).toString('base64')
      const out = execSync(`node -e "
        const { spawnSync } = require('child_process');
        const input = JSON.parse(Buffer.from('${base64}', 'base64').toString());
        const result = spawnSync('cuda-gpu-kernels/bin/matrix_ops', 
          [JSON.stringify(input)], { stdio: ['pipe', 'pipe', 'pipe'] });
        console.log(result.stdout.toString());
      "`, { timeout: 10000, encoding: 'utf-8' })
      const parsed = JSON.parse(out.stdout || '{}')
      if (parsed.C) return new Float32Array(parsed.C)
    } catch {}
  }

  return matMulCPU(A, B, M, N, K)
}

export async function matInvGPU(M: Float32Array, n: number): Promise<Float32Array> {
  const backend = await getBackend()

  if (backend === 'webgpu') {
    try {
      return await runLinearSolve(M, new Float32Array(n), n)
    } catch {}
  }

  return matInvCPU(M, n)
}

export async function solveLinearGPU(Ab: Float32Array, n: number): Promise<Float32Array> {
  const backend = await getBackend()

  if (backend === 'webgpu') {
    try {
      const A = new Float32Array(Ab)
      const bPart = new Float32Array(n)
      for (let i = 0; i < n; i++) bPart[i] = Ab[i * (n + 1) + n]
      return await runLinearSolve(A, bPart, n)
    } catch {}
  }

  return solveLinearCPU(Ab, n)
}

export async function getGPUStatus(): Promise<{ backend: string; available: boolean }> {
  const backend = await getBackend()
  return { backend, available: backend !== 'cpu' }
}
