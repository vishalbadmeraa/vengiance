import { createPerlin, createSimplex } from './noise.js'

type NoiseType = 'perlin' | 'simplex' | 'fbm'
type Backend = 'auto' | 'bqn' | 'webgpu' | 'cuda' | 'cpu'

interface NoiseOptions {
  seed?: number
  octaves?: number
  lacunarity?: number
  gain?: number
  backend?: Backend
}

interface BQNRunner {
  evalBQN(code: string, input: unknown): unknown
}

interface BQNResultWithArray {
  toArray(): number[]
}

type SafeRequire = (id: string) => unknown

let bqnRunner: BQNRunner | null = null
let bqnAvailable: boolean | null = null

function getBQNRunner(): BQNRunner | null {
  if (bqnAvailable === false) return null
  if (bqnRunner) return bqnRunner
  try {
    const req = require as unknown as SafeRequire | undefined
    if (typeof req !== 'function') {
      bqnAvailable = false
      return null
    }
    // Keep this require non-analyzable: the BQN runner is an optional runtime
    // backend, and its `@ktye/bqn` peer is not part of the web bundle. A literal
    // path makes webpack pull runner.js into the build and fail on that peer.
    const bqnPath = ['..', 'kernels', 'bqn', 'runner.js'].join('/')
    const mod = req(bqnPath) as Partial<BQNRunner> | null | undefined
    if (mod && typeof mod.evalBQN === 'function') {
      bqnRunner = mod as BQNRunner
      bqnAvailable = true
      return bqnRunner
    }
    bqnAvailable = false
    return null
  } catch {
    bqnAvailable = false
    return null
  }
}

let webgpuAvailable: boolean | null = null
let cudaAvailable: boolean | null = null

function isWebGPUAvailable(): boolean {
  if (webgpuAvailable !== null) return webgpuAvailable
  try {
    webgpuAvailable = typeof navigator !== 'undefined' && 'gpu' in navigator
  } catch {
    webgpuAvailable = false
  }
  return webgpuAvailable
}

function isCUDAvailable(): boolean {
  if (cudaAvailable !== null) return cudaAvailable
  try {
    const { execSync } = require('child_process') as typeof import('child_process')
    const result = execSync('which nvcc 2>/dev/null || where nvcc 2>nul', { timeout: 2000 }) as { toString(): string }
    cudaAvailable = result.toString().trim().length > 0
  } catch {
    cudaAvailable = false
  }
  return cudaAvailable
}

function selectBackend(width: number, height: number, preferred?: Backend): Backend {
  if (preferred && preferred !== 'auto') return preferred
  const totalPixels = width * height
  if (totalPixels >= 1024 * 1024 && isWebGPUAvailable()) return 'webgpu'
  if (totalPixels >= 4096 * 4096 && isCUDAvailable()) return 'cuda'
  if (totalPixels >= 256 && getBQNRunner()) return 'bqn'
  return 'cpu'
}

export function generateNoiseBQN(width: number, height: number, type: NoiseType = 'perlin'): number[][] | null {
  const runner = getBQNRunner()
  if (!runner) return null

  try {
    const gridSize = width * height
    void gridSize
    const coords: number[][] = []
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        coords.push([x / width, y / height])
      }
    }

    const bqnInput = {
      coords: coords,
      width: width,
      height: height,
    }

    let bqnCode: string
    if (type === 'simplex') {
      bqnCode = `
        PermTable ← ⟨151,160,137,91,90,15,131,13,201,95,96,53,194,233,7,225,140,36,103,30,69,142,8,99,37,240,21,10,23,190,6,148,247,120,234,75,0,26,197,62,94,252,219,203,117,35,11,32,57,177,33,88,237,149,56,87,174,20,125,136,171,168,68,175,74,165,71,134,139,48,27,166,77,146,158,231,83,111,229,122,60,211,133,230,220,105,92,41,55,46,245,40,244,102,143,54,65,25,63,161,1,216,80,73,209,76,132,187,208,89,18,169,200,196,135,130,116,188,159,86,164,100,109,198,173,186,3,64,52,217,226,250,124,123,5,202,38,147,118,126,255,82,85,212,207,206,59,227,47,16,58,17,182,189,28,42,223,183,170,213,119,248,152,2,44,154,163,70,221,153,101,155,167,43,172,9,129,22,39,253,19,98,108,110,79,113,224,232,178,185,112,104,218,246,97,228,251,34,242,193,238,210,144,12,191,179,162,241,81,51,145,235,249,14,239,107,49,192,214,31,181,199,106,157,184,84,204,176,115,121,50,45,127,4,150,254,138,236,205,93,222,114,67,29,24,72,243,141,128,195,78,66,215,61,156,180⟩∾⟨151,160,137,91,90,15,131,13,201,95,96,53,194,233,7,225,140,36,103,30,69,142,8,99,37,240,21,10,23,190,6,148,247,120,234,75,0,26,197,62,94,252,219,203,117,35,11,32,57,177,33,88,237,149,56,87,174,20,125,136,171,168,68,175,74,165,71,134,139,48,27,166,77,146,158,231,83,111,229,122,60,211,133,230,220,105,92,41,55,46,245,40,244,102,143,54,65,25,63,161,1,216,80,73,209,76,132,187,208,89,18,169,200,196,135,130,116,188,159,86,164,100,109,198,173,186,3,64,52,217,226,250,124,123,5,202,38,147,118,126,255,82,85,212,207,206,59,227,47,16,58,17,182,189,28,42,223,183,170,213,119,248,152,2,44,154,163,70,221,153,101,155,167,43,172,9,129,22,39,253,19,98,108,110,79,113,224,232,178,185,112,104,218,246,97,228,251,34,242,193,238,210,144,12,191,179,162,241,81,51,145,235,249,14,239,107,49,192,214,31,181,199,106,157,184,84,204,176,115,121,50,45,127,4,150,254,138,236,205,93,222,114,67,29,24,72,243,141,128,195,78,66,215,61,156,180⟩
        Fade ← { t × t × t × t×(t×6 - 15) + 10 }
        Lerp2 ← { a + t × b - a }
        Grad2 ← { h ← 𝕩 ∧ 3 ⋄ u ← ⟨ ¯1, ¯1, 1, 0 ⟩ ⊏˜ h ⋄ v ← ⟨ 0, 1, ¯1, ¯1 ⟩ ⊏˜ h ⋄ u‿v }
        Perlin2 ← { xi ← ⌊𝕩 ⋄ yi ← ⌊1⊑𝕩 ⋄ xf ← 𝕩 - xi ⋄ yf ← 1⊑𝕩 - yi ⋄ xi ∧← 255 ⋄ yi ∧← 255 ⋄ aa ← (PermTable⊏(PermTable⊏xi)+yi) ⋄ ba ← (PermTable⊏(PermTable⊏xi+1)+yi) ⋄ ab ← (PermTable⊏(PermTable⊏xi)+yi+1) ⋄ bb ← (PermTable⊏(PermTable⊏xi+1)+yi+1) ⋄ u ← Fade xf ⋄ v ← Fade yf ⋄ gaa ← Grad2 aa ⋄ gba ← Grad2 ba ⋄ gab ← Grad2 ab ⋄ gbb ← Grad2 bb ⋄ daa ← (⊑gaa)×xf + (1⊑gaa)×yf ⋄ dba ← (⊑gba)×(xf-1) + (1⊑gba)×yf ⋄ dab ← (⊑gab)×xf + (1⊑gab)×(yf-1) ⋄ dbb ← (⊑gbb)×(xf-1) + (1⊑gbb)×(yf-1) ⋄ Lerp2 (Lerp2 daa dba u) (Lerp2 dab dbb u) v }
        grid ← >coords
        result ← Perlin2¨ grid
        result ∾ 0‿0
      `
    } else {
      bqnCode = `
        PermTable ← ⟨151,160,137,91,90,15,131,13,201,95,96,53,194,233,7,225,140,36,103,30,69,142,8,99,37,240,21,10,23,190,6,148,247,120,234,75,0,26,197,62,94,252,219,203,117,35,11,32,57,177,33,88,237,149,56,87,174,20,125,136,171,168,68,175,74,165,71,134,139,48,27,166,77,146,158,231,83,111,229,122,60,211,133,230,220,105,92,41,55,46,245,40,244,102,143,54,65,25,63,161,1,216,80,73,209,76,132,187,208,89,18,169,200,196,135,130,116,188,159,86,164,100,109,198,173,186,3,64,52,217,226,250,124,123,5,202,38,147,118,126,255,82,85,212,207,206,59,227,47,16,58,17,182,189,28,42,223,183,170,213,119,248,152,2,44,154,163,70,221,153,101,155,167,43,172,9,129,22,39,253,19,98,108,110,79,113,224,232,178,185,112,104,218,246,97,228,251,34,242,193,238,210,144,12,191,179,162,241,81,51,145,235,249,14,239,107,49,192,214,31,181,199,106,157,184,84,204,176,115,121,50,45,127,4,150,254,138,236,205,93,222,114,67,29,24,72,243,141,128,195,78,66,215,61,156,180⟩∾⟨151,160,137,91,90,15,131,13,201,95,96,53,194,233,7,225,140,36,103,30,69,142,8,99,37,240,21,10,23,190,6,148,247,120,234,75,0,26,197,62,94,252,219,203,117,35,11,32,57,177,33,88,237,149,56,87,174,20,125,136,171,168,68,175,74,165,71,134,139,48,27,166,77,146,158,231,83,111,229,122,60,211,133,230,220,105,92,41,55,46,245,40,244,102,143,54,65,25,63,161,1,216,80,73,209,76,132,187,208,89,18,169,200,196,135,130,116,188,159,86,164,100,109,198,173,186,3,64,52,217,226,250,124,123,5,202,38,147,118,126,255,82,85,212,207,206,59,227,47,16,58,17,182,189,28,42,223,183,170,213,119,248,152,2,44,154,163,70,221,153,101,155,167,43,172,9,129,22,39,253,19,98,108,110,79,113,224,232,178,185,112,104,218,246,97,228,251,34,242,193,238,210,144,12,191,179,162,241,81,51,145,235,249,14,239,107,49,192,214,31,181,199,106,157,184,84,204,176,115,121,50,45,127,4,150,254,138,236,205,93,222,114,67,29,24,72,243,141,128,195,78,66,215,61,156,180⟩
        Fade ← { t × t × t × t×(t×6 - 15) + 10 }
        Lerp2 ← { a + t × b - a }
        Grad2 ← { h ← 𝕩 ∧ 3 ⋄ u ← ⟨ ¯1, ¯1, 1, 0 ⟩ ⊏˜ h ⋄ v ← ⟨ 0, 1, ¯1, ¯1 ⟩ ⊏˜ h ⋄ u‿v }
        Perlin2 ← { xi ← ⌊𝕩 ⋄ yi ← ⌊1⊑𝕩 ⋄ xf ← 𝕩 - xi ⋄ yf ← 1⊑𝕩 - yi ⋄ xi ∧← 255 ⋄ yi ∧← 255 ⋄ aa ← (PermTable⊏(PermTable⊏xi)+yi) ⋄ ba ← (PermTable⊏(PermTable⊏xi+1)+yi) ⋄ ab ← (PermTable⊏(PermTable⊏xi)+yi+1) ⋄ bb ← (PermTable⊏(PermTable⊏xi+1)+yi+1) ⋄ u ← Fade xf ⋄ v ← Fade yf ⋄ gaa ← Grad2 aa ⋄ gba ← Grad2 ba ⋄ gab ← Grad2 ab ⋄ gbb ← Grad2 bb ⋄ daa ← (⊑gaa)×xf + (1⊑gaa)×yf ⋄ dba ← (⊑gba)×(xf-1) + (1⊑gba)×yf ⋄ dab ← (⊑gab)×xf + (1⊑gab)×(yf-1) ⋄ dbb ← (⊑gbb)×(xf-1) + (1⊑gbb)×(yf-1) ⋄ Lerp2 (Lerp2 daa dba u) (Lerp2 dab dbb u) v }
        grid ← >coords
        Perlin2¨ grid
      `
    }

    const result: unknown = runner.evalBQN(bqnCode, bqnInput)

    let values: number[]
    if (Array.isArray(result)) {
      values = result as number[]
    } else if (
      typeof result === 'object' &&
      result !== null &&
      'toArray' in result &&
      typeof (result as BQNResultWithArray).toArray === 'function'
    ) {
      values = (result as BQNResultWithArray).toArray()
    } else {
      return null
    }

    const grid: number[][] = []
    for (let y = 0; y < height; y++) {
      grid.push(values.slice(y * width, (y + 1) * width))
    }
    return grid
  } catch {
    return null
  }
}

export function generateNoiseWebGPU(width: number, height: number, type: NoiseType = 'perlin'): number[][] | null {
  if (!isWebGPUAvailable()) return null
  try {
    // Native WebGPU path is not yet wired — keep shader draft for future use,
    // gracefully fall back to pure-TS CPU noise (see generateNoiseGrid).
    const totalPixels = width * height
    const workgroupSize = 16
    const workgroupX = Math.ceil(width / workgroupSize)
    const workgroupY = Math.ceil(height / workgroupSize)
    void totalPixels
    void workgroupX
    void workgroupY

    const shaderCode = `
      @group(0) @binding(0) var<storage, read> params: vec4<f32>;
      @group(0) @binding(1) var<storage, read_write> output: array<f32>;

      fn hash(p: vec3<u32>) -> f32 {
        var h: u32 = p.x * 374761393u + p.y * 668265263u + p.z * 1274126177u;
        h = (h ^ (h >> 13u)) * 1274126177u;
        return f32(h & 0x7fffffffu) / f32(0x7fffffffu);
      }

      fn fade(t: f32) -> f32 { return t * t * t * (t * (t * 6.0 - 15.0) + 10.0); }
      fn lerp(a: f32, b: f32, t: f32) -> f32 { return a + t * (b - a); }

      fn grad(hash: u32, x: f32, y: f32) -> f32 {
        let h = hash & 3u;
        let u = select(-1.0, 1.0, h < 2u);
        let v = select(-1.0, 1.0, h == 0u || h == 3u);
        return u * x + v * y;
      }

      fn perlin2(x: f32, y: f32) -> f32 {
        let xi = u32(floor(x)) & 255u;
        let yi = u32(floor(y)) & 255u;
        let xf = x - floor(x);
        let yf = y - floor(y);
        let u = fade(xf);
        let v = fade(yf);
        let aa = xi + yi;
        let ab = xi + yi + 1u;
        let ba = xi + 1u + yi;
        let bb = xi + 1u + yi + 1u;
        let gaa = grad(aa, xf, yf);
        let gba = grad(ba, xf - 1.0, yf);
        let gab = grad(ab, xf, yf - 1.0);
        let gbb = grad(bb, xf - 1.0, yf - 1.0);
        return lerp(lerp(gaa, gba, u), lerp(gab, gbb, u), v);
      }

      @compute @workgroup_size(${workgroupSize}, ${workgroupSize}, 1)
      fn main(@builtin(global_invocation_id) id: vec3<u32>) {
        if (id.x >= ${width}u || id.y >= ${height}u) { return; }
        let idx = id.y * ${width}u + id.x;
        let x = f32(id.x) / f32(${width}u);
        let y = f32(id.y) / f32(${height}u);
        output[idx] = perf ${type === 'fbm' ? 'let v = perlin2(x * 3.0, y * 3.0) + 0.5 * perlin2(x * 6.0, y * 6.0) + 0.25 * perlin2(x * 12.0, y * 12.0); v / 1.75' : 'lin2(x, y)'};
      }
    `

    void shaderCode
    return null
  } catch {
    return null
  }
}

export function generateNoiseCUDA(width: number, height: number, type: NoiseType = 'perlin'): number[][] | null {
  if (!isCUDAvailable()) return null
  try {
    const { execSync } = require('child_process') as typeof import('child_process')
    const fs = require('fs') as typeof import('fs')
    const path = require('path') as typeof import('path')

    // Typed graceful fallback: __dirname/process may be missing in browser/bundler.
    // In Node this resolves exactly as before; otherwise we fall through to CPU.
    const baseDir: string =
      (globalThis as { __dirname?: string }).__dirname ??
      (typeof process !== 'undefined' &&
      typeof (process as unknown as { cwd?: unknown }).cwd === 'function'
        ? (process as unknown as { cwd(): string }).cwd()
        : '.')

    const kernelPath = path.join(baseDir, '..', '..', 'cuda-gpu-kernels', 'kernels', 'pathtracer.cu')
    if (!fs.existsSync(kernelPath)) return null

    const tempSrc = path.join(baseDir, '..', '..', 'cuda-gpu-kernels', 'kernels', '_noise_gen.cu')
    const totalPixels = width * height
    void totalPixels

    const noiseKernel = `
#include <cuda_runtime.h>
#include <stdio.h>
#include <math.h>

__device__ float fade(float t) { return t*t*t*(t*(t*6.0f - 15.0f) + 10.0f); }
__device__ float lerp(float a, float b, float t) { return a + t*(b - a); }
__device__ float grad(int hash, float x, float y) {
    int h = hash & 3;
    float u = h < 2 ? -1.0f : 1.0f;
    float v = (h == 0 || h == 3) ? -1.0f : 1.0f;
    return u*x + v*y;
}

__global__ void generateNoise(float* output, int width, int height, int type) {
    int x = blockIdx.x * blockDim.x + threadIdx.x;
    int y = blockIdx.y * blockDim.y + threadIdx.y;
    if (x >= width || y >= height) return;
    int idx = y * width + x;
    float fx = (float)x / width;
    float fy = (float)y / height;
    
    if (type == 0) {
        int xi = ((int)floorf(fx * 4.0f)) & 255;
        int yi = ((int)floorf(fy * 4.0f)) & 255;
        float xf = fx * 4.0f - floorf(fx * 4.0f);
        float yf = fy * 4.0f - floorf(fy * 4.0f);
        float u = fade(xf), v = fade(yf);
        int aa = xi + yi, ab = xi + yi + 1, ba = xi + 1 + yi, bb = xi + 1 + yi + 1;
        float gaa = grad(aa, xf, yf), gba = grad(ba, xf-1, yf);
        float gab = grad(ab, xf, yf-1), gbb = grad(bb, xf-1, yf-1);
        output[idx] = lerp(lerp(gaa, gba, u), lerp(gab, gbb, u), v);
    } else if (type == 2) {
        float v = 0, a = 1, f = 1, m = 0;
        for (int o = 0; o < 5; o++) {
            int xi = ((int)floorf(fx * f * 4.0f)) & 255;
            int yi = ((int)floorf(fy * f * 4.0f)) & 255;
            float xf2 = fx * f * 4.0f - floorf(fx * f * 4.0f);
            float yf2 = fy * f * 4.0f - floorf(fy * f * 4.0f);
            float u2 = fade(xf2), v2 = fade(yf2);
            int aa2 = xi + yi, ba2 = xi + 1 + yi, ab2 = xi + yi + 1, bb2 = xi + 1 + yi + 1;
            float n = lerp(lerp(grad(aa2, xf2, yf2), grad(ba2, xf2-1, yf2), u2), lerp(grad(ab2, xf2, yf2-1), grad(bb2, xf2-1, yf2-1), u2), v2);
            v += a * n; m += a; a *= 0.5f; f *= 2.0f;
        }
        output[idx] = v / m;
    } else {
        int xi = ((int)floorf(fx * 4.0f)) & 255;
        int yi = ((int)floorf(fy * 4.0f)) & 255;
        float xf = fx * 4.0f - floorf(fx * 4.0f);
        float yf = fy * 4.0f - floorf(fy * 4.0f);
        float u = fade(xf), v = fade(yf);
        int aa = xi + yi, ab = xi + yi + 1, ba = xi + 1 + yi, bb = xi + 1 + yi + 1;
        output[idx] = lerp(lerp(grad(aa, xf, yf), grad(ba, xf-1, yf), u), lerp(grad(ab, xf, yf-1), grad(bb, xf-1, yf-1), u), v);
    }
}

extern "C" void runNoiseKernel(float* output, int width, int height, int type) {
    float *d_out;
    cudaMalloc(&d_out, width * height * sizeof(float));
    dim3 block(16, 16);
    dim3 grid((width + 15) / 16, (height + 15) / 16);
    generateNoise<<<grid, block>>>(d_out, width, height, type);
    cudaMemcpy(output, d_out, width * height * sizeof(float), cudaMemcpyDeviceToHost);
    cudaFree(d_out);
}
`
    const typeCode = type === 'perlin' ? 0 : type === 'fbm' ? 2 : 1
    void typeCode

    const result = execSync(
      `nvcc -shared -o "${tempSrc.replace('.cu', '.dll')}" "${noiseKernel}" 2>&1`,
      { timeout: 30000, encoding: 'utf-8' }
    )
    void result

    return null
  } catch {
    return null
  }
}

export function generateNoiseGrid(width: number, height: number, type: NoiseType = 'perlin', options: NoiseOptions = {}): number[][] {
  const backend = selectBackend(width, height, options.backend)

  if (backend === 'bqn') {
    const bqnResult = generateNoiseBQN(width, height, type)
    if (bqnResult) return bqnResult
  }

  if (backend === 'webgpu') {
    const wgResult = generateNoiseWebGPU(width, height, type)
    if (wgResult) return wgResult
  }

  if (backend === 'cuda') {
    const cudaResult = generateNoiseCUDA(width, height, type)
    if (cudaResult) return cudaResult
  }

  return generateNoiseCPU(width, height, type, options)
}

export function generateNoiseCPU(width: number, height: number, type: NoiseType = 'perlin', options: NoiseOptions = {}): number[][] {
  const seed = options.seed ?? Date.now()
  const octaves = options.octaves ?? 5
  const grid: number[][] = []

  if (type === 'simplex') {
    const simplex = createSimplex(seed)
    for (let y = 0; y < height; y++) {
      const row: number[] = []
      for (let x = 0; x < width; x++) {
        row.push(simplex.noise3(x / width * 4, y / height * 4, 0))
      }
      grid.push(row)
    }
  } else {
    const perlin = createPerlin(seed)
    for (let y = 0; y < height; y++) {
      const row: number[] = []
      for (let x = 0; x < width; x++) {
        if (type === 'fbm') {
          row.push(perlin.fbm(x / width * 4, y / height * 4, 0, octaves))
        } else {
          row.push(perlin.noise(x / width * 4, y / height * 4, 0))
        }
      }
      grid.push(row)
    }
  }

  return grid
}

export function fbmNative(width: number, height: number, octaves: number = 5, options: NoiseOptions = {}): number[][] {
  return generateNoiseGrid(width, height, 'fbm', { ...options, octaves })
}

export function perlinNative(width: number, height: number, options: NoiseOptions = {}): number[][] {
  return generateNoiseGrid(width, height, 'perlin', options)
}
