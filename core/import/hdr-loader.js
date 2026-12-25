export function parseRGBE(buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer)
  let offset = 0
  const readLine = () => {
    let line = ''
    while (offset < bytes.length) { const c = bytes[offset++]; if (c === 0x0a) break; if (c !== 0x0d) line += String.fromCharCode(c) }
    return line
  }
  let line = readLine()
  if (!line.startsWith('#?')) throw new Error('Not a Radiance HDR file')
  let width = 0, height = 0, format = ''
  while ((line = readLine()) !== '') {
    if (line.startsWith('FORMAT=')) format = line.slice(7)
    if (line.startsWith('EXPOSURE=')) {}
  }
  line = readLine()
  const m = line.match(/-Y\s+(\d+)\s+\+X\s+(\d+)/)
  if (!m) throw new Error('Invalid HDR resolution line: ' + line)
  height = parseInt(m[1], 10); width = parseInt(m[2], 10)
  const pixels = new Float32Array(width * height * 3)
  const scanline = new Uint8Array(width * 4)
  for (let y = 0; y < height; y++) {
    if (bytes[offset] === 2 && bytes[offset + 1] === 2 && (bytes[offset + 2] << 8 | bytes[offset + 3]) === width) {
      offset += 4
      for (let c = 0; c < 4; c++) {
        let x = 0
        while (x < width) {
          const count = bytes[offset++], value = bytes[offset++]
          if (count > 128) { const run = count - 128; for (let i = 0; i < run; i++) scanline[x++ * 4 + c] = value }
          else { for (let i = 0; i < count; i++) scanline[x++ * 4 + c] = bytes[offset++] }
        }
      }
    } else {
      for (let x = 0; x < width; x++) for (let c = 0; c < 4; c++) scanline[x * 4 + c] = bytes[offset++]
    }
    for (let x = 0; x < width; x++) {
      const r = scanline[x * 4], g = scanline[x * 4 + 1], b = scanline[x * 4 + 2], e = scanline[x * 4 + 3]
      if (e === 0) { pixels[(y * width + x) * 3] = 0; pixels[(y * width + x) * 3 + 1] = 0; pixels[(y * width + x) * 3 + 2] = 0 }
      else { const f = Math.pow(2, e - 136); pixels[(y * width + x) * 3] = r * f; pixels[(y * width + x) * 3 + 1] = g * f; pixels[(y * width + x) * 3 + 2] = b * f }
    }
  }
  return { width, height, pixels, format }
}

export function hdrToCubemap(hdr, faceSize = 256) {
  const faces = ['px', 'nx', 'py', 'ny', 'pz', 'nz']
  const cubemap = {}
  for (const face of faces) cubemap[face] = new Float32Array(faceSize * faceSize * 3)
  for (let face = 0; face < 6; face++) {
    const data = cubemap[faces[face]]
    for (let y = 0; y < faceSize; y++) for (let x = 0; x < faceSize; x++) {
      const dir = cubemapDir(face, (x + 0.5) / faceSize * 2 - 1, (y + 0.5) / faceSize * 2 - 1)
      const uv = dirToEquirectUV(dir, hdr.width, hdr.height)
      const c = sampleBilinear(hdr, uv.u, uv.v)
      const idx = (y * faceSize + x) * 3; data[idx] = c[0]; data[idx + 1] = c[1]; data[idx + 2] = c[2]
    }
  }
  return { faceSize, faces: cubemap }
}

function cubemapDir(face, u, v) {
  switch (face) {
    case 0: return [1, -v, -u]
    case 1: return [-1, -v, u]
    case 2: return [u, 1, v]
    case 3: return [u, -1, -v]
    case 4: return [u, -v, 1]
    case 5: return [-u, -v, -1]
    default: return [0, 0, 1]
  }
}

function dirToEquirectUV(dir, w, h) {
  const len = Math.hypot(dir[0], dir[1], dir[2]) || 1
  const x = dir[0] / len, y = dir[1] / len, z = dir[2] / len
  const phi = Math.atan2(z, x), theta = Math.acos(Math.max(-1, Math.min(1, y)))
  return { u: (phi / (2 * Math.PI) + 0.5) * w, v: (theta / Math.PI) * h }
}

function sampleBilinear(hdr, u, v) {
  const x = Math.max(0, Math.min(hdr.width - 1, u)), y = Math.max(0, Math.min(hdr.height - 1, v))
  const x0 = Math.floor(x), y0 = Math.floor(y), x1 = Math.min(hdr.width - 1, x0 + 1), y1 = Math.min(hdr.height - 1, y0 + 1)
  const fx = x - x0, fy = y - y0
  const c00 = getPixel(hdr, x0, y0), c10 = getPixel(hdr, x1, y0), c01 = getPixel(hdr, x0, y1), c11 = getPixel(hdr, x1, y1)
  return [c00[0] * (1 - fx) * (1 - fy) + c10[0] * fx * (1 - fy) + c01[0] * (1 - fx) * fy + c11[0] * fx * fy, c00[1] * (1 - fx) * (1 - fy) + c10[1] * fx * (1 - fy) + c01[1] * (1 - fx) * fy + c11[1] * fx * fy, c00[2] * (1 - fx) * (1 - fy) + c10[2] * fx * (1 - fy) + c01[2] * (1 - fx) * fy + c11[2] * fx * fy]
}

function getPixel(hdr, x, y) { const i = (y * hdr.width + x) * 3; return [hdr.pixels[i], hdr.pixels[i + 1], hdr.pixels[i + 2]] }

export async function loadHDR(path) {
  if (typeof window !== 'undefined' && (window as unknown as { __TAURI__?: unknown }).__TAURI__) {
    const { readFile } = await import('@tauri-apps/plugin-fs')
    const data: Uint8Array = await readFile(path) as unknown as Uint8Array
    return parseRGBE(data)
  }
  const fs = await import('fs'); const buf = fs.readFileSync(path)
  return parseRGBE(new Uint8Array(buf))
}

export function iblImportanceSample(hdr, count = 1024) {
  const samples: Array<{ dir: number[]; color: number[]; pdf: number }> = []
  for (let i = 0; i < count; i++) {
    const x = Math.floor(Math.random() * hdr.width), y = Math.floor(Math.random() * hdr.height)
    const idx = (y * hdr.width + x) * 3; const lum = 0.2126 * hdr.pixels[idx] + 0.7152 * hdr.pixels[idx + 1] + 0.0722 * hdr.pixels[idx + 2]
    const phi = (x / hdr.width) * 2 * Math.PI - Math.PI, theta = (y / hdr.height) * Math.PI
    const dir = [Math.sin(theta) * Math.cos(phi), Math.cos(theta), Math.sin(theta) * Math.sin(phi)]
    samples.push({ dir, color: [hdr.pixels[idx], hdr.pixels[idx + 1], hdr.pixels[idx + 2]], pdf: lum / (hdr.width * hdr.height) || 1e-6 })
  }
  return samples
}
