import { createRequire } from 'node:module'
import { writeFileSync } from 'node:fs'

const EXR_MAGIC = 20000630
const EXR_VERSION = 2

const COMPRESSION_NONE = 0
const COMPRESSION_RLE = 1
const COMPRESSION_ZIPS = 2
const COMPRESSION_ZIP = 3
const COMPRESSION_PIZ = 4
const COMPRESSION_PXR24 = 5
const COMPRESSION_B44 = 6
const COMPRESSION_B44A = 7
const COMPRESSION_DWAA = 8
const COMPRESSION_DWAB = 9

function float32ToFloat16(val) {
  const f32 = new Float32Array(1)
  const u32 = new Uint32Array(f32.buffer)
  f32[0] = val
  const x = u32[0]
  const sign = (x >> 16) & 0x8000
  let exp = ((x >> 23) & 0xff) - 127 + 15
  let mant = x & 0x007fffff
  if (exp <= 0) {
    if (exp < -10) return sign
    mant = (mant | 0x00800000) >> (1 - exp)
    return sign | (mant >> 13)
  }
  if (exp === 0xff - 127 + 15) {
    if (mant === 0) return sign | 0x7c00
    mant >>= 13
    return sign | 0x7c00 | mant | (mant === 0 ? 1 : 0)
  }
  if (exp > 30) return sign | 0x7c00
  return sign | (exp << 10) | (mant >> 13)
}

function float16ToFloat32(h) {
  const sign = (h & 0x8000) << 16
  const exp = (h >> 10) & 0x1f
  const mant = h & 0x03ff
  const f32 = new Float32Array(1)
  const u32 = new Uint32Array(f32.buffer)
  if (exp === 0) {
    if (mant === 0) { u32[0] = sign; return f32[0] }
    let e = -14
    let m = mant
    while ((m & 0x0400) === 0) { m <<= 1; e-- }
    m &= 0x03ff
    u32[0] = sign | ((e + 127) << 23) | (m << 13)
    return f32[0]
  }
  if (exp === 31) {
    u32[0] = sign | 0x7f800000 | (mant << 13)
    return f32[0]
  }
  u32[0] = sign | ((exp - 15 + 127) << 23) | (mant << 13)
  return f32[0]
}

function writeString(buf, offset, str) {
  const enc = new TextEncoder().encode(str)
  buf.set(enc, offset)
  buf[offset + enc.length] = 0
  return offset + enc.length + 1
}

function writeInt32LE(buf, offset, val) {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength)
  dv.setInt32(offset, val, true)
  return offset + 4
}

function writeUint32LE(buf, offset, val) {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength)
  dv.setUint32(offset, val, true)
  return offset + 4
}

function buildHeader(width, height, compression) {
  const parts = []
  function pushAttr(name, type, valueBytes) {
    const nameEnc = new TextEncoder().encode(name)
    const typeEnc = new TextEncoder().encode(type)
    const header = new Uint8Array(nameEnc.length + 1 + typeEnc.length + 1 + 4 + valueBytes.length)
    let o = 0
    header.set(nameEnc, o); o += nameEnc.length; header[o++] = 0
    header.set(typeEnc, o); o += typeEnc.length; header[o++] = 0
    const dv = new DataView(header.buffer)
    dv.setInt32(o, valueBytes.length, true); o += 4
    header.set(valueBytes, o)
    parts.push(header)
  }
  function box2i(xMin, yMin, xMax, yMax) {
    const b = new Uint8Array(16)
    const dv = new DataView(b.buffer)
    dv.setInt32(0, xMin, true); dv.setInt32(4, yMin, true)
    dv.setInt32(8, xMax, true); dv.setInt32(12, yMax, true)
    return b
  }
  function chlist(channels) {
    let total = 0
    for (const c of channels) total += new TextEncoder().encode(c.name).length + 1 + 4 + 4 + 4 + 4
    total += 1
    const b = new Uint8Array(total)
    let o = 0
    for (const c of channels) {
      const ne = new TextEncoder().encode(c.name)
      b.set(ne, o); o += ne.length; b[o++] = 0
      const dv = new DataView(b.buffer)
      dv.setInt32(o, c.pixelType, true); o += 4
      dv.setUint32(o, c.pLinear ? 1 : 0, true); o += 4
      dv.setInt32(o, c.xSampling, true); o += 4
      dv.setInt32(o, c.ySampling, true); o += 4
    }
    b[o] = 0
    return b
  }
  const channels = [
    { name: 'R', pixelType: 1, pLinear: 0, xSampling: 1, ySampling: 1 },
    { name: 'G', pixelType: 1, pLinear: 0, xSampling: 1, ySampling: 1 },
    { name: 'B', pixelType: 1, pLinear: 0, xSampling: 1, ySampling: 1 },
    { name: 'A', pixelType: 1, pLinear: 0, xSampling: 1, ySampling: 1 },
  ]
  pushAttr('channels', 'chlist', chlist(channels))
  pushAttr('compression', 'compression', new Uint8Array([compression]))
  pushAttr('dataWindow', 'box2i', box2i(0, 0, width - 1, height - 1))
  pushAttr('displayWindow', 'box2i', box2i(0, 0, width - 1, height - 1))
  const lineOrder = new Uint8Array(1); lineOrder[0] = 0
  pushAttr('lineOrder', 'lineOrder', lineOrder)
  const aspect = new Uint8Array(4); new DataView(aspect.buffer).setFloat32(0, 1, true)
  pushAttr('pixelAspectRatio', 'float', aspect)
  const swc = new Uint8Array(8); const dv2 = new DataView(swc.buffer); dv2.setFloat32(0, 0, true); dv2.setFloat32(4, 0, true)
  pushAttr('screenWindowCenter', 'v2f', swc)
  const sww = new Uint8Array(4); new DataView(sww.buffer).setFloat32(0, 1, true)
  pushAttr('screenWindowWidth', 'float', sww)
  let totalLen = 0
  for (const p of parts) totalLen += p.length
  totalLen += 1
  const header = new Uint8Array(totalLen)
  let off = 0
  for (const p of parts) { header.set(p, off); off += p.length }
  header[off] = 0
  return header
}

function pixelsToHalfFloatScanlines(pixels, width, height) {
  const scanlines = []
  for (let y = 0; y < height; y++) {
    const row = new Uint8Array(width * 8)
    const dv = new DataView(row.buffer)
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4
      const r = pixels[idx] ?? 0
      const g = pixels[idx + 1] ?? 0
      const b = pixels[idx + 2] ?? 0
      const a = pixels[idx + 3] !== undefined ? pixels[idx + 3] : 1
      const rn = typeof r === 'number' && r > 1 ? r / 255 : r
      const gn = typeof g === 'number' && g > 1 ? g / 255 : g
      const bn = typeof b === 'number' && b > 1 ? b / 255 : b
      const an = typeof a === 'number' && a > 1 ? a / 255 : a
      dv.setUint16(x * 8 + 0, float32ToFloat16(rn), true)
      dv.setUint16(x * 8 + 2, float32ToFloat16(gn), true)
      dv.setUint16(x * 8 + 4, float32ToFloat16(bn), true)
      dv.setUint16(x * 8 + 6, float32ToFloat16(an), true)
    }
    scanlines.push(row)
  }
  return scanlines
}

function compressZip(data) {
  try {
    const req = createRequire(import.meta.url)
    const zlib = req('node:zlib')
    return zlib.deflateSync(data)
  } catch {
    return data
  }
}

function buildScanlineBlocks(scanlines, width, height, compression) {
  const blocks = []
  if (compression === COMPRESSION_NONE) {
    for (let y = 0; y < height; y++) {
      const header = new Uint8Array(8)
      const dv = new DataView(header.buffer)
      dv.setInt32(0, y, true)
      dv.setInt32(4, scanlines[y].length, true)
      blocks.push(header)
      blocks.push(scanlines[y])
    }
  } else if (compression === COMPRESSION_ZIP) {
    const chunkSize = 16
    for (let start = 0; start < height; start += chunkSize) {
      const end = Math.min(start + chunkSize - 1, height - 1)
      let total = 0
      for (let y = start; y <= end; y++) total += scanlines[y].length
      const combined = new Uint8Array(total)
      let off = 0
      for (let y = start; y <= end; y++) { combined.set(scanlines[y], off); off += scanlines[y].length }
      const compressed = compressZip(combined)
      const header = new Uint8Array(8)
      const dv = new DataView(header.buffer)
      dv.setInt32(0, start, true)
      dv.setInt32(4, compressed.length, true)
      blocks.push(header)
      blocks.push(compressed)
    }
  } else {
    for (let y = 0; y < height; y++) {
      const compressed = compressZip(scanlines[y])
      const header = new Uint8Array(8)
      const dv = new DataView(header.buffer)
      dv.setInt32(0, y, true)
      dv.setInt32(4, compressed.length, true)
      blocks.push(header)
      blocks.push(compressed)
    }
  }
  return blocks
}

export function encodeEXR(pixels, width, height, options = {}) {
  if (!pixels || !width || !height) throw new Error('encodeEXR: pixels, width, height required')
  const compression = options.compression === 'none' ? COMPRESSION_NONE : options.compression === 'zips' ? COMPRESSION_ZIPS : COMPRESSION_ZIP
  const header = buildHeader(width, height, compression)
  const scanlines = pixelsToHalfFloatScanlines(pixels, width, height)
  const blocks = buildScanlineBlocks(scanlines, width, height, compression)
  const offsetTableSize = (compression === COMPRESSION_ZIP ? Math.ceil(height / 16) : height) * 8
  const headerSize = 4 + 4 + header.length
  const totalBlocksSize = blocks.reduce((s, b) => s + b.length, 0)
  const totalSize = headerSize + offsetTableSize + totalBlocksSize
  const out = new Uint8Array(totalSize)
  const dv = new DataView(out.buffer)
  let off = 0
  dv.setUint32(off, EXR_MAGIC, true); off += 4
  dv.setUint32(off, EXR_VERSION | (1 << 9), true); off += 4
  out.set(header, off); off += header.length
  let dataOffset = headerSize + offsetTableSize
  const numOffsets = compression === COMPRESSION_ZIP ? Math.ceil(height / 16) : height
  let blockIdx = 0
  for (let i = 0; i < numOffsets; i++) {
    dv.setBigUint64(off, BigInt(dataOffset), true); off += 8
    const numInBlock = compression === COMPRESSION_ZIP ? 2 : 2
    for (let k = 0; k < numInBlock && blockIdx < blocks.length; k++) dataOffset += blocks[blockIdx++].length
    if (compression === COMPRESSION_ZIP) { /* already counted 2 per chunk */ }
  }
  for (const b of blocks) { out.set(b, off); off += b.length }
  return out
}

export function saveEXR(path, pixels, width, height, options = {}) {
  const data = encodeEXR(pixels, width, height, options)
  writeFileSync(path, data)
  return data.length
}

export function decodeEXRHalfToFloat16(buffer) {
  const dv = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength)
  const magic = dv.getUint32(0, true)
  if (magic !== EXR_MAGIC) throw new Error('Not an EXR file')
  return { magic, version: dv.getUint32(4, true) }
}

export { float32ToFloat16, float16ToFloat32, COMPRESSION_NONE, COMPRESSION_ZIP, COMPRESSION_ZIPS }
export default { encodeEXR, saveEXR, float32ToFloat16, float16ToFloat32 }
